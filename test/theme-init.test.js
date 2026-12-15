'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const source = read('theme-init.js');

/* Runs theme-init.js in a stand-in window and returns the data-theme it sets on <html>. */
function run({ saved = null, prefersDark = false, storageThrows = false } = {}) {
  const dataset = {};
  const window = {
    localStorage: {
      getItem(key) {
        if (storageThrows) throw new Error('blocked');
        assert.equal(key, 'ultrasonic-reach-meter.theme');
        return saved;
      }
    },
    matchMedia: () => ({ matches: prefersDark }),
    document: { documentElement: { dataset } }
  };
  vm.runInNewContext(source, { window });
  return dataset.theme;
}

test('Without a saved choice the page opens dark whatever the OS setting is', () => {
  assert.equal(run({ prefersDark: true }), 'dark');
  assert.equal(run({ prefersDark: false }), 'dark');
});

test('A saved choice wins over the OS setting', () => {
  assert.equal(run({ saved: 'light', prefersDark: true }), 'light');
  assert.equal(run({ saved: 'dark', prefersDark: false }), 'dark');
});

test('Unexpected saved values are ignored and the page opens dark', () => {
  for (const saved of ['blue', 'Light', '']) assert.equal(run({ saved, prefersDark: false }), 'dark', saved);
});

test('Unavailable storage does not throw and the page opens dark', () => {
  assert.equal(run({ storageThrows: true, prefersDark: false }), 'dark');
});

test('index.html loads theme-init.js in <head> after style.css, without defer', () => {
  const html = read('index.html');
  const head = html.slice(0, html.indexOf('</head>'));
  assert.ok(head.includes('<script src="theme-init.js"></script>'), 'theme-init.js is in <head> without defer, async or type');
  assert.ok(head.indexOf('style.css') < head.indexOf('theme-init.js'));
  assert.ok(head.indexOf('theme-init.js') < head.indexOf('app.js'));
  assert.match(read('app.js'), /let theme = document\.documentElement\.dataset\.theme === 'light' \? 'light' : 'dark';/);
});

test('Only supported stored languages override the browser preference', () => {
  const app = read('app.js');
  const source = app.slice(app.indexOf('let language ='), app.indexOf('let theme ='));
  const pick = (value, language) => vm.runInNewContext(source + '\nlanguage;', {
    stored: () => value, navigator: { language }
  });
  for (const invalid of [null, 'constructor', '__proto__', 'en-US']) {
    assert.equal(pick(invalid, 'ja-JP'), 'ja');
    assert.equal(pick(invalid, 'en-US'), 'en');
  }
  assert.equal(pick('en', 'ja-JP'), 'en');
  assert.equal(pick('ja', 'en-US'), 'ja');
});
