import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  downloadFilename, downloadMimeType, iosDownload, isIosDevice,
} from '../src/gpx-download.js';

class FakeFile {
  constructor(parts, name, options) {
    this.parts = parts;
    this.name = name;
    this.type = options.type;
  }
}

function okFetch() {
  return async () => ({ ok: true, blob: async () => ({ type: '' }) });
}

test('iOS-Erkennung per userAgent und iPadOS-Desktopmodus', () => {
  assert.equal(isIosDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), true);
  assert.equal(isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5 }), true);
  assert.equal(isIosDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)', platform: 'Win32', maxTouchPoints: 0 }), false);
  assert.equal(isIosDevice(null), false);
});

test('Dateiname und MIME-Typ', () => {
  assert.equal(downloadFilename('https://x.de/assets/gpx/tag-01.gpx?v=1'), 'tag-01.gpx');
  assert.equal(downloadFilename('https://x.de/a.zip', 'eigen.zip'), 'eigen.zip');
  assert.equal(downloadMimeType('a.zip'), 'application/zip');
  assert.equal(downloadMimeType('tag-01.gpx'), 'application/gpx+xml');
});

test('iOS teilt die Datei per Teilen-Dialog und bleibt in der App', async () => {
  const shared = [];
  const opened = [];
  const nav = { canShare: () => true, share: async (data) => { shared.push(data); } };
  const result = await iosDownload('https://x.de/tag-01.gpx', 'tag-01.gpx', {
    nav, fetchFn: okFetch(), open: (url) => opened.push(url), FileCtor: FakeFile,
  });
  assert.equal(result, 'shared');
  assert.equal(shared.length, 1);
  assert.equal(shared[0].files[0].type, 'application/gpx+xml');
  assert.equal(opened.length, 0);
});

test('Abbruch im Teilen-Dialog öffnet nichts', async () => {
  const opened = [];
  const nav = {
    canShare: () => true,
    share: async () => { throw Object.assign(new Error('abort'), { name: 'AbortError' }); },
  };
  const result = await iosDownload('https://x.de/a.zip', 'a.zip', {
    nav, fetchFn: okFetch(), open: (url) => opened.push(url), FileCtor: FakeFile,
  });
  assert.equal(result, 'cancelled');
  assert.equal(opened.length, 0);
});

test('Ohne Share-Unterstützung wird die Datei in einem neuen Tab geöffnet', async () => {
  const opened = [];
  const result = await iosDownload('https://x.de/a.zip', 'a.zip', {
    nav: {}, fetchFn: okFetch(), open: (url) => opened.push(url), FileCtor: FakeFile,
  });
  assert.equal(result, 'opened');
  assert.deepEqual(opened, ['https://x.de/a.zip']);
});

test('GPX- und ZIP-Button werden in main.js für iOS gebunden', () => {
  const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(source, /id="zip-download"/);
  assert.match(source, /bindIosDownloads\(\[document\.querySelector\('#gpx-download'\), document\.querySelector\('#zip-download'\)\]\)/);
});
