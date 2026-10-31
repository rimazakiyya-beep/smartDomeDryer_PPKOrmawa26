import { Command, DEFAULT_CMD, Env, LogEvent, MODEL, Reading, Sesi } from './contract';

interface ReadingRow {
	device: string;
	ts: number;
	suhuDalam: number;
	humDalam: number;
	hujan: number;
	exhaust1On: number;
	exhaust2On: number;
}

interface CommandRow {
	exhaust1Override: string;
	exhaust2Override: string;
	updatedAt: number;
}

function toReading(row: ReadingRow): Reading {
	return {
		deviceId: row.device,
		ts: row.ts,
		suhuDalam: row.suhuDalam,
		humDalam: row.humDalam,
		hujan: row.hujan === 1,
		exhaust1On: row.exhaust1On === 1,
		exhaust2On: row.exhaust2On === 1,
	};
}

// Vue 7: state model aktif per device (tabel model_state).
export interface ModelState {
	sesiId: number;
	kadarSekarang: number;
	tsModelTerakhir: number;
	anchorTs: number;
	base: number; // 1.0 manual/anchor, 0.5 sesi auto
	rendahSejakTs: number | null; // mulai kadar <= target (basis selesai otomatis 48 jam)
}

// Seluruh akses D1 terisolasi di sini. index.ts hanya routing.

