#!/usr/bin/env bash
# Tests for the dev agent core: .claude/skills/sda-core/scripts/classify.mjs, dev-guard.mjs, sync-live.mjs, handoff.mjs
# (fake Shopify CLI, no real store).
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
TAG="SDATEST$$"
APPROVAL="$ROOT/state/approvals/dev-$TAG-1.json"
STORE_DIR="$ROOT/stores/zz-sda-test-$$"
trap 'rm -rf "$TMP" "$APPROVAL" "$STORE_DIR"' EXIT
pass=0; fail=0
ok()  { pass=$((pass+1)); }
bad() { fail=$((fail+1)); echo "  FAIL: $*"; }
expect() { # expect <exit> <label> <cmd…>
  local want="$1" label="$2"; shift 2
  out="$("$@" 2>&1)"; rc=$?
  [ "$rc" = "$want" ] && ok || bad "$label: exit $rc (want $want) — $out"
}

mkdir -p "$TMP/bin"
cat > "$TMP/bin/shopify" <<'EOF'
#!/usr/bin/env bash
case "$1 $2" in
  "theme list") echo '[{"id":111,"name":"Live","role":"live"},{"id":222,"name":"Dev","role":"unpublished"}]' ;;
  *) exit 9 ;;
esac
EOF
chmod +x "$TMP/bin/shopify"
export PATH="$TMP/bin:$PATH"

C="node $ROOT/.claude/skills/sda-core/scripts/classify.mjs"
G="node $ROOT/.claude/skills/sda-core/scripts/dev-guard.mjs"
level() { node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).level)' "$1/classify.json"; }

# store profile with 2 customizations on the same file
mkdir -p "$STORE_DIR"
cat > "$STORE_DIR/CUSTOMIZATIONS.md" <<'EOF'
# Customizations registry
<!--
## CUS-999: template
- Status: active
- Files:
  - `sections/main-product.liquid`: example
-->
## CUS-001: Badge
- Status: active
- Type: ui
- Files:
  - `sections/main-product.liquid`: badge
  - `assets/bss-custom.css`: badge css
## CUS-002: Pre-order
- Status: active
- Files:
  - `sections/main-product.liquid`: pre-order button
## CUS-003: Old
- Status: obsolete
- Files:
  - `sections/old-x.liquid`: gone
EOF
ST="$(basename "$STORE_DIR")"

# --- classify ---
J="$TMP/c1"; mkdir -p "$J"
expect 0 "classify nho plain" $C "$J" --store "$ST" --type figma-build --level nho --files sections/hero-x.liquid --reason t
[ "$(level "$J")" = nho ] && ok || bad "plain section stays nho (got $(level "$J"))"

J="$TMP/c2"; mkdir -p "$J"
$C "$J" --store "$ST" --type custom-feature --level nho --files sections/main-product.liquid >/dev/null
[ "$(level "$J")" = lon ] && ok || bad "file with 2 CUS → lon (got $(level "$J"))"
grep -q 'CUS-001, CUS-002' "$J/classify.json" && ok || bad "reason names both CUS ids"
grep -q 'CUS-999' "$J/classify.json" && bad "commented template entry must be ignored" || ok

J="$TMP/c3"; mkdir -p "$J"
$C "$J" --store "$ST" --type figma-build --level nho --files sections/old-x.liquid >/dev/null
[ "$(level "$J")" = nho ] && ok || bad "obsolete CUS ignored (got $(level "$J"))"

J="$TMP/c4"; mkdir -p "$J"
$C "$J" --store no-such-store --type figma-build --level nho --files sections/a.liquid >/dev/null
[ "$(level "$J")" = vua ] && ok || bad "no store profile → vua"

J="$TMP/c5"; mkdir -p "$J"
$C "$J" --store "$ST" --type figma-build --level nho --files layout/theme.liquid >/dev/null
[ "$(level "$J")" = vua ] && ok || bad "shared file → vua"

