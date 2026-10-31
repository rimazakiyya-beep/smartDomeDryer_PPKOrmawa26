// Dokumen OpenAPI 3.0 untuk Swagger UI (/docs) + konsumen mesin (/api/openapi.json).
// WAJIB sinkron dengan contract.ts (API_SPEC v7). Deskripsi bahasa Indonesia.

export const OPENAPI_DOC = {
	openapi: '3.0.3',
	info: {
		title: 'NGOPI Smart Dome Dryer API',
		version: '7',
		description:
			'API alat pengering dome kopi: ESP32 mengirim suhu dalam + status hujan + status 2 exhaust (2 relay) tiap 60 detik, HP membaca kondisi + memerintah 2 exhaust. Tanpa auth (endpoint terbuka; keamanan menyusul) + CORS * — browser boleh memanggil langsung. v7: kadar air = MODEL di sisi worker per sesi (bukan sensor) — auto-buat saat ingest, Δt di-cap 1 jam saat gap, selesai otomatis bila kadar <= 16% bertahan 48 jam, confidence luruh linier 7 hari sejak anchor. Data ekstrem tidak ditolak (bahan notify/alert); respons ingest membawa alerts[] ambang konstanta 30 C / 70 %.',
	},
	servers: [{ url: 'https://ngopi-smartdome.oxelmour.workers.dev', description: 'production (Workers + D1)' }],
	tags: [
		{ name: 'alat', description: 'Dipakai firmware ESP32' },
		{ name: 'hp', description: 'Dipakai dashboard HP / web' },
		{ name: 'dokumen', description: 'Dokumentasi API' },
	],
	paths: {
		'/api/ingest': {
			post: {
				tags: ['alat'],
				summary: 'Alat mengirim data sensor',
				description: 'ESP32 POST tiap 60 detik, tanpa kunci. Respons 200 sekaligus membawa perintah terbaru (piggyback) + alerts[] (suhu_tinggi_turunkan | hum_tinggi | hujan) supaya hemat request. v7: worker juga menjalankan langkah model kadar air (kalau tidak ada sesi aktif, sesi auto-buat kadarAwal 65).',
				requestBody: {
					required: true,
					content: {
						'application/json': {
							example: { deviceId: 'dome-01', suhuDalam: 38.2, humDalam: 64.0, hujan: false, exhaust1On: true, exhaust2On: false },
						},
					},
				},
				responses: {
					'200': { description: 'Tersimpan + perintah terbaru + alerts', content: { 'application/json': { example: { ok: true, ts: 1791642751483, command: { exhaust1Override: 'auto', exhaust2Override: 'auto', updatedAt: 1791642000000 }, alerts: ['suhu_tinggi_turunkan'] } } } },
					'400': { description: 'Format rusak (bukan angka/boolean); nilai ekstrem tetap diterima', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
				},
			},
		},
		'/api/latest/{device}': {
			get: {
				tags: ['hp'],
				summary: 'Kondisi terakhir alat + model kadar air',
				description: 'Dipoll dashboard tiap 10 detik. Bila sekarang − ts > 2 menit, tampilkan banner OFFLINE + data terakhir. model = null bila belum ada sesi. estimasiSelesaiTs null = RH terlalu tinggi (belum bisa diprediksi).',
				parameters: [{ name: 'device', in: 'path', required: true, schema: { type: 'string', example: 'dome-01' }, description: 'ID alat (saat ini selalu dome-01)' }],
				responses: {
					'200': { description: 'Bacaan terakhir + model', content: { 'application/json': { example: { ok: true, reading: { deviceId: 'dome-01', ts: 1791642751483, suhuDalam: 39.5, humDalam: 66.0, hujan: false, exhaust1On: true, exhaust2On: false }, model: { kadarSekarang: 22.4, confidence: 0.71, estimasiSelesaiTs: 1792257551483 } } } } },
					'404': { description: 'Alat belum pernah kirim data', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
				},
			},
		},
		'/api/history/{device}': {
			get: {
				tags: ['hp'],
				summary: 'Grafik harian (max 100 titik)',
				description: 'Tanggal zona WIB (UTC+7). Maksimal 100 titik supaya chart HP tetap ringan. model[] SPARSE: hanya {ts, kadarSekarang} milik ingest dalam sesi; cocokkan ke readings via ts.',
				parameters: [
					{ name: 'device', in: 'path', required: true, schema: { type: 'string', example: 'dome-01' } },
					{ name: 'date', in: 'query', required: false, schema: { type: 'string', example: '2026-10-10' }, description: 'YYYY-MM-DD WIB; default hari ini' },
				],
				responses: {
					'200': { description: 'Daftar bacaan + model hari itu', content: { 'application/json': { example: { ok: true, device: 'dome-01', date: '2026-10-10', count: 42, readings: [], model: [{ ts: 1791642751483, kadarSekarang: 22.4 }] } } } },
					'400': { description: 'Format date salah', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
				},
			},
		},
		'/api/command/{device}': {
			get: {
				tags: ['hp'],
				summary: 'Baca perintah 2 exhaust saat ini',
				description: 'Dipakai tombol web untuk sinkron tampilan; alat menerima perintah via piggyback ingest.',
				parameters: [{ name: 'device', in: 'path', required: true, schema: { type: 'string', example: 'dome-01' } }],
				responses: {
					'200': { description: 'Perintah aktif', content: { 'application/json': { example: { ok: true, command: { exhaust1Override: 'auto', exhaust2Override: 'auto', updatedAt: 1791642000000 } } } } },
				},
			},
			post: {
				tags: ['hp'],
				summary: 'Perintah 2 exhaust (tombol web)',
				description: 'Terbuka + CORS *: browser boleh POST langsung. Sampai ke alat via piggyback ≤60 detik. auto = ikut logika firmware lokal; on = paksa nyala; off = paksa mati. POST mengganti seluruh command: kirim KEDUA field.',
				parameters: [{ name: 'device', in: 'path', required: true, schema: { type: 'string', example: 'dome-01' } }],
				requestBody: { required: true, content: { 'application/json': { example: { exhaust1Override: 'on', exhaust2Override: 'auto' } } } },
				responses: {
					'200': { description: 'Perintah tersimpan', content: { 'application/json': { example: { ok: true, command: { exhaust1Override: 'on', exhaust2Override: 'auto', updatedAt: 1791642000000 } } } } },
					'400': { description: 'Format rusak', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
				},
			},
		},
		'/api/sesi': {
			post: {
				tags: ['hp'],
				summary: 'Mulai sesi pengeringan baru (manual)',
				description: 'Tombol "Mulai Pengeringan Baru" di UI. Sesi lama yang masih aktif ditandai diganti (tidak dihapus). Model di-reset: kadarSekarang = kadarAwal, confidence mulai dari base 1.0 lalu luruh linier 7 hari.',
				requestBody: {
					required: false,
					content: { 'application/json': { example: { kadarAwal: 65 }, schema: { type: 'object', properties: { kadarAwal: { type: 'number', description: 'Kadar air awal batch (%); default 65 bila tidak dikirim' } } } } },
				},
				responses: {
					'200': { description: 'Sesi baru aktif', content: { 'application/json': { example: { ok: true, sesi: { id: 3, deviceId: 'dome-01', kadarAwal: 65, sesiMulaiTs: 1792007551483, status: 'aktif', selesaiTs: null, initiatedBy: 'manual', targetPct: 16 } } } } },
					'400': { description: 'kadarAwal bukan angka', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
				},
			},
		},
		'/api/sesi/anchor': {
			post: {
				tags: ['hp'],
				summary: 'Anchor kadar air terukur (manual)',
				description: 'Petani punya alat ukur / tes gigit: tebakan model di-reset ke angka nyata. confidence kembali 100% (base 1.0). Opsional di UI v1, wajib ada di API.',
				requestBody: {
					required: true,
					content: { 'application/json': { example: { kadarTerukur: 18.5 } } },
				},
				responses: {
					'200': { description: 'Anchor dipakai', content: { 'application/json': { example: { ok: true, model: { kadarSekarang: 18.5, confidence: 1, estimasiSelesaiTs: 1792183951483 } } } } },
					'400': { description: 'kadarTerukur bukan angka / di luar 0..100', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
					'404': { description: 'Tidak ada sesi aktif', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
				},
			},
		},
		'/api/log/{device}': {
			get: {
				tags: ['hp'],
				summary: 'Log aktivitas harian (max 200 event)',
				description: 'Worker mencatat: mulai sesi (manual/auto), anchor, gap, exhaust menyala/mati, hujan mulai/berhenti, alert suhu/RH (dedupe transisi + cooldown 5 menit), perubahan perintah mode, sesi diganti/selesai.',
				parameters: [
					{ name: 'device', in: 'path', required: true, schema: { type: 'string', example: 'dome-01' } },
					{ name: 'date', in: 'query', required: false, schema: { type: 'string', example: '2026-11-01' }, description: 'YYYY-MM-DD WIB; default hari ini' },
				],
				responses: {
					'200': { description: 'Daftar event (terbaru dulu)', content: { 'application/json': { example: { ok: true, device: 'dome-01', date: '2026-11-01', count: 2, events: [{ ts: 1792007551483, tipe: 'sesi_mulai', teks: 'Sesi baru dimulai (kadar awal 65%)' }, { ts: 1792007491483, tipe: 'exhaust1', teks: 'Exhaust 1 menyala' }] } } } },
					'400': { description: 'Format date salah', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
				},
			},
		},
		'/api/export/{device}': {
			get: {
				tags: ['hp'],
				summary: 'Unduh arsip CSV harian',
				description: 'File CSV (buka di Excel/HP), maksimal 1440 baris. Kolom v7: ts,suhuDalam,humDalam,hujan,exhaust1On,exhaust2On,kadar_model (kadar_model kosong bila ingest di luar sesi).',
				parameters: [
					{ name: 'device', in: 'path', required: true, schema: { type: 'string', example: 'dome-01' } },
					{ name: 'date', in: 'query', required: false, schema: { type: 'string', example: '2026-10-10' }, description: 'YYYY-MM-DD WIB; default hari ini' },
				],
				responses: { '200': { description: 'File CSV', content: { 'text/csv': { example: 'ts,suhuDalam,humDalam,hujan,exhaust1On,exhaust2On,kadar_model\n1791642751483,39.5,66,0,1,0,22.4' } } } },
			},
		},
		'/api/spec': {
			get: {
				tags: ['dokumen'],
				summary: 'Kontrak mesin-baca (ringkas)',
				description: 'Versi ringkas untuk di-fetch program (frontend). Manusia baca /docs atau docs/API.md.',
				responses: { '200': { description: 'Spesifikasi ringkas', content: { 'application/json': { example: { ok: true, spec: { version: 7 } } } } } },
			},
		},
		'/api/openapi.json': {
			get: {
				tags: ['dokumen'],
				summary: 'Dokumen OpenAPI ini (JSON)',
				description: 'Sumber yang dirender Swagger UI di /docs.',
				responses: { '200': { description: 'OpenAPI 3.0 JSON' } },
			},
		},
		'/dashboard': {
			get: {
				tags: ['hp'],
				summary: 'Dashboard darurat (HTML)',
				description: 'Halaman sederhana (angka + tabel + tombol CSV) bila aplikasi web utama mati.',
				responses: { '200': { description: 'Halaman HTML' } },
			},
		},
	},
	components: {
		schemas: {
			Reading: {
				type: 'object',
				description: 'Satu bacaan alat.',
				properties: {
					deviceId: { type: 'string', description: 'ID alat (1–32 char), saat ini dome-01' },
					ts: { type: 'integer', description: 'Waktu catat server (ms). Acuan status online/offline.' },
					suhuDalam: { type: 'number', description: 'Suhu dalam dome °C (satu DHT). Nilai ekstrem tetap disimpan (bahan alert); penggerak exhaust 1.' },
					humDalam: { type: 'number', description: 'Kelembapan dalam dome % (DHT). Nilai ekstrem tetap disimpan; penggerak exhaust 2.' },
					hujan: { type: 'boolean', description: 'Status hujan dari sensor raindrop. true = hujan/gerimis.' },
					exhaust1On: { type: 'boolean', description: 'Status exhaust 1 (relay 1) saat data dicatat.' },
					exhaust2On: { type: 'boolean', description: 'Status exhaust 2 (relay 2) saat data dicatat.' },
				},
			},
			Model: {
				type: 'object',
				description: 'Hasil model kadar air worker per sesi (bukan sensor moisture).',
				properties: {
					kadarSekarang: { type: 'number', description: 'Tebakan kadar air batch sekarang (%).' },
					confidence: { type: 'number', description: '0..1: base × (1 − (sekarang − anchorTs)/7 hari). Base 1.0 sesi manual/anchor, 0.5 sesi auto-buat.' },
					estimasiSelesaiTs: { type: 'integer', nullable: true, description: 'Proyeksi kadar tembus 16% (ms) memakai rata-rata kondisi 24 jam terakhir; null bila RH terlalu tinggi / tak bisa proyeksi.' },
				},
			},
			Sesi: {
				type: 'object',
				description: 'Satu sesi pengeringan.',
				properties: {
					id: { type: 'integer', description: 'ID sesi (riwayat dipertahankan).' },
					deviceId: { type: 'string' },
					kadarAwal: { type: 'number', description: 'Kadar air awal sesi (tebakan 65 bila auto-buat).' },
					sesiMulaiTs: { type: 'integer' },
					status: { type: 'string', enum: ['aktif', 'selesai', 'diganti'], description: 'selesai = kadar <= 16% bertahan 48 jam; diganti = mulai sesi baru.' },
					selesaiTs: { type: 'integer', nullable: true },
					initiatedBy: { type: 'string', enum: ['manual', 'auto'] },
					targetPct: { type: 'number', description: 'Ambang siap angkut (16).' },
				},
			},
			Command: {
				type: 'object',
				description: 'Perintah 2 exhaust dari HP.',
				properties: {
					exhaust1Override: { type: 'string', enum: ['auto', 'on', 'off'], description: 'auto = ikut logika firmware lokal; on = paksa nyala; off = paksa mati.' },
					exhaust2Override: { type: 'string', enum: ['auto', 'on', 'off'], description: 'auto = ikut logika firmware lokal; on = paksa nyala; off = paksa mati.' },
					updatedAt: { type: 'integer', description: 'Waktu perintah diubah (ms).' },
				},
			},
			Error: {
				type: 'object',
				properties: { ok: { type: 'boolean', example: false }, error: { type: 'string', example: 'format rusak' } },
			},
		},
	},
} as const;

export function docsHtml(): string {
	return `<!doctype html><html lang="id"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>NGOPI API Docs</title>
<link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"/>
<style>body{margin:0}</style>
</head><body>
<div id="swagger-ui"></div>
<script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
<script>
SwaggerUIBundle({ url: '/api/openapi.json', dom_id: '#swagger-ui', presets: [SwaggerUIBundle.presets.apis] });
</script></body></html>`;
}
