// modeFor(path) — specs/file-types.md as code, so this file reads like the spec:
// one block per category, then the rules around the edges (the .template
// suffix, the dot-rc wildcard, and everything that gets no layout at all).
//
//   npm test

import {test} from 'node:test';
import assert from 'node:assert';
import {modeFor} from '../src/file-types.js';
import {bindings, MARKDOWN, TEXT, SOURCE, CLOJURE, JSON_MODE} from '../src/bindings.js';

test('markdown', () => {
  assert.strictEqual(modeFor('notes.md'), MARKDOWN);
  assert.strictEqual(modeFor('docs/guide.markdown'), MARKDOWN);
  assert.strictEqual(modeFor('README.MD'), MARKDOWN, 'case does not decide');
});

test('text', () => {
  assert.strictEqual(modeFor('notes.txt'), TEXT);
  assert.strictEqual(modeFor('a/b/notes.text'), TEXT);
});

test('lisp-like', () => {
  assert.strictEqual(modeFor('src/core.clj'), CLOJURE);
  assert.strictEqual(modeFor('ui.cljs'), CLOJURE);
  assert.strictEqual(modeFor('shared.cljc'), CLOJURE);
  assert.strictEqual(modeFor('deps.edn'), CLOJURE);
});

test('json', () => {
  assert.strictEqual(modeFor('package.json'), JSON_MODE);
  assert.strictEqual(modeFor('package-lock.json'), JSON_MODE);
  assert.strictEqual(modeFor('.vscode/settings.jsonc'), JSON_MODE, 'comments and all');
  assert.strictEqual(modeFor('DATA.JSON'), JSON_MODE, 'case does not decide');
  assert.strictEqual(modeFor('schema.json5'), null,
                     'json5 has unquoted keys and single quotes — a different reader');
});

test('source: the extensions', () => {
  for (const path of ['deploy.sh', 'x.bash', 'y.zsh', 'app.conf',
                      'run.py', 'pyproject.toml', 'ci.yaml', 'compose.yml',
                      'index.js']) {
    assert.strictEqual(modeFor(path), SOURCE, path);
  }
});

test('source: the named files, which have no extension to go by', () => {
  assert.strictEqual(modeFor('Makefile'), SOURCE);
  assert.strictEqual(modeFor('sub/dir/makefile'), SOURCE);
  assert.strictEqual(modeFor('MAKEFILE'), SOURCE, 'case does not decide here either');
  assert.strictEqual(modeFor('.gitignore'), SOURCE);
  assert.strictEqual(modeFor('a/b/.dockerignore'), SOURCE);
});

test('source: .env, as an extension rather than a name', () => {
  // So production.env is the same kind of file .env is — which it is.
  assert.strictEqual(modeFor('.env'), SOURCE);
  assert.strictEqual(modeFor('deploy/production.env'), SOURCE);
});

test('source: the dotenv family is a prefix — the variant goes after the extension', () => {
  for (const path of ['.env.example', '.env.local', 'app/.env.sanlam']) {
    assert.strictEqual(modeFor(path), SOURCE, path);
  }
  // ...and a file merely mentioning env is not one.
  assert.strictEqual(modeFor('env.example'), null);
  assert.strictEqual(modeFor('preview.envx'), null);
});

test('source: the dot-rc wildcard', () => {
  // Any dotfile whose name ends in rc — the spec’s ".*rc" — so the ones nobody
  // has thought of yet are in too.
  for (const path of ['.bashrc', '.zshrc', 'home/.envrc', '.npmrc']) {
    assert.strictEqual(modeFor(path), SOURCE, path);
  }
  // ...including the one that is not source-like at all. .babelrc is JSON, and
  // letting it through is the trade the spec asks for: a rule you can say in
  // four characters, against a list that would need adding to forever.
  assert.strictEqual(modeFor('.babelrc'), SOURCE);
  // A wildcard over dotfile *names*, not an extension and not a substring: a
  // file merely ending in rc is not one, and neither is a directory on the way.
  assert.strictEqual(modeFor('foo.zshrc'), null);
  assert.strictEqual(modeFor('marc'), null);
  assert.strictEqual(modeFor('.zshrc.d/extra.weird'), null,
                     'the last segment decides, and it is not an rc file');
});

test('a .template is the filename minus .template', () => {
  // The spec’s own rule, and general — not a special case per known pair.
  assert.strictEqual(modeFor('app.conf.template'), SOURCE);
  assert.strictEqual(modeFor('ci.yaml.template'), SOURCE);
  assert.strictEqual(modeFor('notes.md.template'), MARKDOWN);
  assert.strictEqual(modeFor('index.html.template'), null,
                     'minus .template it is still a file with no layout');
  assert.strictEqual(modeFor('.template'), null, 'nothing left once the suffix is off');
});

test('nearly everything gets no layout, and that is the deliberate answer', () => {
  for (const path of ['photo.png', 'index.html', 'styles.css',
                      'run', 'src', 'core.clj.orig', '']) {
    assert.strictEqual(modeFor(path), null, path || '(empty)');
  }
  assert.strictEqual(modeFor(), null);
  assert.strictEqual(modeFor(null), null);
});

test('every answer modeFor gives is a mode bindings() accepts', () => {
  // The point of the mapping living here: it cannot name a layout the library
  // does not have. A stub commands namespace is enough to build the tables.
  const cmds = new Proxy({}, {get: () => () => true});
  for (const path of ['a.md', 'a.txt', 'a.clj', 'a.json', 'a.sh', 'a.py', 'Makefile']) {
    const mode = modeFor(path);
    assert.ok(mode, path);
    assert.doesNotThrow(() => bindings(cmds, {mode}), path);
  }
});
