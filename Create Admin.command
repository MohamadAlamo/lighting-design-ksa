#!/bin/zsh
# Double-click to create a store-admin account, or to reset its password.
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
echo "Lighting Design — create or reset an admin account"
echo
read "EMAIL?Mobile (05XXXXXXXX): "
read "NAME?Full name: "
read "ROLE?Role (owner / manager / operations) [owner]: "
ROLE=${ROLE:-owner}
while true; do
  read "PASS?Password (at least 10 characters, shown so you can check it): "
  read "PASS2?Type the password again: "
  [[ "$PASS" == "$PASS2" ]] && [[ ${#PASS} -ge 10 ]] && break
  echo "Passwords do not match or are shorter than 10 characters — try again."
done
printf '%s\n' "$PASS" | npm --workspace server run --silent admin:create -- "$EMAIL" "$NAME" "$ROLE" \
  && echo "\nDone. Sign in at http://localhost:5173/admin with $EMAIL" \
  || echo "\nSomething went wrong — is the store's database running? (open Start Store.command first)"
unset PASS PASS2
echo; read -k1 "?Press any key to close."
