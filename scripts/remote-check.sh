#!/usr/bin/env bash
# Before pushing: make sure the files we are about to push were not changed on the store since our pull
# (by the customer in the theme editor, or by another agent task). Exit 3 = changed remotely → do NOT push.
#   bash scripts/remote-check.sh <store> <theme_id> <work_dir> [file ...]
set -euo pipefail
[ $# -ge 3 ] || { echo "usage: remote-check.sh <store> <theme_id> <work_dir> [file ...]" >&2; exit 2; }
store="$1"; theme="$2"; work="$3"; shift 3
[[ "$theme" =~ ^[0-9]+$ ]] || { echo "ERROR: theme id must be numeric" >&2; exit 2; }
[ -d "$work/.git" ] || { echo "ERROR: $work has no git baseline" >&2; exit 2; }
for v in $(env | grep -o '^SHOPIFY_FLAG_[A-Za-z0-9_]*' || true); do unset "$v"; done

files=("$@")
[ ${#files[@]} -gt 0 ] || mapfile -t files < <(git -C "$work" diff --name-only --diff-filter=M HEAD)
[ ${#files[@]} -gt 0 ] || { echo "OK: no modified tracked files to check"; exit 0; }

tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
only=(); for f in "${files[@]}"; do only+=(--only "$f"); done
shopify theme pull --store "$store" --theme "$theme" --path "$tmp" --no-color "${only[@]}" >"$tmp.log" 2>&1 \
  || { echo "ERROR: shopify theme pull failed:" >&2; tail -5 "$tmp.log" >&2; rm -f "$tmp.log"; exit 1; }
rm -f "$tmp.log"

changed=0
for f in "${files[@]}"; do
  if [ ! -f "$tmp/$f" ]; then echo "CHANGED: $f no longer exists on the store"; changed=1; continue; fi
  if ! git -C "$work" show "HEAD:$f" | cmp -s - "$tmp/$f"; then echo "CHANGED: $f was modified on the store after our pull"; changed=1; fi
done
[ $changed -eq 0 ] && { echo "OK: ${#files[@]} file(s) unchanged on the store"; exit 0; }
echo "→ Do not push. Re-pull the theme into a new job dir, re-apply the fix, then push." >&2
exit 3
