#!/bin/zsh
# Double-click to run the store locally (MongoDB + API + website).
# Products are imported from server/seed/products.xlsx only the first time;
# after that use "Import Products.command" when the workbook changes.
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

# a second double-click while the first one is still starting must not launch another copy
LOCK="/tmp/lighting-design-store.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  if [ $(( $(date +%s) - $(stat -f %m "$LOCK") )) -lt 60 ]; then echo "The store is already starting — opening it."; sleep 8; open "http://localhost:5173/shop"; exit 0; fi
  rm -rf "$LOCK"; mkdir "$LOCK"
fi
trap 'rm -rf "$LOCK"' EXIT

if lsof -nP -iTCP:8080 -sTCP:LISTEN >/dev/null 2>&1 || lsof -nP -iTCP:5173 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "The store is already running — opening it."
  open "http://localhost:5173/shop"
  sleep 2; exit 0
fi

LOG="store-run.log"; : > "$LOG"
exec > >(tee -a "$LOG") 2>&1
echo "== $(date) =="
echo "== 1/4 MongoDB"
if ! brew services list 2>/dev/null | grep -q "mongodb-community.*started"; then
  brew services start mongodb-community || { echo "MongoDB is not installed. Run: brew tap mongodb/brew && brew install mongodb-community"; read -k1; exit 1; }
  sleep 3
fi
echo "== 2/4 Packages"
npm install --no-audit --no-fund || { echo "npm install failed"; read -k1; exit 1; }
if [ ! -f server/.products-imported ]; then
  echo "== 3/4 First run: importing products from server/seed/products.xlsx"
  npm --workspace server run import:excel -- seed/products.xlsx && touch server/.products-imported || { echo "Import failed"; read -k1; exit 1; }
else
  echo "== 3/4 Products already imported (use Import Products.command after editing the workbook)"
fi
echo "== 4/4 Starting the API (8080) and the website (5173). Close this window or press Ctrl+C to stop."
npm run dev:api &
API=$!
trap "kill $API 2>/dev/null; rm -rf $LOCK" EXIT INT TERM
(sleep 8; open "http://localhost:5173/shop") &
npm run dev
