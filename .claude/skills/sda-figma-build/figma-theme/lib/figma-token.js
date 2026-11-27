// Figma token failover (agent-owned, loaded by lib/env.js after `.env`).
// `.env` may hold several tokens: FIGMA_ACCESS_TOKEN, FIGMA_ACCESS_TOKEN_EURUS, FIGMA_ACCESS_TOKEN_MAXIMIZE.
// The first one not rate-limited becomes process.env.FIGMA_ACCESS_TOKEN (what every script passes on).
// On a 429 from api.figma.com the token is marked limited until its Retry-After (state/figma-token.json,
// key NAMES + times only, never the values) and the same request is re-sent once per remaining token.
// All tokens limited → the original 429 goes back to the caller (its own wait/stop logic applies).
const path = require('path');
const fs = require('fs');
const axios = require('axios');

const KEYS = ['FIGMA_ACCESS_TOKEN', 'FIGMA_ACCESS_TOKEN_EURUS', 'FIGMA_ACCESS_TOKEN_MAXIMIZE'];
const DEFAULT_LIMIT_S = 3600;

function setup(agentRoot) {
  const seen = new Set();
  const tokens = KEYS.map((name) => ({ name, value: (process.env[name] || '').trim() }))
    .filter((t) => t.value && !seen.has(t.value) && seen.add(t.value));
  if (tokens.length === 0) return;

  const stateFile = path.join(agentRoot, 'state', 'figma-token.json');
  const readLimited = () => {
    try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')).limited || {}; } catch { return {}; }
  };
  const markLimited = (name, seconds) => {
    const limited = readLimited();
    limited[name] = new Date(Date.now() + seconds * 1000).toISOString();
    try {
      fs.mkdirSync(path.dirname(stateFile), { recursive: true });
      fs.writeFileSync(stateFile, JSON.stringify({ limited }, null, 2) + '\n');
    } catch { /* state is a convenience only */ }
  };
  const isLimited = (name, limited) => limited[name] && Date.parse(limited[name]) > Date.now();
  const pick = (exclude = new Set()) => {
    const limited = readLimited();
    return tokens.find((t) => !exclude.has(t.value) && !isLimited(t.name, limited)) || null;
  };

  // Start on a token that is not limited; all limited → the one freed soonest (the caller reports the 429).
  const soonest = () => {
    const limited = readLimited();
    return [...tokens].sort((a, b) => Date.parse(limited[a.name]) - Date.parse(limited[b.name]))[0];
  };
  process.env.FIGMA_ACCESS_TOKEN = (pick() || soonest()).value;
  if (tokens.length < 2) return;

  axios.interceptors.response.use(undefined, async (err) => {
    const cfg = err.config;
    if (err.response?.status !== 429 || !cfg || !/^https:\/\/api\.figma\.com\//.test(cfg.url || '')) throw err;
    const used = cfg.headers?.['X-Figma-Token'] || cfg.headers?.get?.('X-Figma-Token');
    const current = tokens.find((t) => t.value === used);
    if (!current) throw err;
    markLimited(current.name, Number(err.response.headers?.['retry-after']) || DEFAULT_LIMIT_S);
    cfg._figmaTried = new Set([...(cfg._figmaTried || []), used]);
    const next = pick(cfg._figmaTried);
    if (!next) throw err;
    console.error(`Figma rate limit on ${current.name} — switching to ${next.name}`);
    process.env.FIGMA_ACCESS_TOKEN = next.value;
    if (typeof cfg.headers.set === 'function') cfg.headers.set('X-Figma-Token', next.value);
    else cfg.headers['X-Figma-Token'] = next.value;
    return axios.request(cfg);
  });
}

module.exports = { setup };
