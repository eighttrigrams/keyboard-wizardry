// A URL pasted over selected prose makes it a markdown link — the rule in
// links.js, and the two ways a paste reaches it: option+v through the table, and
// the browser's cmd+v through install()'s paste listener.
//
//   npm test
//
// Fixtures carry the selection as two "|", start and end, and the outcome as the
// whole document afterwards, so an assertion reads as the text it is about.

import {test} from 'node:test';
import assert from 'node:assert';
import {isUrl, linkOver} from '../src/links.js';
import {linkSelection} from '../src/custom-commands.js';
import {bindings, install, PASTE,
        MARKDOWN, TEXT, SOURCE, CLOJURE, JSON_MODE, INPUT} from '../src/bindings.js';

const URL = 'https://example.com/a?b=c#d';

function unmark(marked) {
  const from = marked.indexOf('|');
  const to = marked.indexOf('|', from + 1) - 1;
  assert.ok(from !== -1 && to >= from, 'fixture needs two | around the selection');
  return [marked.replace('|', '').replace('|', ''), from, to];
}

// The document after pasting, or null when it is an ordinary paste.
function pasteOver(marked, pasted) {
  const [text, from, to] = unmark(marked);
  const change = linkOver(text, from, to, pasted);
  return change && text.slice(0, change.from) + change.insert + text.slice(change.to);
}

test('a URL pasted over a selection makes the selection a link to it', () => {
  assert.strictEqual(pasteOver('see |the spec| here', URL), `see [the spec](${URL}) here`);
  assert.strictEqual(pasteOver('|whole|', 'http://x.y'), '[whole](http://x.y)');
});

test('the URL is taken trimmed, as it usually comes with a newline on it', () => {
  assert.strictEqual(pasteOver('a |link|', `  ${URL}\n`), `a [${'link'}](${URL})`);
});

test('whitespace at the edges of the selection stays outside the brackets', () => {
  // A double-click takes the space after a word with it, in some browsers.
  assert.strictEqual(pasteOver('one |two |three', URL), `one [two](${URL}) three`);
  assert.strictEqual(pasteOver('one| two|', URL), `one [two](${URL})`);
});

test('any scheme with :// counts, and mailto:', () => {
  for (const url of ['https://a.b', 'http://localhost:8027/x', 'ftp://a.b/c',
                     'obsidian://open?vault=v', 'mailto:someone@example.com']) {
    assert.ok(isUrl(url), url);
  }
  for (const notUrl of ['example.com', 'www.example.com', 'see https://a.b', 'https://a.b c',
                        'https://', 'just words', '']) {
    assert.ok(!isUrl(notUrl), JSON.stringify(notUrl));
  }
});

test('anything else is an ordinary paste', () => {
  assert.strictEqual(pasteOver('see || here', URL), null, 'nothing selected');
  assert.strictEqual(pasteOver('see |the spec| here', 'more words'), null, 'not a URL');
  assert.strictEqual(pasteOver('see |the spec| here', `${URL} and then some`), null,
                     'a URL inside prose is prose');
  assert.strictEqual(pasteOver('see |https://old.example| here', URL), null,
                     'a URL over a URL replaces it');
  assert.strictEqual(pasteOver('one |two\nthree| four', URL), null, 'more than one line');
  assert.strictEqual(pasteOver('one |   | four', URL), null, 'only whitespace selected');
});

test('inside a fenced block it is code, and an ordinary paste', () => {
  assert.strictEqual(pasteOver('```sh\ncurl |the url|\n```\n', URL), null);
  assert.strictEqual(pasteOver('```\n|plain|\n```\n', URL), null);
  // Outside the fence again, it links.
  assert.strictEqual(pasteOver('```sh\nx\n```\n|after|', URL), `\`\`\`sh\nx\n\`\`\`\n[after](${URL})`);
});

// ---- the command, on something shaped like an EditorView --------------------

function fakeView(marked, extra) {
  const [doc, from, to] = unmark(marked);
  const view = {
    dispatched: [],
    dom: {listeners: {},
          addEventListener(type, fn, capture) { this.listeners[type] = {fn, capture}; },
          removeEventListener(type, fn) {
            if (this.listeners[type] && this.listeners[type].fn === fn) delete this.listeners[type];
          }},
    state: Object.assign({
      doc: {toString: () => doc, length: doc.length},
      selection: {main: {anchor: from, head: to, from, to}, ranges: [{from, to}]},
      update: spec => spec
    }, extra),
    dispatch(spec) { this.dispatched.push(spec); }
  };
  return view;
}

