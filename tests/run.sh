#!/usr/bin/env bash
# Chạy toàn bộ test (không cần mạng, không chạm store thật).
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1
rc=0
for t in tests/test-*.sh; do
  echo "== $t"
  bash "$t" || rc=1
done
echo "== tests/update-e2e.mjs"
if [ -f scripts/update/update.mjs ]; then
  node tests/update-e2e.mjs > /tmp/update-e2e.log 2>&1 && echo "theme update e2e: passed" || { tail -20 /tmp/update-e2e.log; rc=1; }
else
  echo "theme update e2e: SKIPPED (scripts/update not installed — see proposals/)"
fi
[ $rc -eq 0 ] && echo "ALL PASSED" || echo "SOME TESTS FAILED"
exit $rc
