#!/bin/zsh
# Double-click to re-import server/seed/products.xlsx into the store (the store can stay running).
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
LOG="import-run.log"; : > "$LOG"
exec > >(tee -a "$LOG") 2>&1
npm --workspace server run import:excel -- seed/products.xlsx && echo "Done. You can close this window." || echo "Import failed — see import-run.log"
