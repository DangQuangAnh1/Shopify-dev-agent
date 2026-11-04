#!/usr/bin/env bash
# Test scripts/live-push.sh + scripts/lowrisk-check.mjs with a fake Shopify CLI (no real store).
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
pass=0; fail=0
ok()  { pass=$((pass+1)); }
bad() { fail=$((fail+1)); echo "  FAIL: $*"; }

# --- fake shopify: list / pull (copies from $STUB_REMOTE) / push (logs) ---
mkdir -p "$TMP/bin" "$TMP/remote/templates" "$TMP/remote/snippets"
cat > "$TMP/bin/shopify" <<'EOF'
#!/usr/bin/env bash
echo "$*" >> "$STUB_LOG"
case "$1 $2" in
  "theme list") echo '[{"id":111,"name":"Live","role":"live"},{"id":222,"name":"Draft","role":"unpublished"}]' ;;
  "theme pull")
    path=""; files=(); args=("$@")
    for ((i=0; i<${#args[@]}; i++)); do
      case "${args[$i]}" in --path) path="${args[$((i+1))]}";; --only) files+=("${args[$((i+1))]}");; esac
    done
    for f in "${files[@]}"; do mkdir -p "$path/$(dirname "$f")"; cp "$STUB_REMOTE/$f" "$path/$f" 2>/dev/null || true; done ;;
  "theme push") echo pushed ;;
  *) exit 9 ;;
esac
EOF
chmod +x "$TMP/bin/shopify"
export PATH="$TMP/bin:$PATH" STUB_LOG="$TMP/calls.log" STUB_REMOTE="$TMP/remote"

TPL='{"sections":{"main":{"type":"main-product","settings":{"title_size":100,"show_badge":true},"blocks":{"b1":{"type":"text","settings":{"text":"hi"}}},"block_order":["b1"]}},"order":["main"]}'
newjob() { # fresh job dir with baseline = remote
  J="$TMP/job$1"; W="$J/work"; mkdir -p "$W/templates" "$W/snippets"
  echo "$TPL" > "$W/templates/product.json"; echo "{{ x }}" > "$W/snippets/a.liquid"
  cp "$W/templates/product.json" "$TMP/remote/templates/product.json"; cp "$W/snippets/a.liquid" "$TMP/remote/snippets/a.liquid"
  mkdir -p "$W/assets" "$TMP/remote/assets"
  for i in 1 2 3 4 5 6; do echo ".c$i{}" > "$W/assets/c$i.css"; cp "$W/assets/c$i.css" "$TMP/remote/assets/c$i.css"; done
  echo "{\"store\":\"st\",\"source_theme_id\":\"${2:-111}\"}" > "$J/theme.json"
  git -C "$W" init -q; git -C "$W" config core.autocrlf false; git -C "$W" add -A
  git -C "$W" -c user.name=t -c user.email=t@t commit -qm base
}
edit() { node -e 'const fs=require("fs");const p=process.argv[1];const t=JSON.parse(fs.readFileSync(p));('"$2"')(t);fs.writeFileSync(p,JSON.stringify(t))' "$1"; }
PUSH="$ROOT/scripts/live-push.sh"

# 1. custom_css + existing setting value → LOW → pushed with --allow-live
newjob 1; : > "$STUB_LOG"
edit "$W/templates/product.json" 't=>{t.sections.main.custom_css=[".x{color:#000}"];t.sections.main.settings.title_size=120;t.sections.main.blocks.b1.settings.text="hello"}'
bash "$PUSH" st 111 "$W" >/dev/null 2>&1 && ok || bad "low-risk change should push to live"
grep -q -- "theme push.*--allow-live.*--only templates/product.json" "$STUB_LOG" && ok || bad "push call missing --allow-live/--only: $(grep 'theme push' "$STUB_LOG")"

# 2. new block → HIGH → exit 4, no push
newjob 2; : > "$STUB_LOG"
edit "$W/templates/product.json" 't=>{t.sections.main.blocks.b2={type:"html",settings:{}};t.sections.main.block_order.push("b2")}'
bash "$PUSH" st 111 "$W" >/dev/null 2>&1; [ $? -eq 4 ] && ok || bad "new block should be high risk (exit 4)"
grep -q "theme push" "$STUB_LOG" && bad "high-risk change was pushed" || ok

