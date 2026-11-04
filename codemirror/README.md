# CodeMirror

The scheme as CodeMirror 6 bindings, so the web apps share one implementation of
it instead of a copy each. A sibling of `vscode/` and `obsidian/`: same scheme,
another editor.

**One layout, for every app** — `bindings(commands)`. It covers the *Normal
editing* section of the top-level README together with the *Markdown editing*
one: the motions and their selecting variants, the delete and line operations,
page and document navigation, viewport centring, and a hand-rolled clipboard.
50 chords on a markdown document, a Clojure source file and a JSON file, 48 of
those on a text file or a source file, 32 on a one-line field. See *Six modes*.

It was two sets for a while, because tracker had `ctrl+j` / `ctrl+l` as line start
and end while blog had them as the markdown sentence motions. That turned out to
be tracker's own invention — the top-level README defines those two chords *only*
in its Markdown editing section — so the sets were unified onto the documented
behaviour, and `ctrl+shift+j` / `ctrl+shift+l` select by sentence to match. Where
the two disagreed, the newer behaviour won.

(tracker still shows a plain textarea to users who have not turned vim keys on.
That path does not use this library at all, which is why it is not a second
layout. rhizome and treina had tables of their own, word for word the same 47
chords; they were deleted rather than merged, since there was nothing in them
this does not do.)

## Six modes

One layout on six shapes of document, which is not the same thing as six
layouts:

```js
install(view, commands)                     // 'markdown' — the default, 50 chords
install(view, commands, {mode: 'text'})     // 'text'     — a .txt, 48 of them
install(view, commands, {mode: 'source'})   // 'source'   — a .sh/.py/Makefile: text + the indent stage
install(view, commands, {mode: 'clojure'})  // 'clojure'  — a .clj, the same 50
install(view, commands, {mode: 'json'})     // 'json'     — a .json, clojure's 50 on JSON's reader
install(view, commands, {mode: 'input'})    // 'input'    — one line, 32 chords
```

`'markdown'` is what every consumer had before modes existed, unchanged, and
`'document'` is still accepted as the name it went by then; `'shell'` likewise
still means `'source'` — the name that mode went by when shell scripts were the
only source files it named. What any other mode
drops or changes, it drops or changes because *the document is not that shape* —
never because a chord was reconsidered. There is no block in a `.txt`, so there
is nothing for a block motion to move between; no second line in a field, so
nothing to open or move or indent one.

| | markdown | text | source | clojure | json | input |
|---|---|---|---|---|---|---|
| `option+j` / `option+l` | word, or form inside a Clojure or JSON fence | word, plainly | word, plainly | form, always | value, always — a key is one too | word, plainly |
| `option+i` / `option+k` | line, or in and out of a form | line | line | in and out of a form | in and out of an object or array | swallowed |
| `ctrl+j` / `ctrl+l` | block start / end; the form inside a Clojure or JSON fence, the line inside a shell-like one | line start / end, then the neighbouring line | `ctrl+j` stops at the indent first; `ctrl+l` as text | the two ends of the form the caret is in | the two ends of the object or array the caret is in | line start / end, with no neighbouring line to reach |
| `cmd+i` / `cmd+k` | up and down | up and down | up and down | up and down | up and down | swallowed |
| lines, paging, scrolling | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| a URL pasted over a selection | a link, outside a fence | plain paste | plain paste | plain paste | plain paste | plain paste |

Eight chords separate markdown from text, plus option+v, whose paste makes links
(see *Pasting a URL over a selection*). The rest are the same command in both,
by identity, and a test says so chord by chord. `ctrl+j` and
`ctrl+l` are not a second meaning: markdown's block start and end already *are*
line start and end in a document whose blocks are one line, so a text file gets
the same destination without dragging markdown's definition of a block into a
file that has none. Input mode reaches it a third time, for the same reason and
holding the very same two functions.

