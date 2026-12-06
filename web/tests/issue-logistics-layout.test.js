import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { marked } from 'marked';
import { parseHTML } from 'linkedom';
import { renderLogisticsChecklist } from '../src/logistics.js';

const markdown = await readFile(new URL('../src/content/logistik.md', import.meta.url), 'utf8');

test('travel documents distinguish country validity and motorcycle references remain neutral', () => {
  const documents = markdown.split('\n').find((line) => line.includes('**Ausweisdokumente:**'));
  assert.match(documents, /Nordmazedonien bei Einreise noch mindestens 6 Monate/);
  assert.match(documents, /Vorläufige Personalausweise/);
  assert.match(documents, /Reisepass als Reserve/);
  assert.match(documents, /Auswärtiges Amt/);
  const bookings = markdown.split('## 5.')[1].split('## 6.')[0];
  assert.doesNotMatch(bookings, /BMW/i);
});

test('logistics content omits internal D19 elevation notes', () => {
  assert.doesNotMatch(markdown, /D19 Seetag|hoehenmeter:\s*0|GPS-Linie über See/);
});

test('logistics preserves stored checks and updates progress without topic navigation', () => {
  const { document, Event } = parseHTML('<main><p id="logistics-progress"></p><div id="logistics-checklist"></div></main>');
  const saved = new Map([['balkan-ride-2027-logistics', JSON.stringify({ 0: true })]]);
  const previousStorage = globalThis.localStorage;
  globalThis.localStorage = { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) };
  try {
    const container = document.querySelector('#logistics-checklist');
    const render = () => renderLogisticsChecklist({ container, markdown, marked, DOMPurify: { sanitize: (value) => value } });
    render();
    const cards = container.querySelectorAll('.logistics-card');
    const checks = container.querySelectorAll('input[type="checkbox"]');
    assert.equal(cards.length, 6);
    assert.equal(document.querySelectorAll('#logistics-navigation').length, 0);
    assert.equal(container.querySelectorAll('button').length, 0);
    assert.equal(checks.length, 17);
    assert.equal(checks[0].checked, true);
    assert.equal(document.querySelector('#logistics-progress').textContent, '1 von 17 Punkten erledigt');
    assert.ok(checks[0].closest('label').querySelector('.logistics-item-content > strong'));
    checks[1].checked = true;
    checks[1].dispatchEvent(new Event('change'));
    assert.equal(document.querySelector('#logistics-progress').textContent, '2 von 17 Punkten erledigt');
    assert.equal(JSON.parse(saved.get('balkan-ride-2027-logistics'))[1], true);
    render();
    assert.equal(container.querySelectorAll('input[type="checkbox"]')[1].checked, true);
    assert.equal(document.querySelector('#logistics-progress').textContent, '2 von 17 Punkten erledigt');
  } finally {
    if (previousStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousStorage;
  }
});
