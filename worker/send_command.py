"""Kirim perintah exhaust ke Worker tanpa menampilkan key di layar/chat."""
import json
import sys
import urllib.request
from pathlib import Path

BASE = "https://ngopi-smartdome.oxelmour.workers.dev"
DEVICE = "dome-01"
KEY_FILE = Path(__file__).with_name(".ingest-key.local.txt")

mode = (sys.argv[1] if len(sys.argv) > 1 else "off").lower()
if mode not in ("auto", "on", "off"):
    print("pakai: python send_command.py [auto|on|off]")
    sys.exit(1)

key = ""
try:
    key = KEY_FILE.read_text(encoding="utf-8").splitlines()[0].strip()
except FileNotFoundError:
    pass
if not key or key.startswith("GANTI"):
    import getpass

    key = getpass.getpass("paste INGEST_KEY (tidak tampil, tidak disimpan): ").strip()
if not key:
    print("key kosong, batal")
    sys.exit(1)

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
