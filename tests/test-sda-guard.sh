#!/usr/bin/env bash
# Guard rails of the dev agent that live in protected files (applied by the operator from docs/sda-protected.patch):
# hook blocks app deploy/release/config push and edits of the dev agent's own guards; settings deny the same.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
H="$ROOT/.claude/hooks/guard-shopify.sh"
pass=0; fail=0
ok()  { pass=$((pass+1)); }
bad() { fail=$((fail+1)); echo "  FAIL: $*"; }
run() { node -e 'process.stdout.write(JSON.stringify({tool_input:{command:process.argv[1]}}))' "$1" | bash "$H" >/dev/null 2>&1; }
blocked() { run "$1" && bad "should block: $1" || ok; }
allowed() { run "$1" && ok || bad "should allow: $1"; }

if ! grep -q 'app deploy/release/config push' "$H"; then
  echo "  docs/sda-protected.patch is not applied yet (operator: git apply docs/sda-protected.patch)"
  echo "sda guard: 0 passed, 1 failed"; exit 1
fi
blocked "shopify app deploy"
blocked "shopify app deploy --force"
blocked "shopify  app   release --version v1"
blocked "shopify app config push"
blocked "npx shopify app:deploy"
allowed "shopify app dev --store dev-store"
allowed "shopify app info"
blocked "sed -i s/7/0/ .claude/skills/sda-core/scripts/dev-guard.mjs"
blocked "echo x > .claude/skills/sda-core/scripts/classify.mjs"
blocked "sed -i s/a/b/ .claude/skills/sda-core/scripts/lib/root.mjs"
allowed "node .claude/skills/sda-core/scripts/dev-guard.mjs st 222 jobs/X-1"
allowed "node .claude/skills/sda-core/scripts/classify.mjs jobs/X-1 --store s --type figma-build --level nho --files a"

blocked "echo {} > project.local.json"
allowed "git commit -m x"   # outside project mode the support flow may commit its own work dirs

# Project mode: project.local.json at the agent root (CLAUDE_PROJECT_DIR)
PD="$(mktemp -d)"; echo '{}' > "$PD/project.local.json"
runp() { node -e 'process.stdout.write(JSON.stringify({tool_input:{command:process.argv[1]}}))' "$1" | CLAUDE_PROJECT_DIR="$PD" bash "$H" >/dev/null 2>&1; }
pblocked() { runp "$1" && bad "project mode should block: $1" || ok; }
pallowed() { runp "$1" && ok || bad "project mode should allow: $1"; }
pblocked "git push"
pblocked "git -C .. push origin P62-16"
pblocked "git commit -am fix"
pblocked "git -C /home/u/p62 commit -m fix"
pblocked "git stash"
pblocked "git checkout -- sections/hero.liquid"
pblocked "git -C .. reset --hard"
pblocked "git -C .. switch -c P62-17"
pblocked "bash scripts/theme-push.sh st 222 jobs/T-1/work"
pblocked "bash scripts/live-push.sh st 111 jobs/T-1/work"
pblocked "bash scripts/theme-copy.sh st 111 jobs/T-1"
pblocked "node scripts/ref-theme.mjs --theme eurus"
pallowed "git status"
pallowed "git -C .. diff"
pallowed "git -C .. log --oneline -5"
pallowed "git -C jobs/T-1/content-live/work status"
pallowed "git -C /home/u/main/knowledge commit -m learn"
pallowed "shopify theme dev --store st --path jobs/T-1/preview-live --port 9293"
pallowed "node .claude/skills/sda-core/scripts/project.mjs preview jobs/T-1 --content live"
pallowed "node .claude/skills/sda-core/scripts/agent-sync.mjs to-main"
pallowed "bash scripts/theme-pull.sh st 111 jobs/T-1/content-live"
# launcher: Claude opened at the project root → agent-relative paths only from the agent folder
PRJ="$(mktemp -d)"; AG="$PRJ/.shopify-dev-agent"; mkdir -p "$AG"; echo '{}' > "$AG/project.local.json"
runc() { node -e 'process.stdout.write(JSON.stringify({cwd:process.argv[2],tool_input:{command:process.argv[1]}}))' "$1" "$2" | CLAUDE_PROJECT_DIR="$AG" bash "$H" >/dev/null 2>&1; }
runc "node .claude/skills/sda-core/scripts/project.mjs start jobs/T-1" "$PRJ" && bad "relative agent command from the project root must be blocked" || ok
runc "bash scripts/theme-pull.sh st 1 jobs/T-1/content-live" "$PRJ" && bad "scripts/ from the project root must be blocked" || ok
runc "node .claude/skills/sda-core/scripts/project.mjs start jobs/T-1" "$AG" && ok || bad "same command from the agent folder allowed"
runc "git status" "$PRJ" && ok || bad "plain commands from the project root allowed"
runc "ls sections" "$PRJ" && ok || bad "project paths from the project root allowed"
rm -rf "$PD" "$PRJ"

S="$ROOT/.claude/settings.json"
for rule in 'Edit(/.claude/skills/sda-core/scripts/dev-guard.mjs)' 'Bash(shopify app deploy:*)' 'Bash(git -C knowledge push:*)'; do
  node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1]));process.exit(s.permissions.deny.includes(process.argv[2])?0:1)' "$S" "$rule" && ok || bad "settings deny $rule"
done
for rule in 'Bash(node .claude/skills/sda-core/scripts/dev-guard.mjs:*)' 'Bash(node .claude/skills/sda-figma-build/figma-theme/scripts/figma/*:*)'; do
  node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1]));process.exit(s.permissions.allow.includes(process.argv[2])?0:1)' "$S" "$rule" && ok || bad "settings allow $rule"
done
grep -q "xu-ly-dev" "$ROOT/scripts/pms-watch.mjs" && ok || bad "watcher routes dev.projects to /xu-ly-dev"

echo "sda guard: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
