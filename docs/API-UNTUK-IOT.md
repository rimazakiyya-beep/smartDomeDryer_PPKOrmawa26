# Panduan Konsumsi API Backend untuk IoT (alat dome-01)

> Dokumen ini untuk tim pengembangan IoT/alat. Ditempatkan di `project/docs/`
> secara sengaja: satu-satunya acuan konsumsi API oleh alat — folder firmware
> tidak disentuh dokumen ini.

Alat HANYA memakai 2 endpoint: `POST /api/ingest` dan `GET /api/command/:device`.
Keduanya tidak berubah dari spec v6 ke v7. Endpoint v7 (model, sesi, log,
export) adalah urusan dashboard/HP — bukan urusan alat.

- Base: `https://ngopi-smartdome.oxelmour.workers.dev`
- Device id: `dome-01` (bisa di-hardcode)
- Tanpa auth, HTTPS (443), semua respons JSON kecuali /api/export (CSV).
- Timeout HTTP yang disarankan: 8 detik per panggilan; respons selalu punya `ok`.
- CORS dan API key tidak relevan untuk alat.

## 1. POST /api/ingest — kirim data + terima perintah (piggyback)

Header: `Content-Type: application/json`. Request tiap 60 detik:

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

Aturan field:

| Field | Sumber | Catatan |
|---|---|---|
| `suhuDalam` | DHT22 | °C |
| `humDalam` | DHT22 | %RH |
| `hujan` | sensor raindrop | boolean, `nilaiADC < threshold` → true. WAJIB dari sensor, bukan dari RH |
| `exhaust1On` / `exhaust2On` | status relay saat ini | LAPORAN, bukan perintah. Alat tidak pernah kirim override |
| `ts_device` | opsional | epoch ms; worker memakai timestamp SERVER sebagai kebenaran |

Respons 200 — ini bagian paling penting untuk alat:

```json
{
  "ok": true,
  "ts": 1793323794781,
  "command": { "exhaust1Override": "off", "exhaust2Override": "off" },
  "alerts": ["suhu_tinggi_turunkan"]
}
```

- `ts` = epoch ms server (UTC) → basis sinkronisasi jam alat (WIB = +7 jam).
- `command` = perintah terbaru → langsung diterapkan (piggyback; tidak perlu
  menunggu GET command).
- `alerts` = daftar alert untuk LCD/buzzer: `suhu_tinggi_turunkan`
  (suhu ≥ 30), `hum_tinggi` (RH ≥ 70), `hujan`.
- Validasi: hanya FORMAT rusak yang ditolak (400). Nilai ekstrem (suhu 70, RH 0)
  tetap diterima → muncul sebagai alert, bukan reject.

## 2. GET /api/command/:device — cek on/off fan

Target: poll tiap 5 detik, sehingga klik OFF/ON di dashboard terlihat relay alat
≤ 5 detik. 15 detik (standar lama) masih bekerja tapi kelamaan — keputusan tim 1 Nov 2026.

> STATUS IMPLEMENTASI: konstanta `CMD_POLL_EVERY` di firmware utama masih `15000`.
> Tim IoT tinggal mengubahnya menjadi `5000` (satu baris, tidak ada API yang berubah).

```json
{ "ok": true, "command": { "exhaust1Override": "on", "exhaust2Override": "off", "updatedAt": 1793469002961 } }
```

GET ini murah (hanya baca, tidak menulis DB) dan boleh dipanggil tiap 3–5 detik
tanpa beban. Field kosong/tidak ada → pertahankan nilai override lama.
Kode status: `200` normal; `404/500` sementara → biarkan; siklus berikutnya
mencoba lagi. Headers umum `Content-Type: application/json` dibawa worker.

## 3. Semantik Override

| Nilai | Relay exhaust |
|---|---|
| `auto` | Logika lokal alat yang menentukan (aturan hujan/suhu versi firmware; sensor menang) |
| `on` | Relay WAJIB MENYALA — menimpa hujan/suhu lokal |
| `off` | Relay WAJIB MATI — menimpa hujan/suhu lokal |

Alat = konsumen perintah, bukan pengirim. Yang boleh mengubah override adalah
dashboard/HP lewat `POST /api/command/dome-01` (yang selalu mengirim dua field).

## 4. Saat WiFi terputus

- Reconnect tiap ~30 s. Tidak ada antrean offline; HTTP gagal → log Serial,
  coba lagi di giliran berikutnya.
- Alat diam berjam-jam TIDAK merusak: worker menghitung kadar_model dengan
  Δt di-cap maksimal 1 jam per langkah — tidak ada "pengeringan fiktif" yang
  dihitung dari gap panjang. Event `gap` di log aktivitas dashboard itu normal.
- Perintah `off` yang baru TIDAK hilang selama alat offline: tersimpan di
  backend (boleh berumur hari) dan langsung diterapkan saat alat online lagi.

## 5. Debug cepat (endpoint baca, aman dipukul kapan pun)

```bash
# + model terakhir (untuk memastikan ingest alat masuk)
curl https://ngopi-smartdome.oxelmour.workers.dev/api/latest/dome-01

# perintah yang akan dibaca alat
curl https://ngopi-smartdome.oxelmour.workers.dev/api/command/dome-01

# events hari ini: sesi, gap, transisi exhaust, hujan, perintah
curl "https://ngopi-smartdome.oxelmour.workers.dev/api/log/dome-01?date=2026-11-01"
```

Tanggal untuk history/log/export memakai WIB (UTC+7): `2026-11-01`.

## 6. Ringkasan siklus alat

1. Join WiFi (retry ~30 s).
2. Loop: `POST /api/ingest` tiap 60 s → baca `command` + `alerts`.
3. Sela-sela: `GET /api/command` tiap 5 s → perintah sampai lebih cepat.
4. Terapkan override: `on`/`off` menang, `auto` = aturan lokal.
5. Tanpa state yang harus dipelihara — idempoten, aman reboot kapan pun.
