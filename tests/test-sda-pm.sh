#!/usr/bin/env bash
# Tests for the PM (sda-pm): job checklist, evidence checks, Stop / UserPromptSubmit hooks. No network, no store.
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1
AGENT="$PWD"
pass=0; fail=0
ok() { pass=$((pass+1)); }
ko() { fail=$((fail+1)); echo "  FAIL: $1"; }
expect() { # expect <want exit> <name> <cmd…>
  local want=$1 name=$2; shift 2
  out=$("$@" 2>&1); got=$?
  [ "$got" = "$want" ] && ok || ko "$name: exit $got (want $want) — ${out:0:200}"
}

T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PROJ="$T/proj"; A="$PROJ/agent"
mkdir -p "$PROJ" && git -C "$PROJ" init -q && echo a > "$PROJ/a.css" && git -C "$PROJ" add . && git -C "$PROJ" -c user.email=t@t -c user.name=t commit -qm init
mkdir -p "$A/.claude/skills" "$A/jobs" "$A/state" "$A/knowledge/projects"
cp -r "$AGENT/.claude/skills/sda-pm" "$A/.claude/skills/"
mkdir -p "$A/.claude/skills/sda-core/scripts" && cp -r "$AGENT/.claude/skills/sda-core/scripts/." "$A/.claude/skills/sda-core/scripts/"
echo "{\"projectDir\":\"$PROJ\",\"agentFolder\":\"agent\"}" > "$A/project.local.json"
PM="node $A/.claude/skills/sda-pm/scripts/pm.mjs"
stop() { echo "${1:-{\}}" | $PM hook-stop; }
intake() { echo '{}' | $PM hook-intake; }

# intake hook: reminder + baseline
out=$(intake); echo "$out" | grep -q "sda-pm" && ok || ko "intake prints reminder"
[ -f "$A/state/pm-turn.json" ] && ok || ko "intake writes baseline"

# no job, no change → stop allowed
out=$(stop); [ -z "$out" ] && ok || ko "stop allowed when nothing changed: $out"
# edit without job → blocked
echo b >> "$PROJ/a.css"
out=$(stop); echo "$out" | grep -q '"decision":"block"' && ok || ko "edit without job blocked"
# stop_hook_active → never loops
out=$(stop '{"stop_hook_active":true}'); [ -z "$out" ] && ok || ko "no block when stop_hook_active"

# start ui job
intake >/dev/null
expect 2 "bad type refused" $PM start --type nope --slug x
expect 0 "start ui" $PM start --type ui --slug "Form services" --request "style form theo figma"
JOB=$(node -e "console.log(require('$A/state/pm-active.json').job)")
J="$A/jobs/$JOB"
[ -f "$J/task.md" ] && [ -f "$J/pm.json" ] && ok || ko "job files created"
expect 3 "second start refused while open" $PM start --type question --slug y
expect 3 "intake refused while task.md has <điền>" $PM done intake
printf '# t\nyêu cầu\nfigma: link\nurl: x\nfile: a.css\n' > "$J/task.md"
expect 0 "intake done" $PM done intake
expect 3 "required step cannot be skipped" $PM skip verify --reason lười
expect 3 "learnings needs file" $PM done learnings
echo "Không có bài học phù hợp." > "$J/learnings-used.md"; expect 0 "learnings done" $PM done learnings
expect 0 "design done" $PM done design --evidence figma/x.png
expect 0 "implement done" $PM done implement
echo c >> "$PROJ/a.css"
out=$(stop); echo "$out" | grep -q "còn thiếu" && ok || ko "stop blocks with missing steps"
expect 3 "compare needs table+png" $PM done compare
printf '| điểm | figma | ours |\n|---|---|---|\n| h | 54 | 54 |\nside.png\n' > "$J/compare.md"; expect 0 "compare done" $PM done compare
expect 0 "selfcheck done" $PM done selfcheck --evidence checks.json
printf '# Verify — KHÔNG ĐẠT\nKHÔNG ĐẠT\n' > "$J/verify.md"; expect 3 "verify KHÔNG ĐẠT refused" $PM done verify --by sda-verifier
printf '# Verify — ĐẠT\nĐẠT\n' > "$J/verify.md"
expect 3 "verify without --by refused" $PM done verify
expect 0 "verify ĐẠT by sda-verifier" $PM done verify --by sda-verifier
expect 3 "learn needs task row" $PM done learn
PFX=$(node -e "console.log(require('$J/pm.json').prefix)")
mkdir -p "$A/knowledge/projects/$PFX"
printf '| Task | Việc (≤ 10 từ, không tên khách) | Loại | Mức | ET | Thực tế | Vòng sửa | Kết quả | Bài học |\n|---|---|---|---|---|---|---|---|---|\n| %s | style form | dev | vua | 1h | 60 min | 1 | handoff | — |\n' "$JOB" > "$A/knowledge/projects/$PFX/index.md"
expect 0 "learn done" $PM done learn
expect 3 "close refused before report/review" $PM close
expect 0 "review skipped with reason" $PM skip review --reason "chỉ CSS"
expect 0 "report done" $PM done report
out=$(stop); echo "$out" | grep -q "pm.mjs close" && ok || ko "stop asks to close a complete job"
expect 0 "close" $PM close
[ ! -f "$A/state/pm-active.json" ] && ok || ko "active cleared after close"

# waiting job → stop allowed
intake >/dev/null
expect 0 "start change" $PM start --type change --slug "doi text"
echo d >> "$PROJ/a.css"
expect 0 "wait" $PM wait --question "cần ET?"
out=$(stop); [ -z "$out" ] && ok || ko "stop allowed while waiting: $out"
expect 0 "resume" $PM resume

# support mode (no project.local.json) → hooks silent
rm "$A/project.local.json"
out=$(intake); [ -z "$out" ] && ok || ko "intake silent outside project mode"
out=$(stop); [ -z "$out" ] && ok || ko "stop silent outside project mode"

echo "sda pm: $pass passed, $fail failed"
[ $fail -eq 0 ]
