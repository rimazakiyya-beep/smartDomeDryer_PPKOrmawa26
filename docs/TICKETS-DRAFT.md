# Task per Area — NGOPI (publish ke GitHub saat build mode)

Tiga grup: **worker**, **firmware**, **web**. Tanda [GRILL] = sudah dikunci,
tanda [BELUM] = perlu grill dulu sebelum eksekusi.

---

## A. WORKER (Cloudflare Workers + D1 + Cron)

Urutan dalam grup: A1 → A2 → A3.

### A1. Kontrak + prefactor [GRILL]
- Hapus `smart-dome/cron-worker`; base = `iot-prototype/cloudflare`
- Modul kontrak: tipe Reading/Command + validasi rentang base + contoh JSON
- Blocker: none (frontier)

### A2. API + D1 live [GRILL]
- 4 modul baru (routing, query D1, validasi, kontrak) + `0001_init.sql` + `wrangler.jsonc`
  (DB `ngopi-smartdome`, vars, cron `0 16 * * *`) + toolchain wrangler ^4
- Route: POST ingest (Bearer, piggyback command), GET latest (+prediksi on-the-fly),
  GET history (100 titik, date WIB), GET/POST command, dashboard HTML (teks D1)
- Verify: `tsc` lolos → D1 `--local` hijau → deploy → URL tercatat
- Blocker: A1

### A3. Cron + CSV [GRILL]
- `scheduled()`: agregat hari WIB → `daily_agg`, lewati device tanpa data, DELETE >90 hari
- `GET /api/export/:device?date=` → `text/csv` dari readings (max 1440 baris, kolom base lama)
- Verify: `--test-scheduled`
- Blocker: A2

---

## B. FIRMWARE (ESP32) [BELUM DIGRILL]

### B1. Sketch unifikasi + uplink + otonomi lokal
- 1 sketch (`#define` pin/URL/key): POST ingest berkala + terapkan command piggyback/poll
- Loop lokal: baca sensor, AUTO atas ambang, relay exhaust
- AP+STA: SoftAP + web lokal selalu hidup
- Kalibrasi ADC→% kadar di lapangan
- Verify: POST 200 berkala; cabut internet → AUTO lokal + web AP tetap jalan
- Blocker: A2 (butuh URL worker + kontrak A1)

---

## C. WEB (Svelte + Pages) + DOCS

### C1. Dashboard + kontrol + CSV [BELUM DIGRILL]
- Kartu status live (poll endpoint publik), chart + garis target (40 °C, 16%)
- Tombol AUTO/ON/OFF → perintah sampai ke alat dalam batas interval poll
- Tombol unduh CSV via endpoint A3
- Deploy Cloudflare Pages; angka layar = `/api/latest`
- Blocker: A2 + A3 + B1

### C2. Paket docs (tanpa grill, administratif)
- L1–L11 + SPEC + RENCANA-BUILD + GRILL log + kedua `.drawio` final → `project/docs`
- URL deploy worker + web tercatat di README
- Blocker: C1

---

## Peta blocker antar grup

```
A1 ──▶ A2 ──▶ A3 ──▶ C1 ──▶ C2
         └──────▶ B1 ──▲
```
