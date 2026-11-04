#!/usr/bin/env bash
# Download a Google Drive file or folder from a request link into a local dir via rclone (same "gdrive" remote as
# drive-upload.sh). Prints one downloaded path per line.
#   bash scripts/drive-download.sh <drive link | file id> <dir>
# Links: .../file/d/<id>/..., ...open?id=<id>, ...uc?id=<id>, .../folders/<id> (folder = all files inside, not recursive).
# The rclone account must be able to open the file (shared with it, or "anyone with the link").
# Never read or print rclone.conf (it holds the OAuth token).
set -euo pipefail

REMOTE="${DRIVE_REMOTE:-gdrive}"
[ $# -ge 2 ] || { echo "usage: drive-download.sh <drive link | id> <dir>" >&2; exit 2; }
link="$1"; dir="$2"
[ -n "${LOCALAPPDATA:-}" ] && PATH="$PATH:$(cygpath -u "$LOCALAPPDATA" 2>/dev/null || echo "$LOCALAPPDATA")/Microsoft/WinGet/Links"
command -v rclone >/dev/null || { echo "ERROR: rclone not installed" >&2; exit 1; }

kind=file
if [[ "$link" =~ /folders/([A-Za-z0-9_-]{10,}) ]]; then id="${BASH_REMATCH[1]}"; kind=folder
elif [[ "$link" =~ /d/([A-Za-z0-9_-]{10,}) ]]; then id="${BASH_REMATCH[1]}"
elif [[ "$link" =~ [?\&]id=([A-Za-z0-9_-]{10,}) ]]; then id="${BASH_REMATCH[1]}"
elif [[ "$link" =~ ^[A-Za-z0-9_-]{10,}$ ]]; then id="$link"
else echo "ERROR: not a Google Drive file/folder link: $link" >&2; exit 2; fi

mkdir -p "$dir"
before="$(ls -1 "$dir" 2>/dev/null | sort)"
if [ "$kind" = folder ]; then
  rclone copy "$REMOTE:" "$dir" --drive-root-folder-id "$id" --max-depth 1 \
    || { echo "ERROR: cannot read Drive folder $id (not shared with the rclone account?)" >&2; exit 1; }
else
  rclone backend copyid "$REMOTE:" "$id" "$dir/" \
    || { echo "ERROR: cannot read Drive file $id (not shared with the rclone account?)" >&2; exit 1; }
fi
after="$(ls -1 "$dir" | sort)"
new="$(comm -13 <(echo "$before") <(echo "$after"))"
[ -n "$new" ] || { echo "ERROR: nothing new downloaded into $dir" >&2; exit 1; }
while IFS= read -r f; do echo "$dir/$f"; done <<< "$new"
