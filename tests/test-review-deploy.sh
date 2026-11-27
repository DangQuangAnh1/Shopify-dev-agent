#!/usr/bin/env bash
# Test scripts/review-pack.mjs + scripts/deploy-approved.sh with a fake Shopify CLI (no real store).
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
for f in review-pack.mjs deploy-approved.sh; do
  [ -f "$ROOT/scripts/$f" ] || { echo "review/deploy: SKIPPED (scripts/$f not installed)"; exit 0; }
done
TMP="$(mktemp -d)"; APPR="$ROOT/state/approvals"; KEY="TESTDEPLOY-9999_7"
trap 'rm -rf "$TMP" "$APPR/$KEY.json" "$APPR/$KEY.json.used"' EXIT
pass=0; fail=0
ok()  { pass=$((pass+1)); }
bad() { fail=$((fail+1)); echo "  FAIL: $*"; }

mkdir -p "$TMP/bin" "$TMP/remote/snippets" "$APPR"
cat > "$TMP/bin/shopify" <<'EOF'
#!/usr/bin/env bash
echo "$*" >> "$STUB_LOG"
case "$1 $2" in
  "theme list") echo '[{"id":111,"name":"Live","role":"live"},{"id":222,"name":"Draft","role":"unpublished"}]' ;;
  "theme pull")
    path=""; files=(); args=("$@")
    for ((i=0; i<${#args[@]}; i++)); do case "${args[$i]}" in --path) path="${args[$((i+1))]}";; --only) files+=("${args[$((i+1))]}");; esac; done
    for f in "${files[@]}"; do mkdir -p "$path/$(dirname "$f")"; cp "$STUB_REMOTE/$f" "$path/$f" 2>/dev/null || true; done ;;
  "theme push") echo pushed ;;
  *) exit 9 ;;
esac
EOF
chmod +x "$TMP/bin/shopify"
export PATH="$TMP/bin:$PATH" STUB_LOG="$TMP/calls.log" STUB_REMOTE="$TMP/remote"

newjob() { # $1 = theme id the work dir was pulled from
  J="$TMP/job$RANDOM"; W="$J/work"; mkdir -p "$W/snippets"
  printf '{%% if a %%}\n  <p>{{ a }}</p>\n{%% endif %%}\n' > "$W/snippets/x.liquid"; cp "$W/snippets/x.liquid" "$TMP/remote/snippets/x.liquid"
  echo "{\"source_theme_id\":\"$1\"}" > "$J/theme.json"
  git -C "$W" init -q; git -C "$W" config core.autocrlf false; git -C "$W" add -A; git -C "$W" -c user.name=t -c user.email=t@t commit -qm base
  printf '{%% if a %%}\n  <p class="sub">{{ a }}</p>\n{%% endif %%}\n' > "$W/snippets/x.liquid"
}
approve() { echo "{\"code\":\"$1\",\"approvedBy\":\"Reviewer\"}" > "$APPR/$KEY.json"; }
DEPLOY="$ROOT/scripts/deploy-approved.sh"; PACK="$ROOT/scripts/review-pack.mjs"

# review-pack output (HTML only — fast)
newjob 111
out="$(node "$PACK" "$W" --no-pdf --title "Thêm class sub")"; code="$(node "$PACK" "$W" --hash-only)"
[[ "$code" =~ ^[0-9a-f]{12}$ ]] && ok || bad "review code must be 12 hex (got $code)"
[[ "$out" == *"$code"* ]] && ok || bad "review-pack output should print the code"
grep -q "Mã review: <strong>$code</strong>" "$J/review.html" && ok || bad "review.html must end with the review code"
grep -q '<tr class="del">' "$J/review.html" && grep -q '<tr class="add">' "$J/review.html" && ok || bad "review.html must mark removed (red) and added (green) rows"
grep -q 'data-o="2" data-n=""' "$J/review.html" && grep -q 'data-o="" data-n="2"' "$J/review.html" && ok || bad "review.html must carry old/new line numbers (gutter)"
grep -q 'snippets/x.liquid' "$J/review.html" && ok || bad "review.html must name the file"
grep -q '&lt;p class' "$J/review.html" && ok || bad "review.html must escape HTML"
grep -q 'Code mới để copy' "$J/review.html" && bad "no separate copy block any more (the diff itself copies clean)" || ok
grep -qF '<td class="tx">  &lt;p class=&quot;sub&quot;&gt;{{ a }}<wbr>&lt;/p&gt;</td>' "$J/review.html" && ok || bad "added line text must be the code only (no line number, no +/- sign)"
cp "$W/snippets/x.liquid" "$TMP/x.keep"; printf '.a-b-c{color:red;width:1px}\n' >> "$W/snippets/x.liquid"
node "$PACK" "$W" --no-pdf >/dev/null
grep -qF '<span class="nw">a-b-c</span>' "$J/review.html" && grep -qF 'color:red;<wbr>' "$J/review.html" && ok || bad "long lines must wrap after ; , } only, never inside a-b-c names"
cp "$TMP/x.keep" "$W/snippets/x.liquid"; node "$PACK" "$W" --no-pdf --title "Thêm class sub" >/dev/null
grep -q 'Thêm class sub' "$J/review.html" && ok || bad "review page must show the --title"
grep -q 'Reviewer kiểm tra' "$J/review.html" && ok || bad "review page must have the reviewer checklist"
grep -q 'chưa push' "$J/review.html" && ok || bad "a code review must say the code is not pushed yet"
# --pushed: commit of code already on a theme (draft push / low-risk live push / deploy)
node "$PACK" "$W" --no-pdf --pushed draft >/dev/null
grep -q 'Commit — ' "$J/review.html" && grep -q 'đã push lên theme 111 (draft)' "$J/review.html" && ok || bad "--pushed must title the PDF Commit and name the theme"
grep -q 'chưa push' "$J/review.html" && bad "--pushed must not say 'chưa push'" || ok
grep -q 'Mã commit: <strong>' "$J/review.html" && ! grep -q 'Mã review' "$J/review.html" && ok || bad "--pushed must not print 'Mã review' (the watcher reads that label)"
[ "$(node "$PACK" "$W" --hash-only)" = "$code" ] && ok || bad "--pushed must not change the code hash"
node "$PACK" "$W" --no-pdf >/dev/null   # back to a review page for the PDF checks below
[ ! -f "$J/review.pdf" ] && ok || bad "--no-pdf must not write a PDF"
# PDF (the file linked on PMS as "Commit: <Drive link>"); skipped when Playwright's Chromium is missing
if node -e "import('playwright').then(p=>p.chromium.launch()).then(b=>b.close()).catch(()=>process.exit(1))" 2>/dev/null; then
  last="$(node "$PACK" "$W" | tail -1)"
  [ "$last" = "$J/review.pdf" ] || [ "$(cd "$(dirname "$last")" && pwd)/review.pdf" = "$J/review.pdf" ] && ok || bad "last line must be the PDF path (got $last)"
  head -c 4 "$J/review.pdf" | grep -q '%PDF' && ok || bad "review.pdf must be a PDF"
  [ "$(node "$PACK" "$W" --hash-only)" = "$code" ] && ok || bad "making the PDF must not change the review code"
fi

# 1. no approval → refused, no push
rm -f "$APPR/$KEY.json"; : > "$STUB_LOG"
bash "$DEPLOY" st 111 "$W" TESTDEPLOY-9999 7 >/dev/null 2>&1 && bad "deploy without approval must fail" || ok
grep -q "theme push" "$STUB_LOG" && bad "pushed without approval" || ok

# 2. approval for another code → refused
approve "000000000000"; : > "$STUB_LOG"
bash "$DEPLOY" st 111 "$W" TESTDEPLOY-9999 7 >/dev/null 2>&1 && bad "wrong approved code must fail" || ok
grep -q "theme push" "$STUB_LOG" && bad "pushed with wrong code" || ok

# 3. matching approval → pushed to live with --allow-live, approval consumed
approve "$code"; : > "$STUB_LOG"
bash "$DEPLOY" st 111 "$W" TESTDEPLOY-9999 7 >/dev/null 2>&1 && ok || bad "approved deploy must succeed"
grep -q -- "theme push.*--theme 111.*--allow-live.*--only snippets/x.liquid" "$STUB_LOG" && ok || bad "push call wrong: $(grep 'theme push' "$STUB_LOG")"
[ ! -f "$APPR/$KEY.json" ] && [ -f "$APPR/$KEY.json.used" ] && ok || bad "approval must be renamed .used"

# 4. approval is single-use
: > "$STUB_LOG"
bash "$DEPLOY" st 111 "$W" TESTDEPLOY-9999 7 >/dev/null 2>&1 && bad "second deploy with used approval must fail" || ok

# 5. code changed after review → refused
newjob 111; code="$(node "$PACK" "$W" --hash-only)"; approve "$code"
echo "<!-- sneaky -->" >> "$W/snippets/x.liquid"; : > "$STUB_LOG"
bash "$DEPLOY" st 111 "$W" TESTDEPLOY-9999 7 >/dev/null 2>&1 && bad "change after review must fail" || ok
grep -q "theme push" "$STUB_LOG" && bad "pushed code that was changed after review" || ok

# 6. not a live theme → refused
newjob 222; code="$(node "$PACK" "$W" --hash-only)"; approve "$code"; : > "$STUB_LOG"
bash "$DEPLOY" st 222 "$W" TESTDEPLOY-9999 7 >/dev/null 2>&1 && bad "deploy-approved to a draft must fail" || ok

# 7. work dir from another theme → refused (exit 5)
newjob 222; code="$(node "$PACK" "$W" --hash-only)"; approve "$code"; : > "$STUB_LOG"
bash "$DEPLOY" st 111 "$W" TESTDEPLOY-9999 7 >/dev/null 2>&1; [ $? -eq 5 ] && ok || bad "work of 222 deployed to 111 must exit 5"

# 8. store changed since pull → refused (exit 3)
newjob 111; code="$(node "$PACK" "$W" --hash-only)"; approve "$code"
echo "customer edit" >> "$TMP/remote/snippets/x.liquid"; : > "$STUB_LOG"
bash "$DEPLOY" st 111 "$W" TESTDEPLOY-9999 7 >/dev/null 2>&1; [ $? -eq 3 ] && ok || bad "store changed must exit 3"
grep -q "theme push" "$STUB_LOG" && bad "pushed over a store change" || ok

echo "review/deploy: $pass passed, $fail failed"
[ $fail -eq 0 ]
