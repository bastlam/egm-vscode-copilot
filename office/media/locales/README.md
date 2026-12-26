# Texts of EGM Office

One file per language: `ui/` for the interface (read by `../i18n.js`), `documents/` for the words of
the documents prepared for someone's opinion (read by `../markdown.js`, used by `engine/opinion.ts`)
and the words looked for in what the agents write (read by `../recognise.js`),
`demo/` for the story of the demo (read by `../demo.js`).

| File | What it is |
| --- | --- |
| `ui/en.json` | English, the source: a text missing elsewhere is shown in English. |
| `ui/fr.json` | The translation, with the same keys in the same order. |
| `documents/<Language>.json` | The headings and fields of those documents, named as the setting `egmOffice.language` names the language. English is used for a language without a file. |
| `demo/en.json`, `demo/fr.json` | The demo's made-up action, in the languages listed under `demo` in `_meta.json`. The others play it in English. |
| `_meta.json` | The languages. `ui`: those of the interface, with their own name, the locale for numbers and plurals, and the language of the documents that goes with each. `documents`: those EGM can write documents in, in the order of the list. |

The settings and commands listed by VS Code itself are elsewhere: `office/package.nls.json`
(English) and `office/package.nls.<language>.json`.

## Translating

- Change the texts only, never the keys. Files are UTF-8 JSON: write `\"` for a quote and `\n` for a
  line break inside a text.
- **`{name}`** is filled in by EGM Office: keep it exactly as in English, name included. It can move
  in the sentence.
- **`…_one` and `…_other`** are the singular and the plural of the same text: translate both.
- **Buttons and labels** (`….label`, `html.*`) have little room: keep them about as short as in English.
- Keep names (EGM Office, Goldfish lenses' file names, Claude Code…), commands, paths and settings
  (`egmOffice.…`) as they are. `claude-<family>-<version>` is plain text, not a tag.
- **`html.helpBody`** is the help window, one line of the page per line of the list. It is the only
  text with HTML: keep the tags, their attributes and the number of lines.
- `ext.signIn.*` are still in English in every language, as they were in the code.

## The words of a document

They write a document, and they read it back: `answer`, `fields`, `decision` and `note` are how the
viewer finds the answers. Changing one makes it miss them in documents already written, so change
these only for a real mistake. No `:` in a field. `fields` holds, in this order, the choice, the
reason, the conditions, the name and date.

**`recognised`** is never shown: these are the words EGM Office looks for in what the agents write in
this language, to count the findings of a report or see that an action is paused. Not a translation
word for word: list what an agent would really write, with each form (masculine, feminine, plural).
Upper and lower case are the same. Every language is read at once, whatever the action's.

| Key | Words for |
| --- | --- |
| `report` | A findings report, in its file name. Found inside a word too: no short word. |
| `blocker`, `major`, `nit` | The severities. The first word is also taken off when it starts a finding (« Blocker: … »). A word belongs to one severity only. |
| `severity` | « Severity », before one of them |
| `none`, `finding` | « No », then « finding »: « no major finding » is not counted |
| `pause`, `paused` | A pause asked for in an answer; a pause said by the Elephant (« is on hold ») |
| `status`, `resolved` | The line « Status: resolved » of a report; `resolved` is a single word |
| `stage` | A stage of the review, before its number |

`otherWords`, in `_meta.json`, holds a few such words of languages that are not offered but can still
be asked for with « Other ».

## The demo

A brainstorm (`b…`) and a review (`r…`): what the Elephant says at each turn (`…Turn1` to `…Turn4`),
its two questions and their options. `activity` is what it seems to do, `help` what Willy answers to
each question, `excerpts` the main finding of each Goldfish.

- `brief`, `design`, `critic` and `opinion.text` are documents, one line per line of the list; the
  number of lines is free.
- The number of findings in `bGate` and `rGate` is counted from the reports: keep the figures.
- Keep `EGM-OFFICE: WAIT`, `EGM-OFFICE: DONE`, the « ```answer » blocks and the file names.
- In `opinion.text`, the last part is read back by the viewer: its title and its fields are those of
  `documents/` in the same language.

## What the keys of `ui/` are for

| Prefix | Where |
| --- | --- |
| `action.*` | The EGM actions: name, description, what is asked |
| `ext.*`, `notify.*` | VS Code messages of the extension; system notifications |
| `role.*`, `model.*`, `effort.*`, `engine.*`, `lang.*` | Lists of engines, models, efforts, languages |
| `start.*`, `file.*`, `pick.*`, `resolve.*`, `draft.*`, `resume.*`, `turns_*` | Lists of actions, files and runs |
| `opinion.*`, `help.*` | Someone's opinion on a question; the help of Willy, the dunce |
| `status.*`, `usage.*`, `models.*` | State of an action, tokens and cost |
| `lens.*`, `lens.bs.*` | Goldfish angles; the same in a brainstorm when they differ |
| `stage.*`, `sev.*` | Review stages; severity counts |
| `p.*`, `lead.*` | The panel: journal, questions, reports, comments |
| `html.*` | Fixed texts of the panel, and the help |
| `welcome.*`, `settings.*`, `share.*` | First start and its settings |
| `next.*`, `flow.*` | « What next? » and the path of EGM |
| `md.*`, `archive.*` | Exported journal and archive |
| `theme.*` | Rooms of the office |
| `demo.*` | Choice of the demo (its story is in `demo/`) |

## Adding a language

**Of the interface**, for example Italian (`it`). No JavaScript to change:

1. `ui/it.json`: a copy of `ui/en.json`, translated.
2. `_meta.json`, under `ui`: `{ "id": "it", "name": "Italiano", "locale": "it-IT", "document": "English" }`.
   `document` is one of the languages listed under `documents`.
3. `office/package.json`, setting `egmOffice.uiLanguage`: `it` in `enum` and `Italiano` in
   `enumItemLabels`, at the same position.
4. `office/package.nls.it.json`: a copy of `office/package.nls.json`, translated.

Only the plural forms `one` and `other` are used: a language that needs more (Polish, Russian…), or
is written from right to left, needs work in the code first.

**Of the demo**, for a language of the interface: `demo/it.json`, and `it` under `demo` in `_meta.json`.

**Of the documents**, a separate choice (it does not need the interface in that language):

1. `documents/Italian.json`, and `{ "id": "Italian", "name": "Italiano" }` under `documents` in
   `_meta.json`; the name in English is what the agents are told.
2. `office/package.json`, setting `egmOffice.language`: `enum` and `enumItemLabels`.
   No JavaScript to change: what EGM Office reads in this language is under `recognised` in that file.

The guides (`GUIDE.md`, `GUIDE.en.md`) name the languages: update them as well.

## Checking

`npm test` in `office/` checks the keys and their order, the `{names}`, the plurals, the tags of the
help and that the languages are the same everywhere; it names the file and the key. It also lists the
texts that are the same as in English, which may be right (names) or forgotten. To see the texts in place, open `dev/preview.html` through a local server
(`python -m http.server --directory office`), with `?lang=<language>`.
