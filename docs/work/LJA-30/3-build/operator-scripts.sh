#!/bin/sh
# Run from the repository root. The three operator scripts of the guides, on a scratch data folder.
export DATA_DIR="${TMPDIR:?}/lja30-scripts"
rm -rf "$DATA_DIR"

CREATE_USER_USERNAME=scratch-user CREATE_USER_PASSWORD='scratch-pass-1' npm run --silent create-user
echo "exit $?"
SET_PASSWORD_USERNAME=scratch-user SET_PASSWORD_PASSWORD='scratch-pass-2' npm run --silent set-password
echo "exit $?"
npm run --silent reseed
echo "exit $?"

rm -rf "$DATA_DIR"
