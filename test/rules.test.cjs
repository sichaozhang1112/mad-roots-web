const test = require('node:test');
const assert = require('node:assert/strict');
const Game = require('../docs/game.js');
const CARDS = require('../docs/cards.js');
const MAPS = require('../docs/maps.js');

const deck = p => [...p.deck, ...p.hand, ...p.discard];
const choices = (s, kind) => Game.options(s).filter(a => a.kind === kind);

function act(s, kind, match = () => true) {
  const move = choices(s, kind).find(match);
  assert.ok(move, `第 ${s.round} 轮玩家 ${s.turn} 的 ${s.phase} 阶段缺少合法操作 ${kind}`);
  Game.act(s, move);
}

function start(count = 3, first = 0) {
  const s = Game.create({count, first, humans: count, roles: false, seed: 123});
  for (let i = 0; i < count; i++) {
    assert.equal(s.phase, 'draft');
    act(s, 'keep', a => a.indices.join() === '0,1,2');
  }
  assert.equal(s.phase, 'action');
  return s;
}

function pass(s) {
  act(s, 'end');
  if (s.phase === 'harvest') act(s, 'done');
}

test('p2、p4 三种常驻及起始牌不会混入 48 张流动市场牌', () => {
  const cards = Object.values(CARDS).filter(c => c.faction !== '常驻');
  assert.equal(cards.reduce((n, c) => n + c.count, 0), 48);
  assert.deepEqual(['一枚银币', '每日委托', '向日葵'].map(k => CARDS[k].count), [36, 20, 30]);
});

for (const count of [2, 3, 4]) {
  test(`p4–6 ${count} 人开局按相对顺位发补偿，各自保留 3 张种子和独立的根系牌堆`, () => {
    const s = start(count, count - 1);
    assert.equal(s.turn, count - 1);
    assert.equal(s.round, 1);
    assert.deepEqual([s.w, s.h], {2: [7, 5], 3: [7, 7], 4: [8, 8]}[count]);
    assert.equal(s.cells.length, s.w * s.h);
    const layout = s.cells.map(c => c.stone ? 'S' : 'P.F'[c.soil + 1]).join('');
    assert.ok(MAPS[count].some(rows => rows.join('') === layout));
    assert.equal(s.market.length, 6);
    assert.ok(s.market.every(name => CARDS[name].faction !== '常驻'));
    assert.equal(s.shop.length, 42);
    assert.deepEqual(s.stock, {每日委托: 20, 向日葵: 30 - 3 * count});
    assert.equal(s.seedBin.length, count * 3);
    assert.equal(s.seedDeck.length, 30 - count * 6);
    assert.equal(s.players[s.turn].hand.length, 4);
    for (let i = 0; i < count; i++) {
      const p = s.players[(s.first + i) % count];
      assert.equal(p.score, 0);
      assert.equal(p.seeds.length, 3);
      assert.equal(p.gear, Number(i === 2 || (count === 2 && i === 1)));
      assert.equal(p.hoe, 1 + Number(i === 3), '第 1 轮锄头与第四顺位补偿叠加');
      assert.deepEqual(deck(p).sort(), [...Array(9).fill('一枚银币'), ...Array(3).fill('向日葵')].sort());
      assert.deepEqual(p.roots.slice().sort(),
        Object.entries(MAPS.roots).flatMap(([shape, r]) => Array(r.count).fill(shape)).sort());
    }
  });
}

test('双人增补每轮仅替换后手骰点对应的流动市场牌，重排先手后新后手再领齿轮', () => {
  const s = start(2);
  for (let i = 0; i < 4; i++) {
    const market = s.market.slice();
    const top = s.shop.at(-1);
    pass(s);
    assert.deepEqual(s.market, market);
    pass(s);
    assert.ok(s.die >= 1 && s.die <= 6);
    market[s.die - 1] = top;
    assert.deepEqual(s.market, market);
    assert.equal(s.shop.length, 41 - i);
  }
  assert.equal(s.turn, 1);
  act(s, 'first', a => a.id === 1);
  assert.equal(s.turn, 1);
  assert.deepEqual(s.players.map(p => p.gear), [2, 2]);
});

