import { git, versionTags, tagRef } from './git.mjs';

/** Pathspec for code only: excludes merchant data files and locales (often edited by the theme editor). */
export function codePathspec(srcDir) {
  const s = srcDir.replace(/\/$/, '');
  return [
    s,
    `:(exclude)${s}/config/settings_data.json`,
    `:(exclude,glob)${s}/templates/**/*.json`,
    `:(exclude,glob)${s}/sections/*.json`,
    `:(exclude,glob)${s}/locales/**`,
  ];
}

function shortstat(repo, a, b, spec) {
  const out = git(['diff', '--shortstat', a, b, '--', ...spec], { cwd: repo }).out;
  const n = (re) => Number((out.match(re) || [])[1] || 0);
  return { files: n(/(\d+) files? changed/), ins: n(/(\d+) insertions?/), del: n(/(\d+) deletions?/) };
}

/**
 * Rank vendor version tags by how close their code is to `ref` (the store snapshot).
 * The true base is the tag with the smallest code diff.
 */
export function rankBases(repo, ref, srcDir, { around, window = 4 } = {}) {
  let tags = versionTags(repo);
  if (around && tags.includes(around)) {
    const i = tags.indexOf(around);
    tags = tags.slice(Math.max(0, i - window), i + window + 1);
  }
  const spec = codePathspec(srcDir);
  return tags
    .map((t) => {
      const s = shortstat(repo, tagRef(t), ref, spec);
      return { tag: t, ...s, lines: s.ins + s.del };
    })
    .sort((a, b) => a.lines - b.lines || a.files - b.files);
}

export function formatRanking(rows, declared) {
  const lines = ['| tag | files | +lines | -lines | |', '|---|---:|---:|---:|---|'];
  rows.forEach((r, i) =>
    lines.push(`| ${r.tag} | ${r.files} | ${r.ins} | ${r.del} | ${[i === 0 ? 'closest' : '', r.tag === declared ? 'declared' : ''].filter(Boolean).join(', ')} |`)
  );
  return lines.join('\n');
}
