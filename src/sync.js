import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { classify, render, sameText, SOURCE } from './output.js';
import { bodyFor, normalize, parseSource, SourceError, TARGETS } from './source.js';

export class SyncError extends Error {}

/** The closest folder, going up, that has the source file. */
export function findRoot(from) {
  for (let dir = resolve(from); ;) {
    if (existsSync(join(dir, SOURCE))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * Compares every output with the source without writing anything.
 * State: ok, missing, outdated (safe to replace) or edited, handwritten, link, blocked (needs a person),
 * leftover (generated earlier, no longer a target).
 * @returns {{ files: { target: string, path: string, state: string, content?: string }[], notes: string[] }}
 */
export function plan(root) {
  let parsed;
  const source = readFileSync(join(root, SOURCE), 'utf8');
  try { parsed = parseSource(source); } catch (error) {
    if (error instanceof SourceError) throw new SyncError(`${SOURCE}, ${error.message}`);
    throw error;
  }
  const files = [];
  for (const [target, { path }] of Object.entries(TARGETS)) {
    if (parsed.targets.includes(target)) {
      const content = render(target, bodyFor(target, parsed));
      const state = stateOf(root, path, content);
      files.push({ target, path, state, content, ...(state === 'handwritten' || state === 'edited' ? { kept: isKept(root, path, content) } : {}) });
    } else if (stateOf(root, path, '') === 'outdated') {
      files.push({ target, path, state: 'leftover' });
    }
  }
  return { files, notes: notesFor(root, parsed, files) };
}

/** Does every line of the existing file, in the same order, appear in the text that would replace it? */
function isKept(root, path, content) {
  const lines = (text) => classify(text).body.split('\n').map((l) => l.trim()).filter(Boolean);
  const next = lines(content)[Symbol.iterator]();
  return lines(readFileSync(join(root, path), 'utf8')).every((line) => {
    for (let n = next.next(); !n.done; n = next.next()) if (n.value === line) return true;
    return false;
  });
}

function stateOf(root, path, content) {
  const full = join(root, path);
  let info;
  try { info = lstatSync(full); } catch (error) {
    if (error.code !== 'ENOENT') return 'blocked';
    return isParentInside(root, full) ? 'missing' : 'link';
  }
  // CLAUDE.md is often a link to AGENTS.md. Writing through it would change the other file.
  if (info.isSymbolicLink() || !isParentInside(root, full)) return 'link';
  if (!info.isFile()) return 'blocked';
  const current = readFileSync(full, 'utf8');
  if (content && normalize(current) === content) return 'ok';
  const { state } = classify(current);
  return state === 'generated' ? 'outdated' : state;
}

/** False when .github or .cursor is a link that leads out of the project, or is not a folder. */
function isParentInside(root, full) {
  let dir = dirname(full);
  while (!existsSync(dir)) {
    try { lstatSync(dir); return false; } catch { dir = dirname(dir); }
  }
  const rel = relative(realpathSync.native(root), realpathSync.native(dir));
  return lstatSync(realpathSync.native(dir)).isDirectory() && (rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)));
}

export const NEEDS_PERSON = new Set(['edited', 'handwritten', 'link', 'blocked']);

/**
 * Writes the outputs. If one file needs a decision, nothing at all is written.
 * @param {{ force?: boolean | string[] }} [options] force: replace edited and handwritten files, all of them or
 *   only the named ones; links are never replaced
 * @returns {{ written: object[], refused: object[], files: object[], notes: string[] }}
 */
export function build(root, { force = false } = {}) {
  const { files, notes } = plan(root);
  const forced = (path) => (Array.isArray(force) ? force.includes(path) : force);
  const unknown = Array.isArray(force) && force.find((path) => !files.some((f) => f.path === path && f.state !== 'leftover'));
  if (unknown) throw new SyncError(`${unknown} is not one of the files to generate: ${files.map((f) => f.path).join(', ')}`);
  const refused = files.filter((f) => NEEDS_PERSON.has(f.state) && !(forced(f.path) && (f.state === 'edited' || f.state === 'handwritten')));
  if (refused.length) return { written: [], refused, files, notes };
  const written = files.filter((f) => f.state !== 'ok' && f.state !== 'leftover');
  for (const { path, content } of written) writeWhole(join(root, path), content);
  return { written, refused, files, notes };
}

function writeWhole(full, content) {
  mkdirSync(dirname(full), { recursive: true });
  const temporary = `${full}.agentsync-tmp`;
  try {
    writeFileSync(temporary, content, { flag: 'wx' });
    renameSync(temporary, full);
  } catch (error) {
    if (error.code !== 'EEXIST') rmSync(temporary, { force: true });
    throw new SyncError(`Cannot write ${full}: ${error.code}`);
  }
}

const IMPORTABLE = ['CLAUDE.md', '.claude/CLAUDE.md', 'AGENTS.md', 'GEMINI.md', '.github/copilot-instructions.md'];
const STARTER = `# Project instructions

Describe the project in two or three sentences.

## Commands

- Test: \`npm test\`

<!-- only: claude -->
This paragraph appears only in CLAUDE.md.
<!-- /only -->
`;

/**
 * Creates the source file, from an existing instruction file if there is one. Existing files stay as they are.
 * @returns {{ from: string | null }}
 */
export function init(root, { from } = {}) {
  const target = join(root, SOURCE);
  try { lstatSync(target); throw new SyncError(`${SOURCE} already exists.`); } catch (error) { if (error instanceof SyncError) throw error; }

  const found = [];
  for (const path of from ? [from] : IMPORTABLE) {
    let content;
    try { content = readFileSync(resolve(root, path), 'utf8'); } catch (error) {
      if (from) throw new SyncError(`Cannot read ${from}: ${error.code}`);
      continue;
    }
    const { state, body } = classify(content);
    if (state === 'generated' && !from) continue;
    if (body.trim()) found.push({ path, body });
  }
  if (from && !found.length) throw new SyncError(`${from} is empty.`);
  const different = found.filter((f, i) => found.findIndex((g) => sameText(g.body, f.body)) === i);
  if (different.length > 1) {
    throw new SyncError(`Several instruction files with different text: ${different.map((f) => f.path).join(', ')}. Choose the one to start from with --from <file>, then add what is missing from the others by hand.`);
  }

  let text = found.length ? found[0].body.replace(/^\n+/, '') : STARTER;
  if (text.startsWith('---\n')) text = `\n${text}`; // a horizontal rule, not the settings block
  try { parseSource(text); } catch (error) { throw new SyncError(`${found[0].path}: ${error.message}`); }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text.endsWith('\n') ? text : `${text}\n`, { flag: 'wx' });
  return { from: found[0]?.path ?? null };
}

const FOLLOWS_IMPORTS = new Set(['claude', 'gemini']);
const CODEX_LIMIT = 32 * 1024;

function notesFor(root, parsed, files) {
  const notes = [];
  let fence = false;
  const imports = new Set();
  for (const { text, only } of parsed.lines) {
    if (text === null) continue;
    if (/^\s*(?:```|~~~)/.test(text)) fence = !fence;
    if (fence) continue;
    for (const m of text.replace(/`[^`]*`/g, '').matchAll(/(?:^|\s)@([\w./-]+\.\w+)/g)) {
      const readers = parsed.targets.filter((t) => (!only || only.has(t)) && !FOLLOWS_IMPORTS.has(t));
      if (readers.length && existsSync(join(root, m[1]))) imports.add(m[1]);
    }
  }
  for (const path of imports) notes.push(`@${path} is an import. Claude Code and Gemini CLI follow it, other tools may see only the name.`);
  const agents = files.find((f) => f.target === 'agents' && f.content);
  if (agents && Buffer.byteLength(agents.content) > CODEX_LIMIT) notes.push('AGENTS.md is over 32 KiB. Codex stops reading there by default (project_doc_max_bytes).');
  return notes;
}
