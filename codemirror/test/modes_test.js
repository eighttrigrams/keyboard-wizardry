// The six modes, and what makes them six rather than six copies.
//
//   npm test
//
// Same trick as the other two binding tests — the commands namespace is a Proxy
// answering every name with the same function each time, so assertions are
// identity checks and a chord pointing at the wrong command cannot pass.
//
// What this file is really about is the *inheritance*. Two tables that happen to
// agree today are not one layout; two tables built from one are. So most of what
// is asserted here is sameness — chord for chord, by identity — and the
// interesting part is the short list of places where sameness is not expected.

import {test} from 'node:test';
import assert from 'node:assert';
import {bindings, markdownBindings, documentBindings, textBindings, sourceBindings,
        shellBindings, clojureBindings, jsonBindings, inputBindings,
        MARKDOWN, TEXT, SOURCE, SHELL, CLOJURE, JSON_MODE, INPUT, DOCUMENT} from '../src/bindings.js';

const called = [];

function stubCommands() {
  const made = new Map();
  return new Proxy({}, {
    get(_, name) {
      if (!made.has(name)) {
        const fn = () => { called.push(String(name)); return true; };
        Object.defineProperty(fn, 'name', {value: String(name)});
        made.set(name, fn);
      }
      return made.get(name);
    }
  });
}

const cmds = stubCommands();
const markdown = bindings(cmds, {mode: MARKDOWN});
const text = bindings(cmds, {mode: TEXT});
const source = bindings(cmds, {mode: SOURCE});
const shell = bindings(cmds, {mode: SHELL});
const clojure = bindings(cmds, {mode: CLOJURE});
const json = bindings(cmds, {mode: JSON_MODE});
const input = bindings(cmds, {mode: INPUT});

// Enough of an EditorView for a command to run against: markdown's option four
// are fence-aware, so they read the document and either delegate or dispatch,
// and the two viewport chords nudge a scroller. An anchor apart from pos is a
// selection, which is what tells markdown's paste from a text file's.
function fakeView(doc, pos, anchor = pos) {
  const dispatched = [];
  const from = Math.min(pos, anchor), to = Math.max(pos, anchor);
  return {
    dispatched,
    scrollDOM: {scrollTop: 0, clientHeight: 0},
    state: {
      doc: {toString: () => doc, length: doc.length},
      selection: {main: {head: pos, anchor, from, to}, ranges: [{from, to}]},
      update: spec => spec
    },
    dispatch: spec => dispatched.push(spec)
  };
}

// The clipboard, holding a URL, and answering at once rather than on a later
// tick — a thenable that calls straight back — so a paste dispatches inside the
// command and outcome() below sees what it did.
Object.defineProperty(globalThis.navigator, 'clipboard', {
  configurable: true,
  value: {readText: () => ({then: f => f('https://example.com')}),
          writeText: () => {}}
});

function runChord(table, chord, doc, pos) {
  called.length = 0;
  const view = fakeView(doc, pos);
  table[chord](view);
  return {delegated: called[0], head: view.dispatched[0]?.selection?.head};
}

// **Identity is the right check, and for ten chords it cannot be made.** Most of
// what a table holds is a command taken off the commands namespace, so two builds
// hold the very same function and === says so. Ten are closures the library
// *makes* while building the table — the fence-aware four, the two sentence
// motions and their selecting pair, and the two viewport nudges, which are
// `cursorViewportUp(commands)` and its mirror. Two builds of the same mode hold
// two such closures, doing the same thing and not ===.
//
// So: identity where identity exists, and where it does not, behaviour — run
// both on the same fixtures and compare everything that came out. The fixtures
// are a line of prose, a ```clojure block — the one document that can tell
// markdown mode's four apart from text mode's — an indented line of code, the
// one that can tell source mode's ctrl+j apart from text mode's, and a word
// selected in prose, the one a pasted URL makes a link of in markdown alone.
const FENCED = '```clojure\n(a b)\n```\n';
const INDENTED = 'if x:\n  doit\ndone';
const FIXTURES = [['just some prose here', 5],
                  [FENCED, FENCED.indexOf('a') + 1],
                  [INDENTED, INDENTED.indexOf('doit') + 2],
                  ['just some prose here', 9, 5]];

function outcome(command, doc, pos, anchor) {
  called.length = 0;
  const view = fakeView(doc, pos, anchor);
  try { command(view); } catch (e) { return {threw: String(e && e.message)}; }
  return {delegated: [...called],
          selection: view.dispatched.map(spec => spec.selection),
          scrolled: view.scrollDOM.scrollTop};
}

function sameCommand(a, b) {
  if (a === b) return true;
  return FIXTURES.every(([doc, pos, anchor]) => {
    try {
      assert.deepStrictEqual(outcome(a, doc, pos, anchor), outcome(b, doc, pos, anchor));
      return true;
    } catch (_) { return false; }
  });
}

function assertSameCommand(a, b, chord) {
  assert.ok(sameCommand(a, b), chord + ' differs between the modes');
}

// The whole of the difference between a markdown document and a text file, as
// far as the keyboard is concerned. Spelled out rather than derived, so that
// adding a ninth and not thinking about it is a failure here.
const MARKDOWN_ONLY = [
  'KeyJ alt', 'KeyL alt', 'KeyI alt', 'KeyK alt',   // by form inside a fence
  'KeyJ ctrl', 'KeyL ctrl',                         // by block, not by line
  'KeyJ ctrl+shift', 'KeyL ctrl+shift',             // ...selecting
  'Backspace alt', 'Backspace ctrl'                 // the two kills, inside a fence
];

