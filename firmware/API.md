# Panduan API Backend untuk Firmware (IoT)

Acuan perilaku alat saat bicara ke Cloudflare Worker (spec v7). Alat HANYA
memakai 2 endpoint: `POST /api/ingest` dan `GET /api/command/:device`.
Keduanya **tidak berubah dari v6 ke v7** — yang v7 (model, sesi, log) hanya
konsumsi dashboard/HP, bukan urusan alat.

- Base: `https://ngopi-smartdome.oxelmour.workers.dev`
- Device id: `dome-01` (hardcode di firmware)
- Tanpa auth, HTTPS (443). HTTP timeout per panggilan: 8 s (sesuai `sketch.ino`).

## 1. POST /api/ingest — satu-satunya channel data

Header cukup `Content-Type: application/json`.

Request (dikirim tiap `POST_EVERY` = 60 detik):

```json
{
  "deviceId": "dome-01",
  "suhuDalam": 36.9,
  "humDalam": 66,
  "hujan": false,
  "exhaust1On": true,
  "exhaust2On": false
}
```

- `suhuDalam` °C, `humDalam` %RH (DHT22).
- `hujan` boolean WAJIB dari sensor raindrop (ADC `nilaiAir < batasHujan` →
  true), bukan tebakan dari RH.
- `exhaust1On` / `exhaust2On` = status relay SAAT INI (apa yang alat lakukan),
  bukan perintah. Alat tidak pernah mengirim override.
- `ts_device` opsional (epoch ms). Worker menyimpan timestamp SERVER sebagai
  sumber kebenaran; nilai ts_device tidak dipercaya.

Respons 200:

```json
{
  "ok": true,
  "ts": 1793323794781,
  "command": { "exhaust1Override": "auto", "exhaust2Override": "auto" },
  "alerts": ["suhu_tinggi_turunkan", "hum_tinggi", "hujan"]
}
```

- `ts` = epoch ms server (UTC). Dipakai untuk sinkronisasi tampilan WIB.
- `command` = piggyback perintah terbaru; fungsi `terapkanCommand()` cukup
  dipanggil pada respons mana pun yang datang (respons ingest atau polling).
- `alerts` = daftar alert saat itu untuk LCD/buzzer alat:
  `suhu_tinggi_turunkan` (suhu ≥ 30), `hum_tinggi` (RH ≥ 70), `hujan`.
- Validasi: hanya FORMAT rusak yang ditolak (400). Nilai ekstrem (mis. suhu 70)
  tetap diterima — jadi alert di respons, bukan error.

## 2. GET /api/command/:device — polling perintah cadangan

Dipanggil tiap `CMD_POLL_EVERY` = 15 s di sela-sela ingest. Bentuk 200:

```json
{
  "ok": true,
  "command": {
    "exhaust1Override": "on",
    "exhaust2Override": "off",
    "updatedAt": 1793469002961
  }
}
```

Field-nya identik dengan `command` pada respons ingest. Nilai yang kosong/tak
ada → nilai `override1/override2` lama dipertahankan.

## 3. Makna Override (aturan agar alat tidak melawan pengguna)

| Nilai | Relay exhaust |
|---|---|
| `auto` | Aturan lokal firmware (aturan hujan/suhu ada di `sketch.ino`) |
| `on` | Relay WAJIB MENYALA — menimpa logika hujan/suhu lokal |
| `off` | Relay WAJIB MATI |

Alat hanya konsumen perintah; pengiriman override dilakukan dari dashboard/HP
(`POST /api/command/dome-01`, yang menulis kedua field sekaligus — replace penuh).

## 4. Saat koneksi hilang

- WiFi putus → reconnect tiap `WIFI_RETRY_EVERY` = 30 s.
- Tidak ada antrean offline untuk ingest; kalau HTTP gagal, beserta log
  `[ingest] HTTP <code>` di Serial, siklus berikutnya mencoba lagi. Ini sudah
  cukup: worker menghitung `kadar_model` dengan Δt di-CAP 1 jam per langkah —
  alat yang diam berjam-jam TIDAK akan "menganggap 36 jam pengeringan fiktif"
  saat online lagi. Event `gap` di log aktivitas dashboard itu normal, bukan
  error alat.

## 5. Debug cepat (dari laptop, bukan alat)

```powershell
# reading + model terakhir
curl https://ngopi-smartdome.oxelmour.workers.dev/api/latest/dome-01

# events hari ini (sesi mulai, gap, transisi exhaust, hujan, perintah)
curl "https://ngopi-smartdome.oxelmour.workers.dev/api/log/dome-01?date=2026-11-01"

# perintah yang akan diterima alat
curl https://ngopi-smartdome.oxelmour.workers.dev/api/command/dome-01
```

Tanggal untuk history/log/export memakai zona WIB (UTC+7).

## 6. Ringkasan siklus per boot

1. Boot → WiFi join (retry 30 s sampai nyambung).
2. Loop: tiap 60 s `POST /api/ingest` → baca `command` + `alerts`.
3. Tiap 15 s di sela-sela: `GET /api/command` (perintah terbaru lebih cepat).
4. Terapkan override → relay. `auto` = aturan lokal; `on`/`off` menang.
5. Kembali ke langkah 2 — tanpa state yang harus dipelihara di alat.
