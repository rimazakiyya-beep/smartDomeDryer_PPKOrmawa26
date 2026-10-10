// NGOPI Smart Dome Dryer - Cloudflare Workers + D1 backend.
// Migrasi dari base R2 (iot-prototype/cloudflare). Struktur: routing di sini,
// query di db.ts, validasi di validate.ts, kontrak di contract.ts.

import { API_SPEC, Env } from './contract';
import { getHistory, getLatest, insertReading, listDevices, readCommand, writeCommand } from './db';
import { parseCommand, prediksiSisaHari, requireIngestKey, validReading, wibDate, wibDayRange } from './validate';

function json(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8' },
	});
}

const err = (message: string, status = 400): Response => json({ ok: false, error: message }, status);

export default {
	async fetch(req: Request, env: Env): Promise<Response> {
		try {
			const url = new URL(req.url);
			const path = url.pathname;

			// --- Dashboard HP sederhana (fallback bila Pages down) ---
			if (req.method === 'GET' && (path === '/' || path === '/dashboard')) {
				const dev = url.searchParams.get('device') ?? env.DEVICE_DEFAULT ?? 'dome-01';
				return new Response(dashboardHtml(dev), {
					headers: { 'content-type': 'text/html; charset=utf-8' },
				});
			}

			// --- Spesifikasi HTTP mesin-baca untuk frontend ---
		if (req.method === 'GET' && path === '/api/spec') return json({ ok: true, spec: API_SPEC });

		// --- ESP32 kirim sensor ---
			if (req.method === 'POST' && path === '/api/ingest') {
				if (!(await requireIngestKey(req, env.INGEST_KEY))) return err('unauthorized', 401);
				let body: Record<string, unknown>;
				try {
					body = (await req.json()) as Record<string, unknown>;
				} catch {
					return err('invalid json');
				}
				if (!validReading(body)) return err('invalid reading (cek rentang suhu/hum/kadar)');
				const ts = Date.now();
				const device = body.deviceId as string;
			await insertReading(env, {
				device,
				tsDevice: typeof body.ts_device === 'number' ? body.ts_device : null,
				tsServer: ts,
				suhuDalam: body.suhuDalam as number,
				humDalam: body.humDalam as number,
				suhuLuar: (body.suhuLuar as number) ?? 0,
				humLuar: (body.humLuar as number) ?? 0,
				kadar: typeof body.kadarAir === 'number' ? (body.kadarAir as number) : null,
				hujan: body.hujan === true,
				exhaustOn: body.exhaustOn as boolean,
			});
				// Piggyback command agar ESP32 hemat 1 request.
				const command = await readCommand(env, device);
				return json({ ok: true, ts, command });
			}

			// --- HP baca terakhir + prediksi on-the-fly ---
			if (req.method === 'GET' && path.startsWith('/api/latest/')) {
				const device = decodeURIComponent(path.slice('/api/latest/'.length)).trim() || env.DEVICE_DEFAULT;
				const reading = await getLatest(env, device);
				if (!reading) return err('belum ada data, pastikan ESP32 sudah POST /api/ingest', 404);
				const target = parseFloat(env.MOIST_TARGET ?? '16');
				return json({ ok: true, reading, prediksiSisaHari: prediksiSisaHari(reading.kadarAir, target), target });
			}

			// --- HP baca/ubah perintah exhaust ---
			if (path.startsWith('/api/command/')) {
				const device = decodeURIComponent(path.slice('/api/command/'.length)).trim() || env.DEVICE_DEFAULT;
				if (req.method === 'GET') return json({ ok: true, command: await readCommand(env, device) });
				if (req.method === 'POST') {
					if (!(await requireIngestKey(req, env.INGEST_KEY))) return err('unauthorized', 401);
					let c: Record<string, unknown>;
					try {
						c = (await req.json()) as Record<string, unknown>;
					} catch {
						return err('invalid json');
					}
					const cmd = parseCommand(c);
					await writeCommand(env, device, cmd);
					return json({ ok: true, command: cmd });
				}
			}

			// --- HP baca histori hari WIB (max 100 titik) ---
			if (req.method === 'GET' && path.startsWith('/api/history/')) {
				const device = decodeURIComponent(path.slice('/api/history/'.length)).trim() || env.DEVICE_DEFAULT;
				const date = url.searchParams.get('date') ?? wibDate(Date.now());
				const range = wibDayRange(date);
				if (!range) return err('format date harus YYYY-MM-DD');
				const readings = await getHistory(env, device, range.start, range.end, 100);
				return json({ ok: true, device, date, count: readings.length, readings });
			}

			// --- Export CSV mentah hari WIB (max 1440 baris), format base lama ---
			if (req.method === 'GET' && path.startsWith('/api/export/')) {
				const device = decodeURIComponent(path.slice('/api/export/'.length)).trim() || env.DEVICE_DEFAULT;
				const date = url.searchParams.get('date') ?? wibDate(Date.now());
				const range = wibDayRange(date);
				if (!range) return err('format date harus YYYY-MM-DD');
				const readings = await getHistory(env, device, range.start, range.end, 1440);
			const rows = ['ts,suhuDalam,humDalam,kadarAir,hujan,exhaustOn'];
			for (const r of readings) rows.push(`${r.ts},${r.suhuDalam},${r.humDalam},${r.kadarAir ?? ''},${r.hujan ? 1 : 0},${r.exhaustOn ? 1 : 0}`);
				return new Response(rows.join('\n'), {
					headers: {
						'content-type': 'text/csv; charset=utf-8',
						'content-disposition': `attachment; filename="${device}-${date}.csv"`,
					},
				});
			}

			return err('not found', 404);
		} catch (e) {
			console.error(JSON.stringify({ msg: 'fetch error', error: String(e) }));
			return err('internal error', 500);
		}
	},

	// --- Cron harian 23:00 WIB: agregat daily_agg + hapus mentah >90 hari ---
	async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
		const run = async () => {
			const devices = await listDevices(env, env.DEVICE_DEFAULT ?? 'dome-01');
			const today = wibDate(Date.now());
			const range = wibDayRange(today);
			if (!range) return;
			for (const device of devices) {
				try {
					const agg = await env.DB.prepare(
						`SELECT COUNT(*) AS n, AVG(suhu_dalam) AS t_in, AVG(hum_dalam) AS h_in,
						        AVG(suhu_luar) AS t_out, AVG(hum_luar) AS h_out,
						        MIN(kadar) AS k_min, MAX(kadar) AS k_max, AVG(exhaust_on) AS duty
						 FROM readings WHERE device = ? AND ts_server >= ? AND ts_server < ?`,
					)
						.bind(device, range.start, range.end)
						.first<{
							n: number;
							t_in: number | null;
							h_in: number | null;
							t_out: number | null;
							h_out: number | null;
							k_min: number | null;
							k_max: number | null;
							duty: number | null;
						}>();
					if (!agg || agg.n === 0) continue; // hari kosong dilewati
					const last = await env.DB.prepare(
						`SELECT kadar FROM readings WHERE device = ? AND ts_server >= ? AND ts_server < ?
						 ORDER BY ts_server DESC LIMIT 1`,
					)
						.bind(device, range.start, range.end)
						.first<{ kadar: number }>();
					await env.DB.prepare(
						`INSERT INTO daily_agg (device, date, n, avg_suhu_dalam, avg_hum_dalam, avg_suhu_luar,
						                       avg_hum_luar, kadar_min, kadar_max, kadar_last, exhaust_duty)
						 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
						 ON CONFLICT(device, date) DO UPDATE SET n=excluded.n, avg_suhu_dalam=excluded.avg_suhu_dalam,
						   avg_hum_dalam=excluded.avg_hum_dalam, avg_suhu_luar=excluded.avg_suhu_luar,
						   avg_hum_luar=excluded.avg_hum_luar, kadar_min=excluded.kadar_min,
						   kadar_max=excluded.kadar_max, kadar_last=excluded.kadar_last,
						   exhaust_duty=excluded.exhaust_duty`,
					)
						.bind(
							device, today, agg.n, agg.t_in, agg.h_in, agg.t_out, agg.h_out,
							agg.k_min, agg.k_max, last?.kadar ?? null, agg.duty,
						)
						.run();
					console.log(JSON.stringify({ msg: 'cron agg ok', device, date: today, n: agg.n }));
				} catch (e) {
					console.error(JSON.stringify({ msg: 'cron device error', device, error: String(e) }));
				}
			}
			const cutoff = Date.now() - 90 * 24 * 3600 * 1000;
			const del = await env.DB.prepare(`DELETE FROM readings WHERE ts_server < ?`).bind(cutoff).run();
			console.log(JSON.stringify({ msg: 'cron retention ok', deleted: del.meta.changes }));
		};
		ctx.waitUntil(run());
	},
};

