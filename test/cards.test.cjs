const test = require('node:test');
const assert = require('node:assert/strict');
const Game = require('../docs/game.js');
const cards = require('../docs/cards.js');

const choices = (s, kind) => Game.options(s).filter(o => o.kind === kind);
function act(s, kind, fields = {}) {
  const a = choices(s, kind).find(o => Object.keys(fields).every(k => o[k] === fields[k]));
  assert.ok(a, `找不到 ${kind} ${JSON.stringify(fields)}，当前为 ${s.queue[0]?.kind || s.phase}`);
  Game.act(s, a);
}
const play = (s, name) => act(s, 'play', {name});
const grow = (s, i) => act(s, 'grow', {i});
const plant = (s, x, name) => act(s, 'plant', {x, y: -1, name});

// 固定试验田、手牌和最先翻出的六张直根，只通过合法操作推进待测效果。
function table(...hand) {
  const s = Game.create({count: 3, humans: 3, roles: false, seed: 27});
  for (let i = 0; i < 3; i++) act(s, 'keep');
  for (const c of s.cells) Object.assign(c, {soil: 0, stone: false});
  const p = s.players[0];
  p.hand.splice(0, hand.length, ...hand);
  p.seeds = ['小麦', '萝卜', '金盏花'];
  p.roots.sort().reverse();
  return s;
}

function rival(s, x, shape = 'I01') {
  const p = s.players[1];
  const id = ++s.serial;
  s.plants.push({id, owner: 1, name: p.seeds.pop(), x, y: -1});
  p.roots.splice(p.roots.indexOf(shape), 1);
  s.cells[x].root = {plant: id, shape, rot: 0};
}

test('初始分发与未发牌合并后，每种牌的张数与印刷清单一致，不只总数相符', () => {
  const s = Game.create({count: 4, seed: 3});
  const all = [...s.shop, ...s.market, ...s.players.flatMap(p => p.deck)];
  for (const [name, c] of Object.entries(cards)) {
    assert.equal(all.filter(n => n === name).length + (s.stock[name] || 0), c.count, name);
  }
  const seeds = [...s.seedDeck, ...s.players.flatMap(p => p.seeds)];
  for (const name of Game.seeds) assert.equal(seeds.filter(n => n === name).length, 5, name);
});

test('p7、19 翻根后插入锄头、播种。护佑图腾等向日葵结算完才翻第二张根', () => {
  const s = table('向日葵'), [p, other] = s.players;
  p.devices.push('护佑图腾');
  rival(s, 0);
  Object.assign(s.plants[0], {x: -1, y: 0});
  s.cells[0].root.rot = 1;
  play(s, '向日葵');
  assert.equal(p.roots.length, 20);
  assert.equal(choices(s, 'grow').length, 0);
  act(s, 'dig', {i: 0});
  plant(s, 0, '金盏花');
  assert.deepEqual([p.hoe, other.trash.length, p.roots.length, p.discard.length], [0, 1, 20, 0]);
  grow(s, 0);
  assert.deepEqual(p.discard, ['向日葵']);
  assert.equal(p.roots.length, 20);
  act(s, 'choice', {value: 'yes'});
  grow(s, 7);
  assert.deepEqual([p.roots.length, p.score, s.turnData.grows], [19, 2, 2]);
});

test('p7、15 召唤恶魔扣分最低为零，决定奖励前可插入播种与锄头，但不可跳过决定', () => {
  const s = table('召唤恶魔'), p = s.players[0];
  p.score = 4;
  play(s, '召唤恶魔');
  assert.equal(p.score, 0);
  assert.deepEqual(choices(s, 'skip'), []);
  plant(s, 3, '小麦');
  act(s, 'hoe');
  act(s, 'choice', {value: 'coins'});
  assert.deepEqual([p.coins, p.hoe, p.discard[0]], [7, 0, '召唤恶魔']);
});

