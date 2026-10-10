import { Command, DEFAULT_CMD } from './contract';

// Batas validasi ingest (ikut base R2, dikunci SPEC).
const LIMITS = {
	suhuMin: -20,
	suhuMax: 100,
	humMin: 0,
	humMax: 100,
	kadarMin: 0,
	kadarMax: 60,
	deviceMin: 1,
	deviceMax: 32,
} as const;

const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

export function validReading(r: Record<string, unknown>): boolean {
	// kadarAir boleh null/absen (alat tanpa sensor kadar, mis. sim v2).
	const kadarOk =
		r.kadarAir === null ||
		r.kadarAir === undefined ||
		(isNum(r.kadarAir) &&
			(r.kadarAir as number) >= LIMITS.kadarMin &&
			(r.kadarAir as number) <= LIMITS.kadarMax);
	return (
		typeof r.deviceId === 'string' &&
		r.deviceId.length >= LIMITS.deviceMin &&
		r.deviceId.length <= LIMITS.deviceMax &&
		isNum(r.suhuDalam) &&
		(r.suhuDalam as number) > LIMITS.suhuMin &&
		(r.suhuDalam as number) < LIMITS.suhuMax &&
		isNum(r.humDalam) &&
		(r.humDalam as number) >= LIMITS.humMin &&
		(r.humDalam as number) <= LIMITS.humMax &&
		kadarOk &&
		(r.hujan === undefined || typeof r.hujan === 'boolean') &&
		typeof r.exhaustOn === 'boolean'
	);
}

export function parseCommand(c: Partial<Command>): Command {
	return {
		exhaustOverride: c.exhaustOverride === 'on' || c.exhaustOverride === 'off' ? c.exhaustOverride : 'auto',
		autoMode: c.autoMode ?? true,
		tempMax: typeof c.tempMax === 'number' ? c.tempMax : 40,
		humMax: typeof c.humMax === 'number' ? c.humMax : 70,
		updatedAt: Date.now(),
	};
}

export async function keysEqual(a: string, b: string): Promise<boolean> {
	const ea = new TextEncoder().encode(a);
	const eb = new TextEncoder().encode(b);
	if (ea.length !== eb.length) return false;
	// Perbandingan waktu-konstan manual (SubtleCrypto tidak punya timingSafeEqual).
	let diff = 0;
	for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i];
	return diff === 0;
}

export async function requireIngestKey(req: Request, key: string | undefined): Promise<boolean> {
	const h = req.headers.get('authorization') ?? '';
	const token = h.startsWith('Bearer ') ? h.slice(7) : '';
	if (!token || !key) return false;
	return await keysEqual(token, key);
}

// Tanggal WIB (UTC+7) format YYYY-MM-DD — dipakai daily_agg, ?date=, penutup hari cron.
export function wibDate(ts: number): string {
	return new Date(ts + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

// Batas ts_server (ms) untuk satu tanggal WIB. Null bila format salah.
export function wibDayRange(date: string): { start: number; end: number } | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
	const start = Date.parse(`${date}T00:00:00+07:00`);
	if (!Number.isFinite(start)) return null;
	return { start, end: start + 24 * 3600 * 1000 };
}

// Prediksi sisa hari (on-the-fly, tanpa tulis DB). Rumus dikunci: (kadar-16)*0.5.
// Null bila tanpa sensor kadar.
export function prediksiSisaHari(kadarLast: number | null, target: number): number | null {
	if (kadarLast === null) return null;
	if (kadarLast <= target) return 0;
	return +((kadarLast - target) * 0.5).toFixed(1);
}