test('角色不重复，仅格洛精灵国王可以在开局六选三时多留一张', () => {
  const s = Game.create({count: 4, first: 0, humans: 4, roles: true, seed: 123});
  assert.equal(new Set(s.players.map(p => p.role)).size, 4);
  for (let i = 0; i < 4; i++) {
    const king = s.players[s.turn].role === '格洛精灵国王';
    const n = king ? 4 : 3;
    assert.equal(Math.max(...choices(s, 'keep').map(a => a.indices.length)), n);
    act(s, 'keep', a => a.indices.length === n);
  }
  assert.deepEqual(s.players.map(p => p.seeds.length).sort(), [3, 3, 3, 4]);
});

test('季节板 1、5、9 轮发锄头，3、7 轮发齿轮。仅收获季结束后重选先手并再发顺位补偿', () => {
  const s = start(4);
  for (let round = 1; round <= 10; round++) {
    assert.equal(s.round, round);
    const orders = 1 + Number(round > 4) + Number(round > 7);
    const gears = Number(round >= 3) + Number(round >= 7);
    const hoes = 1 + Number(round >= 5) + Number(round >= 9);
    assert.deepEqual(s.players.map(p => p.gear), [gears, gears, gears + orders, gears]);
    assert.deepEqual(s.players.map(p => p.hoe), [hoes, hoes, hoes, hoes + orders]);
    for (let i = 0; i < 4; i++) {
      assert.equal(s.turn, i);
      assert.equal(s.players[i].hand.length, 4);
      assert.equal(deck(s.players[i]).length, 12, '抽牌堆耗尽时必须洗回弃牌堆');
      pass(s);
    }
    if (round === 4 || round === 7) {
      assert.equal(s.phase, 'first');
      assert.equal(s.turn, 3, '全员同分由本轮最后行动者指定下一轮先手');
      act(s, 'first', a => a.id === 0);
    }
  }
  assert.equal(s.phase, 'over');
  assert.deepEqual(Game.options(s), []);
});

test('p13–15 齿轮、万能锄头均可换 1 银币。弃牌堆空时购买行动牌必须从手牌移除', () => {
  const s = start();
  const p = s.players[0];
  p.gear = 1;
  act(s, 'gear');
  act(s, 'hoe');
  assert.deepEqual([p.gear, p.hoe, p.coins], [0, 0, 2]);
  assert.ok(!choices(s, 'buy').some(a => a.name === '一枚银币' || a.cost > 2));
  const market = s.market.slice();
  act(s, 'buy', a => a.name === '每日委托');
  act(s, 'remove', a => a.name === '一枚银币');
  assert.equal(p.coins, 0);
  assert.equal(p.hand.length, 3);
  assert.equal(deck(p).length, 12);
  assert.equal(p.deck.at(-1), '每日委托');
  assert.equal(s.stock['每日委托'], 19);
  assert.deepEqual(s.market, market, '购买常驻牌不动流动市场');
  for (let i = 0; i < 3; i++) pass(s);
  assert.ok(p.hand.includes('每日委托'));
  act(s, 'play', a => a.name === '每日委托');
  assert.equal(p.coins, 2);
  pass(s);
  assert.equal(p.coins, 0, '银币不能留到下一回合');
});

test('p14 已打出的牌可以被永久移除。有弃牌时不能改删手牌，召唤恶魔也不可移除', () => {
  const s = start();
  const p = s.players[0];
  act(s, 'play', a => a.name === '一枚银币');
  assert.equal(p.coins, 1);
  p.discard.push('召唤恶魔');
  p.deck.pop();
  act(s, 'hoe');
  s.market[0] = '速长灵';
  const top = s.shop.at(-1);
  act(s, 'buy', a => a.name === '速长灵');
  assert.deepEqual(choices(s, 'remove').map(a => a.name), ['一枚银币']);
  act(s, 'remove');
  assert.deepEqual(p.discard, ['召唤恶魔']);
  assert.equal(p.hand.length, 3);
  assert.equal(p.deck.at(-1), '速长灵');
  assert.equal(deck(p).length, 12);
  assert.equal(s.market.length, 6);
  assert.equal(s.market[0], top);
});

