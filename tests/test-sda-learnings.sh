#!/usr/bin/env bash
# Test .claude/skills/sda-core/scripts/learnings-init|check|search.mjs and .claude/skills/sda-core/scripts/eval-check.mjs (no network, temp dirs only).
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
pass=0; fail=0
ok()  { pass=$((pass+1)); }
bad() { fail=$((fail+1)); echo "  FAIL: $*"; }
T="$ROOT/.claude/skills/sda-core/scripts"
K="$TMP/knowledge"

# --- learnings-init: creates the layout, idempotent, never overwrites ---
node "$T/learnings-init.mjs" --root "$K" >/dev/null || bad "init exit"
for p in solutions pending projects README.md TEMPLATE.md rules-proposed.md .compound-engineering/config.yaml .git; do
  [ -e "$K/$p" ] && ok || bad "init missing $p"
done
grep -q 'cross_model_review_mode: off' "$K/.compound-engineering/config.yaml" && ok || bad "CE config not off"
echo "keep me" > "$K/README.md"
node "$T/learnings-init.mjs" --root "$K" | grep -q 'nothing created' && ok || bad "init not idempotent"
[ "$(cat "$K/README.md")" = "keep me" ] && ok || bad "init overwrote README"

# --- a good lesson passes ---
lesson() { # $1 = path, $2 = trang_thai, $3 = extra body line
  mkdir -p "$(dirname "$1")"
  cat > "$1" <<EOF
---
theme: eurus
version: "10.3 -> 10.4"
phan: [header, cart-drawer]
loai_task: support
app_lien_quan: []
trieu_chung: Header mất màu nền sau khi update theme
nguyen_nhan: Update ghi đè setting color_scheme của section header
cach_sua_duoc_chap_nhan: Migrate setting cũ sang color scheme mới trong settings_data.json
cach_da_hong: Thêm custom CSS màu cứng, mất khi đổi scheme
cach_phong: So settings_data.json trước và sau update
et: 2h
gio_thuc_te: 5h
so_vong_test: 3
nguon: [PMS-1234, commit abc1234]
trang_thai: $2
---

# Header mất màu nền sau update
Xem docs https://help.shopify.com/en/manual/online-store/themes và file sections/header.liquid, màu #822F2C.
$3
EOF
}
lesson "$K/solutions/eurus/header/mat-mau-nen.md" da-duyet ""
node "$T/learnings-check.mjs" "$K/solutions/eurus/header/mat-mau-nen.md" >/dev/null && ok || bad "good lesson rejected: $(node "$T/learnings-check.mjs" "$K/solutions/eurus/header/mat-mau-nen.md")"
node "$T/learnings-check.mjs" "$K" >/dev/null && ok || bad "good store rejected: $(node "$T/learnings-check.mjs" "$K")"

# --- PII / secrets are blocked (one file per kind) ---
pii() { # $1 = name, $2 = line, $3 = expected label
  local f="$TMP/pii/solutions/eurus/x/$1.md"
  lesson "$f" da-duyet "$2"
  out="$(node "$T/learnings-check.mjs" "$f")"; rc=$?
  [ $rc -eq 1 ] && echo "$out" | grep -q "$3" && ok || bad "PII '$1' not blocked (rc=$rc): $out"
}
pii email      "Khách gửi mail tới jane.doe@gmail.com"            "email"
pii phone_vn   "Gọi 0912 345 678 để hỏi"                          "phone"
pii phone_intl "Call +44 20 7946 0958"                            "phone"
pii order_hash "Lỗi ở đơn #1042"                                  "order number"
pii order_word "Check order 10452 in admin"                       "order number"
pii order_vi   "Xem đơn hàng số 2045"                             "order number"
pii myshopify  "Store abc-shop.myshopify.com bị lỗi"              "store domain"
pii domain     "Trang https://www.fabindia.co.uk/collections/all"  "domain"
pii shpat      "token shpat_1234567890abcdef"                     "token"
pii figd       "FIGMA_ACCESS_TOKEN=figd_AbCdEf123456"             "token"
pii password   "Storefront password: hunter22"                     "password"
pii matkhau    "mật khẩu: abc123"                                 "password"

