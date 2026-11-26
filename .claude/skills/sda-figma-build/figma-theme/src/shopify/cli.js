// Read-only subset of agent-setup-theme src/shopify/cli.js (commit 7bfc5b3).
// REMOVED on purpose: runCLI, pullTheme, pushFiles, verifyPushed, getPassword (stores.config.json passwords).
// The agent pulls with scripts/theme-pull.sh and pushes only via .claude/skills/sda-core/scripts/dev-guard.mjs → scripts/push-guard.sh
// → scripts/theme-push.sh. The source pushFiles always added --allow-live without checking the theme role.
const path = require('path');
const fs = require('fs');

function toHandle(store) {
  return String(store || '').replace(/\.myshopify\.com$/, '');
}

// The job's theme folder. Set with the global flag --theme-dir=jobs/<JOB>/work (lib/env.js) or SDA_THEME_DIR.
// Without it, the source repo's convention themes/<handle>/<id>/ under the cwd is used.
function getThemeDir(store, themeId) {
  if (process.env.SDA_THEME_DIR) return process.env.SDA_THEME_DIR;
  return path.join(process.cwd(), 'themes', toHandle(store), String(themeId));
}

function parseThemeEditorUrl(url) {
  // Two admin URL shapes: admin.shopify.com/store/<handle>/themes/<id>/editor (new admin) and
  // <handle>.myshopify.com/admin/themes/<id>/editor (legacy, still what store links often paste as).
  const match =
    url.match(/admin\.shopify\.com\/store\/([^/]+)\/themes\/(\d+)/) ||
    url.match(/([a-z0-9][a-z0-9-]*)\.myshopify\.com\/admin\/themes\/(\d+)/i);
  if (!match) {
    throw new Error('Not a valid Shopify theme editor URL (expected admin.shopify.com/store/<handle>/themes/<id>/editor or <handle>.myshopify.com/admin/themes/<id>/editor)');
  }
  const [, handle, themeId] = match;
  return { store: `${handle}.myshopify.com`, themeId };
}

class AuthRequiredError extends Error {
  constructor(userCode, authUrl) {
    super('AUTH_REQUIRED');
    this.name = 'AuthRequiredError';
    this.userCode = userCode;
    this.authUrl = authUrl;
  }
}

function listLocalFiles(store, themeId) {
  const themeDir = getThemeDir(store, themeId);
  if (!fs.existsSync(themeDir)) return [];
  const files = [];
  function walk(dir, base = '') {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const rel = base ? `${base}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path.join(dir, entry.name), rel);
      else files.push({ key: rel, size: fs.statSync(path.join(dir, entry.name)).size });
    }
  }
  walk(themeDir);
  return files;
}

function readLocalFile(store, themeId, key) {
  const filePath = path.join(getThemeDir(store, themeId), key);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf8');
}

function writeLocalFile(store, themeId, key, content) {
  const filePath = path.join(getThemeDir(store, themeId), key);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

function searchInTheme(store, themeId, pattern, maxResults = 20) {
  const themeDir = getThemeDir(store, themeId);
  if (!fs.existsSync(themeDir)) return [];
  const results = [];
  const regex = new RegExp(pattern, 'gi');
  function walk(dir, base = '') {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (results.length >= maxResults || entry.name === '.git') return;
      const rel = base ? `${base}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path.join(dir, entry.name), rel);
      else if (/\.(liquid|json|js|css)$/.test(entry.name)) {
        fs.readFileSync(path.join(dir, entry.name), 'utf8').split('\n').forEach((line, i) => {
          if (results.length >= maxResults) return;
          if (regex.test(line)) {
            regex.lastIndex = 0;
            results.push({ file: rel, line: i + 1, match: line.trim().slice(0, 120) });
          }
        });
      }
    }
  }
  walk(themeDir);
  return results;
}

module.exports = { listLocalFiles, readLocalFile, writeLocalFile, searchInTheme, getThemeDir, parseThemeEditorUrl, AuthRequiredError, toHandle };