J="$TMP/c6"; mkdir -p "$J"
$C "$J" --store "$ST" --type custom-app --level nho --files "" >/dev/null
[ "$(level "$J")" = can-ba ] && ok || bad "custom-app → can-ba"

J="$TMP/c7"; mkdir -p "$J"
$C "$J" --store "$ST" --type figma-build --level nho --files a.liquid --lines 400 >/dev/null
[ "$(level "$J")" = lon ] && ok || bad "over 300 lines → lon"

J="$TMP/c8"; mkdir -p "$J"
$C "$J" --store "$ST" --type figma-build --level nho --files sections/a.liquid --known knowledge/solutions/x.md >/dev/null
[ "$(level "$J")" = vua ] && ok || bad "known lesson raises one level"

J="$TMP/c9"; mkdir -p "$J"
$C "$J" --store "$ST" --type figma-build --level chua-ro --missing "Figma link" --files "" >/dev/null
[ "$(level "$J")" = chua-ro ] && ok || bad "chua-ro kept"

J="$TMP/c10"; mkdir -p "$J"
$C "$J" --store "$ST" --type figma-build --level vua --files sections/a.liquid >/dev/null
expect 3 "lowering refused" $C "$J" --store "$ST" --type figma-build --level nho --files sections/a.liquid
expect 0 "raising allowed" $C "$J" --store "$ST" --type figma-build --level lon --files sections/a.liquid
expect 3 "lowering below history refused" $C "$J" --store "$ST" --type figma-build --level vua --files sections/a.liquid
expect 2 "bad type" $C "$J" --store "$ST" --type x --level nho --files a

# --- dev-guard ---
mkjob() { # mkjob <dir> <theme> <level>
  local J="$1"; mkdir -p "$J/work/sections"
  echo "{\"store\":\"st\",\"source_theme_id\":\"$2\"}" > "$J/theme.json"
  echo "base" > "$J/work/sections/a.liquid"
  git -C "$J/work" init -q; git -C "$J/work" add -A; git -C "$J/work" -c user.name=t -c user.email=t@t commit -qm base
  [ -n "$3" ] && echo "{\"level\":\"$3\"}" > "$J/classify.json"
  return 0
}
J="$TMP/g1"; mkjob "$J" 111 nho
expect 7 "live theme refused" $G st 111 "$J"
J="$TMP/g2"; mkjob "$J" 222 ""
expect 8 "no classify refused" $G st 222 "$J"
J="$TMP/g3"; mkjob "$J" 222 chua-ro
expect 8 "chua-ro refused" $G st 222 "$J"
J="$TMP/g4"; mkjob "$J" 222 can-ba
expect 8 "can-ba refused" $G st 222 "$J"
J="$TMP/$TAG-1"; mkjob "$J" 222 lon
expect 8 "lon without approval refused" $G st 222 "$J"
mkdir -p "$(dirname "$APPROVAL")"; echo '{"by":"test","maxFiles":3,"maxLines":50}' > "$APPROVAL"
expect 0 "lon with approval ok" $G st 222 "$J"
for i in 1 2 3 4; do echo x > "$J/work/sections/n$i.liquid"; done
expect 6 "approval limit still enforced" $G st 222 "$J"

J="$TMP/g5"; mkjob "$J" 222 vua
echo "change" >> "$J/work/sections/a.liquid"
expect 0 "small change ok" $G st 222 "$J"
for i in $(seq 1 11); do echo x > "$J/work/sections/n$i.liquid"; done
expect 6 "11 new files too big" $G st 222 "$J"

J="$TMP/g6"; mkjob "$J" 222 vua
for i in $(seq 1 6); do echo x > "$J/work/sections/n$i.liquid"; done
mkdir -p "$J/r2/work/sections"; echo "{\"source_theme_id\":\"222\"}" > "$J/r2/theme.json"
cp "$J/work/sections/a.liquid" "$J/r2/work/sections/a.liquid"
git -C "$J/r2/work" init -q; git -C "$J/r2/work" add -A; git -C "$J/r2/work" -c user.name=t -c user.email=t@t commit -qm base
for i in $(seq 7 11); do echo x > "$J/r2/work/sections/n$i.liquid"; done
expect 6 "cumulative over runs (6 + 5 files)" $G st 222 "$J/r2"

