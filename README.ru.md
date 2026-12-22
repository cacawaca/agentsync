# agentsync

**В CLAUDE.md написано одно, в AGENTS.md другое, и никто не помнит, что из этого верно.**

[English version](README.md)

Вы пишете инструкции один раз, в `.agents/instructions.md`. Из них agentsync делает файлы для Claude Code, Codex, Gemini CLI, GitHub Copilot и Cursor. Файл, написанный вручную, он не заменит, пока вы сами его не назовёте.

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

Позже кто-то меняет исходный файл и забывает пересобрать, а кто-то другой правит прямо AGENTS.md:

```console
$ npx github:cacawaca/agentsync check
CLAUDE.md  out of date
AGENTS.md  was generated, then edited by hand
GEMINI.md  out of date
.github/copilot-instructions.md  out of date
.cursor/rules/agentsync.mdc  out of date

5 of 5 files do not match .agents/instructions.md. Run: agentsync build
```

`check` ничего не записывает и завершается с кодом 1, поэтому его удобно запускать в CI. Нужен Node.js 20 или новее. Без зависимостей и без сети.

## Исходный файл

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

Блок в начале необязателен: без него создаются все пять файлов. Опечатка в названии инструмента или незакрытый раздел — это ошибка с номером строки, и ничего не записывается.

| Название | Файл | Кто читает |
| :- | :- | :- |
| `claude` | `CLAUDE.md` | [Claude Code](https://code.claude.com/docs/en/memory) |
| `agents` или `codex` | `AGENTS.md` | [Codex](https://developers.openai.com/codex/guides/agents-md) и [многие другие](https://agents.md) |
| `gemini` | `GEMINI.md` | [Gemini CLI](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/gemini-md.md) |
| `copilot` | `.github/copilot-instructions.md` | [GitHub Copilot](https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-repository-instructions) |
| `cursor` | `.cursor/rules/agentsync.mdc` | [Cursor](https://cursor.com/docs/rules), как правило, которое действует всегда |

## Возможно, вам нужно меньше файлов

Проверено в декабре 2026 года: Cursor и Copilot читают и `AGENTS.md`, так что при всех пяти файлах могут получить один текст дважды. Claude Code тоже читает `AGENTS.md`, если нет `CLAUDE.md`. Если у вас нет разделов для отдельных инструментов, может хватить `targets: agents, gemini` или даже одного `AGENTS.md`, написанного вручную, без этой программы.

## Что никогда не перезаписывается

- Файл без метки agentsync в первых строках.
- Созданный файл, который потом правили. В метке есть хеш текста, поэтому правка заметна.
- Ссылка, например `CLAUDE.md`, указывающий на `AGENTS.md`. Даже с `--force`.

Если хотя бы один файл требует решения, не записывается ни один. `build --force CLAUDE.md` заменит названный файл, `build --force` — все.

## Параметры

`init --from <файл>` выбирает, с какого файла начать. `--json` работает с `build` и `check`. `--targets` показывает список файлов. Коды возврата: 0 — готово, 1 — файлы устарели или нужно ваше решение, 2 — ошибка в параметрах или в исходном файле.

## Ограничения

- Один исходный файл на весь проект. Вложенные AGENTS.md и правила Cursor для отдельных папок пишите сами.
- Текст копируется как есть. Импорты `@file` работают в Claude Code и Gemini CLI; о том, что другие инструменты могут их не понять, `build` предупреждает. Относительные ссылки для файлов в подпапках не пересчитываются.
- О файлах, которых больше нет в `targets`, программа сообщает, но не удаляет их.

**Похожие проекты:** [ruler](https://github.com/intellectronica/ruler) и [rulesync](https://github.com/dyoshikawa/rulesync) поддерживают гораздо больше инструментов, а ещё настройки MCP и skills. Если это нужно, берите их. agentsync занимается только текстом инструкций.

## Лицензия

MIT
