// Kontrak bersama NGOPI (acuan firmware + web + worker).
// Perubahan di sini harus diikuti ketiga sisi. Lihat worker/SPEC.md.

export interface Env {
	DB: D1Database;
	INGEST_KEY: string; // via `wrangler secret put INGEST_KEY` (jangan hardcode)
	DEVICE_DEFAULT: string;
}

// Payload POST /api/ingest (firmware -> worker).
// Contoh:
// {"deviceId":"dome-01","ts_device":123456,"suhuDalam":38.2,"humDalam":64.0,
//  "hujan":false,"exhaustOn":true}
// Hanya suhu dalam (DHT) + hujan (raindrop DO). Tanpa suhu luar / kadar air.
export interface Reading {
	deviceId: string;
	ts: number; // diisi server (ts_server); ts_device opsional dari alat
	suhuDalam: number;
	humDalam: number;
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
	tempMax: 30,
	humMax: 70,
	updatedAt: 0,
};

// Spesifikasi HTTP mesin-baca untuk di-fetch frontend (GET /api/spec).
// Satu-satunya sumber kebenaran selain kode routing; docs/*.md mengikuti ini.
export const API_SPEC = {
	version: 5,
	base: 'https://ngopi-smartdome.oxelmour.workers.dev',
	device: 'dome-01',
	auth: 'GET publik tanpa key; POST ingest/command Bearer INGEST_KEY (server-side saja)',
	limits: { humMin: 0, humMax: 100, alertSuhuDefault: 30, alertHumDefault: 70, offlineAfterMs: 120000, historyMax: 100, exportMax: 1440 },
	policy: 'data ekstrem TIDAK ditolak (bahan notify/alert); 400 hanya untuk format rusak. Respons ingest membawa alerts[]: suhu_tinggi_turunkan | hum_tinggi | hujan.',
	endpoints: [
		{ method: 'POST', path: '/api/ingest', auth: true, body: ['deviceId', 'suhuDalam', 'humDalam', 'hujan?', 'exhaustOn', 'ts_device?'], returns: '{ok, ts, command, alerts[]} piggyback' },
		{ method: 'GET', path: '/api/latest/:device', auth: false, returns: '{ok, reading}' },
		{ method: 'GET', path: '/api/history/:device?date=YYYY-MM-DD', auth: false, returns: '{ok, device, date, count, readings[]} max 100, tanggal WIB' },
		{ method: 'GET', path: '/api/command/:device', auth: false, returns: '{ok, command}' },
		{ method: 'POST', path: '/api/command/:device', auth: true, body: ['exhaustOverride: auto|on|off'], returns: '{ok, command}' },
		{ method: 'GET', path: '/api/export/:device?date=', auth: false, returns: 'text/csv, header ts,suhuDalam,humDalam,hujan,exhaustOn, max 1440' },
		{ method: 'GET', path: '/api/spec', auth: false, returns: 'dokumen ini' },
	],
	readingFields: ['deviceId', 'ts', 'suhuDalam', 'humDalam', 'hujan', 'exhaustOn'],
	commandFields: ['exhaustOverride', 'autoMode', 'tempMax', 'humMax', 'updatedAt'],
} as const;
