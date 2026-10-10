// Dokumen OpenAPI 3.0 untuk Swagger UI (/docs) + konsumen mesin (/api/openapi.json).
// WAJIB sinkron dengan contract.ts (API_SPEC v4). Deskripsi bahasa Indonesia.

export const OPENAPI_DOC = {
	openapi: '3.0.3',
	info: {
		title: 'NGOPI Smart Dome Dryer API',
		version: '5',
		description:
			'API alat pengering dome kopi: ESP32 mengirim suhu dalam + status hujan tiap 60 detik, HP membaca kondisi + memerintah exhaust. GET publik tanpa kunci; POST ingest/command butuh Bearer INGEST_KEY (server-side saja). Data ekstrem tidak ditolak (bahan notify/alert); respons ingest membawa alerts[].',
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
				description: 'ESP32 POST tiap 60 detik. Respons 200 sekaligus membawa perintah terbaru (piggyback) + alerts[] (suhu_tinggi_turunkan | hum_tinggi | hujan) supaya hemat request.',
				security: [{ bearerAuth: [] }],
				requestBody: {
					required: true,
					content: {
						'application/json': {
							example: { deviceId: 'dome-01', suhuDalam: 38.2, humDalam: 64.0, hujan: false, exhaustOn: true },
						},
					},
				},
				responses: {
					'200': { description: 'Tersimpan + perintah terbaru + alerts', content: { 'application/json': { example: { ok: true, ts: 1791642751483, command: { exhaustOverride: 'auto', autoMode: true, tempMax: 30, humMax: 70, updatedAt: 1791642000000 }, alerts: ['suhu_tinggi_turunkan'] } } } },
					'400': { description: 'Format rusak (bukan angka/boolean); nilai ekstrem tetap diterima', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
					'401': { description: 'Kunci salah / tidak dikirim', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
				},
			},
		},
		'/api/latest/{device}': {
			get: {
				tags: ['hp'],
				summary: 'Kondisi terakhir alat (kartu status)',
				description: 'Dipoll dashboard tiap 10 detik. Bila sekarang − ts > 2 menit, tampilkan banner OFFLINE + data terakhir.',
				parameters: [{ name: 'device', in: 'path', required: true, schema: { type: 'string', example: 'dome-01' }, description: 'ID alat (saat ini selalu dome-01)' }],
				responses: {
					'200': { description: 'Bacaan terakhir', content: { 'application/json': { example: { ok: true, reading: { deviceId: 'dome-01', ts: 1791642751483, suhuDalam: 39.5, humDalam: 66.0, hujan: false, exhaustOn: true } } } } },
					'404': { description: 'Alat belum pernah kirim data', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
				},
			},
		},
		'/api/history/{device}': {
			get: {
				tags: ['hp'],
				summary: 'Grafik harian (max 100 titik)',
				description: 'Tanggal zona WIB (UTC+7). Maksimal 100 titik supaya chart HP tetap ringan.',
				parameters: [
					{ name: 'device', in: 'path', required: true, schema: { type: 'string', example: 'dome-01' } },
					{ name: 'date', in: 'query', required: false, schema: { type: 'string', example: '2026-10-10' }, description: 'YYYY-MM-DD WIB; default hari ini' },
				],
				responses: {
					'200': { description: 'Daftar bacaan hari itu', content: { 'application/json': { example: { ok: true, device: 'dome-01', date: '2026-10-10', count: 42, readings: [] } } } },
					'400': { description: 'Format date salah', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
				},
			},
		},
		'/api/command/{device}': {
			get: {
				tags: ['hp'],
				summary: 'Baca perintah kipas saat ini',
				description: 'Dipakai tombol web untuk sinkron tampilan + dijemput alat tiap 15 detik.',
				parameters: [{ name: 'device', in: 'path', required: true, schema: { type: 'string', example: 'dome-01' } }],
				responses: {
					'200': { description: 'Perintah aktif', content: { 'application/json': { example: { ok: true, command: { exhaustOverride: 'auto', autoMode: true, tempMax: 30, humMax: 70, updatedAt: 1791642000000 } } } } },
				},
			},
			post: {
				tags: ['hp'],
				summary: 'Perintah kipas (tombol web)',
				description: 'HANYA lewat server route Pages (+server.ts), kunci di env. Efek ke alat ≤60 detik. auto = ikut sensor, on = paksa nyala, off = paksa mati.',
				security: [{ bearerAuth: [] }],
				parameters: [{ name: 'device', in: 'path', required: true, schema: { type: 'string', example: 'dome-01' } }],
				requestBody: { required: true, content: { 'application/json': { example: { exhaustOverride: 'on' } } } },
				responses: {
					'200': { description: 'Perintah tersimpan', content: { 'application/json': { example: { ok: true, command: { exhaustOverride: 'on' } } } } },
					'401': { description: 'Kunci salah / tidak dikirim', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
				},
			},
		},
		'/api/export/{device}': {
			get: {
				tags: ['hp'],
				summary: 'Unduh arsip CSV harian',
				description: 'File CSV (buka di Excel/HP), maksimal 1440 baris. Kolom: ts,suhuDalam,humDalam,hujan,exhaustOn (hujan/exhaust 1/0).',
				parameters: [
					{ name: 'device', in: 'path', required: true, schema: { type: 'string', example: 'dome-01' } },
					{ name: 'date', in: 'query', required: false, schema: { type: 'string', example: '2026-10-10' }, description: 'YYYY-MM-DD WIB; default hari ini' },
				],
				responses: { '200': { description: 'File CSV', content: { 'text/csv': { example: 'ts,suhuDalam,humDalam,hujan,exhaustOn\n1791642751483,39.5,66,0,1' } } } },
			},
		},
		'/api/spec': {
			get: {
				tags: ['dokumen'],
				summary: 'Kontrak mesin-baca (ringkas)',
				description: 'Versi ringkas untuk di-fetch program (frontend). Manusia baca /docs atau docs/API.md.',
				responses: { '200': { description: 'Spesifikasi ringkas', content: { 'application/json': { example: { ok: true, spec: { version: 4 } } } } } },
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
		securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', description: 'INGEST_KEY, dikirim server-side saja' } },
		schemas: {
			Reading: {
				type: 'object',
				description: 'Satu bacaan alat.',
				properties: {
					deviceId: { type: 'string', description: 'ID alat (1–32 char), saat ini dome-01' },
					ts: { type: 'integer', description: 'Waktu catat server (ms). Acuan status online/offline.' },
					suhuDalam: { type: 'number', description: 'Suhu dalam dome °C (DHT22). Nilai ekstrem tetap disimpan (bahan alert); penggerak exhaust 1.' },
					humDalam: { type: 'number', description: 'Kelembapan dalam dome % (DHT22). Nilai ekstrem tetap disimpan; penggerak exhaust 2.' },
					hujan: { type: 'boolean', description: 'Status hujan dari sensor raindrop. true = hujan/gerimis.' },
					exhaustOn: { type: 'boolean', description: 'Status kipas saat data dicatat. true = menyala.' },
				},
			},
			Command: {
				type: 'object',
				description: 'Perintah kipas dari HP.',
				properties: {
					exhaustOverride: { type: 'string', enum: ['auto', 'on', 'off'], description: 'auto = ikut sensor; on = paksa nyala; off = paksa mati.' },
					autoMode: { type: 'boolean', description: 'Mode otomatis aktif (info tampilan).' },
					tempMax: { type: 'number', description: 'Ambang suhu alert + exhaust 1 (°C). Default 30.' },
					humMax: { type: 'number', description: 'Ambang hum alert + exhaust 2 (%). Default 70.' },
					updatedAt: { type: 'integer', description: 'Waktu perintah diubah (ms).' },
				},
			},
			Error: {
				type: 'object',
				properties: { ok: { type: 'boolean', example: false }, error: { type: 'string', example: 'unauthorized' } },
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
