#!/usr/bin/env bash
# Project mode: agent cloned inside a theme project repo, edits in place, never commits/pushes, previews with the
# content of the dev and the live theme, syncs its own changes back to the main agent repo. Fake Shopify CLI.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
pass=0; fail=0
ok()  { pass=$((pass+1)); }
bad() { fail=$((fail+1)); echo "  FAIL: $*"; }
expect() { local want="$1" label="$2"; shift 2; out="$("$@" 2>&1)"; rc=$?; [ "$rc" = "$want" ] && ok || bad "$label: exit $rc (want $want) — $out"; }
gc() { git -C "$1" -c user.name=t -c user.email=t@t "${@:2}"; }

# --- main agent repo = this repo's current files, committed in a temp repo ---
MAIN="$TMP/main"; mkdir -p "$MAIN"
tar -C "$ROOT" --exclude=./node_modules --exclude=./knowledge --exclude=./jobs --exclude=./.git --exclude=./stores \
  --exclude=./project.local.json -cf - . | tar -C "$MAIN" -xf -
mkdir -p "$MAIN/knowledge/projects"
git -C "$MAIN" init -q; gc "$MAIN" add -A; gc "$MAIN" commit -qm main

# --- theme project repo ---
P="$TMP/p62"; mkdir -p "$P"/{layout,sections,snippets,templates,config,assets}
echo '<html>{{ content_for_layout }}</html>' > "$P/layout/theme.liquid"
echo 'hero' > "$P/sections/hero.liquid"; echo 'x' > "$P/snippets/x.liquid"; echo '{}' > "$P/config/settings_data.json"
cat > "$P/templates/index.json" <<'EOF'
{
  "sections": {
    "hero": {
      "type": "hero",
      "settings": {
        "heading": "BASE"
      }
    }
  },
  "order": [
    "hero"
  ]
}
EOF
echo "README" > "$P/README.md"
git -C "$P" init -q; gc "$P" add -A; gc "$P" commit -qm "add code live theme"
git clone -q "$MAIN" "$P/.shopify-dev-agent"
A="$P/.shopify-dev-agent"
PJ="node $A/.claude/skills/sda-core/scripts/project.mjs"

