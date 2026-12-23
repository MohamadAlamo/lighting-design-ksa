# Store — shop, admin panel, overtime and Qoyod link

Bilingual (Arabic / English) online store for Lighting Design, with an admin panel for the
team, an overtime system for the workers, and stock linked to Qoyod.

| | |
| --- | --- |
| **Shop** | `/shop` — catalogue, cart, checkout, order page, «طلباتي» (sign-in by phone + code) |
| **Admin** | `/admin` — dashboard, orders, products, approvals, overtime, team |
| **Workers** | `/team` — each worker sees their own overtime hours |
| **Data** | MongoDB (Mongoose), product photos in `server/uploads/` |

## How it works

- **Prices are decided on the server only** (`server/src/store/pricing.ts`). The browser sends
  item numbers and quantities; every amount, discount and stock check is recomputed from the
  database, so an edited cart can never change what a customer pays. Prices include 15% VAT,
  and the VAT inside the total is shown on the product, cart, checkout and order.
- **Bulbs and dimmer** are optional extras with a fixed price per product. The same piece with
  and without extras shares one stock count.
- **Sales and codes**: a product can be on sale (a percentage off every option, optionally until a
  date), set in the product editor. Discount codes are a percentage off the order. They never stack:
  each piece gets the better of its sale and the code.
- **Orders** are numbered `LD-YYMMDD-NN` (Saudi date + order of the day). Stock is reserved when
  the order is placed and released if it is cancelled.
- **Delivery** by company van to Al Khobar, Dammam, Dhahran and Riyadh; other cities can order
  with shipping by arrangement. Delivery needs the short national address or a map location.
  Pickup from one of the three showrooms. Installation is booked on WhatsApp after the order.
- **Prices are entered by hand**; a product can instead take its price from Qoyod. Stock can
  come from Qoyod by item number.
- **Only the owner publishes.** Changes by data entry or managers wait in «الموافقات» until the
  owner approves them.
- **Overtime**: managers log when the work actually started and ended; the system works out the
  overtime from the worker's normal hours (installation 9–7; showroom and warehouse 9–12 and 4–10).
  Every hour on the weekly day off (Friday) and on public holidays is overtime. The owner edits the
  hours, the day off and the holidays. A crew working in another branch can be logged by that
  branch's manager. The same worker cannot be logged twice for the same time. Approval goes in
  order: the branch manager (Fikri, Mahmoud, Saad) first — skipped when he logged it himself —
  then Anas or the owner. The accountant then marks each worker as paid. An entry can be removed
  only by the person who logged it, and only before the final approval.

## Roles

| Role | Can |
| --- | --- |
| owner | everything, including publishing products and managing the team |
| general_manager | everything in the shop: products, prices, sales, discount codes, order status, product approvals; log and approve overtime; no team management |
| manager | edit products, prices and discount codes (sent for approval); orders; dashboard. No overtime, no activity log |
| data_entry | add and edit products and prices (sent for approval) |
| supervisor | log overtime for their team |
| operations | view products; handle orders; log overtime |
| accountant | see all approved overtime, export the month, mark as paid |

The full list is `PERMISSIONS` in `server/src/store/schemas.ts`.

## Running it on the Mac

Double-click **Start Store.command** (starts MongoDB, the API and the site, and imports the
products the first time). Then open http://localhost:5173/shop and http://localhost:5173/admin.

The other launchers: **Create Admin**, **List Admins**, **Reset Admin**, **Import Products**.

By hand:

1. **MongoDB**: `brew tap mongodb/brew && brew install mongodb-community && brew services start mongodb-community`
2. **Env**: copy `server/.env.example` to `server/.env`; fill `JWT_SECRET` (`openssl rand -hex 32`)
   and, when ready, `QOYOD_API_KEY`.
3. `npm install` (repo root)
4. `npm --workspace server run import:excel -- seed/products.xlsx`
5. `npm --workspace server run admin:create -- you@example.com "Your Name" owner`
6. `npm run dev:api` and `npm run dev` in two terminals.

## Checks

```bash
npm run lint   # TypeScript, both packages
npm test       # pricing, checkout rules, overtime rules and permissions
npm run build
```

GitHub Actions runs all three on every push and pull request (`.github/workflows/ci.yml`).
Tests live in `server/test/` and use Node's built-in test runner — no database needed.

## How we work

1. Branch from `main` (`feat/…`, `fix/…`), commit with a clear message (`feat(shop): …`,
   `fix(overtime): …`).
2. Open a pull request. CI must pass before merging.
3. Never commit `server/.env`, keys or passwords. New settings go in `server/.env.example`
   with an empty value and a comment.

## Before going live (Vultr)

- New `JWT_SECRET` and every other secret, generated on the server.
- `OTP_DEMO=false` once an SMS provider is connected.
- Remove the test accounts and test orders; `npm --workspace server run overtime:clear` wipes test overtime.
- Daily MongoDB backup, plus `server/uploads/`.
- HTTPS, and DNS from the current domain host to the server (keep the e-mail MX records).

## Notes

- `server/uploads/` (product images) is gitignored — back it up with the database.
- `server/seed/*.xlsx` is gitignored — the product workbook stays on your machine.
