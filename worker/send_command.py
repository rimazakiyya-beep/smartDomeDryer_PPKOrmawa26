"""Kirim perintah exhaust ke Worker tanpa menampilkan key di layar/chat."""
import json
import os
import sys
import urllib.request
from pathlib import Path

BASE = "https://ngopi-smartdome.oxelmour.workers.dev"
DEVICE = "dome-01"
KEY_FILES = [
    Path(__file__).with_name(".ingest-key.local.txt"),
    Path(r"C:\Temp\Temp\opencode\ingest-key.txt"),
]

mode = (sys.argv[1] if len(sys.argv) > 1 else "off").lower()
if mode not in ("auto", "on", "off"):
    print("pakai: python send_command.py [auto|on|off]")
    sys.exit(1)


def load_key_from(path: Path) -> str:
    """Ambil baris key pertama: lewati kosong, komentar #, dan placeholder."""
    try:
        for line in path.read_text(encoding="utf-8").splitlines():
            s = line.strip()
            if not s or s.startswith("#") or s.upper().startswith("GANTI"):
                continue
            return s
    except FileNotFoundError:
        pass
    return ""


key = os.environ.get("INGEST_KEY", "").strip()
key_src = "env INGEST_KEY"
if not key:
    for p in KEY_FILES:
        key = load_key_from(p)
        if key:
            key_src = str(p)
            break
if not key:
    import getpass

    key = getpass.getpass("paste INGEST_KEY (tidak tampil, tidak disimpan): ").strip()
    key_src = "ketikan manual"
if not key:
    print("key kosong, batal")
    sys.exit(1)
if len(key) < 16:
    print(f"key dari {key_src} mencurigakan (panjang {len(key)}), batal — cek isi file")
    sys.exit(1)
print(f"key dari: {key_src} (panjang {len(key)})")

req = urllib.request.Request(
    f"{BASE}/api/command/{DEVICE}",
    data=json.dumps({"exhaustOverride": mode}).encode(),
    headers={
        "Content-Type": "application/json",
        "Authorization": f"Bearer {key}",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) NGOPI-test",
    },
    method="POST",
)
try:
    with urllib.request.urlopen(req, timeout=15) as r:
        print(r.status, r.read().decode()[:300])
except Exception as e:  # HTTPError membawa body 401/400
    body = ""
    if hasattr(e, "read"):
        try:
            body = e.read().decode()[:300]
        except Exception:
            pass
    print(f"GAGAL: {e} {body}")
