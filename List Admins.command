#!/bin/zsh
# Double-click to see which admin accounts exist (mobiles only — passwords cannot be shown).
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
npm --workspace server run --silent admin:list || echo "Could not reach the database — open Start Store.command first."
echo; echo "Forgot the password? Run Create Admin.command with the same mobile to set a new one."
echo; read -k1 "?Press any key to close."