// The two chords a document with no structure in it does not have at all —
// ctrl+option+i out of this list leftwards, ctrl+option+k into the previous
// one. Every other chord is in every document mode; these are in the two that
// can hold Clojure, which is what makes them the exception worth naming.
const STRUCTURAL = ['KeyI alt+ctrl', 'KeyK alt+ctrl'];

// And the one that is about prose rather than structure: option+v, which pastes
// a URL over a selection as a link in markdown and plainly everywhere else. Not
// in MARKDOWN_ONLY, because a .clj shares that list and pastes plainly.
const PROSE_ONLY = ['KeyV alt'];

test('the mode constants are what the strings say', () => {
  assert.strictEqual(MARKDOWN, 'markdown');
  assert.strictEqual(TEXT, 'text');
  assert.strictEqual(SOURCE, 'source');
  assert.strictEqual(SHELL, 'shell');
  assert.strictEqual(CLOJURE, 'clojure');
  assert.strictEqual(JSON_MODE, 'json');
  assert.strictEqual(INPUT, 'input');
});

test('the default mode is markdown, which is the layout that had no name', () => {
  // Every consumer that passes no mode — six of the eight — must be untouched by
  // modes existing at all.
  const byDefault = bindings(cmds);
  assert.deepStrictEqual(Object.keys(byDefault).sort(), Object.keys(markdown).sort());
  for (const chord of Object.keys(markdown)) assertSameCommand(byDefault[chord], markdown[chord], chord);
  assert.strictEqual(Object.keys(markdown).length, 50);
});

test("'document' still means markdown, and by the same function", () => {
  // It is exported, so somebody may be spelling it; and blog ships a bundle that
  // re-exports this whole surface, where an old page meets a new bundle.
  assert.strictEqual(DOCUMENT, 'document');
  assert.strictEqual(documentBindings, markdownBindings);
  const asDocument = bindings(cmds, {mode: DOCUMENT});
  for (const chord of Object.keys(markdown)) assertSameCommand(asDocument[chord], markdown[chord], chord);
});

test('an unknown mode throws, and says what the modes are', () => {
  assert.throws(() => bindings(cmds, {mode: 'markdwon'}), /unknown editor mode/);
  assert.throws(() => bindings(cmds, {mode: 'Text'}), /unknown editor mode/);
  assert.throws(() => bindings(cmds, {mode: 'sh'}), /"source"/);
});

test('a text file has every chord a markdown one has, bar the structural pair', () => {
  // Not a smaller layout — the same one. There is nothing about a .txt that
  // takes a key away except the two chords that need a list to move in and out
  // of; what changes otherwise is what eight of them can mean.
  const missing = Object.keys(markdown).filter(c => !(c in text));
  assert.deepStrictEqual(missing.sort(), [...STRUCTURAL].sort());
  assert.strictEqual(Object.keys(text).length, 48);
});

test('and 37 of those 48 are the very same command', () => {
  const differ = Object.keys(text).filter(c => !sameCommand(markdown[c], text[c]));
  assert.deepStrictEqual(differ.sort(), [...MARKDOWN_ONLY, ...PROSE_ONLY].sort());
});

test('what a text file loses is blocks and fences, and nothing else', () => {
  // The option four, one at a time, so a failure names which: plain word and line
  // motion, taken straight off the commands namespace.
  assert.strictEqual(text['KeyJ alt'], cmds.cursorGroupLeft);
  assert.strictEqual(text['KeyL alt'], cmds.cursorGroupRight);
  assert.strictEqual(text['KeyI alt'], cmds.cursorLineUp);
  assert.strictEqual(text['KeyK alt'], cmds.cursorLineDown);
  // The ctrl pair is the library's own, because CodeMirror has no command for
  // "the end of the line, or the line above if I am already there".
  const doc = 'alpha\nbeta\ngamma';
  const at = i => runChord(text, 'KeyJ ctrl', doc, i).head;
  assert.strictEqual(at(doc.indexOf('beta') + 2), doc.indexOf('beta'), 'to the start of the line');
  assert.strictEqual(at(doc.indexOf('beta')), doc.indexOf('beta') - 1, 'then to the end of the one above');
  const to = i => runChord(text, 'KeyL ctrl', doc, i).head;
  assert.strictEqual(to(doc.indexOf('beta') + 2), doc.indexOf('beta') + 4, 'to the end of the line');
  assert.strictEqual(to(doc.indexOf('beta') + 4), doc.indexOf('gamma'), 'then to the start of the one below');
});

test('the ctrl pair walks the file rather than jamming at an end', () => {
  // The one thing that changed about text mode. cursorLineStart is a no-op once
  // the caret is at the start of the line — pressed twice from the middle of a
  // line it goes somewhere and then nowhere, which reads as a key that stopped
  // working. These keep going.
  const doc = 'alpha\nbeta\ngamma';
  let pos = doc.indexOf('beta') + 2;
  const walked = [];
  for (let i = 0; i < 4; i++) { pos = runChord(text, 'KeyJ ctrl', doc, pos).head; walked.push(pos); }
  assert.deepStrictEqual(walked, [6, 5, 0, 0], 'start of beta, end of alpha, start of alpha, and there it stops');
});

test('shift+ctrl selects exactly as far as ctrl moves, in every mode', () => {
  // Not a separate definition: selectTo() is handed the same pure motion motion()
  // is, so the two cannot disagree about where the chord goes.
  const doc = 'alpha\nbeta\n\ngamma';
  for (const [name, table] of [['text', text], ['source', source], ['markdown', markdown],
                              ['clojure', clojure]]) {
    for (const [move, select] of [['KeyJ ctrl', 'KeyJ ctrl+shift'],
                                  ['KeyL ctrl', 'KeyL ctrl+shift']]) {
      const at = doc.indexOf('beta') + 2;
      assert.strictEqual(runChord(table, select, doc, at).head,
                         runChord(table, move, doc, at).head,
                         `${name}: ${select} does not select as far as ${move} moves`);
    }
  }
});

