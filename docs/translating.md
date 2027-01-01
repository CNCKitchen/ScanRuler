# Translating ScanRuler

The app's words are in `src/locales/`, one folder per language, one file per
part of the app. English (`src/locales/en/`) is what the app is written in;
every other language holds the same keys with its own text. The code that
says them is `src/i18n/`.

The app and its workspaces are moved over, the Reverse engineer excepted: it
still has its English written into the code and reads in English in every
language. So do the reports that are copied out or written to a file, and
everything an agent reads.

A plugin keeps its own words beside its code, in the same shape:
`plugins/<id>/locales/<language>/` (Mesh Tools: `plugins/mesh-tools/locales/`).
A language is whole when it has the app's folder and each plugin's.

## Adding or improving a language

1. Copy `src/locales/en/` to `src/locales/<id>/` (`fr`, `pl`, `ja` …), and
   each `plugins/*/locales/en/` to `plugins/*/locales/<id>/`.
2. Translate the values. Leave the keys, the `{placeholders}` and the
   `<tags>` as they are; move them to where they belong in your sentence.
3. In each file, replace `as const` at the end with
   `satisfies Translation<typeof en>` and add the two imports the German files
   have at the top — the compiler then tells you about a missing or misspelt
   key.
4. List the language in `src/i18n/languages.ts`. A plugin's folder is found
   by its name; there is nothing to list.
5. `npx tsc --noEmit` and `npx vitest run tests/i18n.test.ts plugins/*/tests/words.test.ts`
   check the files: every key present, no placeholder the English entry does
   not have, the same tags, plural forms your language has.

Look at it with `?lang=<id>` in the address, or choose it in Settings.

To improve a translation, edit the value and open a pull request; one file is
fine.

## What an entry can be

```ts
'row.delete.title': 'Delete {name}',
```

A sentence. `{name}` is filled in by the app.

```ts
'count.points': { one: '{n} point', other: '{n} points' },
```

Forms by the count `{n}`: use the plural forms your language has (`one`,
`few`, `many`, `other` … — what `Intl.PluralRules` names for it). A form named
by a number (`0: 'no points'`) is used for exactly that count. `other` is
required. Any entry that is given `{n}` may be written with forms, whether or
not the English one is.

```ts
'panel.discarded.new': { $by: 'kind', plane: 'Verworfene Ebene', cylinder: 'Verworfener Zylinder', other: 'Verworfen: {noun}' },
```

Forms by the value `$by` names — here the kind of element, so that a language
whose words change with the noun can write each sentence out. English often
has only `other`; add the forms your language needs.

```ts
'panel.sections.hint': 'Measure a section in the <b>2D Measure</b> workspace.',
```

Tags mark emphasis and the like. Keep each one, around the words it belongs
to in your language.

`{n}` is written with the separator in `number.group` between thousands.
Decimals keep their point in every language, and lengths are written by the
app in the units chosen in Settings: never write a unit of length yourself.

Two things to watch:

- Group headings are shown in capitals by the stylesheet. Look at what that
  makes of your word: German `Maße` became `MASSE`, which reads as another
  word, so the heading says `Bemaßung`.
- A sentence that names a button or a setting names it as the screen shows
  it. While the part of the app it is in is still English, that is its
  English name.

## Writing code that speaks

- Every sentence on screen is an entry in `src/locales/en/` and in every other
  language, added in the same change.
- In a component: `const t = useT()` (`src/i18n/react.tsx`), then `t('key',
  { values })`, `t.rich('key')` for a sentence with tags in it, `t.words(m)`
  for a message made elsewhere.
- Anywhere else — `core/`, a worker, a store — make a message: `msg('key',
  { values })`. It is plain data; the component that shows it says it. An
  error whose reason the person should read is `new MessageError(msg(…))`.
- What an agent reads stays English: `english(m)`. The agent's commands, their
  schemas and guides are not translated.
- One entry per sentence. Never build a sentence out of translated pieces:
  word order, case and gender differ. Where a sentence changes with a count or
  with what is inserted, use forms.
- A line made of several whole sentences (a status line with its notes) is
  `sentences([…])` of their messages: sentences side by side, each its own
  entry.
- A function that used to return a string and now returns a message does not
  fail the compiler inside a template string — it prints `[object Object]`.
  Wrap it in `english()` where an agent or a file reads it.
- `node scripts/check-i18n.mjs` fails on English written into a file that has
  been moved over; the list of those files is at its top, and a plugin that
  has words of its own is read whole.

## A plugin's words

A plugin brings its words with it: nothing in `src/locales/` names what a
plugin says.

- `plugins/<id>/locales/en/index.ts` default-exports the English entries
  (`as const`), `plugins/<id>/locales/<language>/index.ts` each translation
  (`satisfies Translation<typeof en>`). Every key starts with the plugin's
  prefix (`mesh.` for Mesh Tools), so that none is one of the app's.
- `plugins/<id>/words.ts` adds them — `pluginWords(en, import.meta.glob(…))`
  from `src/i18n` — and exports the `msg()` that knows the plugin's keys and
  the app's. It is safe in a worker. `plugins/<id>/useT.ts` exports `useT()`
  for the plugin's components, the same way.
- `plugins/<id>/tests/words.test.ts` holds the plugin's languages to what the
  app's are held to (`src/i18n/check.ts`), and its keys to its prefix.
- A file of the plugin that is English from top to bottom on purpose — an
  agent's commands — carries `i18n-ok-file: why` in a comment near its top.
- What the plugin hands the app to show (`workspace.label`, `title`, the
  start pane, the labels of its undo steps) is `Words`: give it a message.