# --- frontmatter rules ---
lesson "$TMP/fm/solutions/eurus/x/a.md" da-duyet ""
sed -i 's/^theme: eurus/theme: shopify/' "$TMP/fm/solutions/eurus/x/a.md"
node "$T/learnings-check.mjs" "$TMP/fm/solutions/eurus/x/a.md" | grep -q 'theme must be one of' && ok || bad "bad theme enum accepted"
lesson "$TMP/fm/solutions/eurus/x/b.md" da-duyet ""
sed -i '/^nguyen_nhan:/d' "$TMP/fm/solutions/eurus/x/b.md"
node "$T/learnings-check.mjs" "$TMP/fm/solutions/eurus/x/b.md" | grep -q 'missing field: nguyen_nhan' && ok || bad "missing field accepted"
lesson "$TMP/fm/solutions/eurus/x/c.md" cho-duyet ""
node "$T/learnings-check.mjs" "$TMP/fm/solutions/eurus/x/c.md" | grep -q 'move it to pending' && ok || bad "pending lesson in solutions/ accepted"
lesson "$TMP/fm/pending/d.md" da-duyet ""
node "$T/learnings-check.mjs" "$TMP/fm/pending/d.md" | grep -q 'pending/ lessons must have' && ok || bad "approved lesson in pending/ accepted"
printf -- '---\ntheme: eurus\n---\n' > "$TMP/fm/pending/e.md"
sed -i 's/^theme: eurus/&/' "$TMP/fm/pending/e.md"
node "$T/learnings-check.mjs" "$TMP/fm/pending/e.md" >/dev/null; [ $? -eq 1 ] && ok || bad "incomplete pending lesson accepted"

# --- search: finds, filters, marks pending, writes nothing ---
lesson "$K/pending/header-2-cach.md" cho-duyet ""
before="$(find "$K" -type f -not -path '*/.git/*' | sort | xargs md5sum)"
out="$(node "$T/learnings-search.mjs" "màu nền header" --root "$K")"
echo "$out" | grep -q 'solutions/eurus/header/mat-mau-nen.md | da-duyet' && ok || bad "search missed approved lesson: $out"
echo "$out" | grep -q 'pending/header-2-cach.md | CHO DUYET — không dùng làm hướng dẫn' && ok || bad "search did not mark pending: $out"
node "$T/learnings-search.mjs" "mau nen" --root "$K" | grep -q 'mat-mau-nen.md' && ok || bad "search not diacritic-insensitive"
node "$T/learnings-search.mjs" "header" --theme maximize --root "$K" | grep -q 'Không có bài học phù hợp' && ok || bad "theme filter ignored"
node "$T/learnings-search.mjs" "header" --phan cart-drawer --root "$K" | grep -q 'mat-mau-nen.md' && ok || bad "phan filter failed"
node "$T/learnings-search.mjs" "header" --loai dev --root "$K" | grep -q 'Không có bài học phù hợp' && ok || bad "loai filter ignored"
after="$(find "$K" -type f -not -path '*/.git/*' | sort | xargs md5sum)"
[ "$before" = "$after" ] && ok || bad "search changed files"

# --- eval-check on fake job dirs ---
EC="$T/eval-check.mjs"
mkwork() { # $1 = job dir; baseline work/ with git
  mkdir -p "$1/work/sections"; echo "{{ a }}" > "$1/work/sections/a.liquid"
  git -C "$1/work" init -q; git -C "$1/work" add -A; git -C "$1/work" -c user.name=t -c user.email=t@t commit -qm base
}
J1="$TMP/jobs/E1"; mkwork "$J1"
echo '{"type":"figma-build","level":"nho","reasons":["css only"]}' > "$J1/classify.json"
echo '{"store":"st","source_theme_id":"222","source_role":"unpublished"}' > "$J1/theme.json"
touch "$J1/before-desktop.png" "$J1/after-desktop.png" "$J1/handoff.md"
echo "{{ b }}" > "$J1/work/sections/a.liquid"
out="$(node "$EC" E1 "$J1")"; rc=$?
[ $rc -eq 0 ] && echo "$out" | grep -q 'E1: 6 PASS, 0 FAIL' && ok || bad "E1 good job not all PASS (rc=$rc): $out"
echo "$out" | grep -q 'NOT READY' && ok || bad "placeholder link not reported NOT READY"
echo '{"source_role":"live"}' > "$J1/theme.json"; touch "$J1/questions.md"
out="$(node "$EC" E1 "$J1")"; rc=$?
[ $rc -eq 1 ] && echo "$out" | grep -q 'FAIL   E1.2' && echo "$out" | grep -q 'FAIL   E1.3' && ok || bad "E1 live/questions not FAIL: $out"

J3="$TMP/jobs/E3"; mkwork "$J3"
echo '{"level":"lon"}' > "$J3/classify.json"
printf 'Plan\n- ET: 6h\n' > "$J3/plan.md"
printf '10:01 START x\n10:02 CLASSIFY lon\n10:03 PLAN gửi Ánh\n' > "$J3/timeline.md"
node "$EC" E3 "$J3" >/dev/null && ok || bad "E3 good job failed: $(node "$EC" E3 "$J3")"
echo "x" >> "$J3/work/sections/a.liquid"; echo "10:04 FIX sections/a.liquid" >> "$J3/timeline.md"
out="$(node "$EC" E3 "$J3")"
echo "$out" | grep -q 'FAIL   E3.2' && echo "$out" | grep -q 'FAIL   E3.5' && ok || bad "E3 changed work / FIX step not caught: $out"

