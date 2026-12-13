# Source data

Five raw exports, kept exactly as received. They are loaded into `src_*` tables unchanged; nothing in the app writes back to them.

| File | System | Rows | Carries email? |
|---|---|---|---|
| `src_billing.csv` | Front-desk billing (invoices) | 824 + 5 late | yes, often messy or blank |
| `src_web_leads.csv` | Web & Instagram trial form | 204 + 0 late | yes |
| `src_app_bookings.csv` | Class booking app | 2,092 + 25 late | **no**: login is the mobile number |
| `src_walk_ins.csv` | Front-desk sheet for people who drop in without booking | 74 + 1 late | sometimes; paper consent ticks |
| `src_social_dms.csv` | Instagram and Facebook inbox export | 135 | rarely; handle always, phone sometimes |

`*_batch2.csv` files hold rows that arrived after the first load (from 1 Dec 2026), used to prove the resolution re-run only touches new rows.

All people in these files are fictional. `scripts/generate-data.js` rebuilds every file byte for byte (fixed seed), and also writes:

- `ground_truth.json`: which true person each source row belongs to, used by the tests to check that no contact mixes two people.
- `defects.json`: every injected defect with its count (shared family emails, two emails on one phone, Gmail dot/+tag variants, phones typed in the name field, impossible dates, consent conflicts, duplicate web submissions...).