test('p18 清洁套装和催化石限定落点，跳过前置改土不会消耗根系卡', () => {
  for (const name of ['土壤清洁套装', '石化催化石']) {
    const s = table(name);
    plant(s, 1, '小麦');
    plant(s, 4, '萝卜');
    play(s, name);
    assert.deepEqual(choices(s, 'soil'), []);
    const noTarget = structuredClone(s);
    act(noTarget, 'skip');
    assert.equal(noTarget.players[0].roots.length, 21);
    s.cells[1].soil = name === '土壤清洁套装' ? -1 : 1;
    s.cells[2].stone = true;
    act(s, 'soil', {i: 1});
    act(s, 'choice', {value: 'yes'});
    assert.deepEqual(choices(s, 'grow').map(a => a.i), [1]);
    grow(s, 1);
    assert.equal(s.players[0].score, 3);
  }
});

test('p18 丰收灵鸟之歌只让打牌时已种下的每株植物各长一次', () => {
  const s = table('丰收灵鸟之歌');
  plant(s, 1, '小麦');
  plant(s, 3, '萝卜');
  play(s, '丰收灵鸟之歌');
  act(s, 'target', {plant: s.plants[1].id});
  plant(s, 5, '金盏花');
  assert.deepEqual(choices(s, 'grow').map(a => a.i), [3]);
  grow(s, 3);
  assert.deepEqual(choices(s, 'target').map(a => a.plant), [s.plants[0].id]);
  act(s, 'target');
  grow(s, 1);
  assert.equal(s.queue.length, 0);
});

test('p18 发芽术只走选定根的开放分叉，不得把第二次成长接到新根末端', () => {
  const s = table('向日葵', '发芽术');
  const p = s.players[0];
  plant(s, 3, '小麦');
  p.roots.push(...p.roots.splice(p.roots.indexOf('T01'), 1));
  play(s, '向日葵');
  act(s, 'grow', {i: 3, rot: 2});
  play(s, '发芽术');
  act(s, 'sprout', {i: 3});
  assert.deepEqual(choices(s, 'grow').map(a => a.i), [2, 4]);
  grow(s, 2);
  assert.deepEqual(choices(s, 'grow').map(a => a.i), [4]);
  grow(s, 4);
  assert.equal(s.turnData.grows, 3);
});

test('p19–20 速长灵即时二选一，未计分的根仍触发他人的实验报告，但不拿提取物加分', () => {
  const s = table('格洛精灵提取物', '速长灵'), [p, other] = s.players;
  other.devices.push('未写完的植物实验报告');
  plant(s, 2, '小麦');
  s.cells[2].soil = s.cells[9].soil = 1;
  play(s, '格洛精灵提取物');
  act(s, 'skip');
  play(s, '速长灵');
  grow(s, 2);
  assert.deepEqual([p.score, p.roots.length, other.score], [0, 20, 1]);
  const later = structuredClone(s);
  act(s, 'choice', {value: 'yes'});
  grow(s, 9);
  assert.deepEqual([p.score, other.score, s.turnData.grows], [5, 2, 2]);
  assert.equal(s.queue.length, 0);
  act(later, 'skip');
  grow(later, 9);
  act(later, 'choice', {value: 'yes'});
  assert.equal(later.players[0].score, 4, '同一株小麦本回合已在肥土成长过');
});

test('p19 古老的丰饶魔杖排除经过毒土的植物，试验田要求三种土壤在同一株上', () => {
  const s = table('无菌栽培', '古老的丰饶魔杖'), p = s.players[0];
  p.devices.push('试验田');
  plant(s, 1, '小麦');
  plant(s, 5, '萝卜');
  s.cells[1].soil = 1;
  s.cells[8].soil = -1;
  play(s, '无菌栽培');
  for (const i of [1, 8, 15]) grow(s, i);
  act(s, 'use', {name: '试验田'});
  assert.deepEqual(choices(s, 'target').map(a => a.plant), [s.plants[0].id]);
  act(s, 'target');
  grow(s, 22);
  assert.equal(choices(s, 'use').length, 0);
  play(s, '古老的丰饶魔杖');
  assert.deepEqual(choices(s, 'target').map(a => a.plant), [s.plants[1].id]);
  act(s, 'target');
  for (const i of [5, 12]) {
    assert.deepEqual(choices(s, 'grow').map(a => a.i), [i]);
    grow(s, i);
  }
});

