/** Where each tool looks for project instructions. The links are the official pages this was checked against. */
export const TARGETS = {
  claude: { path: 'CLAUDE.md', tool: 'Claude Code', docs: 'https://code.claude.com/docs/en/memory' },
  agents: { path: 'AGENTS.md', tool: 'Codex and other tools that read AGENTS.md', docs: 'https://agents.md' },
  gemini: { path: 'GEMINI.md', tool: 'Gemini CLI', docs: 'https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/gemini-md.md' },
  copilot: { path: '.github/copilot-instructions.md', tool: 'GitHub Copilot', docs: 'https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-repository-instructions' },
  cursor: { path: '.cursor/rules/agentsync.mdc', tool: 'Cursor', docs: 'https://cursor.com/docs/rules' },
};
const ALIASES = { codex: 'agents' };

export const normalize = (text) => text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');

export class SourceError extends Error {
  constructor(line, message) { super(`line ${line}: ${message}`); this.line = line; }
}

function parseNames(list, line) {
  const names = list.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).map((n) => ALIASES[n] ?? n);
  const wrong = names.find((n) => !Object.hasOwn(TARGETS, n));
  if (wrong !== undefined || !names.length) throw new SourceError(line, `${wrong === undefined ? 'no tool is named' : `unknown tool "${wrong}"`}. Known: ${Object.keys(TARGETS).join(', ')}`);
  return new Set(names);
}

/**
 * Splits the source into lines, each with the tools it is meant for.
 * @returns {{ targets: string[], lines: { text: string, only: Set<string> | null }[] }}
 * @throws {SourceError}
 */
export function parseSource(source) {
  const all = normalize(source).split('\n');
  let first = 0;
  let targets = Object.keys(TARGETS);

  if (all[0] === '---') {
    const end = all.indexOf('---', 1);
    if (end < 0) throw new SourceError(1, 'the "---" block at the top is not closed.');
    for (let i = 1; i < end; i++) {
      if (/^\s*(?:#.*)?$/.test(all[i])) continue;
      const m = /^targets\s*:\s*\[?([^\]]*)\]?\s*$/.exec(all[i]);
      if (!m) throw new SourceError(i + 1, `"${all[i]}" is not understood. Only "targets: claude, agents" can be set here.`);
      const chosen = parseNames(m[1], i + 1);
      targets = targets.filter((t) => chosen.has(t));
    }
    first = end + 1;
  }

  const lines = [];
  let only = null;
  let openedAt = 0;
  let fence = null;
  for (let i = first; i < all.length; i++) {
    const text = all[i];
    const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(text);
    if (fence) {
      if (mark && mark[1][0] === fence[0] && mark[1].length >= fence.length && !mark[2].trim()) fence = null;
    } else if (mark && !(mark[1][0] === '`' && mark[2].includes('`'))) {
      fence = mark[1];
    } else {
      const open = /^\s*<!--\s*only\s*:\s*(.*?)\s*-->\s*$/i.exec(text);
      const close = /^\s*<!--\s*\/\s*only\s*-->\s*$/i.test(text);
      if (open) {
        if (only) throw new SourceError(i + 1, `a new "only" section starts before the one from line ${openedAt} is closed with <!-- /only -->.`);
        only = parseNames(open[1], i + 1);
        openedAt = i + 1;
      } else if (close) {
        if (!only) throw new SourceError(i + 1, '<!-- /only --> without a section to close.');
        only = null;
      }
      if (open || close) { lines.push({ text: null, only: null }); continue; }
      if (/<!--\s*\/?\s*only\b\s*(?::|-->)/i.test(text.replace(/`[^`]*`/g, ''))) throw new SourceError(i + 1, 'an "only" mark must stand on a line of its own.');
    }
    lines.push({ text, only });
  }
  if (only) throw new SourceError(openedAt, 'this "only" section is never closed. Add <!-- /only --> after it.');
  return { targets, lines };
}

/** The text for one tool, ending in exactly one newline. */
export function bodyFor(target, { lines }) {
  const out = [];
  let cut = false;
  for (const { text, only } of lines) {
    if (text === null || (only && !only.has(target))) { cut = true; continue; }
    // Where something was taken out, do not leave two blank lines in a row.
    if (cut && text.trim() === '' && (out.at(-1) ?? '').trim() === '') continue;
    cut = false;
    out.push(text);
  }
  return `${out.join('\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd()}\n`;
}
