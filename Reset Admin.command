#!/bin/zsh
# Double-click to delete the old admin account(s) and create a new one.
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
echo "Lighting Design — reset admin access"
echo; echo "Current admin accounts:"
npm --workspace server run --silent admin:list || { echo "Could not reach the database — open Start Store.command first."; read -k1; exit 1; }
echo
read "OK?Type DELETE to remove ALL of these accounts (anything else cancels): "
if [[ "$OK" != "DELETE" ]]; then echo "Cancelled — nothing was changed."; read -k1 "?Press any key to close."; exit 0; fi
npm --workspace server run --silent admin:delete-all || { echo "Delete failed."; read -k1; exit 1; }
echo; echo "Now create the new account:"; echo
read "EMAIL?Mobile (05XXXXXXXX): "
read "NAME?Full name: "
while true; do
  read "PASS?Password (at least 10 characters, shown so you can check it): "
  [[ ${#PASS} -ge 10 ]] && break
  echo "Too short — at least 10 characters."
done
printf '%s\n' "$PASS" | npm --workspace server run --silent admin:create -- "$EMAIL" "$NAME" owner \
  && { echo; echo "Done. Sign in at http://localhost:5173/admin"; echo "Mobile:   $EMAIL"; echo "Password: $PASS"; echo "Write these down somewhere safe, then close this window."; } \
  || echo "Something went wrong creating the account."
unset PASS
echo; read -k1 "?Press any key to close."
