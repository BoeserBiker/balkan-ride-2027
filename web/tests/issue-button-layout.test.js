import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');

test('mobile Etappenansicht: Karte reicht weiter nach unten, Buttons rutschen tiefer', () => {
  const blocks = [...css.matchAll(/@media \(max-width: 768px\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]);
  const override = blocks.find((block) => /\.map-panel \{ min-height: calc\(100vh - 152px/.test(block));
  assert.ok(override, 'Override fuer .map-panel mit 152px Abzug fehlt');
  assert.match(override, /min-height: calc\(100vh - 152px - env\(safe-area-inset-bottom, 0px\)\)/);
  const lastIndex = css.lastIndexOf('min-height: calc(100svh - 152px');
  const oldIndex = css.lastIndexOf('min-height: calc(100svh - 176px');
  assert.ok(lastIndex > oldIndex, 'Override muss nach der alten Regel stehen');
});

test('mobile Karte fuellt weiterhin den freien Platz im Kartenpanel', () => {
  assert.match(css, /#map \{ height: auto; min-height: 240px; flex: 1; \}/);
  assert.match(css, /\.map-content \{ display: flex; flex: 1; flex-direction: column; \}/);
});
