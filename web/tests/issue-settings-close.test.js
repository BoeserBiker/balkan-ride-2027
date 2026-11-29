import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { extractTemplate, parseCss, parseHtml } from './helpers/dom.js';

const [source, styles] = await Promise.all([
  readFile(new URL('../src/main.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/style.css', import.meta.url), 'utf8'),
]);

test('settings have a sticky heading and a glove-sized close button', () => {
  const document = parseHtml(extractTemplate(source, /function renderShell\(\)\s*\{\s*app\.innerHTML\s*=\s*`/));
  const header = document.querySelector('#settings-dialog .settings-header');
  assert.ok(header.querySelector('#settings-title'));
  assert.equal(header.querySelector('.settings-close').getAttribute('aria-label'), 'Einstellungen schließen');
  const css = parseCss(styles);
  assert.equal(css.declarations('.settings-header').position, 'sticky');
  assert.equal(css.declarations('.settings-header').top, '0');
  assert.equal(css.declarations('.settings-close').width, '44px');
  assert.equal(css.declarations('.settings-close')['min-height'], '44px');
});

test('settings close by button, backdrop and cancel while inside clicks stay open', () => {
  const handlers = {};
  let closed = 0;
  let focused = 0;
  const button = {};
  const dialog = {
    querySelector: () => ({ addEventListener: (type, callback) => { button[type] = callback; } }),
    addEventListener: (type, callback) => { handlers[type] = callback; },
    getBoundingClientRect: () => ({ left: 20, right: 400, top: 30, bottom: 600 }),
    close() { closed += 1; handlers.close(); },
  };
  const toggle = { setAttribute(name, value) { assert.equal(value, 'false'); }, focus() { focused += 1; } };
  const block = source.slice(source.indexOf("  dialog.querySelector('.settings-close').addEventListener"), source.indexOf("\n  refreshButton.addEventListener"));
  runInNewContext(block, { dialog, toggle });
  button.click();
  handlers.click({ target: dialog, clientX: 100, clientY: 100 });
  assert.equal(closed, 1, 'inside dialog is not a backdrop click');
  handlers.click({ target: dialog, clientX: 10, clientY: 100 });
  let prevented = false;
  handlers.cancel({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(closed, 3);
  assert.equal(focused, 3, 'focus returns to the settings toggle');
});
