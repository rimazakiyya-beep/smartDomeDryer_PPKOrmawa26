// Kontrak bersama NGOPI (acuan firmware + web + worker).
// Perubahan di sini harus diikuti ketiga sisi. Lihat worker/SPEC.md.

export interface Env {
	DB: D1Database;
	INGEST_KEY: string; // via `wrangler secret put INGEST_KEY` (jangan hardcode)
	DEVICE_DEFAULT: string;
	MOIST_TARGET: string;
}

// Payload POST /api/ingest (firmware -> worker).
// Contoh:
// {"deviceId":"dome-01","ts_device":123456,"suhuDalam":38.2,"humDalam":64.0,
//  "suhuLuar":31.5,"humLuar":78.0,"kadarAir":22.4,"hujan":false,"exhaustOn":true}
// kadarAir null = alat tanpa sensor kadar (sim v2); hujan dari raindrop DO.
export interface Reading {
	deviceId: string;
	ts: number; // diisi server (ts_server); ts_device opsional dari alat
	suhuDalam: number;
	humDalam: number;
	suhuLuar: number;
	humLuar: number;
	kadarAir: number | null;
	hujan: boolean;
	exhaustOn: boolean;
}

// Perintah HP -> ESP32 (GET/POST /api/command/:device, piggyback di ingest).
// Contoh: {"exhaustOverride":"auto","autoMode":true,"tempMax":40,"humMax":70}
export interface Command {
	exhaustOverride: 'auto' | 'on' | 'off';
	autoMode: boolean;
	tempMax: number;
	humMax: number;
	updatedAt: number;
}

export const DEFAULT_CMD: Command = {
	exhaustOverride: 'auto',
	autoMode: true,
	tempMax: 40,
	humMax: 70,
	updatedAt: 0,
};

// Spesifikasi HTTP mesin-baca untuk di-fetch frontend (GET /api/spec).
// Satu-satunya sumber kebenaran selain kode routing; docs/*.md mengikuti ini.
export const API_SPEC = {
	version: 2,
	base: 'https://ngopi-smartdome.oxelmour.workers.dev',
	device: 'dome-01',
	auth: 'GET publik tanpa key; POST ingest/command Bearer INGEST_KEY (server-side saja)',
	limits: { suhuMin: -20, suhuMax: 100, humMin: 0, humMax: 100, kadarMin: 0, kadarMax: 60, moistTarget: 16, offlineAfterMs: 120000, historyMax: 100, exportMax: 1440 },
	endpoints: [
		{ method: 'POST', path: '/api/ingest', auth: true, body: ['deviceId', 'suhuDalam', 'humDalam', 'suhuLuar', 'humLuar', 'kadarAir|null', 'hujan?', 'exhaustOn', 'ts_device?'], returns: '{ok, ts, command} piggyback' },
		{ method: 'GET', path: '/api/latest/:device', auth: false, returns: '{ok, reading, prediksiSisaHari|null, target}' },
		{ method: 'GET', path: '/api/history/:device?date=YYYY-MM-DD', auth: false, returns: '{ok, device, date, count, readings[]} max 100, tanggal WIB' },
		{ method: 'GET', path: '/api/command/:device', auth: false, returns: '{ok, command}' },
		{ method: 'POST', path: '/api/command/:device', auth: true, body: ['exhaustOverride: auto|on|off'], returns: '{ok, command}' },
		{ method: 'GET', path: '/api/export/:device?date=', auth: false, returns: 'text/csv, header ts,suhuDalam,humDalam,kadarAir,hujan,exhaustOn, max 1440' },
		{ method: 'GET', path: '/api/spec', auth: false, returns: 'dokumen ini' },
	],
	readingFields: ['deviceId', 'ts', 'suhuDalam', 'humDalam', 'suhuLuar', 'humLuar', 'kadarAir|null', 'hujan', 'exhaustOn'],
	commandFields: ['exhaustOverride', 'autoMode', 'tempMax', 'humMax', 'updatedAt'],
} as const;