test('text mode is what markdown mode already does outside a fence', () => {
  // The claim the inheritance rests on: markdown's option four are wrappers whose
  // *fallback* is the command text mode binds. So the two are not two behaviours
  // that resemble each other — in prose they are one.
  const prose = 'just some prose here';
  for (const chord of ['KeyJ alt', 'KeyL alt', 'KeyI alt', 'KeyK alt']) {
    const {delegated} = runChord(markdown, chord, prose, 5);
    assert.strictEqual(text[chord].name, delegated, chord);
    assert.strictEqual(text[chord], cmds[delegated], chord);
  }
});

test('a ```clojure block in a text file is text, not code', () => {
  // The same document that makes markdown mode move by form. A .txt that happens
  // to contain three backticks is still a .txt.
  const doc = '```clojure\n(a b)\n```\n';
  const pos = doc.indexOf('a') + 1;
  const {delegated, head} = runChord(text, 'KeyL alt', doc, pos);
  assert.strictEqual(delegated, 'cursorGroupRight');
  assert.strictEqual(head, undefined, 'text mode moved the caret itself, so it scanned for a fence');
  // ...where markdown mode, on that very document, does not.
  assert.strictEqual(runChord(markdown, 'KeyL alt', doc, pos).delegated, undefined);
});

test('the ctrl pair is the ends of the line, and the block is what markdown adds', () => {
  // The caret on the second line of a two-line block: the one place where "start
  // of this line" and "start of this block" are different answers.
  const doc = 'alpha\nbeta\n\ngamma';
  const at = doc.indexOf('beta') + 2;
  assert.strictEqual(runChord(text, 'KeyJ ctrl', doc, at).head, doc.indexOf('beta'), 'text went to the line');
  assert.strictEqual(runChord(markdown, 'KeyJ ctrl', doc, at).head, 0, 'markdown went to the block');
});

test('a shell-like fence is a shell script, and the ctrl pair says so', () => {
  // The second language markdown mode understands inside a fence, and the whole
  // of what it changes. In a code block there are no blank lines, so markdown's
  // "end of this block" is the far side of the entire listing — which is the
  // wrong answer often enough to be worth a rule.
  const doc = '# title\n\n```sh\necho a\necho b\n```\n\nafter\n';
  const b = doc.indexOf('echo b');
  assert.strictEqual(runChord(markdown, 'KeyJ ctrl', doc, b + 2).head, b, 'to the start of the code line');
  assert.strictEqual(runChord(markdown, 'KeyL ctrl', doc, b + 2).head, b + 6, 'to the end of it');
});

test('and it may not step out of the block it is in', () => {
  // The same confinement the sexp motions have. A chord meaning "the neighbouring
  // line" should not, at the edge of a fence, mean "leave the code".
  const doc = '# title\n\n```sh\necho a\necho b\n```\n\nafter\n';
  const a = doc.indexOf('echo a'), b = doc.indexOf('echo b');
  assert.strictEqual(runChord(markdown, 'KeyJ ctrl', doc, a).head, a, 'up and out of the opening fence');
  assert.strictEqual(runChord(markdown, 'KeyL ctrl', doc, b + 6).head, b + 6, 'down and out of the closing one');
  // ...but inside it, the two lines are neighbours as they would be in a .sh.
  assert.strictEqual(runChord(markdown, 'KeyJ ctrl', doc, b).head, b - 1, 'to the end of the line above');
  assert.strictEqual(runChord(markdown, 'KeyL ctrl', doc, a + 6).head, b, 'to the start of the line below');
});

test('a ```js fence is prose, because the spec says two languages and no third', () => {
  // Being wrong in the safe direction: a language nobody taught it keeps the
  // markdown bindings, where guessing would quietly take the block motions away
  // from a document that is mostly prose.
  const doc = '# title\n\n```js\nlet a\nlet b\n```\n\nafter\n';
  const b = doc.indexOf('let b');
  // Past the start of its own line and all the way to the top of the block,
  // which for a fence markdown does not understand is the ```js line itself.
  assert.strictEqual(runChord(markdown, 'KeyJ ctrl', doc, b + 2).head, doc.indexOf('```js'),
                     'it moved by block, as prose does');
  // ...where a ```sh block, on the identical document, stops at the line.
  const sh = doc.replace('```js', '```sh');
  const sb = sh.indexOf('let b');
  assert.strictEqual(runChord(markdown, 'KeyJ ctrl', sh, sb).head, sb - 1,
                     'the one word of the info string is the whole of the difference');
});

test('everything above the line is inherited, so it is identical in both', () => {
  // The line operations, paging, scrolling, centring, the clipboard: written once
  // in the multi-line base, so there is no second copy to fall behind.
  const INHERITED = ['Enter shift', 'Enter meta',
                     'KeyI ctrl+meta', 'KeyK ctrl+meta', 'KeyL ctrl+meta', 'KeyJ ctrl+meta',
                     'KeyP alt+meta', 'Semicolon alt+meta',
                     'KeyP alt+ctrl+meta', 'Semicolon alt+ctrl+meta',
                     'KeyI alt+meta+shift', 'KeyK alt+meta+shift',
                     'KeyI alt+meta', 'KeyK alt+meta',
                     'Semicolon meta', 'Semicolon ctrl+meta',
                     'KeyI meta', 'KeyK meta', 'KeyI meta+shift', 'KeyK meta+shift',
                     'KeyC alt', 'KeyX alt', 'KeyA alt', 'Backquote alt'];
  for (const chord of INHERITED) assertSameCommand(text[chord], markdown[chord], chord);
});

