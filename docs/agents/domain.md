# Domain docs

- **Layout:** single-context.
- **Read first:** root `CONTEXT.md` (create it when the domain glossary stabilizes).
- **ADRs:** `docs/adr/` (one file per decision; create on first architectural decision).
- **Consumer rules:** use the domain glossary vocabulary in specs and tickets;
  respect ADRs in the area being touched; never invent synonyms for locked terms.

## Glossary (working)

- **dome** — kubah penjemur; satu `device` (mis. `dome-01`).
- **kadar air** — % moisture biji; target ≤16%.
- **exhaust** — kipas sirkulasi; mode auto/on/off.
- **ingest** — `POST /api/ingest`: ESP32 → worker.
- **daily_agg** — rekap harian permanen per device (arsip Lampiran 14).
