// Kontrak bersama NGOPI (acuan firmware + web + worker).
// Perubahan di sini harus diikuti ketiga sisi. Lihat worker/SPEC.md.

export interface Env {
	DB: D1Database;
	DEVICE_DEFAULT: string;
}

// Payload POST /api/ingest (firmware -> worker).
// Contoh:
// {"deviceId":"dome-01","ts_device":123456,"suhuDalam":38.2,"humDalam":64.0,
//  "hujan":false,"exhaust1On":true,"exhaust2On":false}
// Hanya DHT dalam (1 buah) + hujan (raindrop DO). 2 relay = 2 exhaust independen.
export interface Reading {
	deviceId: string;
	ts: number; // diisi server (ts_server); ts_device opsional dari alat
	suhuDalam: number;
	humDalam: number;
	hujan: boolean;
	exhaust1On: boolean;
	exhaust2On: boolean;
}

// Perintah HP -> ESP32 (GET/POST /api/command/:device, piggyback di ingest).
// Contoh: {"exhaust1Override":"auto","exhaust2Override":"on"}
// Tanpa autoMode/tempMax/humMax: ambang alert konstanta di sini,
// logika auto dikelola lokal di firmware.
export interface Command {
	exhaust1Override: 'auto' | 'on' | 'off';
	exhaust2Override: 'auto' | 'on' | 'off';
	updatedAt: number;
}

export const DEFAULT_CMD: Command = {
	exhaust1Override: 'auto',
	exhaust2Override: 'auto',
	updatedAt: 0,
};

// Ambang alert tetap (konstanta, bukan dari baris perintah).
export const ALERT_THRESHOLDS = { suhuMax: 30, humMax: 70 } as const;

// Spesifikasi HTTP mesin-baca untuk di-fetch frontend (GET /api/spec).
// Satu-satunya sumber kebenaran selain kode routing; docs/*.md mengikuti ini.
export const API_SPEC = {
	version: 6,
	base: 'https://ngopi-smartdome.oxelmour.workers.dev',
	device: 'dome-01',
	auth: 'tanpa auth (endpoint terbuka); keamanan ditambah belakangan',
	cors: 'access-control-allow-origin * + preflight OPTIONS pada /api/*',
	limits: { humMin: 0, humMax: 100, alertSuhu: 30, alertHum: 70, offlineAfterMs: 120000, historyMax: 100, exportMax: 1440 },
	policy: 'data ekstrem TIDAK ditolak (bahan notify/alert); 400 hanya untuk format rusak. Respons ingest membawa alerts[]: suhu_tinggi_turunkan | hum_tinggi | hujan (ambang konstanta 30 C / 70 %).',
	endpoints: [
		{ method: 'POST', path: '/api/ingest', auth: false, body: ['deviceId', 'suhuDalam', 'humDalam', 'hujan?', 'exhaust1On', 'exhaust2On', 'ts_device?'], returns: '{ok, ts, command, alerts[]} piggyback' },
		{ method: 'GET', path: '/api/latest/:device', auth: false, returns: '{ok, reading}' },
		{ method: 'GET', path: '/api/history/:device?date=YYYY-MM-DD', auth: false, returns: '{ok, device, date, count, readings[]} max 100, tanggal WIB' },
		{ method: 'GET', path: '/api/command/:device', auth: false, returns: '{ok, command}' },
		{ method: 'POST', path: '/api/command/:device', auth: false, body: ['exhaust1Override: auto|on|off', 'exhaust2Override: auto|on|off'], returns: '{ok, command}' },
		{ method: 'GET', path: '/api/export/:device?date=', auth: false, returns: 'text/csv, header ts,suhuDalam,humDalam,hujan,exhaust1On,exhaust2On, max 1440' },
		{ method: 'GET', path: '/api/spec', auth: false, returns: 'dokumen ini' },
	],
	readingFields: ['deviceId', 'ts', 'suhuDalam', 'humDalam', 'hujan', 'exhaust1On', 'exhaust2On'],
	commandFields: ['exhaust1Override', 'exhaust2Override', 'updatedAt'],
} as const;
