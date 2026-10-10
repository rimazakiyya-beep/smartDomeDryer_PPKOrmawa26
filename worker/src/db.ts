import { Command, DEFAULT_CMD, Env, Reading } from './contract';

interface ReadingRow {
	device: string;
	ts: number;
	suhuDalam: number;
	humDalam: number;
	suhuLuar: number;
	humLuar: number;
	kadarAir: number | null;
	hujan: number;
	exhaustOn: number;
}

interface CommandRow {
	exhaustOverride: string;
	autoMode: number;
	tempMax: number;
	humMax: number;
	updatedAt: number;
}

function toReading(row: ReadingRow): Reading {
	return {
		deviceId: row.device,
		ts: row.ts,
		suhuDalam: row.suhuDalam,
		humDalam: row.humDalam,
		suhuLuar: row.suhuLuar,
		humLuar: row.humLuar,
		kadarAir: row.kadarAir,
		hujan: row.hujan === 1,
		exhaustOn: row.exhaustOn === 1,
	};
}

// Seluruh akses D1 terisolasi di sini. index.ts hanya routing.

export async function insertReading(
	env: Env,
	r: { device: string; tsDevice: number | null; tsServer: number; suhuDalam: number; humDalam: number; suhuLuar: number; humLuar: number; kadar: number | null; hujan: boolean; exhaustOn: boolean },
): Promise<void> {
	await env.DB.prepare(
		`INSERT INTO readings (device, ts_device, ts_server, suhu_dalam, hum_dalam, suhu_luar, hum_luar, kadar, hujan, exhaust_on)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
	)
		.bind(
			r.device,
			r.tsDevice,
			r.tsServer,
			r.suhuDalam,
			r.humDalam,
			r.suhuLuar,
			r.humLuar,
			r.kadar,
			r.hujan ? 1 : 0,
			r.exhaustOn ? 1 : 0,
		)
		.run();
}

export async function getLatest(env: Env, device: string): Promise<Reading | null> {
	const row = await env.DB.prepare(
		`SELECT device, ts_server AS ts, suhu_dalam AS suhuDalam, hum_dalam AS humDalam,
		        suhu_luar AS suhuLuar, hum_luar AS humLuar, kadar AS kadarAir, hujan, exhaust_on AS exhaustOn
		 FROM readings WHERE device = ? ORDER BY ts_server DESC LIMIT 1`,
	)
		.bind(device)
		.first<ReadingRow>();
	if (!row) return null;
	return toReading(row);
}

export async function getHistory(env: Env, device: string, start: number, end: number, limit: number): Promise<Reading[]> {
	const { results } = await env.DB.prepare(
		`SELECT device, ts_server AS ts, suhu_dalam AS suhuDalam, hum_dalam AS humDalam,
		        suhu_luar AS suhuLuar, hum_luar AS humLuar, kadar AS kadarAir, hujan, exhaust_on AS exhaustOn
		 FROM readings WHERE device = ? AND ts_server >= ? AND ts_server < ?
		 ORDER BY ts_server ASC LIMIT ?`,
	)
		.bind(device, start, end, limit)
		.all<ReadingRow>();
	return (results ?? []).map(toReading);
}

export async function readCommand(env: Env, device: string): Promise<Command> {
	const row = await env.DB.prepare(
		`SELECT exhaust_override AS exhaustOverride, auto_mode AS autoMode, temp_max AS tempMax,
		        hum_max AS humMax, updated_at AS updatedAt FROM commands WHERE device = ?`,
	)
		.bind(device)
		.first<CommandRow>();
	if (!row) return DEFAULT_CMD;
	return {
		exhaustOverride: row.exhaustOverride === 'on' || row.exhaustOverride === 'off' ? row.exhaustOverride : 'auto',
		autoMode: row.autoMode === 1,
		tempMax: row.tempMax,
		humMax: row.humMax,
		updatedAt: row.updatedAt,
	};
}

export async function writeCommand(env: Env, device: string, cmd: Command): Promise<void> {
	await env.DB.prepare(
		`INSERT INTO commands (device, exhaust_override, auto_mode, temp_max, hum_max, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?)
		 ON CONFLICT(device) DO UPDATE SET exhaust_override=excluded.exhaust_override,
		   auto_mode=excluded.auto_mode, temp_max=excluded.temp_max,
		   hum_max=excluded.hum_max, updated_at=excluded.updated_at`,
	)
		.bind(device, cmd.exhaustOverride, cmd.autoMode ? 1 : 0, cmd.tempMax, cmd.humMax, cmd.updatedAt)
		.run();
}

export async function listDevices(env: Env, fallback: string): Promise<string[]> {
	const { results } = await env.DB.prepare(`SELECT DISTINCT device FROM readings LIMIT 50`).all<{ device: string }>();
	const set = new Set<string>([fallback]);
	for (const r of results ?? []) set.add(r.device);
	return [...set];
}