// What being code adds to a text file, so far. Spelled out like MARKDOWN_ONLY,
// and for the same reason: growing it without thinking is a failure here.
const SOURCE_ONLY = [
  'KeyJ ctrl', 'KeyJ ctrl+shift'   // the indent stage, and its selecting pair
];

test('a source file is a text file except for the indent stage on ctrl+j', () => {
  // The first entry from the spec's Source file editing section. Everything
  // else is still text mode, chord for chord — when the token motions land,
  // SOURCE_ONLY is the list that has to be told.
  assert.deepStrictEqual(Object.keys(source).sort(), Object.keys(text).sort());
  const differ = Object.keys(text).filter(c => !sameCommand(text[c], source[c]));
  assert.deepStrictEqual(differ.sort(), [...SOURCE_ONLY].sort());
});

test('source ctrl+j walks indent, line start, line above — and shift selects the same walk', () => {
  const doc = 'if x:\n  doit\ndone';
  const start = doc.indexOf('  doit');
  let pos = doc.indexOf('doit') + 4;
  const walked = [];
  for (let i = 0; i < 3; i++) { pos = runChord(source, 'KeyJ ctrl', doc, pos).head; walked.push(pos); }
  assert.deepStrictEqual(walked, [start + 2, start, start - 1],
    'the indent, the line start, the end of the line above');
  assert.strictEqual(runChord(source, 'KeyJ ctrl+shift', doc, doc.indexOf('doit') + 4).head,
                     start + 2, 'shift+ctrl+j selects exactly as far as the first stage moves');
  // ...where a text file has no indent stage at all.
  assert.strictEqual(runChord(text, 'KeyJ ctrl', doc, doc.indexOf('doit') + 4).head, start,
                     'text mode goes straight to the line start');
});

test('an indented line in a ```sh fence gets the indent stage too', () => {
  // A fence is a document of another kind inside this one: when source mode's
  // ctrl+j grew its indent stage, the fence had to grow it in the same commit.
  const doc = '# title\n\n```sh\nif x; then\n  echo a\nfi\n```\n\nafter\n';
  const line = doc.indexOf('  echo a');
  assert.strictEqual(runChord(markdown, 'KeyJ ctrl', doc, line + 4).head, line + 2, 'to the indent');
  assert.strictEqual(runChord(markdown, 'KeyJ ctrl', doc, line + 2).head, line, 'then the line start');
  assert.strictEqual(runChord(markdown, 'KeyJ ctrl', doc, line).head, line - 1, 'then the line above');
});

test("'shell' still means source, and by the same function", () => {
  // The mode's first, narrower name — the spec's source category *contains* the
  // shell script, so the mode widened rather than changed, and a caller that
  // says 'shell' today must get whatever source mode grows tomorrow.
  assert.strictEqual(shellBindings, sourceBindings);
  assert.deepStrictEqual(Object.keys(shell).sort(), Object.keys(source).sort());
  for (const chord of Object.keys(source)) assertSameCommand(shell[chord], source[chord], chord);
});

test('input mode reaches the same ends of the line that a text file does', () => {
  // Not a coincidence and not a third spelling: a one-line document is a text
  // file with one line in it, so the ctrl pair must be the very same commands.
  for (const chord of ['KeyJ ctrl', 'KeyL ctrl', 'KeyJ ctrl+shift', 'KeyL ctrl+shift',
                       'KeyJ alt', 'KeyL alt']) {
    assert.strictEqual(input[chord], text[chord], chord);
  }
});

test('no mode introduces a chord markdown does not have', () => {
  // The point of modes is one layout on four documents. A chord that exists only
  // in a .sh is a second layout to learn, which is the thing this avoids.
  for (const [name, table] of [['text', text], ['source', source], ['clojure', clojure],
                              ['json', json], ['input', input]]) {
    const extra = Object.keys(table).filter(c => !(c in markdown));
    assert.deepStrictEqual(extra, [], name);
  }
});

test('modifiers are spelled in the order chord() produces, in every mode', () => {
  const ORDER = ['alt', 'ctrl', 'meta', 'shift'];
  for (const [name, table] of [['markdown', markdown], ['text', text],
                               ['source', source], ['clojure', clojure], ['json', json],
                               ['input', input]]) {
    for (const chord of Object.keys(table)) {
      const [, mods = ''] = chord.split(' ');
      const held = mods ? mods.split('+') : [];
      const sorted = [...held].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
      assert.deepStrictEqual(held, sorted, `${name}: ${chord} has its modifiers out of order`);
    }
  }
});

test('every chord in every mode is callable', () => {
  for (const [name, table] of [['markdown', markdown], ['text', text],
                               ['source', source], ['clojure', clojure], ['json', json],
                               ['input', input]]) {
    for (const [chord, command] of Object.entries(table)) {
      assert.strictEqual(typeof command, 'function', `${name}: ${chord} is not callable`);
    }
  }
});

test('the tables share no mutable state', () => {
  // Every one is built by Object.assign onto a fresh base. A base object returned
  // rather than rebuilt would mean one mode's construction editing another's
  // table — and with four modes on one base, editing three.
  const a = textBindings(cmds);
  a['KeyJ meta'] = 'clobbered';
  for (const build of [markdownBindings, textBindings, sourceBindings, clojureBindings,
                       jsonBindings, inputBindings]) {
    assert.notStrictEqual(build(cmds)['KeyJ meta'], 'clobbered', build.name);
  }
});

// --- clojure mode -----------------------------------------------------------
//
// The claim under all of these: a .clj is what a ```clojure block is a piece of.
// So the tests are mostly *equalities* — with markdown inside a fence, with text
// everywhere the document is not Clojure-shaped — and the one genuine difference
// is that there is no outside to fall back to.

