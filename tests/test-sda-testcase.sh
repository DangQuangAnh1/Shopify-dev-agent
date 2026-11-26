#!/usr/bin/env bash
# .claude/skills/sda-core/scripts/testcase-xlsx.mjs: build → diff round trip, validation errors. No network.
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
pass=0; fail=0
ok() { if eval "$2"; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: $1"; fi; }
X=.claude/skills/sda-core/scripts/testcase-xlsx.mjs
cat > "$T/c.json" <<'J'
[{"id":"T-1-01","area":"Trang chủ — banner","preconditions":"Desktop 1440","steps":"1. Mở trang chủ","expected":"Giống <Figma> & đúng","repeat":"","status":"Pending","evidence":"","noise":"","notes":""},
 {"id":"T-1-02","area":"Banner mobile","preconditions":"Mobile 390","steps":"1. Mở","expected":"OK","repeat":"","status":"Pass","evidence":"shot","noise":"","notes":""}]
J
ok "build ok" 'node $X build "$T/c.json" "$T/a.xlsx" --ticket T-1 >/dev/null'
ok "diff unchanged" 'node $X diff "$T/a.xlsx" --ai "$T/c.json" | grep -q "\"delta_rate_percent\": 0,"'
ok "special chars round-trip" 'node $X diff "$T/a.xlsx" | grep -q "\"integrity\": \"ok\""'
sed 's/Mobile 390/Mobile 360/' "$T/c.json" > "$T/c2.json"
ok "diff detects change" 'node $X diff "$T/a.xlsx" --ai "$T/c2.json" | grep -q "\"change\": \"modified\""'
echo '[{"id":"A"},{"id":"a"}]' > "$T/dup.json"
ok "duplicate id refused" '! node $X build "$T/dup.json" "$T/d.xlsx" --ticket T 2>/dev/null'
echo '[{"id":"A","status":"Done"}]' > "$T/bad.json"
ok "bad status refused" '! node $X build "$T/bad.json" "$T/b.xlsx" --ticket T 2>/dev/null'
echo "sda testcase: $pass passed, $fail failed"
[ $fail -eq 0 ]
