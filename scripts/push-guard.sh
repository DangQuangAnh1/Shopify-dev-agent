#!/usr/bin/env bash
# Checks before ANY push (draft or live). Code that is done always gets pushed somewhere — the size limit only
# decides WHERE: a big change never goes straight to a live theme (it goes to a draft copy instead).
#   bash scripts/push-guard.sh <store> <theme_id> <work_dir>
# Exit codes:
#   0  ok to push (on a draft a big change only prints a WARN — mention it in the reply)
#   5  wrong theme: this work dir was not pulled from <theme_id> → never push
#   6  too big for LIVE (> push.maxFiles files or > push.maxLines lines) → duplicate the live theme, push to the copy
#   3  store changed since the pull (from remote-check.sh) → pull again, re-apply, retry
#   1/2 errors
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MAX_FILES="$(node "$DIR/config.mjs" push.maxFiles)"   # config/agent.json → push.maxFiles
MAX_LINES="$(node "$DIR/config.mjs" push.maxLines)"   # config/agent.json → push.maxLines

[ $# -eq 3 ] || { echo "usage: push-guard.sh <store> <theme_id> <work_dir>" >&2; exit 2; }
store="$1"; theme="$2"; work="$3"
[ -d "$work/.git" ] || { echo "ERROR: $work has no git baseline" >&2; exit 2; }
job_dir="$(cd "$work/.." && pwd)"

# 1. right theme (hard stop)
src="$(node -e '
  const j = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
  console.log(j.target_theme_id || j.source_theme_id || "");' "$job_dir/theme.json" 2>/dev/null || true)"
if [ "$src" != "$theme" ]; then
  echo "WRONG THEME: $work was pulled from theme '${src:-?}', not $theme. Push from the work dir of theme $theme." >&2
  exit 5
fi

# 2. size (vs the original pull, all rounds; untracked files count as added lines)
root="$(git -C "$work" rev-list --max-parents=0 HEAD | tail -1)"
read -r files lines < <(
  { git -C "$work" diff --numstat "$root"; git -C "$work" ls-files --others --exclude-standard | while read -r f; do
      printf '%s\t0\t%s\n' "$(wc -l < "$work/$f")" "$f"; done; } |
  awk -F'\t' '{ n++; a = ($1 == "-" ? 0 : $1); d = ($2 == "-" ? 0 : $2); s += a + d } END { print n+0, s+0 }'
)
if [ "$files" -gt "$MAX_FILES" ] || [ "$lines" -gt "$MAX_LINES" ]; then
  role="$(bash "$DIR/theme-info.sh" "$store" "$theme")"
  if [ "$role" = "live" ]; then
    echo "TOO BIG FOR LIVE: $files file(s), $lines line(s) (limit $MAX_FILES / $MAX_LINES)." >&2
    echo "→ bash scripts/theme-copy.sh, pull the copy into jobs/<JOB>/draft, copy the changed files there, push to the copy." >&2
    exit 6
  fi
  echo "WARN big change on draft: $files file(s), $lines line(s) — first check it is not a reformatted file" >&2
  echo "     ('git -C $work diff --stat $root'); then push and add '- Lưu ý: thay đổi lớn …' to the reply." >&2
fi

# 3. store unchanged since pull (hard stop until re-pulled)
bash "$DIR/remote-check.sh" "$store" "$theme" "$work"
echo "GUARD OK: theme $theme, $files file(s), $lines line(s)"
