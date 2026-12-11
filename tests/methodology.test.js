import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ASSUMPTIONS, DEFAULT_STATE } from '../js/model/state.js';
import { PRESETS } from '../js/model/rules.js';

const html = readFileSync(new URL('../methodology.html', import.meta.url), 'utf8');

test('every section anchor exists', () => {
  for (const id of ['what-it-does', 'rules', 'stepping', 'assumptions', 'sun-and-shadow', 'outputs',
                    'limitations', 'verification', 'sources', 'repository'])
    assert.match(html, new RegExp(`id="${id}"`), id);
});

test('assumption rows match the simulator defaults', () => {
  for (const a of ASSUMPTIONS) {
    assert.match(html, new RegExp(`id="${a.anchor}"`), a.anchor);
    const m = html.match(new RegExp(`data-default="${a.key}"[^>]*>([^<]*)<`));
    assert.equal(m?.[1].trim(), a.display(DEFAULT_STATE[a.key]), a.key);
  }
});

test('every preset citation appears', () => {
  for (const p of Object.values(PRESETS)) if (p.citation) assert.ok(html.includes(p.citation), p.id);
});

test('no scripts from vendor on this page', () => assert.doesNotMatch(html, /vendor\//));
