// Orkestrasi model kadar air + sesi + log aktivitas (v7).
// Keputusan terkunci (1 Nov 2026, CONTRACT-V7-REQUEST.md):
// - Δt pemodelan di-cap 1 jam (gap dianggap tidak mengeringkan, 1 event log 'gap')
// - ingest tanpa sesi aktif -> sesi auto-buat (kadarAwal 65, base 0.5) + log
// - sesi selesai otomatis bila kadar <= target 16% bertahan 48 jam
// - confidence = base * (1 - (now-anchorTs)/7 hari)
// - snapshot model disimpan per ingest (readings.kadar_model) -> model[] history sparse
import { ALERT_THRESHOLDS, Env, MODEL, ModelInfo, Sesi } from './contract';
import { confidence, estimasiSelesaiTs, langkahModel, mEqDariRh } from './model';
import {
	avg24Jam,
	clearModelState,
	getLatest,
	getModelState,
	getSesiAktif,
	insertLogEvent,
	insertReading,
	insertSesi,
	lastLogTs,
	updateSesiStatus,
	upsertModelState,
} from './db';

const bulat1 = (x: number) => Math.round(x * 10) / 10;
const bulat2 = (x: number) => Math.round(x * 100) / 100;

// Log dengan cooldown anti-spam per (device, tipe).
async function logEvent(env: Env, device: string, ts: number, tipe: string, teks: string, cooldownMs = 0): Promise<void> {
	if (cooldownMs > 0) {
		const last = await lastLogTs(env, device, tipe);
		if (last !== null && last + cooldownMs > ts) return;
	}
	await insertLogEvent(env, device, ts, tipe, teks);
}

// Mulai sesi manual (tombol UI) / auto (ingest tanpa sesi). Sesi lama aktif -> 'diganti'.
export async function mulaiSesi(env: Env, device: string, kadarAwal: number, initiatedBy: 'manual' | 'auto', ts: number): Promise<Sesi> {
	const lama = await getSesiAktif(env, device);
	if (lama) {
		await updateSesiStatus(env, lama.id, 'diganti', ts);
		await insertLogEvent(env, device, ts, 'sesi_diganti', `Sesi #${lama.id} diganti sesi baru (${initiatedBy})`);
	}
	const sesi = await insertSesi(env, device, kadarAwal, initiatedBy, ts);
	const base = initiatedBy === 'auto' ? MODEL.baseAuto : MODEL.baseManual;
	await upsertModelState(env, device, { sesiId: sesi.id, kadarSekarang: kadarAwal, tsModelTerakhir: ts, anchorTs: ts, base, rendahSejakTs: null });
	const teks = initiatedBy === 'auto' ? `Sesi otomatis dibuat (kadar awal ${kadarAwal}% — tebakan, belum ter-anchor)` : `Sesi baru dimulai (kadar awal ${kadarAwal}%)`;
	await insertLogEvent(env, device, ts, 'sesi_mulai', teks);
	return sesi;
}

