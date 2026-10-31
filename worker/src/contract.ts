// Kontrak bersama NGOPI (acuan firmware + web + worker).
// Perubahan di sini harus diikuti ketiga sisi. Lihat worker/SPEC.md.

export interface Env {
	DB: D1Database;
	DEVICE_DEFAULT: string;
}

// Payload POST /api/ingest (firmware -> worker) — TIDAK berubah sejak v6.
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

// --- v7: model kadar air (dihitung WORKER per sesi, bukan firmware/UI) ---
// Permintaan: OrmawaBerdampak/CONTRACT-V7-REQUEST.md (dikunci 1 Nov 2026).
// Tiap ingest: kadarSekarang = M_eq + (kadarSekarang - M_eq) * exp(-k * Δt)
// M_eq = clamp(8 + 0.15*(humDalam-30), 8, 20); k = k25 * 2^((suhuDalam-25)/12)
// Konstanta mudah diubah di sini (kalibrasi k25 menyusul uji riil).
export interface ModelInfo {
	kadarSekarang: number; // % — tebakan kadar air batch sekarang
	confidence: number; // 0..1 — base * (1 - (now-anchorTs)/window)
	estimasiSelesaiTs: number | null; // proyeksi tembus target (null = RH terlalu tinggi / tak bisa proyeksi)
}
export interface Sesi {
	id: number;
	deviceId: string;
	kadarAwal: number;
	sesiMulaiTs: number;
	status: 'aktif' | 'selesai' | 'diganti';
	selesaiTs: number | null;
	initiatedBy: 'manual' | 'auto';
	targetPct: number;
}
export interface LogEvent {
	ts: number;
	tipe: string;
	teks: string;
}
export const MODEL = {
	k25: 0.008, // /jam pada 25 C (profil uji: 65% -> <=16% dalam ~7 hari pada med 38 C)
	mEqA: 0.15, // M_eq = mEqB + mEqA*(RH - mEqRhRef)
	mEqB: 8,
	mEqRhRef: 30,
	mEqMin: 8,
	mEqMax: 20,
	q10Div: 12, // suhu naik 12 C -> laju x2 (Q10)
	targetPct: 16, // ambang "siap diangkut"
	kadarAwalAuto: 65, // kadarAwal sesi auto-buat (tebakan aman awal pengeringan)
	gapCapHours: 1, // Δt pemodelan di-cap 1 jam saat alat offline
	confidenceWindowMs: 7 * 24 * 3600 * 1000,
	baseManual: 1.0, // sesi manual / setelah anchor
	baseAuto: 0.5, // sesi auto-buat
	sesiSelesaiSetelahMs: 48 * 3600 * 1000, // kadar <= target selama ini -> sesi selesai
	logCooldownMs: 5 * 60 * 1000, // anti-spam log alert/hujan antar-transisi
} as const;

// Spesifikasi HTTP mesin-baca untuk di-fetch frontend (GET /api/spec).
// Satu-satunya sumber kebenaran selain kode routing; docs/*.md mengikuti ini.
export const API_SPEC = {
	version: 7,
	base: 'https://ngopi-smartdome.oxelmour.workers.dev',
	device: 'dome-01',
	auth: 'tanpa auth (endpoint terbuka); keamanan ditambah belakangan',
	cors: 'access-control-allow-origin * + preflight OPTIONS pada /api/*',
	limits: {
		humMin: 0,
		humMax: 100,
		alertSuhu: 30,
		alertHum: 70,
		offlineAfterMs: 120000,
		historyMax: 100,
		exportMax: 1440,
		kadarTarget: MODEL.targetPct,
		kadarAwalAuto: MODEL.kadarAwalAuto,
		gapCapMs: MODEL.gapCapHours * 3600 * 1000,
		confidenceWindowMs: MODEL.confidenceWindowMs,
		logMax: 200,
		logCooldownMs: MODEL.logCooldownMs,
	},
	policy:
		'data ekstrem TIDAK ditolak (bahan notify/alert); 400 hanya untuk format rusak. Respons ingest membawa alerts[]: suhu_tinggi_turunkan | hum_tinggi | hujan (ambang konstanta 30 C / 70 %). v7: kadar air = model worker per sesi (bukan sensor); Δt di-cap 1 jam saat gap; sesi auto-buat saat ingest tanpa sesi; sesi selesai otomatis bila kadar <= target 48 jam berturut.',
	endpoints: [
		{ method: 'POST', path: '/api/ingest', auth: false, body: ['deviceId', 'suhuDalam', 'humDalam', 'hujan?', 'exhaust1On', 'exhaust2On', 'ts_device?'], returns: '{ok, ts, command, alerts[]} piggyback' },
		{ method: 'GET', path: '/api/latest/:device', auth: false, returns: '{ok, reading, model: {kadarSekarang, confidence, estimasiSelesaiTs} | null}' },
		{ method: 'GET', path: '/api/history/:device?date=YYYY-MM-DD', auth: false, returns: '{ok, device, date, count, readings[] (kadar_model tak dikirim), model[] sparse {ts, kadarSekarang}} max 100, tanggal WIB' },
		{ method: 'GET', path: '/api/command/:device', auth: false, returns: '{ok, command}' },
		{ method: 'POST', path: '/api/command/:device', auth: false, body: ['exhaust1Override: auto|on|off', 'exhaust2Override: auto|on|off'], returns: '{ok, command}' },
		{ method: 'POST', path: '/api/sesi', auth: false, body: ['kadarAwal? default 65'], returns: '{ok, sesi} — mulai sesi manual; sesi lama aktif jadi diganti' },
		{ method: 'POST', path: '/api/sesi/anchor', auth: false, body: ['kadarTerukur'], returns: '{ok, model} — reset kadarSekarang ke angka ukur; base confidence = 1.0' },
		{ method: 'GET', path: '/api/log/:device?date=YYYY-MM-DD', auth: false, returns: '{ok, device, date, count, events[] {ts, tipe, teks}} max 200, tanggal WIB' },
		{ method: 'GET', path: '/api/export/:device?date=', auth: false, returns: 'text/csv, header ts,suhuDalam,humDalam,hujan,exhaust1On,exhaust2On,kadar_model, max 1440' },
		{ method: 'GET', path: '/api/spec', auth: false, returns: 'dokumen ini' },
	],
	readingFields: ['deviceId', 'ts', 'suhuDalam', 'humDalam', 'hujan', 'exhaust1On', 'exhaust2On'],
	modelFields: ['kadarSekarang', 'confidence', 'estimasiSelesaiTs'],
	sesiFields: ['id', 'deviceId', 'kadarAwal', 'sesiMulaiTs', 'status', 'selesaiTs', 'initiatedBy', 'targetPct'],
	logFields: ['ts', 'tipe', 'teks'],
	commandFields: ['exhaust1Override', 'exhaust2Override', 'updatedAt'],
} as const;
