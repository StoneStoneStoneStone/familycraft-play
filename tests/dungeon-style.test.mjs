import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dungeonStyle } from '../engine/rooms/dungeon/layout.js';

test('voxel is the default dungeon style', () => {
  for (const search of [undefined, '', '?debug', '?debug&style=unknown', '?debug&style=voxel']){
    assert.equal(dungeonStyle(search), 'voxel', String(search));
  }
});

test('KayKit and hybrid comparisons require debug', () => {
  for (const style of ['kit', 'hybrid']){
    assert.equal(dungeonStyle('?style=' + style), 'voxel');
    assert.equal(dungeonStyle('?debug&style=' + style), style);
  }
});