test('a Clojure file has the same chords as a markdown one, all 50', () => {
  // Including the structural pair, which is the whole of what these two modes
  // have and the other three do not: they are the documents that can hold
  // Clojure.
  assert.deepStrictEqual(Object.keys(clojure).sort(), Object.keys(markdown).sort());
  assert.strictEqual(Object.keys(clojure).length, 50);
});

test('and it differs from a text file in exactly the eight markdown differs in', () => {
  // Not a new list. Markdown adds blocks and fences to a text file; Clojure mode
  // adds the same two things with the questions already answered, so the set of
  // chords that had to change is the same set.
  const differ = Object.keys(text).filter(c => !sameCommand(text[c], clojure[c]));
  assert.deepStrictEqual(differ.sort(), [...MARKDOWN_ONLY].sort());
});

test('the option four move by form with no fence to find', () => {
  // The document is bare Clojure — no backticks anywhere. Markdown mode finds no
  // fence and falls back to word motion; Clojure mode moves by form, because the
  // file is the block.
  const doc = '(defn alpha [x]\n  (inc x))\n';
  const at = doc.indexOf('inc') + 1;
  assert.strictEqual(runChord(markdown, 'KeyL alt', doc, at).delegated, 'cursorGroupRight',
                     'markdown, with no fence, is a text file');
  const {delegated, head} = runChord(clojure, 'KeyL alt', doc, at);
  assert.strictEqual(delegated, undefined, 'clojure delegated to nothing — it moved by form');
  assert.strictEqual(head, doc.indexOf('inc') + 3, 'over the rest of `inc`');
  assert.strictEqual(runChord(clojure, 'KeyL alt', doc, doc.indexOf('inc') + 3).head,
                     doc.indexOf('x))') + 1, 'then over `x`');
});

test('...in both directions, and in and out of a list', () => {
  // Calva's four senses, which is what the VSCode keymap binds and the reason
  // these are the ones on these keys.
  const doc = '(a (b c) d)';
  assert.strictEqual(runChord(clojure, 'KeyJ alt', doc, doc.indexOf('d')).head, doc.indexOf('(b'),
                     'option+j back over the previous form, list and all');
  assert.strictEqual(runChord(clojure, 'KeyK alt', doc, 0).head, 1,
                     'option+k down into the list');
  assert.strictEqual(runChord(clojure, 'KeyI alt', doc, doc.indexOf('c')).head, doc.indexOf(') d') + 1,
                     'option+i up and out of the inner one');
});

test('the file is the fence: inside a ```clojure block, markdown does what clojure mode does', () => {
  // The whole design in one assertion. Markdown mode's option four are
  // sexpAware(): find the fence, move by form inside it. Clojure mode is the
  // same four with the bounds already known. So on the same code, at the same
  // offset, they must land in the same place.
  //
  // The ctrl pair is in here too now. It used to be left out, because markdown's
  // asked only about a *shell-like* fence and so kept the block motion inside a
  // ```clojure one — which was the one place the claim was not true. It asks
  // about a Clojure fence first now, so the file and the fence agree on every
  // chord that has anything to do with Clojure.
  const body = '(defn alpha [x]\n  (inc x))\n\n(defn beta [y]\n  (dec y))\n';
  const fenced = '# a note\n\n```clojure\n' + body + '```\n\nafter\n';
  const offset = fenced.indexOf(body);
  for (const chord of ['KeyJ alt', 'KeyL alt', 'KeyI alt', 'KeyK alt',
                       'KeyJ ctrl', 'KeyL ctrl', 'Backspace alt', 'Backspace ctrl',
                       ...STRUCTURAL]) {
    for (let pos = 0; pos < body.length; pos++) {
      const inFile = runChord(clojure, chord, body, pos).head;
      const inFence = runChord(markdown, chord, fenced, offset + pos).head;
      // The two kills are in this loop as well, and a kill with nothing to
      // remove dispatches nothing at all — where a motion always dispatches,
      // even when it lands where it started. So "neither did anything" is an
      // agreement and has to be read as one.
      const where = `${chord} at ${pos} differs between the file and the fence`;
      if (inFile === undefined) assert.strictEqual(inFence, undefined, where);
      else assert.strictEqual(inFence, inFile + offset, where);
    }
  }
});

test('the ctrl pair is the two ends of the form the caret is in', () => {
  // Just inside the delimiters, and the innermost list wins — the form you are
  // standing in is what counts.
  const one = '(a b c )';
  assert.strictEqual(runChord(clojure, 'KeyJ ctrl', one, one.indexOf(' )')).head, 1,
                     '(a b c| ) -> (|a b c )');
  const nested = '(comment (a b c))';
  const inner = nested.indexOf('c)') + 1;        // the c of the inner list, not of `comment`
  assert.strictEqual(runChord(clojure, 'KeyJ ctrl', nested, inner).head, nested.indexOf('(a') + 1,
                     '(comment (a b c|)) -> (comment (|a b c))');
  assert.strictEqual(runChord(clojure, 'KeyL ctrl', nested, nested.indexOf('a')).head,
                     inner, '...and forward, to just inside the closing one');
  // ...where a text file is still looking at lines.
  const doc = '(defn alpha [x]\n  (inc x))\n';
  assert.strictEqual(runChord(text, 'KeyJ ctrl', doc, doc.indexOf('inc') + 1).head,
                     doc.indexOf('  (inc'), 'a text file goes to the start of the line');
});