# --- fake shopify: themes 111 live / 222 dev, pull copies $TMP/remote/<id> ---
mkdir -p "$TMP/bin" "$TMP/remote/111/templates" "$TMP/remote/222/templates" "$TMP/remote/111/config" "$TMP/remote/111/sections"
cat > "$TMP/bin/shopify" <<'EOF'
#!/usr/bin/env bash
case "$1 $2" in
  "theme list") echo '{"themes":[{"id":"111","name":"Live","role":"live","processing":false},{"id":"222","name":"Dev","role":"unpublished","processing":false}]}' ;;
  "theme pull") th=""; path=""; a=("$@")
    for ((i=0;i<${#a[@]};i++)); do case "${a[$i]}" in --theme) th="${a[$((i+1))]}";; --path) path="${a[$((i+1))]}";; esac; done
    cp -r "$STUB_REMOTE/$th/." "$path/" ;;
  *) exit 9 ;;
esac
EOF
chmod +x "$TMP/bin/shopify"; export PATH="$TMP/bin:$PATH" STUB_REMOTE="$TMP/remote"
sed 's/"BASE"/"LIVE HEADING"/' "$P/templates/index.json" > "$TMP/remote/111/templates/index.json"
echo '{"current":{"color":"live"}}' > "$TMP/remote/111/config/settings_data.json"
echo '{"sections":{"x":{"type":"live-only-section"}},"order":["x"]}' > "$TMP/remote/111/templates/product.json"
echo 'hero' > "$TMP/remote/111/sections/hero.liquid"
sed 's/"BASE"/"DEV HEADING"/' "$P/templates/index.json" > "$TMP/remote/222/templates/index.json"

# --- setup ---
expect 10 "setup without a dev theme asks the operator" $PJ setup --store st
echo "$out" | grep -q 'ASK THE OPERATOR' && echo "$out" | grep -q '222  Dev' && ok || bad "lists the non-live themes to choose from"
[ ! -e "$A/project.local.json" ] && [ ! -e "$P/theme-guide.md" ] && ok || bad "nothing written before the dev theme is chosen"
expect 7 "live theme refused as dev theme" $PJ setup --store st --dev-theme 111
expect 0 "setup" $PJ setup --store st --dev-theme 222
G="$P/theme-guide.md"
grep -q 'Store : st (st.myshopify.com)' "$G" && ok || bad "guide: store line"
grep -q 'ID 222, unpublished' "$G" && grep -q 'Theme : Dev' "$G" && ok || bad "guide: dev theme name/id/role"
grep -q 'Live  : Live .*ID 111, live).*KHÔNG push' "$G" && ok || bad "guide: live theme + KHÔNG push"
grep -q 'shopify theme push --store st --theme 222' "$G" && ok || bad "guide: push command for the dev theme"
grep -q 'shopify theme pull --store st --theme 111 --path' "$G" && ok || bad "guide: live pull into its own folder"
grep -q 'shopify theme pull --store st --live$' "$G" && ok || bad "guide: live pull with --live"
grep -q 'theme push --store st --theme 111' "$G" && bad "guide must never push to live" || ok
grep -qx '/theme-guide.md' "$P/.git/info/exclude" && ok || bad "guide excluded from project git"
grep -qx '/.shopify-dev-agent/' "$P/.git/info/exclude" && ok || bad "agent folder excluded in .git/info/exclude"
[ -z "$(git -C "$P" status --porcelain)" ] && ok || bad "project git sees nothing of the agent ($(git -C "$P" status --porcelain))"
grep -q "\"$P\"" "$A/.claude/settings.local.json" && ok || bad "settings.local.json additionalDirectories has the project"
grep -q '"learningsRepoPath"' "$A/project.local.json" && grep -q "$MAIN/knowledge" "$A/project.local.json" && ok || bad "lessons go to the main store"
[ "$(cd "$A" && node .claude/skills/sda-core/scripts/config.mjs learnings.repoPath)" = "$MAIN/knowledge" ] && ok || bad "config learnings.repoPath = main store"
# launcher at the project root (open Claude Code in the project folder)
RS="$P/.claude/settings.local.json"
grep -q 'CLAUDE_PROJECT_DIR=\\"$CLAUDE_PROJECT_DIR/.shopify-dev-agent\\"' "$RS" && grep -q '.shopify-dev-agent/.claude/hooks/guard-shopify.sh' "$RS" && ok || bad "root settings: hook points into the agent folder"
grep -q 'Edit(/.shopify-dev-agent/scripts/\*\*)' "$RS" && grep -q 'Edit(/.claude/settings.local.json)' "$RS" && ok || bad "root settings: deny paths rewritten"
grep -q 'name: sda-dev-task' "$P/.claude/skills/sda-dev-task/SKILL.md" && grep -q '.shopify-dev-agent/.claude/skills/sda-dev-task/SKILL.md' "$P/.claude/skills/sda-dev-task/SKILL.md" && ok || bad "skill wrapper"
grep -q '.shopify-dev-agent/.claude/commands/xu-ly-dev.md' "$P/.claude/commands/xu-ly-dev.md" && grep -q 'argument-hint' "$P/.claude/commands/xu-ly-dev.md" && ok || bad "command wrapper"
grep -q '^@.shopify-dev-agent/CLAUDE.md' "$P/CLAUDE.local.md" && grep -q 'cd .shopify-dev-agent' "$P/CLAUDE.local.md" && ok || bad "CLAUDE.local.md imports the agent rules"
[ -z "$(git -C "$P" status --porcelain)" ] && ok || bad "launcher files are git-excluded ($(git -C "$P" status --porcelain | head -3))"
mkdir -p "$P/.claude/skills/estimate"; echo "mine" > "$P/.claude/skills/estimate/SKILL.md"
expect 0 "setup again (idempotent)" $PJ setup
[ "$(cat "$P/.claude/skills/estimate/SKILL.md")" = mine ] && ok || bad "an existing non-generated skill is not overwritten"
echo "$out" | grep -q 'NOT overwritten.*estimate' && ok || bad "setup reports the skipped file"
[ "$(grep -c '^/.claude/skills/sda-core/$' "$P/.git/info/exclude")" = 1 ] && ok || bad "exclude lines not duplicated"
rm -rf "$P/.claude/skills/estimate"; $PJ setup >/dev/null 2>&1
[ "$(grep -c '^/.shopify-dev-agent/$' "$P/.git/info/exclude")" = 1 ] && ok || bad "exclude line once"

# --- task: Ánh had an uncommitted edit before the task; it must not count ---
echo "anh's edit" >> "$P/snippets/x.liquid"
J="$A/jobs/T-1"
expect 0 "start" $PJ start "$J"
base1="$(node -e 'console.log(require(process.argv[1]).baselineTree)' "$J/project.json")"
expect 0 "start again keeps baseline" $PJ start "$J"
[ "$(node -e 'console.log(require(process.argv[1]).baselineTree)' "$J/project.json")" = "$base1" ] && ok || bad "baseline unchanged"
echo 'promo' > "$P/sections/promo.liquid"
echo 'hero v2' > "$P/sections/hero.liquid"
python3 - "$P/templates/index.json" <<'EOF'
import sys; p=sys.argv[1]; s=open(p).read()
s=s.replace('  "order": [\n    "hero"\n  ]','  "order": [\n    "hero",\n    "promo"\n  ]')
s=s.replace('    }\n  },\n  "order"','    },\n    "promo": {\n      "type": "promo"\n    }\n  },\n  "order"')
open(p,'w').write(s)
EOF
expect 0 "diff" $PJ diff "$J"
grep -q 'sections/promo.liquid' "$J/fix.diff" && grep -q 'templates/index.json' "$J/fix.diff" && ok || bad "diff has the task's files"
grep -q 'snippets/x.liquid' "$J/fix.diff" && bad "Ánh's earlier edit must not be in the task diff" || ok
grep -q 'shopify-dev-agent' "$J/fix.diff" && bad "agent files must not be in the diff" || ok

C="node $A/.claude/skills/sda-core/scripts/classify.mjs"
expect 0 "classify (project mode, no --work)" $C "$J" --store st --type custom-feature --level nho --files ""
node -e 'const c=require(process.argv[1]);process.exit(c.evidence.files.length===3?0:1)' "$J/classify.json" && ok || bad "classify counted 3 task files"
expect 9 "dev-guard refuses any push in project mode" node "$A/.claude/skills/sda-core/scripts/dev-guard.mjs" st 222 "$J"
expect 0 "project guard ok" $PJ guard "$J"

# --- preview with live / dev content ---
expect 0 "preview live" $PJ preview "$J" --content live
L="$J/preview-live/templates/index.json"
grep -q 'LIVE HEADING' "$L" && grep -q '"promo"' "$L" && ok || bad "live content + task's new section merged ($(tr -d '\n ' < "$L"))"
grep -q 'promo' "$J/preview-live/sections/promo.liquid" && ok || bad "task's new section file in preview"
grep -q '"live"' "$J/preview-live/config/settings_data.json" && ok || bad "live settings_data used"
[ ! -e "$J/preview-live/templates/product.json" ] && ok || bad "template with a section the code lacks is skipped"
grep -q 'live-only-section' "$J/preview-live.json" && ok || bad "skip recorded"
[ ! -e "$J/preview-live/README.md" ] && [ ! -e "$J/preview-live/.shopify-dev-agent" ] && ok || bad "only theme folders copied"
grep -q 'hero v2' "$J/preview-live/sections/hero.liquid" && ok || bad "code is the project's current code"
expect 0 "preview dev" $PJ preview "$J" --content dev
grep -q 'DEV HEADING' "$J/preview-dev/templates/index.json" && grep -q '"promo"' "$J/preview-dev/templates/index.json" && ok || bad "dev content + task edit"
[ -z "$(git -C "$P" status --porcelain -- templates sections | grep -v 'promo\|index.json\|hero.liquid')" ] && ok || bad "preview never writes into the project"
grep -q 'LIVE HEADING\|DEV HEADING' "$P/templates/index.json" && bad "project JSON untouched by preview" || ok
[ "$(git -C "$P" rev-list --count HEAD)" = 1 ] && ok || bad "no commit in the project"

# --- handoff requires both previews ---
rm -f "$J/preview-dev.json"
echo '{"x":1}' > "$J/checks.json"; echo "Verdict: PASS" > "$J/verify.md"; echo r > "$J/review.md"; echo n > "$J/tester-notes.md"; echo p > "$J/pms-reply.md"; : > "$J/after-desktop.png"; echo '{"task":"T-1"}' > "$J/learn.json"
expect 1 "handoff without dev preview" node "$A/.claude/skills/sda-core/scripts/handoff.mjs" "$J"
grep -q 'preview-dev.json' "$J/handoff.md" && ok || bad "handoff names the missing dev preview"
$PJ preview "$J" --content dev >/dev/null 2>&1
expect 0 "handoff complete" node "$A/.claude/skills/sda-core/scripts/handoff.mjs" "$J"
grep -q 'Project:' "$J/handoff.md" && ok || bad "handoff shows project mode"

# --- agent-sync: a skill edit made in the project copy goes to the main repo's working tree ---
S="node $A/.claude/skills/sda-core/scripts/agent-sync.mjs"
echo "- learned in project" >> "$A/.claude/skills/sda-classify/SKILL.md"
echo "new" > "$A/.claude/skills/sda-classify/notes.md"
expect 0 "sync status" $S status
echo "$out" | grep -q 'sda-classify/SKILL.md' && ok || bad "status lists the edit"
echo "$out" | grep -q 'jobs/' && bad "runtime data never synced" || ok
expect 0 "to-main" $S to-main
grep -q 'learned in project' "$MAIN/.claude/skills/sda-classify/SKILL.md" && [ -f "$MAIN/.claude/skills/sda-classify/notes.md" ] && ok || bad "main has the changes"
[ "$(git -C "$MAIN" rev-list --count HEAD)" = 1 ] && ok || bad "main not committed by sync"
expect 5 "from-main refused before main commits" $S from-main
gc "$MAIN" add -A; gc "$MAIN" commit -qm "from project"
echo "main-only change" >> "$MAIN/README.md"; gc "$MAIN" commit -qam "other"
expect 0 "from-main after commit" $S from-main
[ -z "$(git -C "$A" status --porcelain)" ] && ok || bad "copy clean after from-main ($(git -C "$A" status --porcelain))"
grep -q 'main-only change' "$A/README.md" && ok || bad "copy got the main's other commits"
expect 2 "agent-sync refuses in the main repo" node "$MAIN/.claude/skills/sda-core/scripts/agent-sync.mjs" to-main --main "$MAIN"

echo "sda project: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