**Pressed again, they step to the neighbouring line.** `ctrl+j` from the start of
a line goes to the *end* of the one above — leftwards, which is where it was
already heading — and `ctrl+l` from the end of a line to the start of the one
below. CodeMirror's own `cursorLineStart` stops dead there, which makes the
second press a no-op at exactly the place it is most natural to press: your hand
is on the key because you just used it. So text and source mode bind the
library's own motions instead (`lineStartOrPrevEnd`, `lineEndOrNextStart`; in
source mode the backward half is `indentOrLineStartOrPrevEnd`, the same walk
with the indent as its first stop), and their shifted pair is the same motion
handed to `selectTo` — one definition, so `shift+ctrl+j` cannot select somewhere
`ctrl+j` never goes.

### Three languages inside a fence, and no fourth

A fenced block is a document of another kind inside this one, and a chord should
mean there what it means in a file of that kind. Markdown mode knows three:

| fence | what changes | why |
|---|---|---|
| ```` ```clojure ```` (also `clj`, `cljs`, `cljc`, `edn`) | `option+j/l/i/k` move by form, `ctrl+j` / `ctrl+l` are the ends of the form, `ctrl+option+i/k` and `option+delete` come alive | there is reader syntax to move over |
| ```` ```json ```` (also `jsonc`) | the same as a Clojure fence, on JSON's reader — what json mode does in a `.json` | the colon is whitespace to that reader, so `"abc":"def"` is a key and a value, not three forms |
| ```` ```sh ```` (also `bash`, `zsh`, `ksh`, `fish`, `shell`, `console`, `conf`, `env`, `gitignore`, `dockerignore`) | `ctrl+j` / `ctrl+l` are source mode's line motions, indent stage included | a code block has no blank line in it, so "the end of this block" is the far side of the whole listing |

Everything else — ```` ```js ````, ```` ```python ````, an unlabelled fence —
keeps the prose bindings. That is the safe direction to be wrong in: block
motions in a code block are a nuisance for one keypress, where line motions in
prose would quietly lose the one thing markdown mode is for.

All three are **confined to the block**, so none can step out onto the closing
fence: `ctrl+j` at the top line of a `sh` block stays there rather than landing
in the prose above it.

**The modes are written as differences, not as five tables.** `sharedBindings` is
everything true of any document at all; `multiLineBindings` adds what a second
line makes possible and *is* text mode entire; markdown is that plus eight
overrides, and source is that plus nothing:

```
sharedBindings          char motions, deleting, clipboard, undo
  multiLineBindings     up and down, line ops, paging, scrolling  ← text
    markdownBindings    + blocks and fences
    sourceBindings      + the indent stage on ctrl+j
    clojureBindings     + the same eight, the fence question answered
    jsonBindings        + the same, on JSON's reader
  inputBindings         one line, eight chords swallowed
```

So a chord is written once and every mode that has it holds the very same
function. It also means markdown's fence-aware four fall back, outside a fence,
to exactly the commands text mode binds — the two are not two behaviours that
resemble each other, in prose they are one.

### `'source'`: text, plus what being code changes

A source file that is not Lisp — `.sh` and its family, a `.py`, a `Makefile`, a
dot-rc file, an ignore file, `.yaml`, `.toml`, `.js` — has no block a motion
could move between and no fenced language inside it, so it is text mode except
where being code makes a difference. The differences land one spec section at a
time, and so far there is one — **the indent stage**:

```
ctrl+j   → the start of the indentation first
  if x:                     if x:
    do|it               →     |doit

ctrl+j   pressed there again → the start of the line
  if x:                     if x:
    |doit               →   |  doit

ctrl+j   and again → the end of the line above, as in a text file
  if x:                     if x:|
  |  doit               →     doit
```

In code the first non-blank column is where the line begins as far as reading it
is concerned, so that is the first stop; column zero is one press further, the
line above one more. On an unindented line the first two stops coincide and the
chord is text mode's exactly — a test asserts that offset by offset. `ctrl+l` is
*inherited*, not overridden: the spec gives it no indent stage, an end of line
being an end of line in any language. And the same difference reaches an
indented line inside a ```` ```sh ```` fence, because a fence is a file of that
kind — see the fence table above.

Still to come from the spec's *Source file editing* section: token motion that
knows what a token is in code, a camelCase-aware pair one modifier up, and the
token deletes. Each lands here, and every consumer that says `'source'` — or
`'shell'`, its old name — gets it; the alternative is finding every caller that
said `'text'` and deciding, one at a time, which of them meant a source file.