test('p19–21 魔焰术缺前置则停止，秘术书重做完整步骤，共鸣魔杖最后只触发一次', () => {
  const s = table('魔焰术', '刺鼻的药水瓶'), p = s.players[0];
  plant(s, 3, '小麦');
  const blocked = structuredClone(s);
  play(blocked, '魔焰术');
  act(blocked, 'skip');
  assert.equal(blocked.queue.length, 0);
  assert.equal(blocked.players[0].roots.length, 21);
  p.devices.push('古老的秘术书', '古老的共鸣魔杖');
  rival(s, 0);
  rival(s, 6);
  s.cells[4].soil = -1;
  play(s, '魔焰术');
  for (const [i, first] of [[0, 3], [6, 17]]) {
    act(s, 'destroy', {i});
    act(s, 'soil', {i: 4, soil: -1});
    grow(s, first);
    grow(s, first + s.w);
    if (i === 0) act(s, 'choice', {value: 'yes'});
  }
  act(s, 'soil', {i: 4, soil: 1});
  assert.deepEqual(p.discard, ['魔焰术']);
  assert.deepEqual([p.score, s.cells[4].soil], [4, 1]);
  play(s, '刺鼻的药水瓶');
  act(s, 'skip');
  assert.equal(s.queue.length, 0);
  assert.equal(s.cells[4].soil, 1);
});

test('p19 药水瓶只降级相邻空地，包括石头下的土壤，不影响已有的根', () => {
  const s = table('刺鼻的药水瓶');
  plant(s, 2, '小麦');
  rival(s, 1);
  s.cells[3].stone = true;
  s.cells[9].soil = 1;
  play(s, '刺鼻的药水瓶');
  grow(s, 2);
  assert.deepEqual([1, 2, 3, 9, 10].map(i => s.cells[i].soil), [0, 0, -1, 0, 0]);
});

test('p20 黑市追债人由欠债方选择，分数不足只能交设备，具体设备由出牌者选并立即可用', () => {
  const s = table('黑市追债人'), [p, other] = s.players;
  other.devices.push('生态球', '护佑图腾');
  other.score = 4;
  play(s, '黑市追债人');
  act(s, 'debt', {id: 1});
  assert.equal(Game.actor(s), 1);
  const pay = structuredClone(s);
  act(pay, 'choice', {value: 'pay'});
  assert.deepEqual(pay.players.map(p => p.score), [4, 0, 0]);
  other.score = 3;
  assert.deepEqual(Game.options(s), [{kind: 'choice', value: 'give'}]);
  act(s, 'choice', {value: 'give'});
  assert.equal(Game.actor(s), 0);
  act(s, 'steal', {name: '生态球'});
  act(s, 'use', {name: '生态球'});
  act(s, 'soil', {i: 0});
  assert.deepEqual([p.score, other.score, s.cells[0].soil], [0, 3, 1]);
  assert.deepEqual(other.devices, ['护佑图腾']);
});

test('p20 仿生鹦鹉不能模仿设备，结算完才移走目标。常驻牌减库存，流动牌原位补牌', () => {
  const s = table('仿生鹦鹉'), p = s.players[0];
  s.market[0] = '能量饮料';
  s.market[1] = '机器商人';
  const top = s.shop.at(-1);
  play(s, '仿生鹦鹉');
  assert.ok(choices(s, 'copy').every(a => cards[a.name].type === '行动'));
  const common = structuredClone(s);
  act(common, 'copy', {name: '每日委托'});
  assert.deepEqual([common.stock.每日委托, common.players[0].coins], [19, 2]);
  act(s, 'copy', {i: 0});
  assert.deepEqual([s.market[0], p.coins], ['能量饮料', 0]);
  act(s, 'skip');
  assert.deepEqual([s.market[0], p.coins], [top, 1]);
  assert.deepEqual(p.discard, ['仿生鹦鹉']);
  assert.equal(p.hand.length + p.deck.length + p.discard.length, 12);
});

