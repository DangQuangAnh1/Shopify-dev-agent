#!/usr/bin/env bash
# Upload a result image to the team Drive folder via rclone and print its view link.
#   bash scripts/drive-upload.sh <file> [name-on-drive]
# Needs an rclone remote named "gdrive" (type drive, scope "drive") set up once by the operator.
# Never read or print rclone.conf (it holds the OAuth token).
set -euo pipefail

FOLDER_ID="$(node "$(dirname "${BASH_SOURCE[0]}")/config.mjs" drive.resultsFolderId)"   # config/agent.json → drive.resultsFolderId
REMOTE="${DRIVE_REMOTE:-gdrive}"

[ $# -ge 1 ] || { echo "usage: drive-upload.sh <file> [name]" >&2; exit 2; }
file="$1"; name="${2:-$(basename "$file")}"
[ -f "$file" ] || { echo "ERROR: no file $file" >&2; exit 1; }
# winget puts rclone in WinGet\Links, which older shells may not have on PATH yet.
[ -n "${LOCALAPPDATA:-}" ] && PATH="$PATH:$(cygpath -u "$LOCALAPPDATA" 2>/dev/null || echo "$LOCALAPPDATA")/Microsoft/WinGet/Links"
command -v rclone >/dev/null || { echo "ERROR: rclone not installed" >&2; exit 1; }

opts=(--drive-root-folder-id "$FOLDER_ID")
rclone copyto "$file" "$REMOTE:$name" "${opts[@]}"
id="$(rclone lsjson "$REMOTE:$name" "${opts[@]}" --no-modtime --no-mimetype | node -e '
  let s=""; process.stdin.on("data",d=>s+=d).on("end",()=>{ const a=JSON.parse(s); if(!a[0]?.ID) process.exit(1); console.log(a[0].ID); });')" \
  || { echo "ERROR: uploaded but could not read file id" >&2; exit 1; }
echo "https://drive.google.com/file/d/$id/view"
