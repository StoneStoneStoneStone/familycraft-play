import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../css/puzzle.css');
const view = read('../engine/rooms/dungeon/explore-view.js');

test('dungeon puzzle card keeps the game visible and supports short landscape screens', () => {
  assert.match(css, /\.explore-dialog::backdrop\s*\{/);
  assert.match(css, /78vw/);
  assert.match(css, /86dvh/);
  assert.match(css, /font-size:\s*18px/);
  assert.match(css, /\.explore-answer button,\s*\.explore-option\s*\{[^}]*min-width:\s*72px;[^}]*min-height:\s*72px;/);
});

test('the view draws spot and answer art and retains the interactive focus hooks', () => {
  assert.match(view, /explore-picture/);
  assert.match(view, /createElementNS/);
  assert.match(view, /explore-missing/);
  for (const hook of ['close', 'read', 'band-', 'map-', 'slot-', 'opt-', 'submit', 'assist', 'together', 'back', 'return', 'code']){
    assert.ok(view.includes("'" + hook + "'"), hook);
  }
});
