#!/usr/bin/env bash
# Tra role của theme qua `shopify theme list --json`.
#   scripts/theme-info.sh <store> <theme_id>   → in role (live|unpublished|development); exit 3 nếu không có
#   scripts/theme-info.sh <store> --count      → in tổng số theme của store
#   scripts/theme-info.sh <store> --list       → in bảng id/role/name
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib/common.sh"

[ $# -eq 2 ] || die "usage: theme-info.sh <store> <theme_id|--count|--list>"
store="$(normalize_store "$1")"
scrub_shopify_env

json="$(shopify theme list --store "$store" --json --no-color)" \
  || die "shopify theme list thất bại (CLI cần đăng nhập lại? thiếu quyền store '$store'?)"

case "$2" in
  --count) printf '%s' "$json" | themes_js count ;;
  --list)  printf '%s' "$json" | themes_js table ;;
  *)       require_theme_id "$2"; printf '%s' "$json" | themes_js role "$2" ;;
esac