export async function insertReading(
	env: Env,
	r: {
		device: string;
		tsDevice: number | null;
		tsServer: number;
		suhuDalam: number;
		humDalam: number;
		hujan: boolean;
		exhaust1On: boolean;
		exhaust2On: boolean;
		kadarModel: number | null; // snapshot model saat ingest (v7)
	},
): Promise<void> {
	await env.DB.prepare(
		`INSERT INTO readings (device, ts_device, ts_server, suhu_dalam, hum_dalam, hujan, exhaust1_on, exhaust2_on, kadar_model)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
	)
		.bind(r.device, r.tsDevice, r.tsServer, r.suhuDalam, r.humDalam, r.hujan ? 1 : 0, r.exhaust1On ? 1 : 0, r.exhaust2On ? 1 : 0, r.kadarModel)
		.run();
}

export async function getLatest(env: Env, device: string): Promise<Reading | null> {
	const row = await env.DB.prepare(
		`SELECT device, ts_server AS ts, suhu_dalam AS suhuDalam, hum_dalam AS humDalam,
		        hujan, exhaust1_on AS exhaust1On, exhaust2_on AS exhaust2On
		 FROM readings WHERE device = ? ORDER BY ts_server DESC LIMIT 1`,
	)
		.bind(device)
		.first<ReadingRow>();
	if (!row) return null;
	return toReading(row);
}

// Baris history + snapshot model (dipakai /api/history dan /api/export).
export interface HistoryRow extends Reading {
	kadarModel: number | null;
}

export async function getHistoryRows(env: Env, device: string, start: number, end: number, limit: number): Promise<HistoryRow[]> {
	const { results } = await env.DB.prepare(
		`SELECT device, ts_server AS ts, suhu_dalam AS suhuDalam, hum_dalam AS humDalam,
		        hujan, exhaust1_on AS exhaust1On, exhaust2_on AS exhaust2On, kadar_model AS kadarModel
		 FROM readings WHERE device = ? AND ts_server >= ? AND ts_server < ?
		 ORDER BY ts_server ASC LIMIT ?`,
	)
		.bind(device, start, end, limit)
		.all<{ device: string; ts: number; suhuDalam: number; humDalam: number; hujan: number; exhaust1On: number; exhaust2On: number; kadarModel: number | null }>();
	return (results ?? []).map((row) => ({ ...toReading(row), kadarModel: row.kadarModel }));
}

// Rata-rata kondisi 24 jam terakhir (basis estimasiSelesaiTs). Null = tak ada baris.
export async function avg24Jam(env: Env, device: string, now: number): Promise<{ suhu: number; rh: number } | null> {
	const row = await env.DB.prepare(
		`SELECT AVG(suhu_dalam) AS suhu, AVG(hum_dalam) AS rh FROM readings
		 WHERE device = ? AND ts_server >= ?`,
	)
		.bind(device, now - 24 * 3600 * 1000)
		.first<{ suhu: number | null; rh: number | null }>();
	if (!row || row.suhu === null || row.rh === null) return null;
	return { suhu: row.suhu, rh: row.rh };
}

export async function readCommand(env: Env, device: string): Promise<Command> {
	const row = await env.DB.prepare(
		`SELECT exhaust1_override AS exhaust1Override, exhaust2_override AS exhaust2Override,
		        updated_at AS updatedAt FROM commands WHERE device = ?`,
	)
		.bind(device)
		.first<CommandRow>();
	if (!row) return DEFAULT_CMD;
	return {
		exhaust1Override: (row.exhaust1Override ?? 'auto') as Command['exhaust1Override'],
		exhaust2Override: (row.exhaust2Override ?? 'auto') as Command['exhaust2Override'],
		updatedAt: row.updatedAt,
	};
}

export async function writeCommand(env: Env, device: string, cmd: Command): Promise<void> {
	await env.DB.prepare(
		`INSERT INTO commands (device, exhaust1_override, exhaust2_override, updated_at)
		 VALUES (?, ?, ?, ?)
		 ON CONFLICT(device) DO UPDATE SET exhaust1_override=excluded.exhaust1_override,
		   exhaust2_override=excluded.exhaust2_override, updated_at=excluded.updated_at`,
	)
		.bind(device, cmd.exhaust1Override, cmd.exhaust2Override, cmd.updatedAt)
		.run();
}

export async function listDevices(env: Env, fallback: string): Promise<string[]> {
	const { results } = await env.DB.prepare(`SELECT DISTINCT device FROM readings LIMIT 50`).all<{ device: string }>();
	const set = new Set<string>([fallback]);
	for (const r of results ?? []) set.add(r.device);
	return [...set];
}

// --- v7: sesi pengeringan ---

function toSesi(row: { id: number; device: string; kadar_awal: number; sesi_mulai_ts: number; status: string; selesai_ts: number | null; initiated_by: string; target_pct: number }): Sesi {
	return {
		id: row.id,
		deviceId: row.device,
		kadarAwal: row.kadar_awal,
		sesiMulaiTs: row.sesi_mulai_ts,
		status: row.status as Sesi['status'],
		selesaiTs: row.selesai_ts,
		initiatedBy: row.initiated_by as Sesi['initiatedBy'],
		targetPct: row.target_pct,
	};
}

export async function insertSesi(env: Env, device: string, kadarAwal: number, initiatedBy: 'manual' | 'auto', ts: number): Promise<Sesi> {
	const res = await env.DB.prepare(
		`INSERT INTO sesi (device, kadar_awal, sesi_mulai_ts, status, initiated_by, target_pct)
		 VALUES (?, ?, ?, 'aktif', ?, ?)`,
	)
		.bind(device, kadarAwal, ts, initiatedBy, MODEL.targetPct)
		.run();
	const id = Number(res.meta.last_row_id);
	return { id, deviceId: device, kadarAwal, sesiMulaiTs: ts, status: 'aktif', selesaiTs: null, initiatedBy, targetPct: MODEL.targetPct };
}

export async function getSesiAktif(env: Env, device: string): Promise<Sesi | null> {
	const row = await env.DB.prepare(
		`SELECT id, device, kadar_awal, sesi_mulai_ts, status, selesai_ts, initiated_by, target_pct
		 FROM sesi WHERE device = ? AND status = 'aktif' ORDER BY sesi_mulai_ts DESC LIMIT 1`,
	)
		.bind(device)
		.first();
	if (!row || typeof row.id !== 'number') return null;
	return toSesi(row as { id: number; device: string; kadar_awal: number; sesi_mulai_ts: number; status: string; selesai_ts: number | null; initiated_by: string; target_pct: number });
}

export async function updateSesiStatus(env: Env, id: number, status: 'selesai' | 'diganti', selesaiTs: number): Promise<void> {
	await env.DB.prepare(`UPDATE sesi SET status = ?, selesai_ts = ? WHERE id = ?`).bind(status, selesaiTs, id).run();
}

// --- v7: state model ---

function toModelState(row: { sesiId: number; kadarSekarang: number; tsModelTerakhir: number; anchorTs: number; base: number; rendahSejakTs: number | null }): ModelState {
	return {
		sesiId: row.sesiId,
		kadarSekarang: row.kadarSekarang,
		tsModelTerakhir: row.tsModelTerakhir,
		anchorTs: row.anchorTs,
		base: row.base,
		rendahSejakTs: row.rendahSejakTs,
	};
}

export async function getModelState(env: Env, device: string): Promise<ModelState | null> {
	const row = await env.DB.prepare(
		`SELECT sesi_id AS sesiId, kadar_sekarang AS kadarSekarang, ts_model_terakhir AS tsModelTerakhir,
		        anchor_ts AS anchorTs, confidence_base AS base, rendah_sejak_ts AS rendahSejakTs
		 FROM model_state WHERE device = ?`,
	)
		.bind(device)
		.first<{ sesiId: number; kadarSekarang: number; tsModelTerakhir: number; anchorTs: number; base: number; rendahSejakTs: number | null }>();
	if (!row) return null;
	return toModelState(row);
}

export async function upsertModelState(env: Env, device: string, m: ModelState): Promise<void> {
	await env.DB.prepare(
		`INSERT INTO model_state (device, sesi_id, kadar_sekarang, ts_model_terakhir, anchor_ts, confidence_base, rendah_sejak_ts)
		 VALUES (?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(device) DO UPDATE SET sesi_id=excluded.sesi_id, kadar_sekarang=excluded.kadar_sekarang,
		   ts_model_terakhir=excluded.ts_model_terakhir, anchor_ts=excluded.anchor_ts,
		   confidence_base=excluded.confidence_base, rendah_sejak_ts=excluded.rendah_sejak_ts`,
	)
		.bind(device, m.sesiId, m.kadarSekarang, m.tsModelTerakhir, m.anchorTs, m.base, m.rendahSejakTs)
		.run();
}

export async function clearModelState(env: Env, device: string): Promise<void> {
	await env.DB.prepare(`DELETE FROM model_state WHERE device = ?`).bind(device).run();
}

// --- v7: log aktivitas ---

export async function insertLogEvent(env: Env, device: string, ts: number, tipe: string, teks: string): Promise<void> {
	await env.DB.prepare(`INSERT INTO log_events (device, ts, tipe, teks) VALUES (?, ?, ?, ?)`)
		.bind(device, ts, tipe, teks)
		.run();
}

// Ts event terakhir dengan tipe sama (basis cooldown anti-spam). Null = belum ada.
export async function lastLogTs(env: Env, device: string, tipe: string): Promise<number | null> {
	const row = await env.DB.prepare(`SELECT ts FROM log_events WHERE device = ? AND tipe = ? ORDER BY ts DESC LIMIT 1`)
		.bind(device, tipe)
		.first<{ ts: number }>();
	return row ? row.ts : null;
}

export async function getLogEvents(env: Env, device: string, start: number, end: number, limit: number): Promise<LogEvent[]> {
	const { results } = await env.DB.prepare(
		`SELECT ts, tipe, teks FROM log_events WHERE device = ? AND ts >= ? AND ts < ?
		 ORDER BY ts DESC LIMIT ?`,
	)
		.bind(device, start, end, limit)
		.all<{ ts: number; tipe: string; teks: string }>();
	return results ?? [];
}

export async function deleteLogSebelum(env: Env, cutoff: number): Promise<void> {
	await env.DB.prepare(`DELETE FROM log_events WHERE ts < ?`).bind(cutoff).run();
}
