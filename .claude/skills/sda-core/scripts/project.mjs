#!/usr/bin/env node
// Project mode: the agent lives in a sub-folder of a theme project repo (e.g. <project>/.shopify-dev-agent/) and edits the
// project's files IN PLACE. It never commits, never `git push`es and never pushes a theme; it proves the change works
// with the content of BOTH the dev theme and the live theme through `shopify theme dev` (temporary preview theme).
//
//   node .claude/skills/sda-core/scripts/project.mjs setup --store <store> --dev-theme <id> [--project <dir>] [--main <main agent repo>]   (operator, once)
//   node .claude/skills/sda-core/scripts/project.mjs info
//   node .claude/skills/sda-core/scripts/project.mjs start   jobs/<JOB> [--project <dir>]   record the baseline (task start)
//   node .claude/skills/sda-core/scripts/project.mjs diff    jobs/<JOB>                     → jobs/<JOB>/fix.diff + stat
//   node .claude/skills/sda-core/scripts/project.mjs guard   jobs/<JOB>                     level + size limits (exit 8 / 6)
//   node .claude/skills/sda-core/scripts/project.mjs preview jobs/<JOB> --content dev|live [--theme <id>] [--store <s>]
//        → jobs/<JOB>/preview-<content>/ = project code + that theme's content JSON (+ the task's JSON edits merged in),
//          report preview-<content>.json, and the `shopify theme dev` command to run it.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { config } from './config.mjs';
import { ROOT } from './lib/root.mjs';
import { changes, projectInfo, showFile, worktreeTree } from './lib/baseline.mjs';
import { contentFiles, usableWith } from './lib/theme-json.mjs';
import { topJob, approvalOf, checkLevel, checkSize } from './lib/limits.mjs';

const THEME_DIRS = ['assets', 'blocks', 'config', 'layout', 'locales', 'sections', 'snippets', 'templates'];
const LOCAL = join(ROOT, 'project.local.json');
const die = (code, msg) => { console.error(msg); process.exit(code); };
const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

const [cmd, ...rest] = process.argv.slice(2);
const pos = []; const opt = {};
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith('--')) { opt[rest[i].slice(2)] = rest[i + 1]; i++; } else pos.push(rest[i]);
}
const local = () => (existsSync(LOCAL) ? readJson(LOCAL) : {});

function themeProject(dir) {
  const d = resolve(dir);
  let top;
  try { top = git(d, 'rev-parse', '--show-toplevel').trim(); } catch { die(2, `${d} is not a git repository`); }
  if (resolve(top) !== d) die(2, `${d} is not the root of its git repository (${top})`);
  if (!existsSync(join(d, 'layout', 'theme.liquid'))) die(2, `${d} has no layout/theme.liquid — not a Shopify theme project`);
  return d;
}
const projectDirOf = () => themeProject(opt.project || local().projectDir || dirname(ROOT));

function jobArg() {
  const j = pos[0];
  if (!j) die(2, `usage: project.mjs ${cmd} jobs/<JOB> …`);
  mkdirSync(j, { recursive: true });
  return topJob(resolve(j));
}