// Satu ingest lengkap: transisi log + langkah model + snapshot kadar_model
// (ikut satu INSERT), selesai otomatis, dan log gap.
export async function prosesIngest(
	env: Env,
	device: string,
	r: { suhuDalam: number; humDalam: number; hujan: boolean; exhaust1On: boolean; exhaust2On: boolean },
	tsDevice: number | null,
	ts: number,
): Promise<void> {
	// Bacaan sebelumnya (untuk deteksi transisi) — wajib SEBELUM insert.
	const prev = await getLatest(env, device);

	// Sesi aktif? Kalau tidak ada -> auto-buat (keputusan 1 Nov).
	let sesi = await getSesiAktif(env, device);
	let state = sesi ? await getModelState(env, device) : null;
	if (!sesi || !state) {
		await mulaiSesi(env, device, MODEL.kadarAwalAuto, 'auto', ts);
		sesi = await getSesiAktif(env, device);
		state = await getModelState(env, device);
	}

	// Langkah model + snapshot (kadar_model pada baris ingest ini).
	if (sesi && state) {
		const jamReal = (ts - state.tsModelTerakhir) / 3600e3;
		const langkah = langkahModel(state.kadarSekarang, r.suhuDalam, r.humDalam, jamReal);
		const snapshot = bulat1(langkah.kadar);

		// Selesai otomatis: kadar <= target bertahan MODEL.sesiSelesaiSetelahMs.
		let rendahSejak = state.rendahSejakTs;
		if (snapshot <= MODEL.targetPct) {
			rendahSejak = rendahSejak ?? ts;
		} else {
			rendahSejak = null;
		}
		const selesai = rendahSejak !== null && ts - rendahSejak >= MODEL.sesiSelesaiSetelahMs;

		await insertReading(env, {
			device,
			tsDevice,
			tsServer: ts,
			suhuDalam: r.suhuDalam,
			humDalam: r.humDalam,
			hujan: r.hujan,
			exhaust1On: r.exhaust1On,
			exhaust2On: r.exhaust2On,
			kadarModel: snapshot,
		});
		await upsertModelState(env, device, {
			...state,
			kadarSekarang: snapshot,
			tsModelTerakhir: ts,
			rendahSejakTs: rendahSejak,
		});
		if (selesai) {
			await updateSesiStatus(env, sesi.id, 'selesai', ts);
			await clearModelState(env, device);
		}
		if (langkah.gap) {
			await logEvent(env, device, ts, 'gap', `Gap terdeteksi ${jamReal.toFixed(1)} jam; model hanya menghitung ${langkah.jam} jam`, MODEL.logCooldownMs);
		}
	} else {
		// Tanpa sesi (gagal auto-buat tetap harus simpan data mentah).
		await insertReading(env, {
			device,
			tsDevice,
			tsServer: ts,
			suhuDalam: r.suhuDalam,
			humDalam: r.humDalam,
			hujan: r.hujan,
			exhaust1On: r.exhaust1On,
			exhaust2On: r.exhaust2On,
			kadarModel: null,
		});
	}

	// --- Log transisi (dedupe: hanya saat nilai benar-benar berubah) ---
	if (prev) {
		if (prev.exhaust1On !== r.exhaust1On) {
			await logEvent(env, device, ts, 'exhaust1', `Exhaust 1 ${r.exhaust1On ? 'menyala' : 'mati'}`, MODEL.logCooldownMs);
		}
		if (prev.exhaust2On !== r.exhaust2On) {
			await logEvent(env, device, ts, 'exhaust2', `Exhaust 2 ${r.exhaust2On ? 'menyala' : 'mati'}`, MODEL.logCooldownMs);
		}
		if (prev.hujan !== r.hujan) {
			await logEvent(env, device, ts, 'hujan', r.hujan ? 'Hujan mulai' : 'Hujan berhenti', MODEL.logCooldownMs);
		}
		const prevSuhu = prev.suhuDalam >= ALERT_THRESHOLDS.suhuMax;
		const nowSuhu = r.suhuDalam >= ALERT_THRESHOLDS.suhuMax;
		const prevHum = prev.humDalam >= ALERT_THRESHOLDS.humMax;
		const nowHum = r.humDalam >= ALERT_THRESHOLDS.humMax;
		if (nowSuhu !== prevSuhu) {
			await logEvent(env, device, ts, 'suhu_tinggi', nowSuhu ? `Suhu tinggi ${r.suhuDalam}°C (≥ ${ALERT_THRESHOLDS.suhuMax})` : `Suhu kembali normal (${r.suhuDalam}°C)`, MODEL.logCooldownMs);
		}
		if (nowHum !== prevHum) {
			await logEvent(env, device, ts, 'hum_tinggi', nowHum ? `RH tinggi ${r.humDalam}% (≥ ${ALERT_THRESHOLDS.humMax})` : `RH kembali normal (${r.humDalam}%)`, MODEL.logCooldownMs);
		}
	}
}

// Info model untuk GET /api/latest (live dari model_state, tidak menulis apa pun).
export async function infoModel(env: Env, device: string, now: number): Promise<ModelInfo | null> {
	const state = await getModelState(env, device);
	if (!state) return null;
	const sesi = await getSesiAktif(env, device);
	const avg = await avg24Jam(env, device, now);
	const estimasi =
		avg !== null ? estimasiSelesaiTs(state.kadarSekarang, mEqDariRh(avg.rh), avg.suhu, sesi?.sesiMulaiTs ?? state.anchorTs, now) : sesi && state.kadarSekarang <= MODEL.targetPct ? sesi.sesiMulaiTs : null;
	return {
		kadarSekarang: bulat1(state.kadarSekarang),
		confidence: bulat2(confidence(state.base, state.anchorTs, now)),
		estimasiSelesaiTs: estimasi === null ? null : Math.round(estimasi),
	};
}

// Anchor manual: reset tebakan ke angka ukur; confidence kembali 100%.
// Null bila tidak ada sesi aktif (pemanggil membalas 404).
export async function anchorKadar(env: Env, device: string, kadarTerukur: number, now: number): Promise<ModelInfo | null> {
	const state = await getModelState(env, device);
	const sesi = await getSesiAktif(env, device);
	if (!state || !sesi) return null;
	await upsertModelState(env, device, {
		sesiId: state.sesiId,
		kadarSekarang: kadarTerukur,
		tsModelTerakhir: now,
		anchorTs: now,
		base: MODEL.baseManual,
		rendahSejakTs: kadarTerukur <= MODEL.targetPct ? now : null,
	});
	await insertLogEvent(env, device, now, 'anchor', `Kadar di-anchor manual: ${kadarTerukur}% (confidence di-reset 100%)`);
	return infoModel(env, device, now);
}

// Helper kecil untuk log perubahan mode di POST /api/command (dipanggil index.ts).
export async function logPerubahanMode(env: Env, device: string, ts: number, teks: string): Promise<void> {
	await logEvent(env, device, ts, 'mode', teks);
}
