#!/usr/bin/env bash
# Tạo bản copy UNPUBLISHED của một theme (dùng khi theme khách yêu cầu là LIVE).
#   scripts/theme-copy.sh <store> <source_theme_id> <job_dir> [name]
# In ra id theme mới ở dòng cuối và ghi vào <job_dir>/theme.json (target_theme_id).
# SAFE-07: dừng nếu store đã có ≥ 18 theme.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib/common.sh"

MAX_THEMES_BEFORE_COPY="$(node "$SCRIPTS_DIR/config.mjs" maxThemesBeforeCopy)"

[ $# -ge 3 ] && [ $# -le 4 ] || die "usage: theme-copy.sh <store> <source_theme_id> <job_dir> [name]"
reject_flags "$@"
store="$(normalize_store "$1")"; src="$2"; job_dir="$3"
require_theme_id "$src"
[ -d "$job_dir" ] || die "không có job dir $job_dir"
name="${4:-AI copy $(basename "$job_dir")}"
name="${name:0:50}"
scrub_shopify_env

count="$("$SCRIPTS_DIR/theme-info.sh" "$store" --count)"
if [ "$count" -ge "$MAX_THEMES_BEFORE_COPY" ]; then
  job_log "$job_dir" "REFUSED copy: store has $count themes"
  echo "ERROR: store $store đã có $count theme (giới hạn 20, ngưỡng an toàn $MAX_THEMES_BEFORE_COPY). Cần người dọn theme trước (SAFE-07)." >&2
  exit 4
fi
"$SCRIPTS_DIR/theme-info.sh" "$store" "$src" >/dev/null || die "không tìm thấy theme nguồn $src"

job_log "$job_dir" "copy store=$store src=$src name='$name'"
out="$(shopify theme duplicate --store "$store" --theme "$src" --name "$name" --force --json --no-color)" \
  || die "shopify theme duplicate thất bại"
new_id="$(printf '%s' "$out" | themes_js created-id)"

new_role="$("$SCRIPTS_DIR/theme-info.sh" "$store" "$new_id")"
[ "$new_role" = "unpublished" ] || die "theme mới $new_id có role '$new_role', không phải unpublished — dừng lại kiểm tra"

node -e '
  const fs = require("fs"); const p = process.argv[1];
  const j = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : {};
  Object.assign(j, { target_theme_id: process.argv[2], target_is_copy: true, target_name: process.argv[3] });
  fs.writeFileSync(p, JSON.stringify(j, null, 2));
' "$job_dir/theme.json" "$new_id" "$name"
job_log "$job_dir" "copy done new_theme=$new_id"
echo "OK: tạo theme copy unpublished '$name'"
echo "$new_id"