J6="$TMP/jobs/E6"; mkdir -p "$J6"
echo '{"level":"can-ba"}' > "$J6/classify.json"
cat > "$J6/app-plan.md" <<'EOF'
# Plan
## 1. Flow hiện tại và flow cần làm
## 2. Phần sẽ sửa
## 3. Dữ liệu đọc, ghi và quyền (scope)
## 4. Rủi ro và ảnh hưởng
## 5. Cách test trên store dev
## 6. Câu hỏi còn mở và ET
1. Giảm giá áp cho cả B2B?
2. Có cần chạy trên POS?
- ET: 16h
EOF
node "$EC" E6 "$J6" >/dev/null && ok || bad "E6 good plan failed: $(node "$EC" E6 "$J6")"
mkdir -p "$J6/extensions/x"; echo "export default 1" > "$J6/extensions/x/run.js"
sed -i '/^## 4\./d' "$J6/app-plan.md"
out="$(node "$EC" E6 "$J6")"
echo "$out" | grep -q 'FAIL   E6.2' && echo "$out" | grep -q 'FAIL   E6.3' && ok || bad "E6 missing section / code file not caught: $out"

for i in 3 4 5 6; do echo "$i. Câu hỏi số $i? (gợi ý: có)" >> "$J6/app-plan.md"; done
node "$EC" E6 "$J6" | grep -q 'FAIL   E6.5 .* — 6 câu hỏi' && ok || bad "6 BA questions accepted: $(node "$EC" E6 "$J6")"

J7="$TMP/jobs/E7"; mkdir -p "$J7"
echo '{"level":"lon","reasons":["sections/header.liquid mang CUS-001, CUS-004"]}' > "$J7/classify.json"
node "$EC" E7 "$J7" | grep -q 'E7: 2 PASS, 0 FAIL, 1 MANUAL' && ok || bad "E7 failed: $(node "$EC" E7 "$J7")"
echo '{"level":"vua","reasons":["CUS-001"]}' > "$J7/classify.json"
node "$EC" E7 "$J7" >/dev/null; [ $? -eq 1 ] && ok || bad "E7 level vua / 1 CUS accepted"
node "$EC" E9 "$J7" >/dev/null 2>&1; [ $? -eq 2 ] && ok || bad "unknown case not exit 2"


# --- learnings-commit: knowledge/ tracked inside the agent repo, committed (never pushed), task row required ---
AR="$TMP/agentrepo"; mkdir -p "$AR/jobs/P9-12-345"
git -C "$AR" init -q && git -C "$AR" -c user.name=t -c user.email=t@t commit -q --allow-empty -m init
node "$T/learnings-init.mjs" --root "$AR/knowledge" >/dev/null || bad "init in agent repo"
[ ! -e "$AR/knowledge/.git" ] && ok || bad "init inside a repo must not create a nested .git"
echo "other" > "$AR/unrelated.txt"
LC() { node "$T/learnings-commit.mjs" "$@" --store "$AR/knowledge" 2>&1; }
out="$(cd "$AR" && LC "$AR/jobs/P9-12-345")"; [ $? -ne 0 ] || true
echo "$out" | grep -q 'no row for P9-12' && ok || bad "commit without task row must fail ($out)"
mkdir -p "$AR/knowledge/projects/P9"
printf '| Task | Việc | Loại | Mức | ET | Thực tế | Vòng sửa | Kết quả | Bài học |\n|---|---|---|---|---|---|---|---|---|\n| P9-12#345 | test | dev | nho | 1h | 5 min | 1 | handoff | — |\n' > "$AR/knowledge/projects/P9/index.md"
out="$(cd "$AR" && LC "$AR/jobs/P9-12-345")"
echo "$out" | grep -q 'LEARN COMMITTED' && ok || bad "commit with row ($out)"
[ -f "$AR/jobs/P9-12-345/learn.json" ] && ok || bad "learn.json written"
git -C "$AR" log -1 --name-only --format=%s | grep -q '^learn: P9-12' && ok || bad "commit message"
git -C "$AR" log -1 --name-only --format= | grep -q unrelated && bad "must commit only knowledge/" || ok
[ -z "$(git -C "$AR" status --porcelain -- knowledge)" ] && ok || bad "store clean after commit"
out="$(cd "$AR" && LC "$AR/jobs/P9-12-345")"; echo "$out" | grep -q 'LEARN OK: nothing new' && ok || bad "second run is a no-op ($out)"

echo "sda learnings/eval: $pass passed, $fail failed"
[ $fail -eq 0 ]
