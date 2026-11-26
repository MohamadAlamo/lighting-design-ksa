# Store — Phase 1 (catalogue + admin panel)

Copy this folder over the repo root (it mirrors the repo layout), then follow the steps.

## What's in it
**API (`server/`)**
- `src/store/schemas.ts` — Zod schemas + bilingual labels + role permissions. Shared with the React app as `@schemas`.
- `src/store/models.ts` — Mongoose models: Product (with embedded variants), Discount, AdminUser, AuditLog.
- `src/store/routes/catalog.ts` — public: `GET /api/catalog/products` (filters: type, material, color, finish, min, max, q, sort), `/catalog/facets`, `/catalog/products/:slug`.
- `src/store/routes/admin.ts` — admin: login/logout/me, products CRUD + publish, image upload, discounts CRUD, team (owner only), activity log. Every price change is logged.
- `src/store/scripts/seed.ts` — loads the 19 trial products + photos from `seed/`.
- `src/store/scripts/create-admin.ts` — creates an admin (password asked interactively).
- `src/index.ts` — replaced: adds cookies, `/uploads`, store routes, error handler, connects to MongoDB before listening.

**Site (`react-app/`)**
- `/shop` listing and `/shop/:slug` product page (design 1a), English/Arabic with RTL.
- `/admin` panel: products (editor with variants, images, specs), discounts, team, activity. English/Arabic.
- `src/i18n/` — all store/admin text in both languages.

## Roles
| Role | Can |
|---|---|
| owner | everything + team management |
| manager | products, prices, discounts, activity log |
| operations | view products (orders come in phase 2) |

## Steps
1. **Env** — add the lines from `server/env-additions.txt` to `server/.env`. Generate the secret: `openssl rand -hex 32` → `JWT_SECRET=`.
2. **Install** (repo root): `npm install`
3. **MongoDB running** — `brew services start mongodb-community`
4. **Seed products**: `npm --workspace server run seed`
5. **Create your admin**: `npm --workspace server run admin:create -- you@example.com "Mohamad Alamo" owner`
6. **Run**: `npm run dev:api` and `npm run dev` (two terminals)
7. Open `http://localhost:5173/shop` and `http://localhost:5173/admin`

## Notes
- Product images are stored in `server/uploads/` (gitignored — add `server/uploads` to `.gitignore`). On Vultr this folder must be backed up with the database.
- Phase 1 needs no replica set. Phase 2 (orders + payments) will switch local MongoDB to a single-node replica set for transactions.
- The cart button stores items locally; the cart page, checkout and payments are phase 2.
- `index.ts` keeps the existing install-form + Telegram routes untouched.