# 3. liquid file → HIGH
newjob 3; : > "$STUB_LOG"
echo "{{ y }}" > "$W/snippets/a.liquid"
bash "$PUSH" st 111 "$W" >/dev/null 2>&1; [ $? -eq 4 ] && ok || bad "liquid change should be high risk"
grep -q "theme push" "$STUB_LOG" && bad "liquid change was pushed" || ok

# 4. custom liquid setting content → HIGH (code-like key)
newjob 4; : > "$STUB_LOG"
edit "$W/templates/product.json" 't=>{t.sections.main.settings.custom_liquid="<script>x</script>"}'
bash "$PUSH" st 111 "$W" >/dev/null 2>&1; [ $? -eq 4 ] && ok || bad "custom_liquid setting should be high risk"

# 5. not a live theme → refused
newjob 5; : > "$STUB_LOG"
edit "$W/templates/product.json" 't=>{t.sections.main.custom_css=[".x{}"]}'
bash "$PUSH" st 222 "$W" >/dev/null 2>&1 && bad "unpublished theme must be refused" || ok
grep -q "theme push" "$STUB_LOG" && bad "pushed to non-live via live-push" || ok

# 6. store changed since pull → exit 3, no push
newjob 6; : > "$STUB_LOG"
edit "$W/templates/product.json" 't=>{t.sections.main.custom_css=[".x{}"]}'
edit "$TMP/remote/templates/product.json" 't=>{t.sections.main.settings.title_size=90}'
bash "$PUSH" st 111 "$W" >/dev/null 2>&1; [ $? -eq 3 ] && ok || bad "remote change should block (exit 3)"
grep -q "theme push" "$STUB_LOG" && bad "pushed over remote change" || ok

# 7. flags rejected
bash "$PUSH" st 111 "$W" --allow-live >/dev/null 2>&1 && bad "extra args must be refused" || ok

# 8. work dir pulled from another theme → exit 5 (wrong theme), no push
newjob 8 999; : > "$STUB_LOG"
edit "$W/templates/product.json" 't=>{t.sections.main.custom_css=[".x{}"]}'
bash "$PUSH" st 111 "$W" >/dev/null 2>&1; [ $? -eq 5 ] && ok || bad "work dir of theme 999 pushed to 111 must exit 5"
grep -q "theme push" "$STUB_LOG" && bad "pushed from wrong theme's work dir" || ok

# 9. too many files (6 css edits, limit 5) → exit 6, no push
newjob 9; : > "$STUB_LOG"
for i in 1 2 3 4 5 6; do echo ".c$i{color:red}" > "$W/assets/c$i.css"; done
bash "$PUSH" st 111 "$W" >/dev/null 2>&1; [ $? -eq 6 ] && ok || bad "6 changed files must exit 6 (too big)"
grep -q "theme push" "$STUB_LOG" && bad "pushed an oversized change" || ok

# 10. too many lines (200 changed lines in one css) → exit 6
newjob 10; : > "$STUB_LOG"
for i in $(seq 1 200); do echo ".l$i{}"; done > "$W/assets/c1.css"
bash "$PUSH" st 111 "$W" >/dev/null 2>&1; [ $? -eq 6 ] && ok || bad "200 changed lines must exit 6"

# 11. push-guard on a DRAFT: a big change is allowed (warn only) — code must still be pushed
GUARD="$ROOT/scripts/push-guard.sh"
newjob 11 222; : > "$STUB_LOG"
for i in 1 2 3 4 5 6; do echo ".c$i{color:red}" > "$W/assets/c$i.css"; done
out="$(bash "$GUARD" st 222 "$W" 2>&1)"; code=$?
[ $code -eq 0 ] && ok || bad "big change on draft must pass the guard (got $code)"
[[ "$out" == *"WARN big change"* ]] && ok || bad "big change on draft should print WARN"

# 12. push-guard on a DRAFT from the wrong work dir is still a hard stop
newjob 12 222
echo ".c1{color:red}" > "$W/assets/c1.css"
bash "$GUARD" st 111 "$W" >/dev/null 2>&1; [ $? -eq 5 ] && ok || bad "wrong theme must exit 5 even for small changes"

echo "live push: $pass passed, $fail failed"
[ $fail -eq 0 ]
