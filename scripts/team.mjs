#!/usr/bin/env node
// Who gets a PMS task back — from config/team.json (projects, roles, people, shifts). Operator-edited; agent reads only.
//   node scripts/team.mjs route --job jobs/<JOB> --role pmReview|testing|reviewCode|devCheck [--at "YYYY-MM-DD HH:MM"]
//   node scripts/team.mjs route --task <KEY> --role <role> [--author "<name>"] [--at …]
//        → one JSON line {"assignee","status","project","why"}
//   node scripts/team.mjs check    → validates team.json and prints who is on shift now
// jobs/<JOB>/handback.json is written by the watcher: {task, author, posts:[{who, at, request}]} (human posts, oldest first).
//
// Rules (a person the request itself names always wins — the agent applies that before calling this):
//   pmReview: the request author when they are in the project's list and on shift now. Author off shift → the on-shift
//             person of the list who posted most recently on this task ([Request] posts first), else the first on-shift
//             person of the list. Nobody on shift, empty list, or author not in the list → the author.
//   testing / reviewCode / devCheck: the on-shift person of the list who posted most recently on this task, else the
//             first on-shift one, else the first of the list. Empty list → testing falls back to pmReview,
//             devCheck / reviewCode to config pms.humanFallback.
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const TEAM_FILE = join(ROOT, 'config', 'team.json');

export function loadTeam(file = TEAM_FILE) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const mins = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };

// Local wall-clock time in the team's timezone.
function clock(at, tz) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, hour12: false, weekday: 'short', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(at)).map((p) => [p.type, p.value]));
  return { min: (Number(parts.hour) % 24) * 60 + Number(parts.minute), day: parts.weekday.slice(0, 3).toLowerCase() };
}

export function onShift(team, name, at = Date.now()) {
  const p = team.people?.[name];
  const s = p && team.shifts?.[p.shift];
  if (!s) return false;
  const { min, day } = clock(at, team.timezone || 'Asia/Ho_Chi_Minh');
  const from = mins(s.from), to = mins(s.to);
  const inTime = from <= to ? min >= from && min < to : min >= from || min < to;
  if (!inTime) return false;
  const days = s.days || p.days;
  if (!days) return true;
  // an overnight shift that started yesterday counts for yesterday's day
  const d = from > to && min < to ? DAYS[(DAYS.indexOf(day) + 6) % 7] : day;
  return days.map((x) => x.toLowerCase().slice(0, 3)).includes(d);
}

export function projectOf(team, task) {
  return (team.projects || []).find((p) => (p.tasks || []).some((t) => t === '*' || String(task).startsWith(t))) || null;
}

// posts: [{who, at, request}] oldest first → the listed on-shift person who posted most recently ([Request] first).
function recentOnShift(team, list, posts, at) {
  const on = list.filter((n) => onShift(team, n, at));
  const latest = (pred) => [...posts].reverse().find((p) => on.includes(p.who) && pred(p))?.who;
  return { on, pick: latest((p) => p.request) || latest(() => true) || null };
}

