const test = require('node:test');
const assert = require('node:assert/strict');
const Field = require('../docs/field.js');

function board(w, h, ...seeds) {
  const cells = Array.from({length: w * h}, () => ({soil: 0, stone: false, root: null}));
  const plants = seeds.map(([x, y, name = '小麦', owner = 0], id) =>
    ({id, x, y, name, owner, harvested: false}));
  return {w, h, cells, plants};
}

function put(s, plant, ...pieces) {
  for (const [i, shape, rot = 0] of pieces) s.cells[i].root = {plant, shape, rot};
}

test('双人增补封住顶边。地表不能再种在已有种子或已连通的出口', () => {
  const s = board(7, 5);
  assert.equal(Field.sites(s).length, 17);
  assert.ok(Field.sites(s).every(p => p.y >= 0));
  assert.deepEqual(Field.near(s, 7), [0, 8, 14]);
  const full = board(7, 7, [0, -1]);
  put(full, 0, [0, 'L01', 3]);
  const sites = Field.sites(full);
  assert.equal(sites.length, 26);
  assert.ok(!sites.some(p => p.x === -1 && p.y === 0));
});

test('p11 直线示例。绿色两处可放，红叉两处分别连到异株、未接到根', () => {
  const s = board(4, 4, [1, 4], [4, 0, '杂交魔芋', 1]);
  put(s, 0, [13, 'X01'], [9, 'T01', 1], [8, 'L01']);
  put(s, 1, [3, 'X01'], [2, 'T01'], [1, 'T02'], [7, 'L02']);
  const can = (i, rot) => Field.growth(s, 0, 'I01').some(m => m.i === i && m.rot === rot);
  assert.ok(can(4, 0) && can(12, 1));
  assert.ok(!can(5, 0) && !can(10, 1));
  s.plants[1].owner = 0;
  assert.ok(!can(5, 0), '即使同色也不可连通两株植物');
  s.plants[1].harvested = true;
  assert.ok(!can(5, 0), '收获标记翻面后要等轮末才能移走根系');
  assert.ok(Field.growth(s, 0, 'I01').every(m => m.plant === 0));
});

test('p11 摧毁示例只允许两端。闭环可以断开一段，不可留下无种子的孤岛', () => {
  const s = board(3, 3, [1, 3]);
  put(s, 0, [0, 'I01'], [3, 'L01'], [4, 'T01'], [5, 'T02', 1], [7, 'X01']);
  assert.deepEqual(Field.destroy(s), [0, 5]);
  assert.equal(Field.apply(s, 4), null);
  assert.equal(Field.apply(s, 0)[0].root, null);
  assert.ok(s.cells[0].root);
  const loop = board(3, 3, [1, 3]);
  put(loop, 0, [7, 'X01'], [6, 'L01'], [3, 'L02', 1], [4, 'L03', 2]);
  assert.deepEqual(Field.destroy(loop), [3, 4, 6]);
  assert.ok(Field.growth({...loop, cells: Field.apply(loop, 3)}, 0, 'L02')
    .some(m => m.i === 3 && m.rot === 1), '同株的两条分支可以重新闭合');
});

test('旋转须保留唯一同色种子连接。交换可同时旋转两段根，土壤留在原位', () => {
  const corner = board(3, 3, [0, -1], [-1, 0, '石蒜', 1]);
  put(corner, 0, [0, 'L01']);
  assert.deepEqual(Field.rotate(corner), []);
  corner.plants[1].owner = 0;
  assert.deepEqual(Field.rotate(corner), [{i: 0, rot: 2}]);
  assert.equal(Field.apply(corner, {i: 0, rot: 2})[0].root.plant, 1);
  const s = board(3, 3, [-1, 1], [3, 0], [3, 2, '小麦', 1]);
  put(s, 0, [3, 'I01', 1]);
  put(s, 1, [2, 'L02']);
  put(s, 2, [8, 'I02', 1]);
  s.cells[2].soil = 1;
  const moves = Field.swap(s, 0);
  assert.ok(moves.every(m => m.i === 2 && m.j === 3));
  const move = moves.find(m => m.rotI === 1 && m.rotJ === 2);
  assert.ok(move);
  const next = Field.apply(s, move);
  assert.deepEqual(next[2], {root: {shape: 'I01', rot: 1, plant: 1}, stone: false, soil: 1});
  assert.deepEqual(next[3].root, {shape: 'L02', rot: 2, plant: 0});
  assert.equal(s.cells[2].root.shape, 'L02');
  assert.deepEqual(Field.swap(s, 1), []);
  assert.ok(Field.rotate(s).some(m => m.i === 3 && m.rot === 3), '直线也能合法旋转 180°');
});

