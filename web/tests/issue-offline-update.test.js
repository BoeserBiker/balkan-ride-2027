import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { extractTemplate, parseCss, parseHtml, normalizeText } from './helpers/dom.js';
import { activateUpdate, bindStartupUpdateNotice, isUpdateDismissed, startupUpdateNoticesEnabled, STARTUP_UPDATE_NOTICE_KEY } from '../src/update-policy.js';

const [mainSource, styleSource, workerSource] = await Promise.all([
  readFile(new URL('../src/main.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/style.css', import.meta.url), 'utf8'),
  readFile(new URL('../public/sw.js', import.meta.url), 'utf8'),
]);
const shell = parseHtml(extractTemplate(mainSource, /function renderShell\(\)\s*\{\s*app\.innerHTML\s*=\s*`/));
const css = parseCss(styleSource);

test('data and program updates have separate, accessible notices with a scrollable changelog', () => {
  const notice = shell.querySelector('#data-update-notice');
  assert.equal(normalizeText(notice.querySelector('h2')), 'Neue Daten verfügbar');
  assert.equal(normalizeText(notice.querySelector('p')), 'Folgende Daten wurden geändert:');
  assert.ok(notice.querySelector('#data-update-list'));
  assert.ok(notice.querySelector('#data-update-close'));

  const dialog = shell.querySelector('#program-update-dialog');
  assert.ok(dialog.querySelector('#program-update-title'));
  assert.ok(dialog.querySelector('#program-update-history'));
  assert.equal(normalizeText(dialog.querySelector('#program-update-later')), 'Später');
  assert.equal(normalizeText(dialog.querySelector('#program-update-now')), 'Jetzt aktualisieren');
  assert.equal(css.declarations('.program-update-scroll')['overflow-y'], 'auto');
  assert.match(css.declarations('.program-update-scroll')['max-height'], /360px/);
  assert.match(css.declarations('.program-update-actions .button')['min-height'], /44px/);
  assert.match(mainSource, /X-Offline-Fallback/);
  assert.match(mainSource, /serviceWorker\.addEventListener\('message'/);
  assert.match(mainSource, /addEventListener\('online', checkForUpdate/);
  assert.match(mainSource, /addEventListener\('visibilitychange'/);
  assert.match(mainSource, /registration\.update\(\)/);
  assert.match(mainSource, /Tour-Übersicht und Tour-Karte/);
  assert.match(mainSource, /Etappendaten und Tourtexte/);
});

test('dismissed versions stay dismissed and only a higher version is shown', () => {
  assert.equal(isUpdateDismissed('v2.157', 'v2.157'), true);
  assert.equal(isUpdateDismissed('v2.99', 'v2.157'), true);
  assert.equal(isUpdateDismissed('v2.158', 'v2.157'), false);
  assert.equal(isUpdateDismissed('v3.0', 'v2.157'), false);
  assert.equal(isUpdateDismissed('v2.157', null), false);
});

test('startup notice switch defaults to off and persists both choices', () => {
  const saved = new Map();
  const storage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  const input = {
    checked: true,
    addEventListener(type, handler) { assert.equal(type, 'change'); this.change = handler; },
  };
  const state = {};
  const markup = shell.querySelector('#startup-update-notice');
  assert.equal(markup.getAttribute('type'), 'checkbox');
  assert.equal(markup.hasAttribute('checked'), false);
  assert.equal(markup.getAttribute('aria-describedby'), 'startup-update-notice-description');
  assert.match(normalizeText(markup.closest('label')), /Update-Hinweis beim App-Start anzeigen/);
  bindStartupUpdateNotice(input, state, storage);
  assert.equal(input.checked, false);
  assert.equal(state.textContent, 'Aus');
  input.checked = true;
  input.change();
  assert.equal(saved.get(STARTUP_UPDATE_NOTICE_KEY), 'true');
  assert.equal(state.textContent, 'An');
  const restarted = { addEventListener() {} };
  bindStartupUpdateNotice(restarted, {}, storage);
  assert.equal(restarted.checked, true);
  input.checked = false;
  input.change();
  assert.equal(saved.get(STARTUP_UPDATE_NOTICE_KEY), 'false');
});

test('real update checks show both notices at every width and remember later across restarts', async () => {
  const source = mainSource.slice(mainSource.indexOf('function initializeUpdateChecks()'), mainSource.indexOf('\nfunction renderApp()'))
    .replaceAll('import.meta.env.BASE_URL', "'/'");
  for (const width of [390, 768, 1280]) {
    const saved = new Map();
    const storage = {
      getItem: (key) => saved.get(key) ?? null,
      setItem: (key, value) => saved.set(key, value),
    };
    let version = 'v2.158';
    const start = () => {
      const elements = new Map();
      const element = () => ({
        dataset: {}, hidden: true, open: false, listeners: {}, children: [],
        addEventListener(type, handler) { this.listeners[type] = handler; },
        showModal() { this.open = true; },
        close() { this.open = false; this.onClose?.(); this.listeners.close?.(); },
        append(child) { this.children.push(child); },
      });
      const document = {
        visibilityState: 'visible',
        querySelector(selector) {
          if (!elements.has(selector)) {
            const created = element();
            if (selector === '#program-update-dialog') created.onClose = () => window.events.push('close');
            elements.set(selector, created);
          }
          return elements.get(selector);
        },
        createElement: element,
        addEventListener() {},
      };
      const window = {
        innerWidth: width,
        listeners: {},
        events: [],
        location: { reload() { window.reloadCount += 1; window.events.push('reload'); } },
        reloadCount: 0,
        alert() { assert.fail('Unexpected offline notice'); },
        addEventListener(type, handler) { this.listeners[type] = handler; },
      };
      const context = {
        document, window, navigator: { onLine: true }, localStorage: storage, console,
        APP_VERSION: 'v2.157', dataUpdateHandler: null, pendingDataUpdates: [],
        escapeDisplayText: (text) => text, readableDataName: () => 'Tour-Daten',
        isUpdateDismissed, activateUpdate, startupUpdateNoticesEnabled,
        fetch: async () => ({
          ok: true, headers: new Headers(),
          json: async () => ({
            version, serviceWorkerCache: 'v171', serviceWorkerHistory: [],
            history: [{ version, date: '2026-11-28', message: 'Test' }],
          }),
        }),
      };
      runInNewContext(`${source}\ninitializeUpdateChecks();`, context);
      return { context, elements, window };
    };
    const flush = () => new Promise((resolve) => setImmediate(resolve));
    const disabled = start();
    await flush();
    assert.equal(disabled.elements.get('#program-update-dialog').open, false, `${width}px: default update hidden`);
    disabled.context.dataUpdateHandler({ url: 'https://example.test/tour.json' });
    assert.equal(disabled.elements.get('#data-update-notice').hidden, true, `${width}px: default data notice hidden`);
    const toggle = { addEventListener(type, handler) { this.change = handler; } };
    bindStartupUpdateNotice(toggle, {}, storage);
    toggle.checked = true;
    toggle.change();
    const first = start();
    await flush();
    const dialog = first.elements.get('#program-update-dialog');
    assert.equal(dialog.open, true, `${width}px: program update visible`);
    first.context.dataUpdateHandler({ url: 'https://example.test/tour.json' });
    assert.equal(first.elements.get('#data-update-notice').hidden, false, `${width}px: data notice visible`);
    first.elements.get('#program-update-later').listeners.click();
    assert.equal(dialog.open, false);
    assert.equal(storage.getItem('balkan-ride-dismissed-update'), 'v2.158');

    const restarted = start();
    await flush();
    assert.equal(restarted.elements.get('#program-update-dialog').open, false, `${width}px: dismissed after restart`);
    version = 'v2.159';
    await restarted.window.listeners.online();
    const updateDialog = restarted.elements.get('#program-update-dialog');
    const updateButton = restarted.elements.get('#program-update-now');
    assert.equal(updateDialog.open, true, `${width}px: higher version visible`);
    await updateButton.listeners.click();
    assert.equal(storage.getItem('balkan-ride-known-update'), 'v2.159');
    assert.equal(restarted.window.reloadCount, 1, `${width}px: reload without waiting worker`);
    assert.equal(updateDialog.open, false, `${width}px: dialog closes immediately`);
    assert.equal(updateButton.disabled, true, `${width}px: update button is disabled immediately`);
    assert.equal(updateButton.textContent, 'Wird aktualisiert …', `${width}px: update feedback is visible`);
    assert.deepEqual(restarted.window.events, ['close', 'reload'], `${width}px: close precedes reload`);
    assert.doesNotMatch(restarted.elements.get('#program-update-status').textContent, /fehlgeschlagen/i);
    toggle.checked = false;
    toggle.change();
    version = 'v2.160';
    const switchedOff = start();
    await flush();
    assert.equal(switchedOff.elements.get('#program-update-dialog').open, false, `${width}px: disabled after restart`);
  }
});

test('updating without a waiting worker saves the target and reloads without error', async () => {
  const saved = new Map();
  let reloaded = 0;
  await activateUpdate({
    version: 'v2.158',
    storage: { setItem: (key, value) => saved.set(key, value) },
    registration: { waiting: null },
    online: true,
    notifyOffline: () => assert.fail('Unexpected offline notice'),
    reload: () => { reloaded += 1; },
  });
  assert.equal(saved.get('balkan-ride-known-update'), 'v2.158');
  assert.equal(reloaded, 1);
});

test('offline update warns before reloading without activating a waiting worker', async () => {
  const events = [];
  await activateUpdate({
    version: 'v2.158',
    storage: { setItem: () => events.push('saved') },
    registration: { waiting: { postMessage: () => assert.fail('Worker activated offline') } },
    online: false,
    notifyOffline: () => events.push('offline'),
    reload: () => events.push('reload'),
  });
  assert.deepEqual(events, ['saved', 'offline', 'reload']);
});

test('waiting worker activates on controller change or reloads after at most 300 ms', async () => {
  for (const change of [true, false]) {
    const workerEvents = new EventTarget();
    const messages = [];
    let reloaded = false;
    const started = Date.now();
    await activateUpdate({
      version: 'v2.158',
      storage: { setItem() {} },
      registration: { waiting: { postMessage(message) {
        messages.push(message);
        if (change) workerEvents.dispatchEvent(new Event('controllerchange'));
      } } },
      serviceWorker: workerEvents,
      online: true,
      notifyOffline: () => assert.fail('Unexpected offline notice'),
      reload: () => { reloaded = true; },
    });
    assert.deepEqual(messages, [{ type: 'SKIP_WAITING' }]);
    assert.equal(reloaded, true);
    if (!change) {
      assert.ok(Date.now() - started >= 250, 'timeout waits briefly for controllerchange');
      assert.ok(Date.now() - started <= 400, 'timeout never delays reload beyond 300 ms plus scheduling');
    }
  }
});

test('reloads immediately rather than waiting to discover a missing registration', async () => {
  const serviceWorker = new EventTarget();
  serviceWorker.getRegistration = () => assert.fail('Must not delay to search for another registration');
  let reloaded = false;
  const started = Date.now();
  await activateUpdate({
    version: 'v2.158',
    storage: { setItem() {} },
    serviceWorker,
    registration: null,
    online: true,
    notifyOffline: () => assert.fail('Unexpected offline notice'),
    reload: () => { reloaded = true; },
  });
  assert.equal(reloaded, true);
  assert.ok(Date.now() - started < 100);
});

test('five font-size steps are scaled by exactly 1.5', () => {
  const baseline = [14, 16, 17, 18, 20];
  const expected = [21, 24, 25.5, 27, 30];
  expected.forEach((size, index) => {
    assert.equal(
      css.declarations(`:root[data-font-size="${index + 1}"]`, '@media (max-width: 520px)')['font-size'],
      `${size}px`,
    );
    assert.equal(
      css.declarations(`:root[data-font-size="${index + 1}"]`)['font-size'],
      `${baseline[index]}px`,
    );
  });
});

test('service worker reports a network-fetched tour data change after updating the cache', async () => {
  const handlers = {};
  const changedUrl = 'https://example.test/balkan-ride-2027/assets/gpx/tag-03.gpx';
  const entries = new Map([[changedUrl, new Response('old GPX')]]);
  const messages = [];
  const cache = {
    async match(request) { return entries.get(typeof request === 'string' ? request : request.url)?.clone(); },
    async put(request, response) { entries.set(typeof request === 'string' ? request : request.url, response.clone()); },
  };
  const self = {
    registration: { scope: 'https://example.test/balkan-ride-2027/' },
    clients: { matchAll: async () => [{ postMessage(message) { messages.push(message); } }] },
    addEventListener(name, callback) { handlers[name] = callback; },
  };
  runInNewContext(workerSource, {
    self, URL, Headers, Response, AbortController, setTimeout, clearTimeout, console,
    caches: { async open() { return cache; } },
    fetch: async () => new Response('new GPX'),
  });

  let result;
  handlers.fetch({
    request: new Request(changedUrl),
    respondWith(promise) { result = promise; },
  });
  assert.equal(await (await result).text(), 'new GPX');
  assert.equal(messages.length, 1);
  assert.equal(messages[0].type, 'TOUR_DATA_UPDATED');
  assert.equal(messages[0].url, changedUrl);
  assert.equal(await (await cache.match(changedUrl)).text(), 'new GPX');
});

test('service worker names changed stages in the standalone roadbook data', async () => {
  const handlers = {};
  const dataUrl = 'https://example.test/balkan-ride-2027/roadbook-data.json';
  const oldData = {
    days: [{ frontmatter: { tag: 3, titel: 'Alte Etappe' }, body: 'alter Text' }],
    tourInfo: { map: 'unchanged' },
  };
  const newData = {
    days: [{ frontmatter: { tag: 3, titel: 'Neue Etappe' }, body: 'neuer Text' }],
    tourInfo: { map: 'updated' },
  };
  const entries = new Map([[dataUrl, new Response(JSON.stringify(oldData))]]);
  const messages = [];
  const cache = {
    async match(request) { return entries.get(typeof request === 'string' ? request : request.url)?.clone(); },
    async put(request, response) { entries.set(typeof request === 'string' ? request : request.url, response.clone()); },
  };
  const self = {
    registration: { scope: 'https://example.test/balkan-ride-2027/' },
    clients: { matchAll: async () => [{ postMessage(message) { messages.push(message); } }] },
    addEventListener(name, callback) { handlers[name] = callback; },
  };
  runInNewContext(workerSource, {
    self, URL, Headers, Response, AbortController, setTimeout, clearTimeout, console,
    caches: { async open() { return cache; } },
    fetch: async () => new Response(JSON.stringify(newData)),
  });

  let result;
  handlers.fetch({
    request: new Request(dataUrl),
    respondWith(promise) { result = promise; },
  });
  assert.deepEqual(JSON.parse(await (await result).text()), newData);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].url, dataUrl);
  assert.deepEqual(Array.from(messages[0].changedStages, ({ tag, title }) => [tag, title]), [[3, 'Neue Etappe']]);
  assert.equal(messages[0].tourInfoChanged, true);
});