function dashboardHtml(device: string): string {
	return `<!doctype html><html lang="id"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>NGOPI Smart Dome - ${device}</title>
<style>body{font-family:system-ui;margin:16px;max-width:640px} .card{border:1px solid #ccc;border-radius:12px;padding:12px;margin:8px 0} .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px} .v{font-size:1.4em;font-weight:bold} small{color:#666} table{border-collapse:collapse;width:100%;font-size:.85em} td,th{border:1px solid #ddd;padding:4px;text-align:right} th{background:#f5f5f5}</style>
</head><body>
<h2>NGOPI Smart Dome Dryer (${device})</h2>
<p><small id="upd">memuat...</small> <span id="st"></span></p>
<div class="card"><div class="grid">
<div>Suhu dalam<div class="v"><span id="t">-</span> C</div></div>
<div>Kelembapan<div class="v"><span id="h">-</span> %</div></div>
<div>Kadar air (target &le;16%)<div class="v"><span id="k">-</span> %</div></div>
<div>Hujan<div class="v" id="rn">-</div></div>
<div>Exhaust<div class="v" id="e">-</div></div>
<div>Suhu luar<div class="v"><span id="tl">-</span> C</div></div>
<div>Sisa hari<div class="v"><span id="p">-</span> hari</div></div>
</div></div>
<div class="card"><b>Hari ini (max 100 titik)</b> <small id="cnt"></small><div style="overflow:auto"><table><thead><tr><th>Jam (WIB)</th><th>Suhu</th><th>Hum</th><th>Kadar</th><th>Hjn</th><th>Exh</th></tr></thead><tbody id="rows"></tbody></table></div>
<div><a id="csv" href="#">Unduh CSV hari ini (Lampiran 14)</a></div></div>
<script>
const DEV="${device}";
const fmtT=(ts)=>new Date(ts).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'});
async function load(){
  try{
    const r=await fetch('/api/latest/'+DEV); const j=await r.json();
    if(j.ok){ const d=j.reading;
      t.textContent=d.suhuDalam; h.textContent=d.humDalam; k.textContent=(d.kadarAir ?? '-');
      rn.textContent=d.hujan?'YA':'tidak';
      tl.textContent=d.suhuLuar; e.textContent=d.exhaustOn?'ON':'OFF'; p.textContent=(j.prediksiSisaHari ?? '-');
      upd.textContent='Pembaruan: '+new Date(d.ts).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'});
      st.textContent=(Date.now()-d.ts>120000)?'OFFLINE':'ONLINE';
    } else { upd.textContent=j.error||'belum ada data'; }
    const h2=await (await fetch('/api/history/'+DEV)).json();
    if(h2.ok){ cnt.textContent=h2.count+' titik';
      rows.innerHTML=h2.readings.slice(-20).reverse().map(x=>'<tr><td>'+fmtT(x.ts)+'</td><td>'+x.suhuDalam+'</td><td>'+x.humDalam+'</td><td>'+(x.kadarAir ?? '-')+'</td><td>'+(x.hujan?'1':'0')+'</td><td>'+(x.exhaustOn?'1':'0')+'</td></tr>').join('');
      const today=new Date(Date.now()+7*3600e3).toISOString().slice(0,10);
      csv.href='/api/export/'+DEV+'?date='+today;
    }
  }catch(err){ upd.textContent='offline: '+err; }
}
load(); setInterval(load,10000);
</script></body></html>`;
}