// ---------- themes of the store ----------
function themeList(store) {
  const r = spawnSync('shopify', ['theme', 'list', '--store', store, '--json', '--no-color'], { encoding: 'utf8' });
  if (r.status !== 0) die(2, `shopify theme list failed (CLI login? access to ${store}?): ${(r.stderr || '').trim().split('\n')[0]}`);
  const j = JSON.parse(r.stdout);
  return (Array.isArray(j) ? j : j.themes || []).map((t) => ({ id: String(t.id), name: t.name, role: t.role })); // CLI 5: {"themes":[…]}
}
const storeHandle = (s) => String(s).replace(/^https?:\/\//, '').replace(/\.myshopify\.com.*$/, '').replace(/\/.*$/, '');

// Guide for the operator, written on the first run in a project: <project>/theme-guide.md (local, git-excluded).
function writeGuide(projectDir, store, dev, live) {
  const h = storeHandle(store);
  const pad = (s, n) => (s + ' '.repeat(n)).slice(0, Math.max(n, s.length));
  const text = `# Theme guide — ${h}

\`\`\`
Store : ${h} (${h}.myshopify.com)
Theme : ${pad(dev.name, 18)} (ID ${dev.id}, ${dev.role})   <- theme dev: code + push vào đây
Live  : ${pad(live.name, 18)} (ID ${live.id}, live)   -> KHÔNG push vào theme này
\`\`\`

## Theme dev — ${dev.name} (${dev.id})
\`\`\`
# Pull theme dev về thư mục hiện tại
shopify theme pull --store ${h} --theme ${dev.id}

# Push code lên theme dev
shopify theme push --store ${h} --theme ${dev.id}

# Xem trước code local (theme tạm, không đụng theme dev/live)
shopify theme dev --store ${h}
\`\`\`

## Theme live — ${live.name} (${live.id}) — KHÔNG push
\`\`\`
# Chỉ pull để xem / so sánh (vào thư mục riêng, không đè code project)
shopify theme pull --store ${h} --theme ${live.id} --path ../live-${live.id}

# Pull theme live (theme đang published, không cần ID) về thư mục hiện tại — ghi đè code project, commit trước
shopify theme pull --store ${h} --live
\`\`\`
Không chạy \`shopify theme push\` với theme ${live.id}. Thay đổi lên live do người duyệt và deploy.

## Agent (Shopify Dev Agent) trong project này
- Agent ở \`.shopify-dev-agent/\`, mở Claude Code trong thư mục đó.
- Agent sửa file ngay trong project, không commit, không git push, không push theme.
- Agent kiểm tra với nội dung của cả theme dev (${dev.id}) và theme live (${live.id}) qua \`shopify theme dev\`.

Tạo bởi \`project.mjs setup\` lúc ${new Date().toISOString().slice(0, 16).replace('T', ' ')}. Theme dev đổi → chạy lại setup với \`--dev-theme <id>\`.
`;
  writeFileSync(join(projectDir, 'theme-guide.md'), text);
}

// ---------- launcher: run Claude Code from the PROJECT ROOT with the agent's rules ----------
// Claude Code only loads `.claude/` (settings, hooks, skills, commands, agents) and memory of the folder it is opened in.
// To open `<project>/` directly, setup writes thin local files there (all git-excluded, never committed):
//   .claude/settings.local.json  agent permissions + hooks, paths rewritten to <rel>/…
//   .claude/skills|commands|agents/<name>  wrappers that point to the real file in <rel>/.claude/… (no symlinks → Windows ok)
//   CLAUDE.local.md              imports <rel>/CLAUDE.md + "cd <rel> before any agent command"
const MARK = 'sda-launcher: generated by project.mjs setup — do not edit, re-run setup';

function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { fm: '', body: text };
  return { fm: m[1], body: text.slice(m[0].length) };
}
// Keep only the keys Claude Code reads for discovery (multi-line values included).
function pickKeys(fm, keys) {
  const out = []; let keep = false;
  for (const line of fm.split('\n')) {
    const k = (line.match(/^([A-Za-z_-]+):/) || [])[1];
    if (k) keep = keys.includes(k);
    if (keep) out.push(line);
  }
  return out.join('\n');
}

