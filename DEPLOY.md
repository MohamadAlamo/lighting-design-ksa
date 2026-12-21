# Deployment

The live store runs on one Ubuntu server.

| Part | How |
|---|---|
| Web | nginx serves `react-app/dist` and proxies `/api/` to the Node server on `127.0.0.1:8080` |
| App | `server/dist/index.js` runs as a systemd service under its own user, `NODE_ENV=production` |
| Database | MongoDB, listening on localhost only, dumped every night (kept 14 days) |
| HTTPS | Let's Encrypt, renewed automatically |
| Images | product photos live in an uploads folder outside the app, served at `/uploads/` |

The server keeps its own `server/.env` (see `server/.env.example`); it is never committed.

## Updating

1. Commit and push to `main`.
2. On the server: `git pull --ff-only`, `npm ci` if packages changed, `npm run build`, then restart the service.

## Never commit

`.env` files, database dumps, the product workbook (`server/seed/*.xlsx`), product data and photos
(`server/seed/products.json`, `server/seed/photos/`), or anything with passwords.
