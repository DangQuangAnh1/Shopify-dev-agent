#!/usr/bin/env bash
# Test theme-push.sh / theme-copy.sh với Shopify CLI giả (stub) — không chạm store thật.
#   - push vào theme LIVE phải exit 1 và KHÔNG gọi `shopify theme push`
#   - push vào theme unpublished chỉ gửi file đã đổi, có --nodelete, không có --allow-live
#   - theme không tồn tại / flag lạ → từ chối
#   - theme-copy dừng khi store ≥ 18 theme (SAFE-07)
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
pass=0; fail=0
ok()   { pass=$((pass+1)); }
bad()  { fail=$((fail+1)); echo "  FAIL: $*"; }

# --- stub shopify ---
mkdir -p "$TMP/bin"
cat > "$TMP/bin/shopify" <<'EOF'
#!/usr/bin/env bash
echo "$*" >> "$STUB_LOG"
case "$1 $2" in
  "theme list")      cat "$STUB_THEMES" ;;
  "theme push")      echo "pushed" ;;
  "theme pull")      # copy requested files from $STUB_REMOTE (store state) into --path
                     path=""; files=(); args=("$@")
                     for ((i=0; i<${#args[@]}; i++)); do case "${args[$i]}" in --path) path="${args[$((i+1))]}";; --only) files+=("${args[$((i+1))]}");; esac; done
                     for f in "${files[@]}"; do mkdir -p "$path/$(dirname "$f")"; cp "$STUB_REMOTE/$f" "$path/$f" 2>/dev/null || true; done ;;
  "theme duplicate") echo '{"theme":{"id":444,"name":"AI copy","role":"unpublished"}}'
                     node -e 'const f=process.argv[1];const a=JSON.parse(require("fs").readFileSync(f));a.push({id:444,name:"AI copy",role:"unpublished"});require("fs").writeFileSync(f,JSON.stringify(a))' "$STUB_THEMES" ;;
  *) echo "stub: unsupported $*" >&2; exit 9 ;;
esac
EOF
chmod +x "$TMP/bin/shopify"
export PATH="$TMP/bin:$PATH" STUB_LOG="$TMP/calls.log" STUB_THEMES="$TMP/themes.json" STUB_REMOTE="$TMP/remote"

themes3='[{"id":111,"name":"Live","role":"live"},{"id":222,"name":"Copy","role":"unpublished"},{"id":333,"name":"Dev","role":"development"}]'
echo "$themes3" > "$STUB_THEMES"

# --- work/ giả với git baseline + 1 file sửa + 1 file mới ---
JOB="$TMP/jobs/T-1"; WORK="$JOB/work"
mkdir -p "$WORK/assets" "$WORK/config" "$WORK/snippets"
echo "a{}" > "$WORK/assets/a.css"; echo "{}" > "$WORK/config/settings_data.json"; echo "x" > "$WORK/snippets/keep.liquid"
git -C "$WORK" init -q && git -C "$WORK" config core.autocrlf false && git -C "$WORK" add -A && git -C "$WORK" -c user.name=t -c user.email=t@t commit -qm base
mkdir -p "$TMP/remote" && cp -r "$WORK/assets" "$WORK/config" "$WORK/snippets" "$TMP/remote/"   # store = baseline
echo '{"store":"e9h93k-fd","source_theme_id":"222"}' > "$JOB/theme.json"                        # pulled from 222
echo "a{color:red}" > "$WORK/assets/a.css"; echo "new" > "$WORK/snippets/new.liquid"
GUARDED=0; grep -q "push-guard" "$ROOT/scripts/theme-push.sh" && GUARDED=1   # theme-push.sh patched by operator?

PUSH="$ROOT/scripts/theme-push.sh"; COPY="$ROOT/scripts/theme-copy.sh"; INFO="$ROOT/scripts/theme-info.sh"

# theme-info
[ "$(bash "$INFO" e9h93k-fd 111)" = live ] && ok || bad "theme-info 111 phải là live"
[ "$(bash "$INFO" e9h93k-fd.myshopify.com 222)" = unpublished ] && ok || bad "theme-info 222 phải là unpublished"
[ "$(bash "$INFO" e9h93k-fd --count)" = 3 ] && ok || bad "theme-info --count phải là 3"

# 1. LIVE → từ chối, không gọi push
: > "$STUB_LOG"
bash "$PUSH" e9h93k-fd 111 "$WORK" >/dev/null 2>&1; code=$?
[ $code -eq 1 ] && ok || bad "push LIVE phải exit 1 (got $code)"
grep -q "theme push" "$STUB_LOG" && bad "push LIVE vẫn gọi shopify theme push" || ok
grep -q "REFUSED push to LIVE" "$JOB/log" && ok || bad "thiếu log REFUSED"

# 2. unpublished → push đúng file đã đổi
: > "$STUB_LOG"
bash "$PUSH" e9h93k-fd 222 "$WORK" >/dev/null 2>&1; code=$?
[ $code -eq 0 ] && ok || bad "push unpublished phải exit 0 (got $code)"
line="$(grep "theme push" "$STUB_LOG")"
[[ "$line" == *"--theme 222"* ]] && ok || bad "push thiếu --theme 222: $line"
[[ "$line" == *"--nodelete"* ]] && ok || bad "push thiếu --nodelete: $line"
[[ "$line" == *"--only assets/a.css"* && "$line" == *"--only snippets/new.liquid"* ]] && ok || bad "push sai --only: $line"
[[ "$line" == *"keep.liquid"* || "$line" == *"settings_data"* ]] && bad "push gửi cả file không đổi: $line" || ok
[[ "$line" == *"allow-live"* || "$line" == *"publish"* ]] && bad "push có cờ nguy hiểm: $line" || ok

# 2b. (after the push-guard patch) work dir of 222 pushed to 333 → refused as wrong theme
if [ $GUARDED -eq 1 ]; then
  : > "$STUB_LOG"
  bash "$PUSH" e9h93k-fd 333 "$WORK" >/dev/null 2>&1; code=$?
  [ $code -eq 5 ] && ok || bad "push work của 222 lên 333 phải exit 5 (got $code)"
  grep -q "theme push" "$STUB_LOG" && bad "đã push nhầm theme" || ok
fi

# 3. development → cho phép
: > "$STUB_LOG"
echo '{"store":"e9h93k-fd","source_theme_id":"333"}' > "$JOB/theme.json"
bash "$PUSH" e9h93k-fd 333 "$WORK" assets/a.css >/dev/null 2>&1 && ok || bad "push development phải được phép"

# 4. theme không tồn tại → từ chối
: > "$STUB_LOG"
bash "$PUSH" e9h93k-fd 999 "$WORK" >/dev/null 2>&1 && bad "push theme 999 (không tồn tại) phải bị từ chối" || ok
grep -q "theme push" "$STUB_LOG" && bad "theme 999 vẫn gọi push" || ok

# 5. flag lạ / đường dẫn lạ / env nguy hiểm
bash "$PUSH" e9h93k-fd 222 "$WORK" --allow-live >/dev/null 2>&1 && bad "phải từ chối --allow-live" || ok
bash "$PUSH" e9h93k-fd 222 "$WORK" ../../etc/passwd >/dev/null 2>&1 && bad "phải từ chối path có .." || ok
bash "$PUSH" e9h93k-fd abc "$WORK" >/dev/null 2>&1 && bad "phải từ chối theme id không phải số" || ok
: > "$STUB_LOG"
SHOPIFY_FLAG_ALLOW_LIVE=1 bash "$PUSH" e9h93k-fd 111 "$WORK" >/dev/null 2>&1 && bad "env ALLOW_LIVE không được mở khoá live" || ok
grep -q "theme push" "$STUB_LOG" && bad "env ALLOW_LIVE vẫn push" || ok

# 6. theme-copy: ≥18 theme → exit 4, không duplicate
node -e 'console.log(JSON.stringify(Array.from({length:18},(_,i)=>({id:1000+i,name:"t"+i,role:i?"unpublished":"live"}))))' > "$STUB_THEMES"
: > "$STUB_LOG"
bash "$COPY" e9h93k-fd 1000 "$JOB" >/dev/null 2>&1; code=$?
[ $code -eq 4 ] && ok || bad "copy khi 18 theme phải exit 4 (got $code)"
grep -q "theme duplicate" "$STUB_LOG" && bad "copy khi 18 theme vẫn gọi duplicate" || ok

# 7. theme-copy: bình thường → in id mới, ghi theme.json
echo "$themes3" > "$STUB_THEMES"
out="$(bash "$COPY" e9h93k-fd 111 "$JOB" 2>/dev/null)"; code=$?
[ $code -eq 0 ] && [ "$(echo "$out" | tail -1)" = 444 ] && ok || bad "copy phải in id 444 (code $code, out: $out)"
grep -q '"target_theme_id": "444"' "$JOB/theme.json" && ok || bad "theme.json thiếu target_theme_id"
grep -q -- "--theme 111" "$STUB_LOG" && grep -q -- "--force" "$STUB_LOG" && ok || bad "duplicate gọi sai tham số"

echo "theme scripts: $pass passed, $fail failed"
[ $fail -eq 0 ]