test('p20–21 林语图腾只数成功成长。折价一次后商人仍按标价获得齿轮', () => {
  const s = table('T800型园丁机器人', '向日葵'), [p, other] = s.players;
  p.devices.push('林语图腾', '圣树灵枝');
  other.devices.push('机器商人');
  s.market[0] = '古老的秘术书';
  s.market[1] = '古老的丰饶魔杖';
  plant(s, 2, '萝卜');
  play(s, 'T800型园丁机器人');
  grow(s, 2);
  act(s, 'skip');
  grow(s, 9);
  assert.equal(Game.price(s, s.market[0]), 4);
  play(s, '向日葵');
  grow(s, 16);
  assert.equal(p.score, 5, '第三次成功成长开始获得圣树灵枝加分');
  p.coins = 2;
  act(s, 'buy', {i: 0, cost: 2});
  assert.deepEqual([p.coins, other.gear, Game.price(s, s.market[1])], [0, 1, 4]);
});

test('p21 战斗机器人必须付费。中途用锄头换币能重启生态球、触发圣树灵枝', () => {
  const s = table('损坏的战斗机器人'), p = s.players[0];
  p.devices.push('生态球', '圣树灵枝');
  act(s, 'use', {name: '生态球'});
  act(s, 'soil', {i: 0});
  assert.deepEqual(choices(s, 'use'), []);
  play(s, '损坏的战斗机器人');
  assert.deepEqual(choices(s, 'choice'), []);
  act(s, 'hoe');
  act(s, 'choice', {value: 'pay'});
  act(s, 'skip');
  act(s, 'skip');
  assert.deepEqual([p.coins, p.hoe, p.score, p.trash.length], [0, 0, 1, 2]);
  act(s, 'use', {name: '生态球'});
  act(s, 'soil', {i: 1});
  assert.equal(s.cells[1].soil, 1);
});

test('黑色太阳逐根决定成长，收藏架按形状兑换，弃掉的标本回原主根系弃堆', () => {
  const s = table('黑色太阳'), [p, other] = s.players;
  p.devices.push('标本收藏架');
  plant(s, 6, '萝卜');
  const shapes = ['I01', 'L01', 'X01'];
  for (const [x, shape] of shapes.entries()) {
    rival(s, 2*x, shape);
    s.cells[2*x].soil = -1;
  }
  play(s, '黑色太阳');
  for (let i = 0; i < 3; i++) {
    act(s, 'destroy', {i: 2*i});
    if (i === 1) act(s, 'skip');
    else {
      act(s, 'choice', {value: 'yes'});
      grow(s, i === 0 ? 6 : 13);
    }
  }
  assert.deepEqual([p.score, p.samples.length, other.trash.length], [2, 3, 0]);
  act(s, 'use', {name: '标本收藏架'});
  act(s, 'samples');
  assert.deepEqual([p.score, p.hoe, p.samples.length], [5, 2, 0]);
  assert.deepEqual(other.trash.sort(), shapes);
});

test('除草霸王可连续兑换，获得锄头不触发圣树灵枝。洒水机弃根也消耗本回合次数', () => {
  const s = table(), p = s.players[0];
  p.devices.push('「除草霸王」9000型', '圣树灵枝', '万能洒水机');
  p.gear = 5;
  for (let i = 0; i < 2; i++) act(s, 'use', {name: '「除草霸王」9000型'});
  assert.deepEqual([p.gear, p.hoe, p.score], [1, 3, 0]);
  act(s, 'use', {name: '万能洒水机'});
  act(s, 'skip');
  assert.equal(p.trash.length, 1);
  assert.deepEqual(choices(s, 'use'), []);
});

test('p22 金盏花可以重复付款，每次翻根前必须指定一株', () => {
  const s = table(), p = s.players[0];
  p.seeds[0] = '金盏花';
  p.coins = 4;
  plant(s, 1, '金盏花');
  plant(s, 5, '金盏花');
  for (const t of s.plants) {
    act(s, 'marigold', {plant: t.id});
    assert.deepEqual(choices(s, 'grow').map(a => a.i), [t.x]);
    grow(s, t.x);
  }
  assert.equal(p.coins, 0);
  assert.deepEqual(choices(s, 'marigold'), []);
});

