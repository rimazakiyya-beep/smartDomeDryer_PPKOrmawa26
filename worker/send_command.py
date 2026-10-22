"""Kirim perintah exhaust (v6, tanpa auth) ke Worker untuk tes cepat.

Pakai:
  python send_command.py on            -> KEDUA exhaust ikut mode
  python send_command.py on auto       -> exhaust1=on, exhaust2=auto
  python send_command.py auto off auto -> salah, maksimal 2 argumen
"""
import json
import sys
import urllib.error
import urllib.request

BASE = "https://ngopi-smartdome.oxelmour.workers.dev"
DEVICE = "dome-01"
MODES = ("auto", "on", "off")

args = [a.lower() for a in sys.argv[1:]]
if len(args) > 2 or not args or any(a not in MODES for a in args):
    print("pakai: python send_command.py [auto|on|off] [auto|on|off]")
    sys.exit(1)
mode1, mode2 = args[0], (args[1] if len(args) == 2 else args[0])

req = urllib.request.Request(
    f"{BASE}/api/command/{DEVICE}",
    data=json.dumps({"exhaust1Override": mode1, "exhaust2Override": mode2}).encode(),
    headers={
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) NGOPI-test",
    },
    method="POST",
)
try:
    with urllib.request.urlopen(req, timeout=15) as r:
        print(r.status, r.read().decode()[:300])
except urllib.error.HTTPError as e:  # 400/500 membawa body
    print(f"GAGAL: {e} {e.read().decode()[:300]}")
except Exception as e:
    print(f"GAGAL: {e}")
