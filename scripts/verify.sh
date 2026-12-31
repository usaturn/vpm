#!/usr/bin/env bash
set -euo pipefail

git diff --check "$(git hash-object -t tree /dev/null)" HEAD
node --check docs/listing.js
node scripts/verify.mjs
node --test scripts/verify.test.mjs
