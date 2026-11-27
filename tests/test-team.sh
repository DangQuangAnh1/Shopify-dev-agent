#!/usr/bin/env bash
# Test scripts/team.mjs (who gets a task back: projects, roles, shifts) with a fixed team file and fixed times.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$ROOT/scripts/team.mjs" ] || { echo "team: SKIPPED (scripts/team.mjs not installed)"; exit 0; }
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
pass=0; fail=0
ok()  { pass=$((pass+1)); }
bad() { fail=$((fail+1)); echo "  FAIL: $*"; }

cat > "$TMP/team.json" <<'EOF'
{ "timezone": "Asia/Ho_Chi_Minh",
  "shifts": { "day": { "from": "08:00", "to": "19:00" }, "night": { "from": "19:00", "to": "08:00" } },
  "people": { "Huy": { "shift": "day" }, "Phuong": { "shift": "day" }, "An": { "shift": "day" },
              "Vi": { "shift": "night" }, "Hung": { "shift": "day" } },
  "roles": { "pmReview": { "status": "PM review" }, "testing": { "status": "Testing" },
             "reviewCode": { "status": "Review code" }, "devCheck": { "status": "PM review" } },
  "projects": [
    { "name": "Eurus", "tasks": ["CSShopifyThemes-"], "pmReview": ["Huy", "Phuong", "Vi"], "testing": [], "reviewCode": ["Hung"], "devCheck": ["Hung"] },
    { "name": "Maximize", "tasks": ["CSMaximizeTheme-"], "pmReview": ["An", "Vi"], "testing": [], "reviewCode": ["Hung"], "devCheck": ["Hung"] },
    { "name": "Other", "tasks": ["*"], "pmReview": [], "testing": [], "reviewCode": ["Hung"], "devCheck": ["Hung"] } ] }
EOF
T="$ROOT/scripts/team.mjs"
who() { node "$T" route --team "$TMP/team.json" "$@" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).assignee))'; }
# times are Vietnam time (+07:00)
DAY="2026-11-17T10:00:00+07:00"; NIGHT="2026-11-17T22:00:00+07:00"; MORNING="2026-11-18T08:30:00+07:00"

# day request by Huy, answered in the day → Huy
[ "$(who --task CSShopifyThemes-1 --role pmReview --author Huy --at "$DAY")" = "Huy" ] && ok || bad "author on shift → author"
# night request by Vi, answered at night → Vi
[ "$(who --task CSShopifyThemes-1 --role pmReview --author Vi --at "$NIGHT")" = "Vi" ] && ok || bad "night author at night → Vi"
# night request by Vi, answered next morning → the day person who requested last on this task (Phuong)
mkdir -p "$TMP/job"
cat > "$TMP/job/handback.json" <<'EOF'
{ "task": "CSShopifyThemes-2", "author": "Vi", "posts": [
  { "who": "Huy", "at": 1, "request": true }, { "who": "Phuong", "at": 2, "request": true },
  { "who": "Huy", "at": 3, "request": false }, { "who": "Vi", "at": 4, "request": true } ] }
EOF
[ "$(who --job "$TMP/job" --role pmReview --at "$MORNING")" = "Phuong" ] && ok || bad "author off shift → latest on-shift [Request] author"
# night request by Vi on a task no day person touched, morning → first day person of the list (Huy)
[ "$(who --task CSShopifyThemes-3 --role pmReview --author Vi --at "$MORNING")" = "Huy" ] && ok || bad "no day history → first on-shift of the list"
# day request by Huy finished at night → Vi (night covers)
[ "$(who --task CSShopifyThemes-4 --role pmReview --author Huy --at "$NIGHT")" = "Vi" ] && ok || bad "day author at night → night person"
# Maximize: An in the day, Vi at night
[ "$(who --task CSMaximizeTheme-9 --role pmReview --author Vi --at "$DAY")" = "An" ] && ok || bad "maximize day → An"
# author not in the list (e.g. a dev) → author, any time
[ "$(who --task CSShopifyThemes-5 --role pmReview --author Hung --at "$NIGHT")" = "Hung" ] && ok || bad "author outside list → author"
# other projects: no list → author
[ "$(who --task Presale-1 --role pmReview --author Someone --at "$NIGHT")" = "Someone" ] && ok || bad "presale → author"
# review code → Hung, day or night
[ "$(who --task CSShopifyThemes-1 --role reviewCode --at "$NIGHT")" = "Hung" ] && ok || bad "reviewCode → Hung"
# testing with empty list → same as pmReview
[ "$(who --task CSShopifyThemes-1 --role testing --author Huy --at "$DAY")" = "Huy" ] && ok || bad "empty testing → pmReview"
out="$(node "$T" route --team "$TMP/team.json" --task CSShopifyThemes-1 --role reviewCode --at "$DAY")"
[[ "$out" == *'"status":"Review code"'* ]] && ok || bad "route must print the status of the role"
node "$T" route --team "$TMP/team.json" --task X-1 --role boss >/dev/null 2>&1 && bad "unknown role must fail" || ok
# check: a name in a project that is not in people → error
sed 's/"reviewCode": \["Hung"\], "devCheck": \["Hung"\] } ] }/"reviewCode": ["Nobody"], "devCheck": ["Hung"] } ] }/' "$TMP/team.json" > "$TMP/bad.json"
node "$T" check --team "$TMP/bad.json" >/dev/null 2>&1 && bad "check must fail on unknown person" || ok
node "$T" check --team "$TMP/team.json" >/dev/null 2>&1 && ok || bad "check must pass on a valid file"
# config/team.json (operator copy, gitignored) or the shipped example must be valid
TF="$ROOT/config/team.json"; [ -f "$TF" ] || TF="$ROOT/config/team.example.json"
node "$T" check --team "$TF" >/dev/null 2>&1 && ok || bad "$TF is not valid: $(node "$T" check --team "$TF" 2>&1 | head -5)"

echo "team: $pass passed, $fail failed"
[ $fail -eq 0 ]
