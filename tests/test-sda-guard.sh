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