test('...it steps over a complex form rather than stopping inside it', () => {
  // What decides the destination is the form the caret sits in and nothing
  // smaller: the lists in between are stepped over whole, exactly as option+j
  // steps over them.
  const doc = '((abc) (cde) (efg))';
  assert.strictEqual(runChord(clojure, 'KeyJ ctrl', doc, doc.indexOf('(efg')).head, 1,
                     '((abc) (cde) |(efg)) -> (|(abc) (cde) (efg))');
  assert.strictEqual(runChord(clojure, 'KeyL ctrl', doc, doc.indexOf('(cde')).head,
                     doc.lastIndexOf(')'),
                     '...and forward, past both of them to just inside the close');
});

test('...and pressed again it stays put', () => {
  // "if already at the beginning of the SEXP, stay there (don't jump out of
  // it)" — the spec's words, and the one chord here that deliberately does
  // nothing the second time.
  const doc = '(comment (a b c))';
  const walked = [];
  let pos = doc.indexOf('b');
  for (let i = 0; i < 3; i++) { pos = runChord(clojure, 'KeyJ ctrl', doc, pos).head; walked.push(pos); }
  const inner = doc.indexOf('(a') + 1;
  assert.deepStrictEqual(walked, [inner, inner, inner], 'just inside the inner list, and there it stays');
});

test('the ctrl pair moves nowhere where there is no form to be in', () => {
  // At the top level of a file, between forms, nothing encloses the caret.
  const doc = '(a)\n\n(b)\n';
  assert.strictEqual(runChord(clojure, 'KeyJ ctrl', doc, 4).head, 4);
  assert.strictEqual(runChord(clojure, 'KeyL ctrl', doc, 4).head, 4);
});

test('and shift+ctrl selects as far as the ctrl pair moves', () => {
  const doc = '(defn alpha [x]\n  (inc x))\n\n(defn beta [y]\n  (dec y))\n';
  const at = doc.indexOf('dec') + 1;
  for (const [move, select] of [['KeyJ ctrl', 'KeyJ ctrl+shift'],
                                ['KeyL ctrl', 'KeyL ctrl+shift']]) {
    assert.strictEqual(runChord(clojure, select, doc, at).head,
                       runChord(clojure, move, doc, at).head, select);
  }
});

test('everything above the form is inherited, so it is identical to a text file', () => {
  // Same list as the markdown/text one above, and the same reason: written once
  // in the multi-line base. A fifth mode must not be a fifth copy of it.
  const INHERITED = ['Enter shift', 'Enter meta',
                     'KeyI ctrl+meta', 'KeyK ctrl+meta', 'KeyL ctrl+meta', 'KeyJ ctrl+meta',
                     'KeyP alt+meta', 'Semicolon alt+meta',
                     'KeyP alt+ctrl+meta', 'Semicolon alt+ctrl+meta',
                     'KeyI alt+meta+shift', 'KeyK alt+meta+shift',
                     'KeyI alt+meta', 'KeyK alt+meta',
                     'Semicolon meta', 'Semicolon ctrl+meta',
                     'KeyI meta', 'KeyK meta', 'KeyI meta+shift', 'KeyK meta+shift',
                     'KeyJ meta', 'KeyL meta', 'KeyJ meta+shift', 'KeyL meta+shift',
                     'KeyC alt', 'KeyV alt', 'KeyX alt', 'KeyA alt', 'Backquote alt'];
  for (const chord of INHERITED) assertSameCommand(clojure[chord], text[chord], chord);
});

test('ctrl+option+i goes out of this list leftwards, ctrl+option+k into the previous one', () => {
  // The mirrors of option+i and option+k, which the spec names in exactly those
  // words — implemented in sexp.js from the start and, until now, bound to
  // nothing, so the two chords did nothing at all in a .clj.
  const doc = '(a (b c) d)';
  assert.strictEqual(runChord(clojure, 'KeyI alt+ctrl', doc, doc.indexOf('c')).head,
                     doc.indexOf('(b'), 'out of the inner list, to its left');
  assert.strictEqual(runChord(clojure, 'KeyK alt+ctrl', doc, doc.indexOf('d')).head,
                     doc.indexOf(') d'), 'back into the list before the caret, at its right edge');
});

test('...and they are the ones the option pair mirrors', () => {
  // option+i out and rightwards, ctrl+option+i out and leftwards, from the very
  // same caret: the two ends of the list it was standing in.
  const doc = '(a (b c) d)';
  const at = doc.indexOf('c');
  assert.strictEqual(runChord(clojure, 'KeyI alt', doc, at).head, doc.indexOf(') d') + 1);
  assert.strictEqual(runChord(clojure, 'KeyI alt+ctrl', doc, at).head, doc.indexOf('(b'));
});

test('in prose the structural pair is swallowed, and in a .txt it is not bound at all', () => {
  // Two different silences, and the difference matters. In a markdown document
  // the chord is the scheme's — there is simply no list here — so it is bound to
  // a no-op and install() stops the key; nothing underneath can give it a second
  // meaning. A text file has no structure anywhere in it, so the chord is not
  // the scheme's at all and passes through to the app.
  const prose = 'just some prose here';
  for (const chord of STRUCTURAL) {
    assert.strictEqual(runChord(markdown, chord, prose, 5).head, undefined,
                       `${chord} moved the caret in prose`);
    assert.ok(!(chord in text), `${chord} should not be in a text file's table`);
    assert.ok(!(chord in source), `${chord} should not be in a source file's table`);
    assert.ok(!(chord in input), `${chord} should not be in a one-line field's table`);
  }
});

// What a kill removed: the range it dispatched as a change, as [from, to].
function runKill(table, chord, doc, pos, to) {
  called.length = 0;
  const view = fakeView(doc, pos);
  if (to != null) { view.state.selection.main.to = to; view.state.selection.main.head = to; }
  table[chord](view);
  const spec = view.dispatched[0];
  return {delegated: called[0],
          removed: spec && spec.changes
            ? doc.slice(spec.changes.from, spec.changes.to) : undefined};
}

