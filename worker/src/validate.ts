import { Command, DEFAULT_CMD } from './contract';

// Batas validasi ingest (ikut base R2, dikunci SPEC).
const LIMITS = {
	suhuMin: -20,
	suhuMax: 80,
	humMin: 0,
	humMax: 100,
	deviceMin: 1,
	deviceMax: 32,
} as const;

const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

// Data TIDAK ditolak karena nilai ekstrem (bahan notify/alert). Ditolak hanya
// bila format rusak (bukan angka / boolean). Ambang alert ikut perintah device.
export function validReading(r: Record<string, unknown>): boolean {
	return (
		typeof r.deviceId === 'string' &&
		r.deviceId.length >= LIMITS.deviceMin &&
		r.deviceId.length <= LIMITS.deviceMax &&
		isNum(r.suhuDalam) &&
		isNum(r.humDalam) &&
		(r.hujan === undefined || typeof r.hujan === 'boolean') &&
		typeof r.exhaustOn === 'boolean'
	);
}

// Alert untuk notify: suhu/hum melewati ambang perintah + hujan.
// Dipakai respons ingest; bukan penolakan.
export function evaluasiAlert(
	r: { suhuDalam: number; humDalam: number; hujan: boolean },
	cmd: { tempMax: number; humMax: number },
): string[] {
	const a: string[] = [];
	if (r.suhuDalam >= cmd.tempMax) a.push('suhu_tinggi_turunkan');
	if (r.humDalam >= cmd.humMax) a.push('hum_tinggi');
	if (r.hujan) a.push('hujan');
	return a;
}

export function parseCommand(c: Partial<Command>): Command {
	return {
		exhaustOverride: c.exhaustOverride === 'on' || c.exhaustOverride === 'off' ? c.exhaustOverride : 'auto',
		autoMode: c.autoMode ?? true,
		tempMax: typeof c.tempMax === 'number' ? c.tempMax : 30,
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
