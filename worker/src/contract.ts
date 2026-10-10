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