test('option+delete kills the form to the left', () => {
  // backward-kill-sexp. The spec names it that, and it removes exactly what
  // option+j moves over — the same motion, the same bounds.
  const doc = '(a (b c) d)';
  assert.strictEqual(runKill(clojure, 'Backspace alt', doc, doc.indexOf(' d')).removed, '(b c)',
                     'the list to the left, whole');
  assert.strictEqual(runKill(clojure, 'Backspace alt', doc, doc.length - 1).removed, 'd',
                     '...and an atom is a form too');
});

test('...and it removes exactly what option+j would have moved over', () => {
  // One motion, two chords: a kill that disagreed with the movement it mirrors
  // would be a second definition of where a form begins.
  const doc = '(defn alpha [x]\n  (inc x))\n';
  const at = doc.indexOf('x))') + 1;
  const {removed} = runKill(clojure, 'Backspace alt', doc, at);
  assert.strictEqual(doc.slice(runChord(clojure, 'KeyJ alt', doc, at).head, at), removed);
});

test('a selection is deleted as it stands, kill or no kill', () => {
  // What any delete key does. A kill that reached past a selection the user made
  // on purpose would be the one place this scheme surprises somebody.
  const doc = '(a (b c) d)';
  assert.strictEqual(runKill(clojure, 'Backspace alt', doc, doc.indexOf('(b'), doc.indexOf(' d')).removed,
                     '(b c)');
});

test('ctrl+delete kills back to the start of the form', () => {
  // The kill that mirrors ctrl+j, as option+delete mirrors option+j: it removes
  // exactly the text that chord walks over.
  const doc = '(comment (a b c))';
  const at = doc.indexOf('c)') + 1;
  assert.strictEqual(runKill(clojure, 'Backspace ctrl', doc, at).removed, 'a b c');
  assert.strictEqual(doc.slice(runChord(clojure, 'KeyJ ctrl', doc, at).head, at),
                     runKill(clojure, 'Backspace ctrl', doc, at).removed,
                     'the kill and the motion agree, by construction');
  // Inside a ```clojure fence, the same; in prose, the start of the line.
  const fenced = '# a note\n\n```clojure\n(comment (a b c))\n```\n';
  assert.strictEqual(runKill(markdown, 'Backspace ctrl', fenced, fenced.indexOf('c)') + 1).removed,
                     'a b c');
  assert.strictEqual(runKill(markdown, 'Backspace ctrl', 'just some prose here', 9).delegated,
                     'deleteToLineStart');
  // ...which is what every other mode binds, unwrapped — and it is the line
  // their own ctrl+j goes to, so the pairing holds there too.
  assert.strictEqual(text['Backspace ctrl'], cmds.deleteToLineStart);
  assert.strictEqual(source['Backspace ctrl'], cmds.deleteToLineStart);
  assert.strictEqual(input['Backspace ctrl'], cmds.deleteToLineStart);
});

test('in a fence markdown kills a form; in prose it is the group to the left', () => {
  const fenced = '# a note\n\n```clojure\n(a (b c) d)\n```\n';
  assert.strictEqual(runKill(markdown, 'Backspace alt', fenced, fenced.indexOf(' d')).removed,
                     '(b c)', 'inside the fence, a form');
  const prose = 'just some prose here';
  const {delegated, removed} = runKill(markdown, 'Backspace alt', prose, 9);
  assert.strictEqual(delegated, 'deleteGroupBackward', 'outside it, what the key always did');
  assert.strictEqual(removed, undefined, 'and markdown did not remove anything itself');
  // ...which is the very command a text file binds, with nothing wrapped round it.
  assert.strictEqual(text['Backspace alt'], cmds.deleteGroupBackward);
  assert.strictEqual(source['Backspace alt'], cmds.deleteGroupBackward);
  assert.strictEqual(input['Backspace alt'], cmds.deleteGroupBackward);
});

test('a string full of parentheses is a string, and the motions know it', () => {
  // sexp.js classifies before it moves, so this is really a test that Clojure
  // mode is using that and not a bracket counter. `"(("` is one atom.
  const doc = '(a "((" b)';
  assert.strictEqual(runChord(clojure, 'KeyL alt', doc, doc.indexOf('"')).head,
                     doc.indexOf('"((" ') + 4, 'over the whole string');
});

// --- json mode --------------------------------------------------------------
//
// Clojure mode on JSON's reader. So the first claim is sameness with clojure
// mode — the same chords, differing from a text file in the same places — and
// the rest is what JSON's reader changes: the colon is whitespace, so a key and
// its value are two forms, and `;` and `#` are nothing special.

test('a JSON file has the chords a Clojure file has, all 50', () => {
  assert.deepStrictEqual(Object.keys(json).sort(), Object.keys(clojure).sort());
  const differ = Object.keys(text).filter(c => !sameCommand(text[c], json[c]));
  assert.deepStrictEqual(differ.sort(), [...MARKDOWN_ONLY].sort(),
                         'the same eight as clojure and markdown, and no ninth');
});

test('option+delete after a value takes the value and leaves the key standing', () => {
  // The case that asked for this mode.
  for (const doc of ['"abc":"def"', '{"abc": "def"}', '{\n  "abc": "def"\n}']) {
    const at = doc.indexOf('def') + 4;
    assert.strictEqual(runKill(json, 'Backspace alt', doc, at).removed, '"def"', doc);
  }
  // ...and pressed again, the key — with the colon after it, as a comma goes
  // with the form before it in a Clojure map.
  const doc = '{"abc": }';
  const at = doc.indexOf('}');
  assert.strictEqual(runKill(json, 'Backspace alt', doc, at).removed, '"abc": ');
});

