import { Command, DEFAULT_CMD, Env, Reading } from './contract';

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

// Seluruh akses D1 terisolasi di sini. index.ts hanya routing.

export async function insertReading(
	env: Env,
	r: { device: string; tsDevice: number | null; tsServer: number; suhuDalam: number; humDalam: number; hujan: boolean; exhaust1On: boolean; exhaust2On: boolean },
): Promise<void> {
	await env.DB.prepare(
		`INSERT INTO readings (device, ts_device, ts_server, suhu_dalam, hum_dalam, hujan, exhaust1_on, exhaust2_on)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
	)
		.bind(r.device, r.tsDevice, r.tsServer, r.suhuDalam, r.humDalam, r.hujan ? 1 : 0, r.exhaust1On ? 1 : 0, r.exhaust2On ? 1 : 0)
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

export async function getHistory(env: Env, device: string, start: number, end: number, limit: number): Promise<Reading[]> {
	const { results } = await env.DB.prepare(
		`SELECT device, ts_server AS ts, suhu_dalam AS suhuDalam, hum_dalam AS humDalam,
		        hujan, exhaust1_on AS exhaust1On, exhaust2_on AS exhaust2On
		 FROM readings WHERE device = ? AND ts_server >= ? AND ts_server < ?
		 ORDER BY ts_server ASC LIMIT ?`,
	)
		.bind(device, start, end, limit)
		.all<ReadingRow>();
	return (results ?? []).map(toReading);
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
