import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMediaGallery } from '../src/roadbook.js';

function photo(datei, beschreibung) {
  return {
    datei,
    beschreibung,
    urheber: 'Tester',
    lizenz: 'CC0',
    quelle: 'https://example.com/quelle',
    lizenz_url: 'https://example.com/lizenz',
  };
}

test('Galerie vergibt lückenlose Lightbox-Indizes für Vor/Zurück', () => {
  const days = [{
    frontmatter: {
      tag: 1,
      titel: 'Testetappe',
      bilder: [photo('a.jpg', 'Foto A'), photo('fehlt.jpg', 'Foto fehlt'), photo('c.jpg', 'Foto C')],
      videos: [
        { typ: 'youtube', quelle: 'dQw4w9WgXcQ', titel: 'Video Eins' },
        { typ: 'youtube', quelle: 'ungueltig', titel: 'Kaputtes Video' },
      ],
    },
  }];
  const html = renderMediaGallery(days, {
    assetUrls: { '../../a.jpg': '/a.jpg', '../../c.jpg': '/c.jpg' },
  });
  const indexes = [...html.matchAll(/data-lightbox-index="(\d+)"/g)].map((match) => Number(match[1]));
  assert.deepEqual(indexes, [0, 1, 2]);
});

test('Galerie rendert Medien mit Lightbox-Daten für Navigation', () => {
  const days = [{
    frontmatter: {
      tag: 2,
      titel: 'Zweite Etappe',
      bilder: [photo('a.jpg', 'Foto A'), photo('b.jpg', 'Foto B')],
      videos: [],
    },
  }];
  const html = renderMediaGallery(days, {
    assetUrls: { '../../a.jpg': '/a.jpg', '../../b.jpg': '/b.jpg' },
  });
  assert.match(html, /data-lightbox-index="0"/);
  assert.match(html, /data-lightbox-index="1"/);
  assert.match(html, /data-lightbox-src="\/b\.jpg"/);
});
