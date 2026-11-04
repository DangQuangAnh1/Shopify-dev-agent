#!/usr/bin/env bash
# Push các file đã đổi trong work/ lên theme đích. Cách DUY NHẤT để agent push code.
#   scripts/theme-push.sh <store> <theme_id> <work_dir> [file ...]
# Không truyền file → tự lấy file đã đổi so với baseline (git diff + file mới).
# Chỉ cho phép theme role unpublished/development (SAFE-02). Không bao giờ dùng --allow-live/--publish.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib/common.sh"

[ $# -ge 3 ] || die "usage: theme-push.sh <store> <theme_id> <work_dir> [file ...]"
reject_flags "$@"
store="$(normalize_store "$1")"; theme_id="$2"; work="$3"; shift 3
require_theme_id "$theme_id"
[ -d "$work/.git" ] || die "$work không phải work/ do theme-pull.sh tạo (thiếu git baseline)"
job_dir="$(cd "$work/.." && pwd)"
scrub_shopify_env

# --- SAFE-02: kiểm tra role của theme đích ---
role="$("$SCRIPTS_DIR/theme-info.sh" "$store" "$theme_id")" \
  || die "không xác định được role của theme $theme_id → từ chối push"
case "$role" in
  unpublished|development) ;;
  live) job_log "$job_dir" "REFUSED push to LIVE theme $theme_id"
        die "theme $theme_id là LIVE → từ chối push. Dùng scripts/theme-copy.sh để tạo bản copy unpublished." ;;
  *)    die "theme $theme_id có role '$role' (không phải unpublished/development) → từ chối push" ;;
esac

# --- Danh sách file ---
files=("$@")
if [ ${#files[@]} -eq 0 ]; then
  mapfile -t files < <(
    { git -C "$work" diff --name-only --diff-filter=ACMR HEAD; git -C "$work" ls-files --others --exclude-standard; } | sort -u
  )
  deleted="$(git -C "$work" diff --name-only --diff-filter=D HEAD)"
  [ -z "$deleted" ] || echo "WARN: có file bị xoá local, KHÔNG xoá trên theme (--nodelete): $deleted" >&2
fi
[ ${#files[@]} -gt 0 ] || { echo "Không có file nào thay đổi, không push."; exit 0; }

only_args=()
for f in "${files[@]}"; do
  f="${f//\\//}"
  [[ "$f" != /* && "$f" != *..* ]] || die "đường dẫn file không hợp lệ: $f"
  [ -f "$work/$f" ] || die "không có file $work/$f"
  only_args+=(--only "$f")
done

# push-guard: right theme, store unchanged since pull; big change on draft = warning only
bash "$SCRIPTS_DIR/push-guard.sh" "$store" "$theme_id" "$work" || exit $?

job_log "$job_dir" "push store=$store theme=$theme_id role=$role files=${files[*]}"
shopify theme push --store "$store" --theme "$theme_id" --path "$work" --nodelete --no-color "${only_args[@]}"
job_log "$job_dir" "push done theme=$theme_id"
echo "OK: pushed ${#files[@]} file(s) → $store/$theme_id ($role)"