export function route({ team, task, role, author = null, posts = [], at = Date.now() }) {
  const fallback = config.pms?.humanFallback || config.humanFallback || {}; // SDA keeps humanFallback at the top level
  const project = team ? projectOf(team, task) : null;
  const status = team?.roles?.[role]?.status || { pmReview: 'PM review', reviewCode: 'Review code', testing: 'Testing', devCheck: 'PM review' }[role];
  const out = (assignee, why) => ({ assignee, status, project: project?.name || null, why });
  if (!['pmReview', 'testing', 'reviewCode', 'devCheck'].includes(role)) throw new Error(`unknown role: ${role}`);
  if (!team || !project) {
    if (role === 'pmReview') return out(author, 'no team.json / project → request author');
    const prefix = String(task).split('-')[0];
    return out(fallback.byProject?.[prefix] || fallback.default || null, 'no team.json / project → pms.humanFallback');
  }
  const list = project[role] || [];

  if (role === 'pmReview') {
    if (!author) return out(list.find((n) => onShift(team, n, at)) || list[0] || null, 'no author → first on-shift of the list');
    if (!list.length) return out(author, 'project has no pmReview list → request author');
    if (!list.includes(author)) return out(author, 'author is not in the shift list → request author');
    if (onShift(team, author, at)) return out(author, 'author on shift');
    const { on, pick } = recentOnShift(team, list, posts, at);
    if (pick) return out(pick, `author off shift → ${pick} (on shift, posted most recently on this task)`);
    if (on.length) return out(on[0], `author off shift → ${on[0]} (first on-shift of the list)`);
    return out(author, 'nobody of the list on shift → request author');
  }

  if (!list.length) {
    if (role === 'testing') return { ...route({ team, task, role: 'pmReview', author, posts, at }), status, why: 'no testing list → same as pmReview' };
    const prefix = String(task).split('-')[0];
    return out(fallback.byProject?.[prefix] || fallback.default || null, `project has no ${role} list → pms.humanFallback`);
  }
  const { on, pick } = recentOnShift(team, list, posts, at);
  if (pick) return out(pick, 'on shift, posted most recently on this task');
  if (on.length) return out(on[0], 'first on-shift of the list');
  return out(list[0], 'nobody on shift → first of the list');
}

export function check(team, at = Date.now()) {
  const errors = [];
  if (!team) return { errors: ['config/team.json missing or not valid JSON'], onShiftNow: [] };
  for (const [name, p] of Object.entries(team.people || {})) {
    if (!team.shifts?.[p.shift]) errors.push(`people["${name}"].shift "${p.shift}" is not in shifts`);
  }
  for (const [k, s] of Object.entries(team.shifts || {})) {
    if (!/^\d{1,2}:\d{2}$/.test(s.from) || !/^\d{1,2}:\d{2}$/.test(s.to)) errors.push(`shifts.${k}: from/to must be HH:MM`);
  }
  const roles = Object.keys(team.roles || {});
  for (const p of team.projects || []) {
    if (!p.tasks?.length) errors.push(`project "${p.name}" has no tasks prefixes`);
    for (const r of roles) for (const n of p[r] || []) {
      if (!team.people?.[n]) errors.push(`project "${p.name}".${r}: "${n}" is not in people`);
    }
  }
  const todo = Object.entries(team.people || {}).filter(([, p]) => p._todo).map(([n, p]) => `${n}: ${p._todo}`);
  return { errors, todo, onShiftNow: Object.keys(team.people || {}).filter((n) => onShift(team, n, at)) };
}

// ---------- CLI ----------
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, ...rest] = process.argv.slice(2);
  const opt = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };
  const atArg = opt('at');
  const at = atArg ? new Date(atArg.replace(' ', 'T')).getTime() : Date.now();
  const team = loadTeam(opt('team') || TEAM_FILE);
  if (cmd === 'check') {
    const r = check(team, at);
    console.log(JSON.stringify(r, null, 2));
    if (r.errors.length) process.exitCode = 1;
  } else if (cmd === 'route') {
    let task = opt('task'), author = opt('author') || null, posts = [];
    const job = opt('job');
    if (job) {
      const f = join(job, 'handback.json');
      if (!existsSync(f)) { console.error(`${f} not found (written by the watcher)`); process.exitCode = 2; }
      else {
        const h = JSON.parse(readFileSync(f, 'utf8'));
        task = task || h.task; author = author || h.author || null; posts = h.posts || [];
      }
    }
    if (process.exitCode !== 2) {
      if (!task || !opt('role')) { console.error('usage: node scripts/team.mjs route (--job jobs/<JOB> | --task <KEY>) --role pmReview|testing|reviewCode|devCheck [--author "<name>"] [--at "YYYY-MM-DD HH:MM"]'); process.exitCode = 2; }
      else console.log(JSON.stringify(route({ team, task, role: opt('role'), author, posts, at })));
    }
  } else {
    console.error('usage: node scripts/team.mjs route … | check');
    process.exitCode = 2;
  }
}