test('p22 人工荆棘仅在可落根时推开相邻空格的石头，两次变化必须同时发生', () => {
  const s = board(3, 3, [-1, 1, '人工荆棘'], [1, -1, '小麦', 1]);
  put(s, 1, [1, 'I01'], [4, 'L01']);
  s.cells[3].stone = s.cells[6].stone = true;
  s.cells[0].soil = -1;
  const moves = Field.growth(s, 0, 'I02');
  assert.deepEqual(moves, [{i: 3, plant: 0, shape: 'I02', rot: 1, push: 0}]);
  const next = Field.apply(s, moves[0]);
  assert.ok(next[0].stone && next[0].soil === -1 && !next[3].stone && next[3].root);
  assert.ok(!s.cells[0].stone && s.cells[3].stone && !s.cells[3].root);
  s.cells[0].stone = true;
  assert.deepEqual(Field.growth(s, 0, 'I02'), []);
  s.cells[0].stone = false;
  s.plants[0].name = '石蒜';
  assert.deepEqual(Field.growth(s, 0, 'I02'), []);
});

test('p18 发芽术按所选根的未连接分叉判断，石头对荆棘和一般植物的阻挡不同', () => {
  const s = board(3, 3, [1, -1]);
  put(s, 0, [1, 'I01'], [4, 'T01', 2]);
  s.cells[3].stone = true;
  assert.deepEqual(Field.sprout(s, 4), [5]);
  assert.deepEqual(Field.sprout(s, 0), []);
  s.plants[0].name = '人工荆棘';
  assert.deepEqual(Field.sprout(s, 4), [5, 3]);
});

test('p22 萝卜可绕路再回到同一行。只数此行上的根，不要求连续', () => {
  const s = board(4, 3, [-1, 0, '萝卜']);
  put(s, 0, [0, 'I01', 1], [1, 'L01', 2], [5, 'L02'], [6, 'I02', 1], [7, 'L03', 3], [3, 'T01']);
  const stats = Field.stats(s, 0);
  assert.equal(stats.roots.length, 6);
  assert.equal(stats.length, 3);
  assert.equal(stats.stage, 1);
});

test('p22 杂交魔芋成长计相邻种子，成熟仅计不同其他植物的相邻根', () => {
  const s = board(4, 4, [0, -1, '杂交魔芋'], [-1, 0], [1, -1]);
  put(s, 2, [1, 'I01'], [5, 'I02']);
  const move = Field.growth(s, 0, 'I01').find(m => m.i === 0 && m.rot === 0);
  assert.equal(Field.score(s, move), 3);
  s.cells = Field.apply(s, move);
  put(s, 0, [4, 'I01'], [8, 'I02'], [12, 'I02']);
  assert.equal(Field.stats(s, 0).neighbors, 1);
  assert.equal(Field.stats(s, 0).stage, 1);
  s.cells[1].root = s.cells[5].root = null;
  assert.equal(Field.stats(s, 0).stage, 0);
});

test('p22–23 六种植物成熟阈值和土壤变化。达到长度但缺必要条件时不成熟', () => {
  const s = board(8, 8, [-1, 3], [1, -1], [3, -1], [5, -1]);
  function stages(name, expected) {
    s.plants[0].name = name;
    assert.equal(Field.stats(s, 0).stage, expected, name);
  }
  for (let i = 24; i < 28; i++) put(s, 0, [i, 'I01', 1]);
  for (const name of ['小麦', '石蒜', '金盏花', '杂交魔芋', '人工荆棘']) stages(name, 0);
  s.cells[24].soil = 1;
  s.cells[25].soil = -1;
  s.cells[32].stone = true;
  for (const name of ['小麦', '石蒜', '人工荆棘']) stages(name, 1);
  put(s, 0, [28, 'I01', 1]);
  stages('萝卜', 2);
  stages('金盏花', 1);
  for (let i = 29; i < 32; i++) put(s, 0, [i, 'I01', 1]);
  for (const name of ['小麦', '石蒜', '人工荆棘']) stages(name, 1);
  s.cells[26].soil = s.cells[27].soil = 1;
  s.cells[28].soil = -1;
  s.cells[34].stone = s.cells[36].stone = true;
  for (let i = 1; i <= 3; i++) {
    const x = s.plants[i].x;
    put(s, i, [x, 'I01'], [x + 8, 'I02'], [x + 16, 'I03']);
  }
  for (const name of ['小麦', '石蒜', '金盏花', '杂交魔芋', '人工荆棘']) stages(name, 2);
});

test('p23 土壤基础分、小麦本株首次奖励、石蒜固定基础分和格洛提取物额外分', () => {
  const s = board(3, 3, [1, -1]);
  const move = Field.growth(s, 0, 'I01')[0];
  const points = () => [-1, 0, 1].map(soil => {
    s.cells[1].soil = soil;
    return Field.score(s, move);
  });
  assert.deepEqual(points(), [0, 1, 3]);
  assert.equal(Field.score(s, move, true), 2);
  assert.equal(Field.score(s, move, false, 2), 5);
  s.plants[0].name = '石蒜';
  assert.deepEqual(points(), [1, 1, 1]);
  assert.equal(Field.score(s, move, false, 2), 3);
});