# lines limit
J="$TMP/g7"; mkjob "$J" 222 nho
seq 1 301 > "$J/work/sections/big.liquid"
expect 6 "301 lines too big" $G st 222 "$J"

# --- sync-live ---
J="$TMP/s1"; mkdir -p "$J/live/work/templates" "$J/live/work/sections" "$J/live/work/config" "$J/work/templates" "$J/work/sections" "$J/work/config"
echo '{"sections":{"m":{"type":"main-product","settings":{}}},"order":["m"]}' > "$J/live/work/templates/product.json"
echo '{"sections":{"h":{"type":"hero-new","settings":{}}},"order":["h"]}' > "$J/live/work/templates/index.json"
echo '{"current":{"color":"#fff"}}' > "$J/live/work/config/settings_data.json"
echo 'x' > "$J/live/work/sections/main-product.liquid"; echo 'x' > "$J/live/work/sections/hero-new.liquid"
echo '{"sections":{},"order":[]}' > "$J/work/templates/product.json"
echo '{"sections":{},"order":[]}' > "$J/work/templates/index.json"
echo '{"current":{}}' > "$J/work/config/settings_data.json"
echo 'x' > "$J/work/sections/main-product.liquid"
for d in "$J/live/work" "$J/work"; do git -C "$d" init -q; git -C "$d" add -A; git -C "$d" -c user.name=t -c user.email=t@t commit -qm base; done
echo "{\"source_theme_id\":\"222\"}" > "$J/theme.json"; echo '{"level":"nho"}' > "$J/classify.json"
expect 0 "sync-live runs" node "$ROOT/.claude/skills/sda-core/scripts/sync-live.mjs" "$J"
cmp -s "$J/work/templates/product.json" "$J/live/work/templates/product.json" && ok || bad "product.json synced"
cmp -s "$J/work/templates/index.json" "$J/live/work/templates/index.json" && bad "index.json must be skipped (missing hero-new)" || ok
grep -q 'hero-new' "$J/sync.json" && ok || bad "skip reason recorded"
expect 0 "synced files not counted by dev-guard" $G st 222 "$J"
out="$($G st 222 "$J")"; echo "$out" | grep -q ' 0 file(s)' && ok || bad "synced files count 0 ($out)"

# --- handoff ---
J="$TMP/h1"; mkjob "$J" 222 nho; echo "x" >> "$J/work/sections/a.liquid"
expect 1 "handoff incomplete" node "$ROOT/.claude/skills/sda-core/scripts/handoff.mjs" "$J"
grep -q 'verify.md' "$J/handoff.md" && ok || bad "handoff lists missing verify.md"
echo '{"themeCheck":{"errors":0}}' > "$J/checks.json"; echo "Verdict: PASS" > "$J/verify.md"; echo "none" > "$J/review.md"
echo "notes" > "$J/tester-notes.md"; echo "<p>reply</p>" > "$J/pms-reply.md"; : > "$J/after-desktop.png"
expect 1 "handoff refused without learn.json" node "$ROOT/.claude/skills/sda-core/scripts/handoff.mjs" "$J"
echo '{"task":"T-1"}' > "$J/learn.json"
expect 0 "handoff complete" node "$ROOT/.claude/skills/sda-core/scripts/handoff.mjs" "$J"
grep -q 'sections/a.liquid' "$J/handoff.md" && ok || bad "handoff lists changed file"
J="$TMP/h2"; mkdir -p "$J"; echo '{"level":"chua-ro"}' > "$J/classify.json"; echo "1. Figma?" > "$J/questions.md"; echo "<p>q</p>" > "$J/pms-reply.md"; echo '{"task":"T-2"}' > "$J/learn.json"
expect 0 "handoff for chua-ro" node "$ROOT/.claude/skills/sda-core/scripts/handoff.mjs" "$J"

echo "sda core: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
