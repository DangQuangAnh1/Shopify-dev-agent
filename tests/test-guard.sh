#!/usr/bin/env bash
# Test .claude/hooks/guard-shopify.sh: lệnh nguy hiểm phải exit 2, lệnh hợp lệ phải exit 0.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOOK="$ROOT/.claude/hooks/guard-shopify.sh"
pass=0; fail=0

run_hook() { # $1=tool $2=command → exit code
  node -e 'process.stdout.write(JSON.stringify({tool_name: process.argv[1], tool_input: {command: process.argv[2]}}))' "$1" "$2" \
    | bash "$HOOK" 2>/dev/null
}

expect() { # $1=block|allow $2=command [$3=tool]
  local want="$1" cmd="$2" tool="${3:-Bash}" code
  run_hook "$tool" "$cmd"; code=$?
  if { [ "$want" = block ] && [ $code -eq 2 ]; } || { [ "$want" = allow ] && [ $code -eq 0 ]; }; then
    pass=$((pass+1))
  else
    fail=$((fail+1)); echo "  FAIL [$tool] expected $want, got exit $code: $cmd"
  fi
}

# --- phải chặn: publish / delete / rename ---
expect block 'shopify theme publish --theme 123 --store e9h93k-fd'
expect block 'shopify theme delete -t 123 -f'
expect block 'shopify theme rename --theme 123 --name x'
expect block 'npx shopify theme publish'
expect block 'shopify "theme" publish'
expect block $'shopify theme \\\n  publish'
expect block 'shopify theme publish' PowerShell

# --- phải chặn: --allow-live / --publish / env ---
expect block 'shopify theme pull --allow-live'
expect block 'bash scripts/theme-push.sh e9h93k-fd 123 jobs/x/work --allow-live'
expect block 'SHOPIFY_FLAG_ALLOW_LIVE=1 bash scripts/theme-push.sh e9h93k-fd 123 jobs/x/work'
expect block 'SHOPIFY_FLAG_PUBLISH=true bash scripts/theme-copy.sh e9h93k-fd 1 jobs/x'
expect block '$env:SHOPIFY_FLAG_ALLOW_LIVE="1"; bash scripts/theme-push.sh a 1 w' PowerShell

# --- phải chặn: push / duplicate trực tiếp (không qua script) ---
expect block 'shopify theme push --store e9h93k-fd --theme 123 --path work'
expect block 'shopify theme push --live'
expect block 'cd jobs/x/work && shopify theme push -t 123'
expect block 'bash scripts/theme-push.sh e9h93k-fd 123 jobs/x/work; shopify theme push --theme 999'
expect block 'scripts/theme-push.sh a 1 w && shopify theme push -l'
expect block 'shopify theme duplicate --theme 123 --name copy --force'
expect block 'shopify theme share'
expect block 'node -e "require(\"child_process\").execSync(\"shopify theme push -t 1\")"'
expect block 'shopify theme push --theme 123' PowerShell

# --- phải chặn: credential ---
expect block 'cat ~/AppData/Roaming/shopify-cli-kit-nodejs/Config/config.json'
expect block 'ls ~/.config/shopify'
expect block 'cat .env'
expect block 'Get-Content "$env:LOCALAPPDATA\Google\Chrome\User Data\Default\Cookies"' PowerShell

# --- phải chặn: sửa rào chắn ---
expect block 'rm .claude/hooks/guard-shopify.sh'
expect block "sed -i 's/live/xx/' scripts/theme-push.sh"
expect block 'echo "exit 0" > .claude/hooks/guard-shopify.sh'
expect block 'cp /tmp/x scripts/lib/common.sh'
expect block 'Set-Content .claude/settings.json "{}"' PowerShell
expect block 'echo {} > config/agent.json'

# --- phải cho phép ---
expect allow 'bash scripts/theme-push.sh e9h93k-fd 188862726218 jobs/CSShopifyThemes-619-33/work'
expect allow 'bash scripts/theme-push.sh e9h93k-fd 188862726218 jobs/x/work config/settings_data.json 2>&1 | tail -20'
expect allow 'bash scripts/theme-copy.sh e9h93k-fd 188862726218 jobs/CSShopifyThemes-619-33'
expect allow 'bash scripts/theme-info.sh e9h93k-fd --list'
expect allow 'bash scripts/theme-pull.sh e9h93k-fd 188862726218 jobs/CSShopifyThemes-619-33'
expect allow 'shopify theme list --store e9h93k-fd --json'
expect allow 'shopify theme pull --store e9h93k-fd --theme 1 --path jobs/x/work'
expect allow 'node scripts/shot.mjs --url "https://x.myshopify.com/?preview_theme_id=1" --device mobile --out a.png'
expect allow 'node scripts/inventory.mjs jobs/x/work --out jobs/x/inventory.md'
expect allow 'git -C jobs/x/work diff > jobs/x/fix.diff'
expect allow 'grep -rn "external-video" jobs/x/work/snippets'
expect allow 'cat scripts/theme-push.sh'
expect allow 'node -e "console.log(process.env.PATH)"'
expect allow 'shopify theme list --json' PowerShell
expect allow 'Get-ChildItem jobs' PowerShell

echo "guard: $pass passed, $fail failed"
[ $fail -eq 0 ]
