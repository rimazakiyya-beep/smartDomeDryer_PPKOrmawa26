// Matematika model kadar air v7 (tanpa efek samping — murni fungsi).
// Dipakai sesi.ts; konstanta di contract.ts (MODEL). Kalibrasi k25 menyusul uji riil.
import { MODEL } from './contract';

export interface Langkah {
	kadar: number; // kadar air tebakan setelah langkah (%)
	jam: number; // Δt yang benar-benar dipakai (di-cap saat gap)
	gap: boolean; // true bila jarak asli antar-ingest > 1 jam
}

// M_eq (%): equilibrium moisture dari %RH dome.
export function mEqDariRh(rh: number): number {
	return Math.min(MODEL.mEqMax, Math.max(MODEL.mEqMin, MODEL.mEqB + MODEL.mEqA * (rh - MODEL.mEqRhRef)));
}

// k (/jam): laju peluruhan pada suhu tertentu (Q10).
export function kDariSuhu(suhu: number): number {
	return MODEL.k25 * Math.pow(2, (suhu - 25) / MODEL.q10Div);
}

// Satu langkah eksak integrasi. Δt real di-CAP MODEL.gapCapHours jam (keputusan
// 1 Nov: gap dianggap tidak mengeringkan; worker mencatat event log 'gap').
export function langkahModel(kadarAwal: number, suhuDalam: number, humDalam: number, jamReal: number): Langkah {
	const jam = Math.min(Math.max(jamReal, 0), MODEL.gapCapHours);
	const meq = mEqDariRh(humDalam);
	const k = kDariSuhu(suhuDalam);
	const kadar = meq + (kadarAwal - meq) * Math.exp(-k * jam);
	return { kadar, jam, gap: jamReal > MODEL.gapCapHours + 1e-9 };
}

// Confidence luruh linier sejak anchor: base * (1 - (now-anchorTs)/window).
export function confidence(base: number, anchorTs: number, now: number): number {
	return base * (1 - Math.min(1, Math.max(0, (now - anchorTs) / MODEL.confidenceWindowMs)));
}

// Proyeksi ts kadar tembus MODEL.targetPct memakai kondisi rata-rata 24 jam terakhir
// (mEq & k). Null bila RH rata-rata terlalu tinggi (M_eq >= target — asimtot tak tembus).
export function estimasiSelesaiTs(
	kadarSekarang: number,
	mEqRata: number,
	suhuRata: number,
	sesiMulaiTs: number,
	now: number,
): number | null {
	if (kadarSekarang <= MODEL.targetPct) return sesiMulaiTs; // sudah tembus target
	if (mEqRata >= MODEL.targetPct) return null;
	const k = kDariSuhu(suhuRata);
	const jam = Math.log((kadarSekarang - mEqRata) / (MODEL.targetPct - mEqRata)) / k;
	return now + Math.max(0, jam) * 3600 * 1000;
}
