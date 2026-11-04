// Minimal CLI argument parser: --key value | --key=value | --flag | positional
export function parseArgs(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > -1) out[a.slice(2, eq)] = a.slice(eq + 1);
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) out[a.slice(2)] = argv[++i];
      else out[a.slice(2)] = true;
    } else out._.push(a);
  }
  return out;
}

export function die(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

export function need(args, ...keys) {
  for (const k of keys) if (args[k] === undefined || args[k] === true) die(`missing --${k}`);
}
