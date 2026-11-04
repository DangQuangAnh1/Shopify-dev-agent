#!/usr/bin/env bash
# Pull theme về <job_dir>/work và tạo git baseline để sau này lấy fix.diff / danh sách file đã đổi.
#   scripts/theme-pull.sh <store> <theme_id> <job_dir>
# Pull là thao tác chỉ đọc nên được phép với cả theme live.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib/common.sh"

[ $# -eq 3 ] || die "usage: theme-pull.sh <store> <theme_id> <job_dir>"
reject_flags "$@"
store="$(normalize_store "$1")"; theme_id="$2"; job_dir="$3"
require_theme_id "$theme_id"
scrub_shopify_env

work="$job_dir/work"
if [ -d "$work" ] && [ -n "$(ls -A "$work" 2>/dev/null)" ]; then
  die "$work đã có dữ liệu. Mỗi job một work/ riêng (NFR-03); xoá thủ công nếu muốn pull lại."
fi
mkdir -p "$work" "$job_dir/input"

role="$("$SCRIPTS_DIR/theme-info.sh" "$store" "$theme_id")"
job_log "$job_dir" "pull store=$store theme=$theme_id role=$role"

shopify theme pull --store "$store" --theme "$theme_id" --path "$work" --no-color

# Baseline: mọi thay đổi sau đó = fix của agent.
git -C "$work" init -q
git -C "$work" config core.autocrlf false
git -C "$work" add -A
git -C "$work" -c user.name=ai-agent -c user.email=ai-agent@local commit -qm "baseline $store/$theme_id"

cat > "$job_dir/theme.json" <<EOF
{ "store": "$store", "source_theme_id": "$theme_id", "source_role": "$role" }
EOF
job_log "$job_dir" "pull done"
echo "OK: pulled $store/$theme_id (role=$role) → $work"