test('linkSelection makes the link in one paste, with the caret after it', () => {
  const view = fakeView('see |the spec| here');
  assert.strictEqual(linkSelection(view, URL), true);
  assert.strictEqual(view.dispatched.length, 1);
  const spec = view.dispatched[0];
  const insert = `[the spec](${URL})`;
  assert.deepStrictEqual(spec.changes, {from: 4, to: 12, insert});
  assert.deepStrictEqual(spec.selection, {anchor: 4 + insert.length});
  assert.strictEqual(spec.userEvent, 'input.paste', 'so history and the app see a paste');
});

test('linkSelection leaves alone what it does not link, and says so', () => {
  const plain = fakeView('see |the spec| here');
  assert.strictEqual(linkSelection(plain, 'words'), false);
  assert.strictEqual(plain.dispatched.length, 0);

  const readOnly = fakeView('see |the spec| here', {readOnly: true});
  assert.strictEqual(linkSelection(readOnly, URL), false);
  assert.strictEqual(readOnly.dispatched.length, 0);

  const several = fakeView('see |the spec| here');
  several.state.selection.ranges = [{from: 4, to: 7}, {from: 8, to: 12}];
  assert.strictEqual(linkSelection(several, URL), false, 'one selection, or none of this');
});

// ---- which documents get it --------------------------------------------------

const cmds = new Proxy({}, {get: () => () => true});

test('only a markdown document links: its table has the paste, and option+v differs', () => {
  const markdown = bindings(cmds, {mode: MARKDOWN});
  assert.strictEqual(markdown[PASTE], linkSelection);
  assert.strictEqual(bindings(cmds)[PASTE], linkSelection, 'markdown is the default');
  const plainPaste = bindings(cmds, {mode: TEXT})['KeyV alt'];
  assert.notStrictEqual(markdown['KeyV alt'], plainPaste);
  for (const mode of [TEXT, SOURCE, CLOJURE, JSON_MODE, INPUT]) {
    const table = bindings(cmds, {mode});
    assert.strictEqual(table[PASTE], undefined, mode + ' has a paste of its own');
    assert.strictEqual(table['KeyV alt'], plainPaste, mode + "'s option+v is not the plain paste");
  }
});

test('PASTE is not a chord: the table\'s keys are still exactly its chords', () => {
  const markdown = bindings(cmds);
  assert.ok(Object.keys(markdown).every(k => / /.test(k)), 'every key is "Code mods"');
  assert.strictEqual(Object.keys(markdown).length, 50);
});

// ---- cmd+v, through install --------------------------------------------------

function pasteEvent(text) {
  const event = {
    prevented: false, stopped: false,
    clipboardData: {getData: type => (type === 'text/plain' ? text : '')},
    preventDefault() { this.prevented = true; },
    stopPropagation() { this.stopped = true; }
  };
  return event;
}

test('install answers a URL pasted over a selection, before CodeMirror sees it', () => {
  const view = fakeView('see |the spec| here');
  install(view, cmds);
  const listener = view.dom.listeners.paste;
  assert.ok(listener, 'a paste listener');
  assert.strictEqual(listener.capture, true, 'capture phase, ahead of CodeMirror on the content');
  const event = pasteEvent(URL);
  listener.fn(event);
  assert.ok(event.prevented && event.stopped);
  assert.strictEqual(view.dispatched[0].changes.insert, `[the spec](${URL})`);
});

test('every other paste goes on to CodeMirror untouched', () => {
  const view = fakeView('see |the spec| here');
  install(view, cmds);
  for (const text of ['words', '']) {
    const event = pasteEvent(text);
    view.dom.listeners.paste.fn(event);
    assert.ok(!event.prevented && !event.stopped, JSON.stringify(text));
  }
  assert.strictEqual(view.dispatched.length, 0);
});

test('a table with no PASTE gets no paste listener, and uninstall takes it off', () => {
  const field = fakeView('|x|');
  install(field, cmds, {mode: INPUT});
  assert.strictEqual(field.dom.listeners.paste, undefined);
  // A caller's own table, derived from markdown's with a chord deleted — as the
  // apps make theirs — keeps the paste.
  const own = bindings(cmds);
  delete own['Backquote shift'];
  const view = fakeView('|x|');
  const uninstall = install(view, cmds, {table: own});
  assert.ok(view.dom.listeners.paste);
  uninstall();
  assert.strictEqual(view.dom.listeners.paste, undefined);
});
