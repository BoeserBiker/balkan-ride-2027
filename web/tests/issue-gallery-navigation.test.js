import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { parseHTML } from 'linkedom';

const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

function galleryHarness() {
  const { document, Event } = parseHTML(`<html><body>
    <input id="media-type-filter" value="all"><input id="media-stage-filter" value="all">
    <button id="mobile-previous-day"></button><button id="mobile-next-day"></button>
    <div id="media-gallery">
      ${Array.from({ length: 4 }, (_, index) => `<article data-media-stage data-day-index="${index}">
        <button data-select-day-index="${index}"><span>Etappe ansehen</span></button>
        <div data-media-type="${index === 2 ? 'video' : 'photo'}"></div>
        <p data-media-empty hidden></p>
      </article>`).join('')}
      <p data-media-no-results hidden></p>
    </div>
  </body></html>`);
  const mediaGallery = document.querySelector('#media-gallery');
  const mobilePreviousDay = document.querySelector('#mobile-previous-day');
  const mobileNextDay = document.querySelector('#mobile-next-day');
  const navigation = source.slice(source.indexOf('  function changeMobileDay('), source.indexOf("  dayList.addEventListener('wheel'"));
  const gallery = source.slice(source.indexOf('  function filterMediaGallery()'), source.indexOf('\n  filterMediaGallery();'));
  const state = { view: 'media', selected: 0, scrolls: 0 };
  const context = {
    document, mediaGallery, mobilePreviousDay, mobileNextDay, roadbookDays: Array(4),
    get activeView() { return state.view; },
    get activeIndex() { return state.selected; },
    selectDay(index) { state.selected = index; },
    goToView(view) { state.view = view; state.scrolls += 1; },
    scrollBehavior: () => 'auto',
    window: { scrollTo() { state.scrolls += 1; } },
    openLightbox() { assert.fail('Navigation must not open the lightbox'); },
  };
  runInNewContext(`${navigation}\n${gallery}\nfilterMediaGallery();`, context);
  const click = (element) => element.dispatchEvent(new Event('click', { bubbles: true }));
  const change = (element, value) => {
    element.value = value;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  };
  return { document, state, click, change };
}

test('gallery stage button opens the matching roadbook stage and scrolls to the top', () => {
  for (const index of [2, 3]) {
    const { document, state, click } = galleryHarness();
    click(document.querySelector(`[data-select-day-index="${index}"] span`));
    assert.equal(state.view, 'roadbook');
    assert.equal(state.selected, index);
    assert.equal(state.scrolls, 1);
  }
});

test('gallery arrows change the selected stage, preserve media filter and respect boundaries', () => {
  const { document, state, click, change } = galleryHarness();
  const stage = document.querySelector('#media-stage-filter');
  const type = document.querySelector('#media-type-filter');
  const previous = document.querySelector('#mobile-previous-day');
  const next = document.querySelector('#mobile-next-day');
  change(type, 'video');
  change(stage, '2');
  click(next);
  assert.equal(stage.value, '3');
  assert.equal(type.value, 'video');
  assert.equal(document.querySelector('[data-day-index="3"]').hidden, false);
  assert.equal(document.querySelector('[data-day-index="3"] [data-media-empty]').hidden, false);
  assert.equal(next.disabled, true);
  click(next);
  assert.equal(stage.value, '3');
  click(previous);
  assert.equal(stage.value, '2');
  assert.equal(document.querySelector('[data-day-index="2"]').hidden, false);
  change(stage, '0');
  assert.equal(previous.disabled, true);
  click(previous);
  assert.equal(stage.value, '0');
  assert.equal(state.view, 'media');
  change(stage, 'all');
  click(next);
  assert.equal(stage.value, '1', 'all stages use the currently selected roadbook day as the starting point');
});
