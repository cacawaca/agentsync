# agentsync

![agentsync: One set of instructions for every AI coding tool](docs/cover.svg)

**CLAUDE.md says one thing, AGENTS.md says another, and nobody remembers which one is right.**

[Русская версия](README.ru.md)

You write the instructions once, in `.agents/instructions.md`. agentsync makes the files for Claude Code, Codex, Gemini CLI, GitHub Copilot and Cursor from it. It never replaces a file you wrote by hand unless you name it.

```console
$ npx github:cacawaca/agentsync init
Created .agents/instructions.md from CLAUDE.md.
Next: edit it, then run agentsync build.

$ npx github:cacawaca/agentsync build
Nothing was written. These files need your decision:
  CLAUDE.md  was written by hand; all its text is in the source

Nothing is lost if you replace: agentsync build --force CLAUDE.md

$ npx github:cacawaca/agentsync build --force CLAUDE.md
wrote CLAUDE.md
wrote AGENTS.md
wrote GEMINI.md
wrote .github/copilot-instructions.md
wrote .cursor/rules/agentsync.mdc
```

Later, somebody changes the source and forgets to build, and somebody else edits AGENTS.md directly:

```console
$ npx github:cacawaca/agentsync check
CLAUDE.md  out of date
AGENTS.md  was generated, then edited by hand
GEMINI.md  out of date
.github/copilot-instructions.md  out of date
.cursor/rules/agentsync.mdc  out of date

5 of 5 files do not match .agents/instructions.md. Run: agentsync build
```

`check` writes nothing and exits with 1, so you can run it in CI. Needs Node.js 20 or newer. No dependencies, no network.

## The source file

```markdown
---
targets: claude, agents, gemini
---
# Shop

Run `npm test` before you say that something works.

<!-- only: claude -->
Use the `reviewer` subagent for changes in `src/billing`.
<!-- /only -->
```

The block at the top is optional. Without it, all five files are made. A typo in a tool name or a section that is never closed is an error with a line number, and nothing is written.

| Name | File | Read by |
| :- | :- | :- |
| `claude` | `CLAUDE.md` | [Claude Code](https://code.claude.com/docs/en/memory) |
| `agents` or `codex` | `AGENTS.md` | [Codex](https://developers.openai.com/codex/guides/agents-md) and [many others](https://agents.md) |
| `gemini` | `GEMINI.md` | [Gemini CLI](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/gemini-md.md) |
| `copilot` | `.github/copilot-instructions.md` | [GitHub Copilot](https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-repository-instructions) |
| `cursor` | `.cursor/rules/agentsync.mdc` | [Cursor](https://cursor.com/docs/rules), as a rule that always applies |

## You may need fewer files

Checked in December 2026: Cursor and Copilot also read `AGENTS.md`, so with all five files they can get the same text twice. Claude Code reads `AGENTS.md` too when there is no `CLAUDE.md`. If you have no sections for single tools, `targets: agents, gemini` may be enough, or even one hand-written `AGENTS.md` without this tool.

## What is never overwritten

- A file without the agentsync mark in its first lines.
- A generated file that was edited afterwards. The mark contains a hash of the text, so the edit is noticed.
- A link, for example `CLAUDE.md` pointing to `AGENTS.md`. Not even with `--force`.

If one file needs your decision, none is written. `build --force CLAUDE.md` replaces the named file, `build --force` replaces all of them.

## Options

`init --from <file>` chooses the file to start from. `--json` works with `build` and `check`. `--targets` lists the files. Exit codes: 0 done, 1 out of date or a decision is needed, 2 bad usage or a mistake in the source.

## Limits

- One source file for the whole project. Nested AGENTS.md files and Cursor rules for single folders stay yours to write.
- The text is copied as it is. `@file` imports work in Claude Code and Gemini CLI; `build` warns that other tools may not follow them. Relative links are not adjusted for files in subfolders.
- Files that are no longer in `targets` are reported, not deleted.

**Related:** [ruler](https://github.com/intellectronica/ruler) and [rulesync](https://github.com/dyoshikawa/rulesync) support many more tools and also handle MCP settings and skills. Choose one of them if you need that. agentsync does only the instruction text.

<!-- family -->
## More tools

Small, no dependencies, one job each.

| | |
| :- | :- |
| **Saving tokens** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Design** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [sloplook](https://github.com/cacawaca/sloplook) · [spriteproof](https://github.com/cacawaca/spriteproof) |
| **Safety** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Code and agents** | [shiftbook](https://github.com/cacawaca/shiftbook) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [ghostimport](https://github.com/cacawaca/ghostimport) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) · [winwise](https://github.com/cacawaca/winwise) |
| **Building AI apps** | [anytoken](https://github.com/cacawaca/anytoken) · [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Text and data** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [texttraps](https://github.com/cacawaca/texttraps) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

## License

MIT