test('p14 购买运算核心不改动行动牌组，也不为同回合的机械牌发齿轮，下一回合才生效', () => {
  const s = start();
  const p = s.players[0];
  const before = deck(p);
  s.market.splice(0, 3, '运算核心', '机器商人', '万能洒水机');
  p.coins = 6;
  act(s, 'buy', a => a.name === '运算核心');
  assert.ok(p.inactive.includes('运算核心'));
  act(s, 'buy', a => a.name === '机器商人');
  assert.equal(p.gear, 0);
  assert.equal(p.coins, 0);
  assert.equal(s.market.length, 6);
  assert.deepEqual(deck(p), before);
  for (let i = 0; i < 3; i++) pass(s);
  assert.equal(p.inactive.length, 0);
  p.coins = 6;
  act(s, 'buy', a => a.name === '万能洒水机');
  assert.equal(p.gear, 1);
  assert.equal(p.devices.length, 3);
  assert.equal(deck(p).length, 12);
});

test('p9、p12 收获当下发奖励，轮末才撤根。补种可以放弃旧种子，平分先手权按实际行动顺序判定', () => {
  const s = start(3, 2);
  for (let i = 0; i < 9; i++) pass(s);
  assert.equal(s.round, 4);
  const p = s.players[2];
  p.seeds[0] = '萝卜';
  act(s, 'plant', a => a.name === '萝卜' && a.x === 0 && a.y === -1);
  const plant = s.plants[0].id;
  for (const i of [0, s.w, 2 * s.w]) {
    const shape = p.roots.splice(p.roots.findIndex(id => id.startsWith('I')), 1)[0];
    s.cells[i].root = {plant, shape, rot: 0};
  }
  s.players[1].score = 5;
  const gear = p.gear;
  act(s, 'end');
  act(s, 'harvest', a => a.plant === plant && a.stage === 1);
  assert.equal(p.crops['萝卜'], 1);
  assert.equal(p.gear, gear + 1);
  if (s.phase === 'harvest') act(s, 'done');
  assert.equal(s.turn, 0);
  assert.ok(s.plants[0].harvested && s.cells[0].root);
  pass(s);
  pass(s);
  assert.equal(s.plants.length, 0);
  assert.ok(s.cells.every(c => !c.root));
  assert.equal(p.trash.length, 3);
  assert.equal(s.phase, 'refill');
  const kept = p.seeds.slice(1);
  act(s, 'keep', a => a.indices.join() === '1,2,3');
  assert.equal(p.seeds.length, 3);
  assert.deepEqual(p.seeds, kept);
  assert.equal(s.phase, 'first');
  assert.equal(s.turn, 0, '玩家 2 和玩家 0 并列最低分，行动顺序为 2、0、1');
  act(s, 'first', a => a.id === 1);
  assert.deepEqual([s.first, s.turn, s.round], [1, 1, 5]);
});

test('p12 只有无成熟植物时可清除一株未熟植物。清除不发奖励，轮末仍能补种', () => {
  const s = start();
  s.round = 4;
  const p = s.players[0];
  act(s, 'plant', a => a.x === 0 && a.y === -1);
  act(s, 'plant', a => a.x === 1 && a.y === -1);
  act(s, 'end');
  assert.deepEqual(choices(s, 'harvest').map(a => a.stage), [0, 0]);
  act(s, 'harvest');
  assert.equal(s.turn, 1);
  assert.equal(s.plants.filter(t => t.harvested).length, 1);
  assert.ok(Object.values(p.crops).every(n => n === 0));
  assert.deepEqual([p.gear, p.hoe], [0, 1]);
  pass(s);
  pass(s);
  assert.equal(s.plants.length, 1);
  assert.equal(s.phase, 'refill');
  assert.equal(p.seeds.length, 3, '未种的一张旧卡加两张新卡');
  act(s, 'keep');
  assert.equal(p.seeds.length, 2);
});