test('沼泽女巫每收获一株经过毒土的作物获得 3 分，不按毒土格数重复给分', () => {
  const s = table('召唤恶魔'), p = s.players[0];
  s.round = 4;
  p.role = '沼泽女巫';
  s.cells[2].soil = s.cells[9].soil = -1;
  plant(s, 2, '萝卜');
  play(s, '召唤恶魔');
  act(s, 'choice', {value: 'grow'});
  for (const i of [2, 9, 16]) grow(s, i);
  assert.equal(p.score, 1);
  act(s, 'end');
  act(s, 'harvest');
  assert.deepEqual([p.score, p.crops.萝卜], [4, 1]);
});

test('实验室实习生在第六轮先手抽牌前最多翻四块不同的肥土或毒土，之后恢复原顺位', () => {
  const s = table();
  s.players[2].role = '实验室实习生';
  s.round = 5;
  for (let i = 0; i < 5; i++) s.cells[i].soil = i % 2 ? -1 : 1;
  for (let i = 0; i < 3; i++) act(s, 'end');
  assert.deepEqual([s.round, Game.actor(s), s.players[0].hand.length], [6, 2, 0]);
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(choices(s, 'flip').map(a => a.i), [0, 1, 2, 3, 4].slice(i));
    act(s, 'flip', {i});
  }
  assert.deepEqual(s.cells.slice(0, 5).map(c => c.soil), [-1, 1, -1, 1, 1]);
  assert.deepEqual([s.turn, s.players[0].hand.length], [0, 4]);
});

test('萃取阳光改土与成长落点独立。点石成金只认自己已长出的根', () => {
  const s = table('萃取阳光', '点石成金'), p = s.players[0];
  plant(s, 2, '萝卜');
  s.cells[3].stone = true;
  rival(s, 4);
  const empty = structuredClone(s);
  play(empty, '点石成金');
  assert.equal(empty.players[0].coins, 0);
  play(s, '萃取阳光');
  act(s, 'soil', {i: 6});
  grow(s, 2);
  play(s, '点石成金');
  assert.deepEqual([p.coins, p.score, s.cells[6].soil], [3, 1, 1]);
});

test('碎根术与牛仔小猫的所有权限制相反，剧毒吐息不足 3 分只能取走余分', () => {
  const s = table('向日葵', '碎根术', '好奇的牛仔小猫', '剧毒吐息');
  plant(s, 1, '萝卜');
  play(s, '向日葵');
  grow(s, 1);
  rival(s, 5);
  s.cells[5].soil = -1;
  s.players[1].score = 2;
  for (const [name, i] of [['碎根术', 5], ['好奇的牛仔小猫', 1]]) {
    const copy = structuredClone(s);
    play(copy, name);
    assert.deepEqual(choices(copy, 'destroy').map(a => a.i), [i]);
    act(copy, 'destroy', {i});
    if (i === 5) grow(copy, 8);
    else assert.equal(copy.players[0].coins, 3);
  }
  play(s, '剧毒吐息');
  act(s, 'destroy', {i: 5});
  assert.deepEqual(s.players.map(p => p.score), [3, 0, 0]);
});

test('黑暗之手只旋转他人的根并降级。分杈术交换自己的根，不消耗锄头', () => {
  const s = table('黑暗之手', '分杈术'), p = s.players[0];
  plant(s, 1, '小麦');
  rival(s, 5, 'L01');
  play(s, '黑暗之手');
  act(s, 'rotate', {i: 5, rot: 3});
  assert.deepEqual([s.cells[5].root.rot, s.cells[5].soil], [3, -1]);
  grow(s, 1);
  play(s, '分杈术');
  grow(s, 8);
  assert.ok(choices(s, 'swap').every(a => a.i === 1 && a.j === 8));
  act(s, 'swap');
  assert.equal(p.hoe, 1);
});

