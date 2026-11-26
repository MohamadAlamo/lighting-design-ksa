# Store — catalogue, admin panel and Qoyod link

## Data flow
| What | Comes from |
|---|---|
| Names, descriptions, category, materials, colours, finishes, dimensions, lighting specs, photos | `server/seed/products.xlsx` (the product workbook the team maintains) |
| Price and stock — products whose «مصدر السعر والكمية» is **قيود** | Qoyod API, by the item number in «خيارات المنتج» |
| Price and stock — products marked **يدوي** | the workbook, then edited in `/admin` |

Each row of «خيارات المنتج» is one Qoyod item (size or colour) of a product. A price of 0 shows as «السعر عند الطلب» and cannot be added to the cart.

## First run (on the Mac)
1. **MongoDB**: `brew tap mongodb/brew && brew install mongodb-community && brew services start mongodb-community`
2. **Env**: copy the lines from `server/env-additions.txt` into `server/.env`, then fill `JWT_SECRET` (`openssl rand -hex 32`) and `QOYOD_API_KEY` (Qoyod › Settings › General Settings › GENERATE API).
3. **Install**: `npm install` (repo root)
4. **Check the workbook**: `npm --workspace server run import:excel -- seed/products.xlsx --dry-run`
5. **Import**: `npm --workspace server run import:excel -- seed/products.xlsx`
6. **Qoyod**: `npm --workspace server run qoyod:probe -- B6302` (shows Qoyod's raw answer once), then `npm --workspace server run qoyod:sync`
7. **Your admin account**: `npm --workspace server run admin:create -- you@example.com "Mohamad Alamo" owner`
8. **Run**: `npm run dev:api` and `npm run dev` (two terminals) → http://localhost:5173/shop and http://localhost:5173/admin

## Updating later
- Workbook changed → run step 5 again (products are matched by product code and replaced).
- Professional photos: put them in `server/seed/photos/` named by item number (`B6302.jpg`, `B6302-2.jpg`) and re-import. Until then the store uses the picture embedded in the workbook.
- Prices/stock from Qoyod: automatic every `QOYOD_SYNC_MINUTES` while the API runs, or the «مزامنة مع قيود» button in /admin › Products. Every price change is in the activity log.

## Roles
| Role | Can |
|---|---|
| owner | everything + team management |
| manager | products, prices, discounts, activity log, Qoyod sync |
| operations | view products (orders come in phase 2) |

## Notes
- `server/uploads/` (product images) is gitignored — back it up with the database on the server.
- `server/seed/*.xlsx` is gitignored — the workbook stays on your machine / shared drive.
