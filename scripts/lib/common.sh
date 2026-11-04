# shellcheck shell=bash
# Helpers dùng chung cho scripts/theme-*.sh. Source file này, không chạy trực tiếp.

SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_DIR="$(cd "$SCRIPTS_DIR/.." && pwd)"

die() { echo "ERROR: $*" >&2; exit 1; }

# Xoá mọi biến SHOPIFY_FLAG_* để không ai bật --allow-live/--publish qua env.
scrub_shopify_env() {
  local v
  for v in $(env | grep -o '^SHOPIFY_FLAG_[A-Za-z0-9_]*' || true); do unset "$v"; done
}

# Chấp nhận "abc-123", "abc-123.myshopify.com", "https://abc-123.myshopify.com",
# "admin.shopify.com/store/abc-123/...". In ra handle (abc-123).
normalize_store() {
  local s="$1"
  s="${s#http://}"; s="${s#https://}"
  if [[ "$s" =~ ^admin\.shopify\.com/store/([a-z0-9][a-z0-9-]*) ]]; then s="${BASH_REMATCH[1]}"; fi
  s="${s%%/*}"; s="${s%.myshopify.com}"
  [[ "$s" =~ ^[a-z0-9][a-z0-9-]*$ ]] || die "store không hợp lệ: '$1'"
  echo "$s"
}

require_theme_id() {
  [[ "$1" =~ ^[0-9]+$ ]] || die "theme id phải là số: '$1'"
}

# Không cho truyền flag tuỳ ý vào script (vd --allow-live, --publish).
reject_flags() {
  local a
  for a in "$@"; do
    [[ "$a" == -* ]] && die "script không nhận flag '$a'"
  done
  return 0
}

# Ghi log vào <job>/log nếu biết job dir.
job_log() {
  local job_dir="$1"; shift
  [ -n "$job_dir" ] && [ -d "$job_dir" ] && \
    printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$job_dir/log"
  return 0
}

# Chạy helper Node đọc JSON (thay cho jq).
themes_js() { node "$SCRIPTS_DIR/lib/themes.mjs" "$@"; }