`'shell'` is this mode's first, narrower name — the spec's source category
*contains* the shell script, so the mode widened rather than changed — and it
still resolves to the same table by the same function, so a caller saying
`'shell'` today gets whatever source mode grows tomorrow.

### Which mode is a file? — `modeFor(path)`

The mapping from a path to the mode whose layout it gets — `specs/file-types.md`
as code, written down once here instead of once per app (the coordinator's
`kinds.cljc` was the fullest of the per-app copies, and two lists drift):

```js
modeFor('notes.md')          // 'markdown'
modeFor('src/core.clj')      // 'clojure'
modeFor('package.json')      // 'json'     — also .jsonc
modeFor('deploy.sh')         // 'source'   — also .py, Makefile, .zshrc, .gitignore, .env, ...
modeFor('docs/photo.png')    // null       — no layout; do not mount this scheme
```

By name, never by content — the decision is made before anything is read, so a
script called `run` with a `#!/bin/sh` first line is not source as far as this
is concerned. `null` rather than a default for everything else, because which
mode to fall back to is the app's decision: a notes box wants markdown, a file
pane wants to not open the file at all. A `*.template` suffix comes off first
and the rest is treated as what remains, which is the spec's own rule. And
`'input'` is never an answer: a one-line field is a shape of widget, not a kind
of file.

### `'clojure'`: the file is the fence

A `.clj`, `.cljs`, `.cljc` or `.edn`. It overrides the **same eight chords**
markdown does, and to the same things — because markdown mode already knows how
to edit Clojure, it just has to find a ```` ```clojure ```` block first. Here
there is nothing to find: the file is the block. So this is not a fifth
behaviour to learn, it is the behaviour the same hands already get inside a code
block in a README, on a document that happens to be all code.

Both halves follow from the one fact, that the document *is* Clojure:

- **the option four** move by form, over the whole file. In markdown they are
  `sexpAware()` — ask for the fence, move by form inside it, fall back to word
  and line outside. There is no outside here, so the ask is gone and the bounds
  are `0..length`. A test walks every offset of a Clojure body and asserts that
  the file and the same text inside a fence land in the same place, chord for
  chord.
- **the ctrl pair** is the two ends of the form the caret is **in**, just inside
  its delimiters:

  ```
  ctrl+j   (a b c| )            →  (|a b c )
  ctrl+l   (| a b c)            →  ( a b c|)

  the innermost list is the one you are in
           (comment (a b c|))   →  (comment (|a b c))

  a complex form is stepped over, not stopped inside
           ((abc) (cde) |(efg)) →  (|(abc) (cde) (efg))

  pressed again it stays — it does not jump out
           (comment (|a b c))   →  (comment (|a b c))
  ```

  What decides the destination is the form the caret sits in and nothing
  smaller, which is why a nested list between here and there is stepped over
  whole — exactly as `option+j` steps over it.

  **Pressed again it is a no-op, and that is the one place in the scheme where
  that is right.** Everywhere else the rule is that a second press gets you
  somewhere further — `ctrl+j` in a text file steps on to the line above rather
  than jamming. Here the spec says the opposite in as many words ("if already at
  the beginning of the SEXP, stay there (don't jump out of it)"), because the
  form you are in is a *place* rather than a step: climbing out on the second
  press would put the caret somewhere you never asked to be, and the way out of
  a form is the chord for going out of a form, `ctrl+option+i`.

So the line motions move one modifier over: `cmd+j` / `cmd+l` are still the
character, `option+j` / `option+l` are now the form. The one thing to be told is
that `ctrl+j` is no longer the start of the *line* — coming from a `.txt` that is
the difference you feel.

**This pair used to be the block motion**, markdown's own, on the argument that
a Clojure file is written with a blank line between top-level forms. That is a
different thing and the difference showed: from inside a nested form the block
motion left the form entirely, because it cannot see a list at all. It also
carried two softnesses that are now simply gone — a Clojure line ending in two
spaces read as a markdown hard break, and two top-level forms with no blank line
between them were one block.

Nothing that *edits* structure is bound. `option+jkli` move; slurp, barf, drag
and kill are not here, in a `.clj` any more than in a fence.

### `'json'`: Clojure's keys, JSON's reader

A `.json` or a `.jsonc`. The same twelve chords clojure mode overrides, to the
same motions — one function builds both tables, once per reader — so the hands
that know a `.clj` know this already. What makes that honest rather than
approximate is how JSON is read: a value is a form, an object or an array is a
list, and **the colon is whitespace**, beside the comma. A key and its value are
then two forms side by side, which is exactly what they are in a Clojure map:

```
option+delete   "abc": "def"|          →  "abc": |
  pressed again "abc": |               →  |