test('option+l walks key, value, key, value', () => {
  const doc = '{"a": 1, "b": [true, null], "c": {"d": "e"}}';
  const stops = [];
  let pos = 1;
  for (let i = 0; i < 6; i++) { pos = runChord(json, 'KeyL alt', doc, pos).head; stops.push(pos); }
  const after = s => doc.indexOf(s) + s.length;
  assert.deepStrictEqual(stops, [after('"a"'), after('1'), after('"b"'), after('[true, null]'),
                                 after('"c"'), after('{"d": "e"}')]);
  // ...and back again by option+j, stopping at each start.
  assert.strictEqual(runChord(json, 'KeyJ alt', doc, doc.length - 1).head, doc.indexOf('{"d"'));
  assert.strictEqual(runChord(json, 'KeyJ alt', doc, doc.indexOf('{"d"')).head, doc.indexOf('"c"'));
});

test('the ctrl pair is the two ends of the object or array the caret is in', () => {
  const doc = '{"a": [1, 2, 3], "b": 4}';
  const inArray = doc.indexOf('2');
  assert.strictEqual(runChord(json, 'KeyJ ctrl', doc, inArray).head, doc.indexOf('1'));
  assert.strictEqual(runChord(json, 'KeyL ctrl', doc, inArray).head, doc.indexOf(']'));
  const inObject = doc.indexOf('"b"');
  assert.strictEqual(runChord(json, 'KeyJ ctrl', doc, inObject).head, 1,
                     'the array between is stepped over, not stopped in');
  assert.strictEqual(runChord(json, 'KeyL ctrl', doc, inObject).head, doc.length - 1);
  // And ctrl+delete removes what ctrl+j walks over.
  assert.strictEqual(runKill(json, 'Backspace ctrl', doc, doc.indexOf(', 3')).removed, '1, 2');
});

test('option+k and option+i go into and out of objects and arrays', () => {
  const doc = '{"a": [1, 2], "b": 3}';
  assert.strictEqual(runChord(json, 'KeyK alt', doc, doc.indexOf('[')).head, doc.indexOf('1'));
  assert.strictEqual(runChord(json, 'KeyI alt', doc, doc.indexOf('2')).head, doc.indexOf(']') + 1);
  assert.strictEqual(runChord(json, 'KeyI alt+ctrl', doc, doc.indexOf('2')).head, doc.indexOf('['));
});

test('JSON is not read as Clojure', () => {
  // A ; and a # are ordinary characters in a JSON string and cannot appear
  // outside one — but a paren can sit in an unquoted value no more than a
  // semicolon can, so the telling cases are the ones Clojure would misread.
  // In clojure mode `#` would be a prefix glued to the next form; here the
  // colon after "a" separates, and a key is its own form.
  const doc = '{"a":"b","c":"d"}';
  assert.strictEqual(runChord(json, 'KeyL alt', doc, 1).head, 4, 'the key alone');
  assert.strictEqual(runChord(clojure, 'KeyL alt', doc, 1).head, 4,
                     'clojure agrees here — the string ends the atom');
  assert.strictEqual(runChord(json, 'KeyL alt', doc, 4).head, 8, 'the colon skipped, the value');
  assert.strictEqual(runChord(clojure, 'KeyL alt', doc, 4).head, 5,
                     'where clojure takes the colon for a form of its own');
});

test('a JSONC comment is not a form, and a slash in a string is not a comment', () => {
  const doc = '{\n  // the port\n  "port": 80, /* no, 443 */ "url": "http://x"\n}';
  assert.strictEqual(runChord(json, 'KeyL alt', doc, 1).head, doc.indexOf(': 80'),
                     'over the comment, onto the key');
  assert.strictEqual(runChord(json, 'KeyL alt', doc, doc.indexOf(', /*')).head,
                     doc.indexOf(': "http'), 'over the block comment too');
  assert.strictEqual(runChord(json, 'KeyL ctrl', doc, doc.indexOf('"url"')).head,
                     doc.indexOf('}', doc.indexOf('"url"')), 'the // in the URL is inside a string');
});

test('inside a ```json block, markdown does what json mode does', () => {
  // The same claim the ```clojure fence makes, for the third language: a fence
  // is a file of that kind. Every offset of the body, every structural chord.
  const body = '{"a": [1, 2, {"b": null}], "c": "d"}\n';
  const pre = '# a note\n\n```json\n';
  const fenced = pre + body + '```\n\nafter\n';
  const shift = x => (x == null ? x : x - pre.length);
  for (const chord of ['KeyJ alt', 'KeyL alt', 'KeyI alt', 'KeyK alt', 'KeyJ ctrl', 'KeyL ctrl',
                       'KeyI alt+ctrl', 'KeyK alt+ctrl']) {
    for (let pos = 0; pos < body.length; pos++) {
      assert.strictEqual(shift(runChord(markdown, chord, fenced, pre.length + pos).head),
                         runChord(json, chord, body, pos).head, `${chord} at ${pos}`);
    }
  }
  // The case that asked for json mode, inside a fence.
  const doc = 'see:\n\n```json\n"abc":"def"\n```\n';
  assert.strictEqual(runKill(markdown, 'Backspace alt', doc, doc.indexOf('def') + 4).removed, '"def"');
});

test('a ```json block reads JSON, not Clojure', () => {
  // The colon: whitespace to JSON's reader, a form of its own to Clojure's.
  const pick = lang => {
    const doc = '```' + lang + '\n{"a":"b"}\n```\n';
    const from = doc.indexOf('"a"') + 3;
    return runChord(markdown, 'KeyL alt', doc, from).head - from;
  };
  assert.strictEqual(pick('json'), ':"b"'.length, 'over the colon onto the value');
  assert.strictEqual(pick('clojure'), 1, 'the colon alone, as Clojure reads it');
});
