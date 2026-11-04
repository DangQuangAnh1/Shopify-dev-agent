#!/usr/bin/env bash
# Push a REVIEWED code change to a LIVE theme, after a human set the PMS task to "Deploy".
#   bash scripts/deploy-approved.sh <store> <live_theme_id> <work_dir> <TASK> <CMT>
# Refuses unless ALL hold:
#   1. state/approvals/<TASK>_<CMT>.json exists — written only by the watcher (non-AI) when the task status is Deploy
#      and a human replied after the agent's review comment; the agent cannot create it (deny + hook);
#   2. the review code of the current work dir == the approved code (nothing changed after the review);
#   3. the theme is live, the work dir was pulled from it, and the store files are unchanged since the pull.
# The approval is single-use (renamed to .used after the push).
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$DIR/.." && pwd)"
die() { echo "ERROR: $*" >&2; exit 1; }

[ $# -eq 5 ] || die "usage: deploy-approved.sh <store> <live_theme_id> <work_dir> <TASK> <CMT>"
for a in "$@"; do [[ "$a" == -* ]] && die "no flags accepted ($a)"; done
store="$1"; theme="$2"; work="$3"; task="$4"; cmt="$5"
[[ "$theme" =~ ^[0-9]+$ ]] || die "theme id must be numeric"
[[ "$task" =~ ^[A-Za-z0-9-]+$ && "$cmt" =~ ^[0-9.]+$ ]] || die "bad task/comment id"
[ -d "$work/.git" ] || die "$work has no git baseline"
job_dir="$(cd "$work/.." && pwd)"
for v in $(env | grep -o '^SHOPIFY_FLAG_[A-Za-z0-9_]*' || true); do unset "$v"; done
log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$job_dir/log"; }

approval="$ROOT/state/approvals/${task}_${cmt}.json"
[ -f "$approval" ] || die "no approval for $task#$cmt — a reviewer must set the task to Deploy (the watcher records it)"
approved="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).code||"")' "$approval")"
current="$(node "$DIR/review-pack.mjs" "$work" --hash-only)"
if [ "$approved" != "$current" ]; then
  log "REFUSED deploy: code $current != approved $approved"
  die "code changed after review (approved $approved, now $current) — post a new review instead"
fi

role="$(bash "$DIR/theme-info.sh" "$store" "$theme")" || die "cannot read role of theme $theme"
[ "$role" = "live" ] || die "theme $theme is '$role', not live — use theme-push.sh for drafts"
src="$(node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log(j.target_theme_id||j.source_theme_id||"")' "$job_dir/theme.json" 2>/dev/null || true)"
[ "$src" = "$theme" ] || { echo "WRONG THEME: work dir pulled from '$src', not $theme" >&2; exit 5; }
bash "$DIR/remote-check.sh" "$store" "$theme" "$work" || { rc=$?; log "REFUSED deploy (store changed since pull)"; exit $rc; }

root="$(git -C "$work" rev-list --max-parents=0 HEAD | tail -1)"
mapfile -t files < <(git -C "$work" diff --name-only "$root")
[ ${#files[@]} -gt 0 ] || die "nothing to deploy"
only=(); for f in "${files[@]}"; do only+=(--only "$f"); done

log "DEPLOY approved code $approved to LIVE $store/$theme files=${files[*]}"
shopify theme push --store "$store" --theme "$theme" --path "$work" --nodelete --no-color --allow-live "${only[@]}"
git -C "$work" -c user.name=ai-agent -c user.email=ai-agent@local commit -qam "deployed $approved to live $theme" || true
mv "$approval" "$approval.used"
log "DEPLOY done"
echo "OK: deployed reviewed code $approved (${#files[@]} file(s)) to LIVE $store/$theme"
