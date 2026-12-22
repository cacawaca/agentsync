#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { build, findRoot, init, plan, SOURCE, SyncError, TARGETS } from '../src/index.js';

const USAGE = `agentsync - one file of instructions for all your AI coding tools

Usage:
  agentsync init [--from <file>]   create ${SOURCE}, from an existing CLAUDE.md or similar
  agentsync build                  write the files for each tool
  agentsync build --force [file ...]   also replace files that were written or edited by hand:
                                   the named ones, or all of them
  agentsync check                  write nothing; exit 1 if a file is out of date (for CI)

Options:
  --json       machine-readable output (build, check)
  --targets    list the tools and their files
  --version, --help

In ${SOURCE}:
  ---
  targets: claude, agents, gemini       optional block at the top; the default is all tools
  ---
  <!-- only: claude, cursor -->         text for some tools
  <!-- /only -->

A file without the agentsync mark, or changed after it was generated, is never replaced without --force.
Exit codes: 0 done, 1 out of date or a file needs your decision, 2 bad usage or a problem in the source.
`;

const EXPLAIN = {
  missing: 'missing',
  outdated: 'out of date',
  leftover: 'generated earlier, but no longer in "targets"; delete it if you do not need it',
  edited: 'was generated, then edited by hand',
  handwritten: 'was written by hand',
  link: 'is a link, or lies behind a link that leaves the project',
  blocked: 'cannot be written: not an ordinary file',
};

function main() {
  const { values: opt, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      from: { type: 'string' }, force: { type: 'boolean' }, json: { type: 'boolean' }, targets: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    },
  });
  if (opt.version) return print(`${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}\n`);
  if (opt.help) return print(USAGE);
  if (opt.targets) return print(Object.entries(TARGETS).map(([name, t]) => `${name.padEnd(8)} ${t.path.padEnd(33)} ${t.tool}\n`).join(''));
  const [verb, ...rest] = positionals;
  if ((rest.length && !(verb === 'build' && opt.force)) || !['init', 'build', 'check'].includes(verb)) { process.stderr.write(USAGE); return 2; }
  if (opt.from !== undefined && verb !== 'init') throw new SyncError('--from works only with init.');
  if (opt.force && verb !== 'build') throw new SyncError('--force works only with build.');

  if (verb === 'init') return runInit(opt);
  const root = findRoot(process.cwd());
  if (!root) throw new SyncError(`${SOURCE} was not found here or in a parent folder. Create it with: agentsync init`);
  return verb === 'build' ? runBuild(root, opt, rest) : runCheck(root, opt);
}

function runInit({ from }) {
  const result = init(process.cwd(), { from });
  console.log(`Created ${SOURCE}${result.from ? ` from ${result.from}` : ' with a short example'}.`);
  console.log('Next: edit it, then run agentsync build.');
  return 0;
}

function runBuild(root, { force, json }, named) {
  const { written, refused, files, notes } = build(root, { force: named.length ? named.map((p) => p.replaceAll('\\', '/').replace(/^\.\//, '')) : force });
  if (json) return printJson({ written: written.map((f) => f.path), refused: refused.map(brief), notes }, refused.length);
  if (refused.length) {
    console.log('Nothing was written. These files need your decision:');
    for (const { path, state, kept } of refused) {
      console.log(`  ${path}  ${EXPLAIN[state]}${kept === undefined ? '' : kept ? '; all its text is in the source' : '; has text that is not in the source'}`);
    }
    if (refused.some((f) => f.state === 'edited' || f.state === 'handwritten')) {
      const kept = refused.filter((f) => f.kept).map((f) => f.path);
      if (kept.length) console.log(`\nNothing is lost if you replace: agentsync build --force ${kept.join(' ')}`);
      if (refused.some((f) => f.kept === false)) console.log(`\nMove the text you want to keep into ${SOURCE} first, or leave the tool out with a "targets:" line.`);
    }
    if (refused.some((f) => f.state === 'link')) console.log('\nLinks are never replaced. Delete the link if you want a generated file there.');
    return 1;
  }
  for (const { path } of written) console.log(`wrote ${path}`);
  if (!written.length) console.log('Everything is up to date.');
  for (const { path } of files.filter((f) => f.state === 'leftover')) console.log(`note: ${path} was ${EXPLAIN.leftover}`);
  for (const note of notes) console.log(`note: ${note}`);
  return 0;
}

function runCheck(root, { json }) {
  const { files, notes } = plan(root);
  const problems = files.filter((f) => f.state !== 'ok');
  if (json) return printJson({ ok: !problems.length, files: files.map(brief), notes }, problems.length);
  for (const { path, state } of problems) console.log(`${path}  ${EXPLAIN[state]}`);
  console.log(problems.length ? `\n${problems.length} of ${files.length} files do not match ${SOURCE}. Run: agentsync build` : `All ${files.length} files match ${SOURCE}.`);
  return problems.length ? 1 : 0;
}

const brief = ({ target, path, state, kept }) => ({ target, path, state, kept });
function print(text) { process.stdout.write(text); return 0; }
function printJson(data, problems) { print(`${JSON.stringify(data, null, 2)}\n`); return problems ? 1 : 0; }

try {
  process.exitCode = main();
} catch (error) {
  const usage = error.code?.startsWith?.('ERR_PARSE_ARGS');
  if (!usage && !(error instanceof SyncError)) throw error;
  process.stderr.write(usage ? `${error.message}\n\n${USAGE}` : `agentsync: ${error.message}\n`);
  process.exitCode = 2;
}
