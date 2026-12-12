# Translating ScanRuler

The app's words are in `src/locales/`, one folder per language, one file per
part of the app. English (`src/locales/en/`) is what the app is written in;
every other language holds the same keys with its own text. The code that
says them is `src/i18n/`.

So far the 3D Measure workspace is moved over; the rest of the app still has
its English written into the code and reads in English in every language.

## Adding or improving a language

1. Copy `src/locales/en/` to `src/locales/<id>/` (`fr`, `pl`, `ja` …).
2. Translate the values. Leave the keys, the `{placeholders}` and the
   `<tags>` as they are; move them to where they belong in your sentence.
3. In each file, replace `as const` at the end with
   `satisfies Translation<typeof en>` and add the two imports the German files
   have at the top — the compiler then tells you about a missing or misspelt
   key.
4. List the language in `src/i18n/languages.ts`.
5. `npx tsc --noEmit` and `npx vitest run tests/i18n.test.ts` check the file:
   every key present, no placeholder the English entry does not have, the same
   tags, plural forms your language has.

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
  been moved over; the list of those files is at its top.
