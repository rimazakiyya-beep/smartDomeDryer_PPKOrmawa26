# web/

Dashboard monitoring publik.

## Stack
- Svelte (SvelteKit atau Vite) + Tailwind CSS + Chart.js
- Deploy: Cloudflare Pages (root dir `project/web`)

## Rencana fitur
- Gauge/kartu: suhu, kelembapan, kadar air (target ≤16%), exhaust ON/OFF, sisa hari
- Chart live suhu & kadar air
- Tombol AUTO/ON/OFF → POST /api/command
- Log/tabel + export CSV (format Lampiran 14)

## Dokumen

- `SPEC.md` — spek dikunci (hasil grill T4)
- `TASKS.md` — checklist build + verifikasi

## Tunda

- Figma spec → implementasi (link butuh akses; token warna sudah di SPEC.md)