function installLauncher(projectDir, rel) {
  const written = []; const skipped = [];
  const agentClaude = join(ROOT, '.claude');
  const rootClaude = join(projectDir, '.claude');
  const ours = (p) => existsSync(p) && readFileSync(p, 'utf8').includes(MARK);
  const put = (p, text) => {
    if (existsSync(p) && !ours(p)) { skipped.push(relative(projectDir, p)); return; }
    mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); written.push(relative(projectDir, p).split('\\').join('/'));
  };
  const readDir = (d) => (existsSync(d) ? readdirSync(d) : []);

  // skills
  for (const dir of readDir(join(agentClaude, 'skills'))) {
    const src = join(agentClaude, 'skills', dir, 'SKILL.md');
    if (!existsSync(src)) continue;
    const { fm } = frontmatter(readFileSync(src, 'utf8'));
    put(join(rootClaude, 'skills', dir, 'SKILL.md'), `---\n${pickKeys(fm, ['name', 'description', 'when_to_use', 'argument-hint', 'disable-model-invocation', 'user-invocable'])}\n---\n<!-- ${MARK} -->\n`
      + `Real skill: \`${rel}/.claude/skills/${dir}/SKILL.md\` — Read it now and follow it exactly.\n`
      + `Its paths are relative to the agent folder \`${rel}/\` (Bash: \`cd ${rel}\` first); its own files (references,\n`
      + `scripts, agents) are under \`${rel}/.claude/skills/${dir}/\`. Arguments: $ARGUMENTS\n`);
  }
  // commands
  for (const f of readDir(join(agentClaude, 'commands')).filter((x) => x.endsWith('.md'))) {
    const { fm } = frontmatter(readFileSync(join(agentClaude, 'commands', f), 'utf8'));
    put(join(rootClaude, 'commands', f), `---\n${pickKeys(fm, ['description', 'argument-hint'])}\n---\n<!-- ${MARK} -->\n`
      + `First Bash call: \`cd ${rel}\` (the agent folder). Then Read \`${rel}/.claude/commands/${f}\` and follow it with:\n\n$ARGUMENTS\n`);
  }
  // subagents
  for (const f of readDir(join(agentClaude, 'agents')).filter((x) => x.endsWith('.md'))) {
    const { fm } = frontmatter(readFileSync(join(agentClaude, 'agents', f), 'utf8'));
    put(join(rootClaude, 'agents', f), `---\n${pickKeys(fm, ['name', 'description', 'tools', 'model'])}\n---\n<!-- ${MARK} -->\n`
      + `Read \`${rel}/.claude/agents/${f}\` and follow it exactly as your instructions. Paths in it are relative to \`${rel}/\`.\n`);
  }
  // memory
  const mem = join(projectDir, 'CLAUDE.local.md');
  const memText = `<!-- ${MARK} -->\n# Shopify Dev Agent — project mode (local, not committed)\n`
    + `This folder is a Shopify theme project; the agent lives in \`${rel}/\` (skill sda-core "Project mode", \`theme-guide.md\`).\n`
    + `- FIRST Bash call of every session and every subagent: \`cd ${rel}\`. All agent paths (\`jobs/\`, \`scripts/\`,\n`
    + `  \`.claude/skills/…/scripts\`, \`config/\`) are relative to that folder; the hook blocks them from anywhere else.\n`
    + `- Project files are edited in place: \`${projectDir}/…\` (from the agent folder: \`../…\`). No commit, no git push, no theme push.\n`
    + `- Skills / commands at the project root are wrappers: the real files are under \`${rel}/.claude/\`.\n\n@${rel}/CLAUDE.md\n`;
  if (!existsSync(mem) || ours(mem)) put(mem, memText);
  else skipped.push('CLAUDE.local.md (exists, not generated — add the import yourself)');
  // settings: agent permissions + hooks, paths rewritten
  const agentSettings = readJson(join(agentClaude, 'settings.json'));
  const pre = (r) => r.replace(/^(Edit|Write|Read)\(\/(?!\/)/, `$1(/${rel}/`).replace(/^(Edit|Write|Read)\(\.\//, `$1(./${rel}/`);
  const hooks = JSON.parse(JSON.stringify(agentSettings.hooks || {}));
  for (const list of Object.values(hooks)) {
    for (const h of list) {
      for (const c of h.hooks || []) {
        c.command = `CLAUDE_PROJECT_DIR="$CLAUDE_PROJECT_DIR/${rel}" ${c.command.replaceAll('$CLAUDE_PROJECT_DIR/', `$CLAUDE_PROJECT_DIR/${rel}/`)}`;
      }
    }
  }
  const sp = join(rootClaude, 'settings.local.json');
  const gen = {
    permissions: {
      allow: agentSettings.permissions?.allow || [],
      ask: agentSettings.permissions?.ask || [],
      deny: [...(agentSettings.permissions?.deny || []).map(pre), 'Edit(/.claude/settings.local.json)', 'Edit(/CLAUDE.local.md)'],
    },
    hooks,
  };
  const prevGen = !!local().launcher?.settingsGenerated;
  const existed = existsSync(sp);
  if (existed && !prevGen) {
    // the operator's own settings.local.json: merge (union of rules, agent hooks appended once)
    const s = readJson(sp);
    s.permissions ||= {};
    for (const k of ['allow', 'ask', 'deny']) s.permissions[k] = [...new Set([...(s.permissions[k] || []), ...gen.permissions[k]])];
    s.hooks ||= {};
    for (const [ev, list] of Object.entries(gen.hooks)) {
      const have = new Set((s.hooks[ev] || []).flatMap((h) => (h.hooks || []).map((c) => c.command)));
      s.hooks[ev] = [...(s.hooks[ev] || []), ...list.filter((h) => !(h.hooks || []).every((c) => have.has(c.command)))];
    }
    writeFileSync(sp, JSON.stringify(s, null, 2) + '\n');
    written.push('.claude/settings.local.json (merged)');
  } else {
    mkdirSync(rootClaude, { recursive: true });
    writeFileSync(sp, JSON.stringify(gen, null, 2) + '\n');
    written.push('.claude/settings.local.json');
  }
  return { written, skipped, settingsGenerated: !existed || prevGen };
}

// ---------- setup (operator, once per clone) ----------
function setup() {
  const projectDir = projectDirOf();
  const store = opt.store || local().store;
  if (!store) die(2, '--store <store> missing');
  const themes = themeList(store);
  const live = themes.find((t) => t.role === 'live');
  if (!live) die(2, `no live theme found on ${store}`);
  const devId = opt['dev-theme'] || local().devThemeId;
  if (!devId) {
    const choices = themes.filter((t) => t.role !== 'live').map((t) => `  ${t.id}  ${t.name} (${t.role})`).join('\n');
    die(10, `ASK THE OPERATOR which theme is the dev theme for this project — never pick one yourself.\n`
      + `Live (never the dev theme): ${live.id} ${live.name}\nOther themes on ${store}:\n${choices || '  (none — a dev theme must be created first)'}\n`
      + `Then: project.mjs setup --store ${store} --dev-theme <id>`);
  }
  const dev = themes.find((t) => t.id === String(devId));
  if (!dev) die(2, `theme ${devId} not found on ${store}`);
  if (dev.role === 'live') die(7, `theme ${devId} (${dev.name}) is the LIVE theme — it cannot be the dev theme.`);
  const rel = relative(projectDir, ROOT).split('\\').join('/');
  if (!rel || rel.startsWith('..')) die(2, `the agent (${ROOT}) must be inside the project (${projectDir})`);
  // 1. keep the agent out of the project's git — local only, the project's .gitignore is not touched
  const exclude = resolve(projectDir, git(projectDir, 'rev-parse', '--git-path', 'info/exclude').trim());
  mkdirSync(dirname(exclude), { recursive: true });
  const line = `/${rel}/`;
  const excludeLines = (ls) => {
    for (const l of ls) {
      const cur = existsSync(exclude) ? readFileSync(exclude, 'utf8') : '';
      if (!cur.split('\n').includes(l)) appendFileSync(exclude, `${cur && !cur.endsWith('\n') ? '\n' : ''}${cur.includes('# Shopify Dev Agent (local)') ? '' : '# Shopify Dev Agent (local)\n'}${l}\n`);
    }
  };
  excludeLines([line, '/theme-guide.md']);
  // 2. main agent repo (--main <dir>, or this clone's origin when it is a local folder) → shared experience store.
  //    None → lessons go to this copy's own knowledge/ (tracked; commit with learnings-commit.mjs, push this copy).
  let mainAgent = null;
  if (opt.main && existsSync(join(resolve(opt.main), '.claude', 'skills', 'sda-core'))) mainAgent = resolve(opt.main);
  else if (opt.main) die(2, `--main ${opt.main}: not an agent repo (no .claude/skills/sda-core)`);
  const prevMain = local().mainAgent;
  if (!mainAgent && !opt.main && prevMain && existsSync(join(prevMain, '.claude', 'skills', 'sda-core'))) mainAgent = prevMain;
  if (!mainAgent) try {
    const r = spawnSync('git', ['-C', ROOT, 'remote', 'get-url', 'origin'], { encoding: 'utf8' });
    const url = r.status === 0 ? r.stdout.trim().replace(/^file:\/\//, '') : '';
    if (isAbsolute(url) && existsSync(join(url, '.claude', 'skills', 'sda-core'))) mainAgent = url;
  } catch { /* no origin */ }
  const learningsRepoPath = mainAgent && existsSync(join(mainAgent, 'knowledge')) ? join(mainAgent, 'knowledge') : null;
  // 3. let Claude Code (started in the agent folder) edit the project folder
  const sl = join(ROOT, '.claude', 'settings.local.json');
  const s = existsSync(sl) ? readJson(sl) : {};
  s.permissions ||= {};
  const dirs = new Set(s.permissions.additionalDirectories || []);
  dirs.add(projectDir);
  s.permissions.additionalDirectories = [...dirs];
  writeFileSync(sl, JSON.stringify(s, null, 2) + '\n');
  const prev = local();
  // 3b. launcher files so Claude Code can also be opened at the project root (local, git-excluded)
  const launcher = installLauncher(projectDir, rel);
  excludeLines(launcher.written.map((w) => w.replace(/ \(merged\)$/, ''))
    .map((w) => '/' + (w.startsWith('.claude/skills/') ? w.split('/').slice(0, 3).join('/') + '/' : w)));
  const out = { projectDir, agentFolder: rel, store: storeHandle(store), devThemeId: dev.id, devThemeName: dev.name,
    liveThemeId: live.id, liveThemeName: live.name, mainAgent, learningsRepoPath,
    launcher: { settingsGenerated: launcher.settingsGenerated, files: launcher.written.length, skipped: launcher.skipped },
    at: new Date().toISOString() };
  writeFileSync(LOCAL, JSON.stringify(out, null, 2) + '\n');
  // 4. guide for the operator: first run, or when the dev / live theme changed
  const guide = join(projectDir, 'theme-guide.md');
  const fresh = !existsSync(guide) || prev.devThemeId !== dev.id || prev.liveThemeId !== live.id;
  if (fresh) writeGuide(projectDir, store, dev, live);
  console.log(`PROJECT SETUP OK\n${JSON.stringify(out, null, 2)}\n- ${line} added to ${relative(projectDir, exclude)} (local, not committed)`
    + `\n- ${relative(ROOT, sl)}: additionalDirectories += ${projectDir}`
    + `\n- ${fresh ? 'wrote' : 'kept'} ${guide} (dev ${dev.id} ${dev.name} · live ${live.id} ${live.name}, local, not committed)`
    + `\n- launcher at the project root: ${launcher.written.length} file(s) (settings, skill/command/agent wrappers, CLAUDE.local.md), git-excluded`
    + (launcher.skipped.length ? `\n  NOT overwritten (exist, not generated): ${launcher.skipped.join(', ')}` : '')
    + `\nOpen Claude Code in ${projectDir} (or in ${ROOT}); re-run setup after updating the agent.`);
}

// ---------- start / diff / guard ----------
function start() {
  const job = jobArg();
  const p = join(job, 'project.json');
  if (existsSync(p)) { const j = readJson(p); console.log(`BASELINE (kept from ${j.at}): ${j.baselineTree} — ${j.projectDir}`); return; }
  const projectDir = projectDirOf();
  const dirty = git(projectDir, 'status', '--porcelain').split('\n').filter(Boolean).map((l) => l.slice(3));
  const info = {
    projectDir, baselineTree: worktreeTree(projectDir), head: git(projectDir, 'rev-parse', 'HEAD').trim(),
    branch: git(projectDir, 'rev-parse', '--abbrev-ref', 'HEAD').trim(), dirtyAtStart: dirty, at: new Date().toISOString(),
  };
  writeFileSync(p, JSON.stringify(info, null, 2) + '\n');
  console.log(`BASELINE ${info.baselineTree} — ${projectDir} (${info.branch} @ ${info.head.slice(0, 8)}`
    + `${dirty.length ? `, ${dirty.length} file(s) already uncommitted, not counted` : ''})`);
}

function diff() {
  const job = jobArg();
  if (!projectInfo(job)) die(2, 'no project.json: run project.mjs start first');
  const c = changes({ job });
  writeFileSync(join(job, 'fix.diff'), c.diff());
  const lines = [...c.files.values()].reduce((a, b) => a + b, 0);
  console.log(`DIFF ${c.files.size} file(s), ${lines} line(s) → ${relative(process.cwd(), join(job, 'fix.diff'))}`);
  for (const [f, n] of c.files) console.log(`  ${f} (${n})`);
}

function guard() {
  const job = jobArg();
  if (!projectInfo(job)) die(2, 'no project.json: run project.mjs start first');
  const approval = approvalOf(ROOT, job);
  const lv = checkLevel(job, approval, config);
  if (lv.code) die(lv.code, lv.msg);
  const sz = checkSize(job, approval, config);
  if (sz.code) die(sz.code, sz.msg);
  console.log(`PROJECT GUARD OK: level ${lv.level}, ${sz.files} file(s), ${sz.lines} line(s) (limit ${sz.maxFiles} / ${sz.maxLines})`);
}

// ---------- preview with the content of the dev or the live theme ----------
function liveThemeId(store) {
  const live = themeList(store).find((t) => t.role === 'live');
  if (!live) die(2, `no live theme found on ${store}`);
  return live.id;
}

function preview() {
  const job = jobArg();
  const info = projectInfo(job);
  if (!info) die(2, 'no project.json: run project.mjs start first');
  const content = opt.content;
  if (!['dev', 'live'].includes(content)) die(2, '--content must be dev or live');
  const store = opt.store || local().store;
  if (!store) die(2, '--store missing (or run setup with --store)');
  const theme = opt.theme || (content === 'dev' ? local().devThemeId : liveThemeId(store));
  if (!theme) die(2, '--theme missing (dev theme id: setup --dev-theme or --theme)');

  // 1. read-only snapshot of that theme (reused within the job; delete jobs/<JOB>/content-<x> to refresh)
  const snapJob = join(job, `content-${content}`);
  const snap = join(snapJob, 'work');
  if (!existsSync(join(snap, '.git'))) {
    const r = spawnSync('bash', [join(ROOT, 'scripts', 'theme-pull.sh'), store, theme, snapJob], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    if (r.status !== 0) die(2, `theme-pull failed: ${(r.stderr || r.stdout || '').trim().split('\n').slice(-3).join(' ')}`);
  }
  // 2. preview folder = the project's theme code as it is now (incl. uncommitted edits)
  const out = join(job, `preview-${content}`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const listed = git(info.projectDir, 'ls-files', '-co', '--exclude-standard', '-z').split('\0').filter(Boolean);
  for (const f of listed) {
    if (!THEME_DIRS.includes(f.split('/')[0]) || !existsSync(join(info.projectDir, f))) continue;
    mkdirSync(dirname(join(out, f)), { recursive: true });
    cpSync(join(info.projectDir, f), join(out, f));
  }
  // 3. content JSON of the theme; files the task changed get the task's edit merged on top (3-way)
  const report = { at: new Date().toISOString(), store, theme, content, overlaid: [], merged: [], kept: [], skipped: [] };
  const tmp = mkdtempSync(join(tmpdir(), 'sda-merge-'));
  try {
    for (const f of contentFiles(snap)) {
      const snapText = readFileSync(join(snap, f), 'utf8');
      const curPath = join(info.projectDir, f);
      const cur = existsSync(curPath) ? readFileSync(curPath, 'utf8') : null;
      const base = showFile(info.projectDir, info.baselineTree, f);
      let text = snapText; let how = 'overlaid';
      if (cur !== null && base !== null && cur !== base) {
        const [a, b, c] = ['cur', 'base', 'snap'].map((n) => join(tmp, n));
        writeFileSync(a, cur); writeFileSync(b, base); writeFileSync(c, snapText);
        const m = spawnSync('git', ['merge-file', '-p', a, b, c], { encoding: 'utf8' });
        if (m.status === 0) { text = m.stdout; how = 'merged'; } else { text = cur; how = 'kept'; }
      } else if (cur !== null && base === null) { text = cur; how = 'kept'; } // file added by the task
      const u = usableWith(f, text, out, snap);
      if (!u.ok) { report.skipped.push({ file: f, why: u.why }); continue; }
      mkdirSync(dirname(join(out, f)), { recursive: true });
      writeFileSync(join(out, f), text);
      report[how].push(how === 'kept' ? { file: f, why: base === null ? 'new file of the task' : 'merge conflict — task version used' } : f);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  writeFileSync(join(job, `preview-${content}.json`), JSON.stringify(report, null, 2) + '\n');
  const port = content === 'dev' ? 9292 : 9293;
  const rel = relative(ROOT, out).split('\\').join('/');
  console.log(`PREVIEW ${content}: ${report.overlaid.length} overlaid, ${report.merged.length} merged with the task's edits, `
    + `${report.kept.length} kept, ${report.skipped.length} skipped → ${rel}`);
  for (const k of report.kept) console.log(`  KEEP ${k.file}: ${k.why}`);
  for (const s of report.skipped) console.log(`  SKIP ${s.file}: ${s.why}`);
  console.log(`RUN (background): shopify theme dev --store ${store} --path ${rel} --port ${port}`);
  console.log(`then check http://127.0.0.1:${port}<path> (shot.mjs, console-check.mjs, Test: flow). Stop it when done.`);
}

function show() {
  const l = local();
  console.log(JSON.stringify({ projectMode: existsSync(LOCAL), ...l }, null, 2));
}

const cmds = { setup, info: show, start, diff, guard, preview };
if (!cmds[cmd]) die(2, 'usage: project.mjs setup|info|start|diff|guard|preview … (see the header of this file)');
cmds[cmd]();
