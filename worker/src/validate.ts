import { Command, DEFAULT_CMD, ALERT_THRESHOLDS } from './contract';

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
const isBool = (v: unknown) => typeof v === 'boolean';

// Data TIDAK ditolak karena nilai ekstrem (bahan notify/alert). Ditolak hanya
// bila format rusak (bukan angka / boolean). Ambang alert konstanta.
export function validReading(r: Record<string, unknown>): boolean {
	return (
		typeof r.deviceId === 'string' &&
		r.deviceId.length >= LIMITS.deviceMin &&
		r.deviceId.length <= LIMITS.deviceMax &&
		isNum(r.suhuDalam) &&
		isNum(r.humDalam) &&
		(r.hujan === undefined || isBool(r.hujan)) &&
		isBool(r.exhaust1On) &&
		isBool(r.exhaust2On)
	);
}

// Alert untuk notify: suhu/hum melewati ambang konstanta + hujan.
// Dipakai respons ingest; bukan penolakan.
export function evaluasiAlert(r: { suhuDalam: number; humDalam: number; hujan: boolean }): string[] {
	const a: string[] = [];
	if (r.suhuDalam >= ALERT_THRESHOLDS.suhuMax) a.push('suhu_tinggi_turunkan');
	if (r.humDalam >= ALERT_THRESHOLDS.humMax) a.push('hum_tinggi');
	if (r.hujan) a.push('hujan');
	return a;
}

export function parseCommand(c: Partial<Command>): Command {
	return {
		exhaust1Override: c.exhaust1Override === 'on' || c.exhaust1Override === 'off' ? c.exhaust1Override : DEFAULT_CMD.exhaust1Override,
		exhaust2Override: c.exhaust2Override === 'on' || c.exhaust2Override === 'off' ? c.exhaust2Override : DEFAULT_CMD.exhaust2Override,
		updatedAt: Date.now(),
	};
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