test('落英术只认同类收获标记。可控核聚变按两台设备界线决定成长次数', () => {
  for (const upgraded of [false, true]) {
    const s = table('落英术', '可控核聚变'), p = s.players[0];
    plant(s, 1, '小麦');
    p.crops[upgraded ? '小麦' : '萝卜'] = 1;
    p.devices.push('万能洒水机');
    if (upgraded) p.devices.push('林语图腾');
    play(s, '落英术');
    act(s, 'target');
    grow(s, 1);
    if (upgraded) grow(s, 8);
    play(s, '可控核聚变');
    for (let i = 0; i < (upgraded ? 4 : 3); i++) act(s, 'skip');
    assert.deepEqual(p.discard, ['落英术', '可控核聚变']);
    assert.equal(p.trash.length, upgraded ? 4 : 3);
  }
});

test('机器女仆先声明再掷骰，低于 3 点反转奖励。太阳之舞对六种点数逐项取整', () => {
  const seen = new Set();
  for (let rng = 0; rng < 2600; rng += 200) {
    const s = table('能言善辩的机器女仆', '赞美太阳之舞');
    s.rng = rng;
    play(s, '能言善辩的机器女仆');
    assert.equal(s.die, undefined);
    act(s, 'choice', {value: 'score'});
    const p = s.players[0];
    assert.deepEqual([p.score, p.coins], s.die >= 3 ? [4, 0] : [0, 3]);
    s.rng = rng;
    play(s, '赞美太阳之舞');
    seen.add(s.die);
    const n = [1, 1, 1, 2, 2, 3][s.die - 1];
    for (let i = 0; i < n; i++) act(s, 'skip');
    assert.equal(s.queue.length, 0);
    assert.equal(p.trash.length, n);
  }
  assert.equal(seen.size, 6);
});

test('追债人夺得的共鸣魔杖在巫术结算末尾已生效，可以立即改土', () => {
  const s = table('黑市追债人');
  s.players[1].devices.push('古老的共鸣魔杖');
  play(s, '黑市追债人');
  act(s, 'debt', {id: 1});
  act(s, 'choice', {value: 'give'});
  act(s, 'steal');
  act(s, 'soil', {i: 0, soil: 1});
  assert.equal(s.cells[0].soil, 1);
  assert.deepEqual(s.players[0].discard, ['黑市追债人']);
});

test('丰收灵鸟之歌逐株翻根后才能放弃，不能绕过抽取根系牌', () => {
  const s = table('丰收灵鸟之歌');
  plant(s, 1, '小麦');
  plant(s, 4, '萝卜');
  play(s, '丰收灵鸟之歌');
  for (let i = 0; i < 2; i++) {
    assert.equal(choices(s, 'skip').length, 0);
    act(s, 'target');
    act(s, 'skip');
  }
  assert.equal(s.players[0].trash.length, 2);
});

test('发芽术中途锄掉刚长出的根，不能第二次占用同一个分叉位置', () => {
  const s = table('向日葵', '发芽术');
  const p = s.players[0];
  plant(s, 3, '小麦');
  p.roots.push(...p.roots.splice(p.roots.indexOf('T01'), 1));
  play(s, '向日葵');
  act(s, 'grow', {i: 3, rot: 2});
  play(s, '发芽术');
  act(s, 'sprout', {i: 3});
  grow(s, 2);
  act(s, 'dig', {i: 2});
  assert.deepEqual(choices(s, 'grow').map(a => a.i), [4]);
});

test('多次成长之间根堆空了，仍可以用锄头回收一根再翻出', () => {
  const s = table('可控核聚变');
  const p = s.players[0];
  p.roots = ['I01'];
  plant(s, 1, '小麦');
  play(s, '可控核聚变');
  grow(s, 1);
  assert.equal(choices(s, 'grow').length, 0);
  act(s, 'dig', {i: 1});
  grow(s, 1);
  assert.equal(s.turnData.grows, 2);
  assert.deepEqual(p.trash, []);
});
