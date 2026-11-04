import fs from 'node:fs';
import path from 'node:path';
import { ROOT, rel } from './config.mjs';
import { git, gitOut } from './git.mjs';

/**
 * Make sure the stores repo for a theme exists and is up to date:
 * a clone of the vendor repo (remote "vendor") with merge settings for theme updates.
 * Safe to call on every run.
 */
export function ensureWorkspace(tc, { log = console.log } = {}) {
  if (!tc.vendorRepo || tc.vendorRepo.includes('<')) throw new Error(`set "vendorRepo" for ${tc.name} in config/themes.json`);
  const vendorSrc = /^[a-z]+:\/\/|^git@/.test(tc.vendorRepo) ? tc.vendorRepo : path.resolve(ROOT, tc.vendorRepo);

  fs.mkdirSync(tc.workspace, { recursive: true });
  if (!fs.existsSync(path.join(tc.repo, '.git'))) {
    log(`Cloning ${tc.vendorRepo} -> ${rel(tc.repo)} (first run only)`);
    git(['clone', '-c', 'core.autocrlf=false', '-c', 'core.longpaths=true', '--origin', 'vendor', vendorSrc, tc.repo], { cwd: tc.workspace });
  }

  const cfg = (k, v) => git(['config', k, v], { cwd: tc.repo });
  cfg('core.autocrlf', 'false');
  cfg('core.longpaths', 'true'); // Windows: theme repos have deep paths (src/listings/..., tailwind/...)
  cfg('merge.conflictStyle', 'zdiff3');
  cfg('merge.renameLimit', '20000');
  cfg('diff.renames', 'true');
  cfg('rerere.enabled', 'true'); // re-running an update re-applies earlier conflict resolutions
  cfg('rerere.autoUpdate', 'false');
  cfg('merge.ours.driver', 'true');
  if (!git(['config', 'user.email'], { cwd: tc.repo, allowFail: true }).out.trim()) {
    cfg('user.name', 'Theme Update Agent');
    cfg('user.email', 'theme-agent@localhost');
  }

  // Merchant data files always keep the store's version when both sides changed them.
  const s = tc.srcDir.replace(/\/$/, '');
  const attrs = ['# managed by theme-update-agent', `/${s}/config/settings_data.json merge=ours`, `/${s}/templates/**/*.json merge=ours`, `/${s}/sections/*.json merge=ours`, ''].join('\n');
  const common = gitOut(['rev-parse', '--git-common-dir'], { cwd: tc.repo });
  const attrFile = path.join(path.isAbsolute(common) ? common : path.join(tc.repo, common), 'info', 'attributes');
  fs.mkdirSync(path.dirname(attrFile), { recursive: true });
  fs.writeFileSync(attrFile, attrs);

  const f = git(['fetch', 'vendor', '--tags', '--prune', '--force'], { cwd: tc.repo, allowFail: true });
  if (f.code !== 0) log(`WARNING: could not fetch vendor tags (${f.err.trim().split('\n').pop()}); using local tags`);
  if (tc.tagReleasesFrom) tagReleases(tc, log);
}

/**
 * Vendors that do not tag releases (Maximize: release/x.y.z branches merged into main).
 * Tags x.y.z locally on the last first-parent commit of `tagReleasesFrom` whose theme_info says x.y.z,
 * i.e. the release as shipped, including later hotfixes that kept the version. Existing tags are kept.
 */
function tagReleases(tc, log) {
  const ref = tc.tagReleasesFrom;
  const schema = `${tc.srcDir.replace(/\/$/, '')}/config/settings_schema.json`;
  const r = git(['log', ref, '--first-parent', '--format=%H', '--', schema], { cwd: tc.repo, allowFail: true });
  if (r.code !== 0) return log(`WARNING: cannot read ${ref} to tag releases`);
  const have = new Set(gitOut(['tag', '-l'], { cwd: tc.repo }).split('\n').map((t) => t.trim().replace(/^v/, '')));
  const seen = new Set();
  for (const sha of r.out.split('\n').filter(Boolean)) {
    const s = git(['show', `${sha}:${schema}`], { cwd: tc.repo, allowFail: true }).out;
    const v = (s.match(/"theme_version"\s*:\s*"(\d+\.\d+\.\d+)"/) || [])[1];
    if (!v || seen.has(v)) continue; // newest first: the first hit is the last commit on that version
    seen.add(v);
    if (have.has(v)) continue;
    git(['tag', v, sha], { cwd: tc.repo });
    log(`Tagged ${tc.name} ${v} locally at ${sha.slice(0, 9)} (last ${ref} commit on that theme_version)`);
  }
}
