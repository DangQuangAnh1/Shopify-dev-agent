#!/usr/bin/env bash
# Push LOW-RISK changes straight to a LIVE theme (operator-approved path, 23/10/2026).
#   bash scripts/live-push.sh <store> <live_theme_id> <work_dir>
# Refuses unless ALL hold:
#   1. the theme really is the live theme (theme-info.sh);
#   2. scripts/lowrisk-check.mjs says LOW risk (only custom css / existing setting values changed);
#   3. scripts/remote-check.sh says the files were not changed on the store since our pull.
# High risk → exit 4: use scripts/theme-copy.sh and work on the draft copy instead.
# Rollback: the pulled originals are the first commit in <work_dir> (git show <root>:<file>).
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
die() { echo "ERROR: $*" >&2; exit 1; }

[ $# -eq 3 ] || die "usage: live-push.sh <store> <live_theme_id> <work_dir>"
for a in "$@"; do [[ "$a" == -* ]] && die "no flags accepted ($a)"; done
store="$1"; theme="$2"; work="$3"
[[ "$theme" =~ ^[0-9]+$ ]] || die "theme id must be numeric"
[ -d "$work/.git" ] || die "$work has no git baseline (use theme-pull.sh)"
job_dir="$(cd "$work/.." && pwd)"
for v in $(env | grep -o '^SHOPIFY_FLAG_[A-Za-z0-9_]*' || true); do unset "$v"; done
log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$job_dir/log"; }

role="$(bash "$DIR/theme-info.sh" "$store" "$theme")" || die "cannot read role of theme $theme"
[ "$role" = "live" ] || die "theme $theme is '$role', not live — use scripts/theme-push.sh"

node "$DIR/lowrisk-check.mjs" "$work" || { rc=$?; log "REFUSED live push (high risk)"; exit $rc; }
bash "$DIR/push-guard.sh" "$store" "$theme" "$work" || { rc=$?; log "REFUSED live push (push-guard exit $rc)"; exit $rc; }

root="$(git -C "$work" rev-list --max-parents=0 HEAD | tail -1)"
mapfile -t files < <(git -C "$work" diff --name-only "$root")
[ ${#files[@]} -gt 0 ] || { echo "Nothing to push."; exit 0; }
only=(); for f in "${files[@]}"; do only+=(--only "$f"); done

log "LIVE push store=$store theme=$theme files=${files[*]}"
shopify theme push --store "$store" --theme "$theme" --path "$work" --nodelete --no-color --allow-live "${only[@]}"
git -C "$work" -c user.name=ai-agent -c user.email=ai-agent@local commit -qam "pushed to live $theme" || true
log "LIVE push done"
echo "OK: pushed ${#files[@]} low-risk file(s) to LIVE $store/$theme"