test('二阶萝卜按种子卡奖励三个作物和一把锄头。已有收成时不能再免费清除未熟植物', () => {
  const s = start();
  s.round = 7;
  const p = s.players[0];
  p.seeds[0] = '萝卜';
  act(s, 'plant', a => a.name === '萝卜' && a.x === 0 && a.y === -1);
  act(s, 'plant', a => a.x === 1 && a.y === -1);
  for (let y = 0; y < 5; y++) {
    const shape = p.roots.splice(p.roots.findIndex(id => id.startsWith('I')), 1)[0];
    s.cells[y * s.w].root = {shape, plant: s.plants[0].id, rot: 0};
  }
  const hoes = p.hoe;
  act(s, 'end');
  assert.deepEqual(choices(s, 'harvest').map(a => a.stage), [2]);
  act(s, 'harvest');
  assert.equal(p.crops['萝卜'], 3);
  assert.equal(p.hoe, hoes + 1);
  assert.deepEqual(choices(s, 'harvest'), []);
});

test('p17 原例。数量、种类和专业性可让过程分最低的玩家反超，金盏花并列最多均不得专业分', () => {
  const s = start();
  const [a, b, c] = s.players;
  Object.assign(a, {score: 46, hoe: 2, gear: 1});
  Object.assign(b, {score: 45, hoe: 0, gear: 2});
  Object.assign(c, {score: 35, hoe: 1, gear: 1});
  Object.assign(a.crops, {金盏花: 2, 杂交魔芋: 3});
  Object.assign(b.crops, {金盏花: 2, 人工荆棘: 1, 小麦: 1});
  Object.assign(c.crops, {人工荆棘: 3, 杂交魔芋: 1, 金盏花: 1, 石蒜: 1});
  assert.deepEqual(Game.ranking(s).map(r =>
    [r.id, r.base, r.quantity, r.diversity, r.specialty, r.hoes, r.total]), [
    [2, 35, 12, 12, 8, 1, 68],
    [0, 46, 10, 2, 6, 2, 66],
    [1, 45, 8, 7, 2, 0, 62]
  ]);
});

test('p16 及双人增补。每种独占最多的标记分别加分，专业性单价按人数变化', () => {
  const crops = ['小麦', '萝卜', '金盏花', '杂交魔芋', '人工荆棘', '石蒜'];
  for (const count of [2, 3, 4]) {
    const s = start(count);
    for (let k = 0; k <= crops.length; k++) {
      if (k) s.players[0].crops[crops[k - 1]] = 2;
      const row = Game.ranking(s).find(r => r.id === 0);
      assert.equal(row.diversity, [0, 0, 2, 7, 12, 17, 24][k]);
      assert.equal(row.specialty, 2 * k * (count - 1));
    }
  }
});

test('p16 同分先比作物数，再比设备总售价，两项相同才并列', () => {
  const s = start(4);
  for (const p of s.players) {
    p.hoe = 0;
    p.score = p.id === 3 ? 20 : 18;
    if (p.id !== 3) p.crops['小麦'] = 1;
  }
  s.players[0].devices = ['古老的共鸣魔杖'];
  s.players[1].devices = ['「除草霸王」9000型'];
  s.players[3].devices = ['万能洒水机'];
  const ranks = Game.ranking(s);
  assert.ok(ranks.every(r => r.total === 20));
  assert.deepEqual(ranks.map(r => r.value), [2, 2, 0, 6]);
  assert.equal(ranks[0].rank, ranks[1].rank);
  assert.ok(ranks[1].rank < ranks[2].rank && ranks[2].rank < ranks[3].rank);
});

test('运算核心计入自身、设备和各牌区内的机械牌。废土旅者在普通锄头分之外再获齿轮和锄头分', () => {
  const s = start();
  const p = s.players[0];
  p.role = '废土旅者';
  p.gear = 3;
  p.hoe = 2;
  p.devices = ['运算核心', '万能洒水机', '试验田'];
  p.deck[0] = '仿生鹦鹉';
  p.hand[0] = '能量饮料';
  p.hand.pop();
  p.discard.push('损坏的战斗机器人');
  const row = Game.ranking(s).find(r => r.id === 0);
  assert.deepEqual([row.extra, row.hoes, row.total], [10, 2, 12]);
});