option+l        {|"a": 1, "b": 2}      →  {"a"|: 1, "b": 2}
  and again     {"a"|: 1, "b": 2}      →  {"a": 1|, "b": 2}
ctrl+j          {"a": [1, 2|], "b": 3} →  {"a": [|1, 2], "b": 3}
ctrl+l          {"a": [1, 2], |"b": 3} →  {"a": [1, 2], "b": 3|}
```

So a kill takes a value and leaves its key and colon standing for the next one
to be typed, and `option+l` walks key, value, key, value.

A separate mode and not a flag on clojure's, because the file is not Clojure: a
`;` is not a comment in JSON, a `#` is not a prefix glued to the next form, a
paren delimits nothing, and a backslash outside a string is not a character
literal. Comments are JSONC's — `//` and `/* */` — which costs a strict file
nothing, since outside a string a slash cannot appear in one, and is what a
VSCode `settings.json` or a `tsconfig.json` needs to be read at all. `.json5`
is not in: unquoted keys and single-quoted strings are a third reader.

And a ```` ```json ```` or ```` ```jsonc ```` fence in a markdown document is
the same mode inside the block, exactly as a ```` ```clojure ```` fence is
clojure mode: a test walks every offset of a JSON body and asserts that the
file and the fence land in the same place, chord for chord.

The four vertical keys are **swallowed**, not left unbound, which is a choice
worth knowing about. Bound to a no-op, `install` still preventDefaults them, so
the app underneath never sees them; the chord is dead everywhere and no app can
quietly give `cmd+k` a second meaning in a field where the scheme has none. It
costs something real: tracker binds `option+i` globally to "go to Issues", and in
a field this swallows it. `DEAD_IN_ONE_LINE` in bindings.js is the one place to
change if that trade ever wants reversing.

What input mode does **not** touch: Enter, Escape, Tab and the arrows are in
neither table, so they are neither preventDefaulted nor stopped, and they reach
whatever the app has on the field. A single-line editor that swallowed Enter
would be useless in a form.

### The document has to be one line too

The layout says what the keys do; it cannot stop a pasted newline turning the
field into two lines with half the text hidden. That is `singleLine`:

```js
install(view, commands, {mode: 'input'});
extensions: [...singleLine(cm)]     // pair them; a field wants both
```

Newlines are **flattened, not refused**. Refusing was the first version and it is
worse than it sounds: the common way a newline reaches a single-line field is a
paste, and a rejected transaction means the paste silently does nothing at all —
every character the user wanted dropped because of the one they did not. A break
becomes a space, the whitespace that sat against it goes with it, and a break at
either end disappears rather than becoming a space (copying a line selects its
trailing newline, so almost every real paste ends in one).

The filter only ever sees transactions, so a state *created* with newlines in its
doc is two lines and nothing was asked about it. `oneLine(text)` is that same
flattening, exported for sanitising a document before it exists.

## Structural editing, in a fenced block or a whole file

Of *Structured LISP editing*, the six motions. In markdown mode they apply
inside a fenced `clojure`, `clj`, `cljs`, `cljc` or `edn` block — or, on JSON's
reader, a `json` or `jsonc` one — and nowhere else;
anywhere else in the prose the four option keys are the word and line motions
they always were, and there is nothing to turn on. In `'clojure'` mode they apply
to the whole document, which is the same six functions with the file for
bounds — see *`'clojure'`: the file is the fence*.

| key | inside a Clojure fence, or in a .clj | everywhere else |
|---|---|---|
| `option+l` | over the next form | word forward |
| `option+j` | back over a form | word backward |
| `option+k` | into the next list | line down |
| `option+i` | out of this list, rightwards | line up |
| `ctrl+option+k` | into the previous list, at its right edge | — |
| `ctrl+option+i` | out of this list, leftwards | — |
| `ctrl+j` / `ctrl+l` | the two ends of the form the caret is in | the block, or the line in a shell-like fence |
| `option+delete` | kill the form to the left | the group to the left |
| `ctrl+delete` | kill back to the beginning of the form | back to the start of the line |

**The last two are the only chords a text file does not have at all**, and the
dash is the difference between two silences. In prose they are *swallowed* — the
chord is the scheme's, there is simply no list here, so it is bound to a no-op
and nothing underneath can give it a second meaning (the same choice
`DEAD_IN_ONE_LINE` makes). In a `.txt`, a source file or a one-line field they
are not in the table at all, because a document with no structure anywhere in it
has no claim on them, and the key reaches the app.

The senses and names are Calva's — `forwardSexp`, `backwardSexp`,
`forwardDownSexp`, `forwardUpSexp` — because that is what the VSCode keymap in
this repo binds, and it is the same hands. Calva's *code* is not here: its paredit
runs on an `EditableDocument` through a `LispTokenCursor` and a lexer, which is a
lot of machinery to transplant for four motions, and it knows nothing about being
confined to part of a markdown document.

What stands in for it, in `src/sexp.js`, is one pass that marks every character as
code, string, comment or character literal; the motions then look only at code. So
a `;` inside a string is not a comment, a paren inside a string is not a
delimiter, and `\(` is neither. Movement never leaves the block — and in a
`.clj`, where the block is the file, that is the same rule with nothing to bump
into.

**`option+delete` is the one thing here that edits rather than moves**, and it
edits by *being* a motion: `deleteTo(backwardSexp)` removes exactly what
`option+j` would have walked over, so a kill and its movement cannot come to
disagree about where a form begins. A selection is deleted as it stands, which
is what any delete key does. It is bound in every mode — the group to the left
where there are no forms, which is what the key did before it was in any table
at all and what the spec calls "delete last token".

Of the rest of *Structured LISP editing*, `ctrl+cmd+j` / `ctrl+cmd+l` (drag a
form) and `option+´` (kill rightward) are not bound, and nothing else that edits
structure — slurp, barf — is here yet.

## Pasting a URL over a selection makes a link

In a markdown document, select some words and paste a URL: the words become
`[the words](https://…)`, with the caret after the closing paren. Both pastes
do it, option+v (the scheme's own) and cmd+v (the browser's), and one undo
takes it back.

Anything that is not exactly that is an ordinary paste. That covers no
selection, a clipboard holding anything but one whole URL (any `scheme://`, or
`mailto:`), a selection that is itself a URL (which gets replaced), a selection
running over a line break, and a selection inside a fenced block, which is code.
Whitespace at the edges of the selection stays outside the brackets. The rule
is `linkOver` in `links.js`, a pure function with a table of tests.

Only markdown mode does it. A `.clj`, a `.txt` and a search box paste plainly.
cmd+v never arrives as a chord: it is a paste event. So the markdown table
carries one entry that is not a chord, keyed by the `PASTE` symbol, and
`install` listens for paste events only on a table that has it. That listener
runs in the capture phase, ahead of CodeMirror's own, and stops the event only
when it made a link. Because the key is a Symbol, `Object.keys(table)` is still
exactly the chords. An app that builds its table from `bindings()` and deletes a
chord or two keeps the paste with no change of its own.

## What it gives you

```js
import {install, bindings, modeFor, singleLine, oneLine,
        fromTextarea, fromTextareas} from '@eighttrigrams/kw-codemirror';

install(view, commands);            // the layout, onto a view you already made
install(view, commands, {mode});    // ...in 'markdown' (default), 'text',
                                    //    'source', 'clojure', 'json' or 'input'
modeFor(path);                      // which mode a file gets, by its name —
                                    //    or null: no layout for this file
bindings(commands, {mode});         // the table itself, to read or extend
singleLine(cm);                     // extensions: a doc that stays one line
oneLine(text);                      // that flattening, for a doc before it exists
fromTextarea(textarea, cm);         // an editor onto a form field
fromTextareas(document, cm);        // ...onto every textarea[data-editor]
```

An unknown mode throws rather than falling back to the markdown layout — falling
back would put block motions and fence scanning in a search box and look very
nearly right. Markdown is the default because it is what every caller that passes
no mode has always got, and because it is the one of the six most forgiving to
be wrong about: markdown in a text file costs a fence scan that finds nothing,
where text in a markdown file silently loses the block motions.

`cm` is the CodeMirror namespace *you* have:
`{EditorState, EditorView, keymap, commands}`. Nothing here imports CodeMirror —
a library that imports its own copy is how a bundle ends up with two
`@codemirror/state` in it, which breaks in ways that are very hard to read. So
this package has no dependencies at all, and a ClojureScript project can hand it
shadow-cljs's copy as easily as a JS one hands it esbuild's.

`fromTextarea` keeps the textarea in the form, keeps its name, and mirrors the
document into its value on every change — so nothing about how a page submits has
to change. It hides the field by making it transparent rather than
`display: none`, because a `display: none` field carrying `required` makes Chrome
refuse to submit *and* refuse to focus what it is refusing about, which arrives
as a Submit button that silently does nothing.

## Developing it

```bash
npm test        # the motion arithmetic, in node, no browser
npm run dev     # http://127.0.0.1:8027 — two demo pages to look at
npm run e2e     # the bindings and the form, driven through a real browser
```

`npm run dev` serves `demo/`: the bindings on their own, with the chord that
fired and the hard breaks drawn, and a second page with the editor on a form's
textareas that prints what the form would submit. `npm run e2e` drives that same
page, so the demo is the fixture — a demo that rots gets caught by the tests.

Note that `esbuild --serve` stops when its stdin closes, so `npm run dev` wants a
terminal to sit in.

## Who uses it

Nine apps around `~/Workspace/plurama.eighttrigrams`, in two different ways,
because `plurama/Dockerfile` builds with that workspace as its context and **this
library is outside it** — Docker cannot copy in what is not in the context.

- **blog** — a `file:` dependency of `blog/scripts/zen-editor`, which bundles it
  together with CodeMirror into the one vendored file blog commits. blog runs no
  npm in the image at all, so that file is what ships.
- **personalist**, **tracker**, **treina**, **music**, **rhizome**,
  **cookbook**, **claude-coordinator** and the day-job fork
  **claude-coordinator-lc** — these *do* `npm install` (in an image, or on the
  machine) from their lockfiles, so each carries the library **packed**
  (`npm pack`) in its own `vendor/`, depended on as `file:vendor/...tgz`.

The two coordinator panels are the reason `'clojure'` mode exists: their middle
pane edits the file the file tree is standing on, and what a coordinator stands
on all day is `.clj`. The fork requires upstream's CodeMirror wrapper straight
out of the other checkout, so it runs this library whether or not its own
`package.json` says so — which is how it once came to be two versions behind, and
why it is in the vendor script's list by path.

Of those, tracker and rhizome show it only to users who asked for the keyboard
scheme, in different ways: tracker keeps a plain textarea for everyone who has not
turned vim keys on, and rhizome has no toggle at all — its editor *is* this one.
music was a pair of plain textareas until it wasn't; treina, like rhizome, has no
other mode.

rhizome is a git repo of its own and ships an uberjar rather than an image, so
`make deploy` in the workspace never touches it. It is vendored and checked with
the others anyway, so the copies cannot drift apart, and its dev box carries the
tarball through `rhizome/docker/.build-stage`.

Do not maintain those copies by hand. From the workspace root:

```bash
make editor-vendor    # re-pack, rebuild blog's bundle, refresh the lockfiles
make editor-check     # verify every committed copy matches this source
```

`make deploy` runs the check through plurama's preflight, so a stale copy cannot
ship. The `file:` path in blog's bundler assumes this checkout and
`plurama.eighttrigrams` sit side by side under `~/Workspace`.

**Bump `version` in package.json whenever the source changes.** npm keys a
`file:` dependency by its path, so at an unchanged version it reuses the entry it
already has and each consumer's lockfile keeps the *old* hash — which then fails
the install inside the image. Changing the version changes the tarball's
filename, which is the one thing npm cannot ignore. `make editor-vendor` refuses
to re-pack over a same-version tarball whose contents differ, and says so.
