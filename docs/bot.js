const Bot = (() => {
  const field = typeof module === 'undefined' ? Field : require('./field.js');
  const cards = typeof module === 'undefined' ? CARDS : require('./cards.js');

  // 同分时沿用规则引擎的选项顺序，不在这里发牌、掷骰或构造行动。
  function best(options, score, minimum = -Infinity) {
    let choice;
    for (const o of options) {
      const value = score(o);
      if (value > minimum) { choice = o; minimum = value; }
    }
    return choice;
  }

  function pick(s, options) {
    if (options.length < 2) return options[0];
    const {players, turn, round, w, h, cells, plants} = s;
    const me = players[turn], task = s.queue[0];
    const all = kind => options.filter(o => o.kind === kind);
    const one = kind => options.find(o => o.kind === kind);
    const plant = id => plants.find(p => p.id === id);
    const own = plants.filter(p => p.owner === turn && !p.harvested);
    const harvest = [4, 7, 10].includes(round);
    const done = one('done');
    const board = {w, h, cells, plants};
    const stats = id => field.stats(board, id);
    const seedValue = name => (me.crops[name] ? 0 : 2) +
      ({小麦: 3, 金盏花: 2.8, 石蒜: me.role === '沼泽女巫' ? 4 : 2.4,
        杂交魔芋: 2.3, 人工荆棘: 2.2, 萝卜: 2}[name] || 0);
    if (one('keep')) return best(all('keep'), o => {
      const names = o.indices.map(i => me.seeds[i]);
      const distinct = new Set([...own.map(p => p.name), ...names]);
      return distinct.size * 3 + names.reduce((v, n) => v + seedValue(n), 0);
    });
    if (one('first')) {
      const starter = s.market.includes('万能洒水机') ? turn : (turn + 1) % players.length;
      return all('first').find(o => o.id === starter) || one('first');
    }
    if (s.phase === 'harvest') {
      // 只有完全没有成熟植物时，才考虑腾出受阻的种植位。
      return best(all('harvest'), o => {
        if (o.stage) return o.stage * 10 + seedValue(plant(o.plant).name);
        const t = stats(o.plant);
        return round < 10 && t.length < 3 && !t.roots.some(i => field.sprout(board, i).length) ? 1 : 0;
      }, 0) || done || options[0];
    }

    const entry = p => Math.max(0, Math.min(w - 1, p.x)) + w * Math.max(0, Math.min(h - 1, p.y));
    const ports = (i, j) => j === i - w ? 1 : j === i + 1 ? 2 : j === i + w ? 4 : 8;
    function terrain(name, c) {
      if (name === '石蒜') return c.soil === -1 ? 3 : c.soil;
      if (name === '人工荆棘' && c.stone) return 2;
      if (name === '杂交魔芋' && c.root) return 1;
      return c.soil * (name === '小麦' ? 2 : 1) - (c.stone || c.root ? 2 : 0);
    }
    function site(o) {
      const i = entry(o), c = cells[i];
      if (c.root || (c.stone && o.name !== '人工荆棘')) return -Infinity;
      if (task?.sites && !task.sites.includes(i)) return -Infinity;
      const free = field.near(board, i).reduce((v, j) => v + 1 + terrain(o.name, cells[j]), 0);
      return seedValue(o.name) + 2 * terrain(o.name, c) + free;
    }
    function progress(id, t) {
      const name = plant(id).name;
      const extra = {小麦: t.fertile, 石蒜: t.poison, 人工荆棘: t.stones, 杂交魔芋: t.neighbors}[name] || 0;
      return (harvest ? 8 : 4) * t.stage + Math.min(extra, 3) + t.length;
    }
    function growth(o) {
      const p = plant(o.plant), before = stats(p.id);
      const next = {...board, cells: field.apply(board, o)};
      const after = field.stats(next, p.id);
      const exits = field.sprout(next, o.i);
      const space = exits.reduce((v, j) => {
        const straight = p.name === '萝卜' && (j % w === p.x || Math.floor(j / w) === p.y);
        return v + 1 + terrain(p.name, next.cells[j]) + (straight ? 3 : 0);
      }, 0);
      // 留出下一段根的出口；萝卜优先沿种子中线伸展。
      const trapped = !exits.length && !before.roots.some(i => field.sprout(next, i).length);
      return (o.points ?? field.score(board, o)) + progress(p.id, after) - progress(p.id, before)
        + 0.55 * space + (before.stage ? -before.stage : 0.35 * Math.min(before.length, 5))
        - (trapped && !after.stage && round < 10 ? 4 : 0);
    }
    function soil(o) {
      const c = cells[o.i], to = o.soil ?? -c.soil;
      const growHere = task?.name === '石化催化石' || task?.name === '土壤清洁套装';
      if (c.root) {
        const p = plant(c.root.plant);
        const next = cells.slice();
        next[o.i] = {...c, soil: to};
        const change = progress(p.id, field.stats({...board, cells: next}, p.id)) - progress(p.id, stats(p.id));
        return p.owner === turn ? change : -change;
      }
      let value = 0;
      for (const p of plants) {
        if (p.harvested) continue;
        const canReach = entry(p) === o.i || field.near(board, o.i).some(j => {
          const root = cells[j].root;
          return root?.plant === p.id && (field.mask(root.shape, root.rot) & ports(j, o.i));
        });
        if (!canReach || (c.stone && p.name !== '人工荆棘')) continue;
        if (growHere && p.owner === turn) value += 5;
        value += (p.owner === turn ? 1 : -1) * (terrain(p.name, {...c, soil: to}) - terrain(p.name, c));
      }
      return value;
    }
    if (s.phase === 'lab') return best(all('flip'), soil, 0) || done || options[0];

    // 牌库改良优先选多次成长、稳定设备，尽量从弃牌中移除基础银币。
    const worth = name => ({
      一枚银币: 0, 每日委托: 1.5, 向日葵: 3, 召唤恶魔: me.score < 3 ? 6 : 1,
      好奇的牛仔小猫: 1, 速长灵: 4, 萃取阳光: 5, 能量饮料: 5, 试验田: 2,
      万能洒水机: 9, 护佑图腾: 6, 圣树灵枝: 6, 未写完的植物实验报告: 7,
      丰收灵鸟之歌: 7, 黑市追债人: 6, 发芽术: 5, 可控核聚变: 8,
      黑色太阳: cells.some(c => c.soil === -1 && c.root && plant(c.root.plant).owner !== turn) ? 5 : 2,
    }[name] ?? cards[name]?.cost ?? 1);
    function damage(o) {
      const p = plant(cells[o.i].root.plant);
      if (p.harvested) return 0;
      const before = stats(p.id);
      const next = {...board, cells: field.apply(board, o.i)};
      const loss = progress(p.id, before) - progress(p.id, field.stats(next, p.id));
      return (p.owner === turn ? -1 : 1) * (loss + 0.2 * before.length);
    }
    // 分杈术的交换免费。动用万能锄头时，优先保证交换能提升成熟阶段。
    function swap(o) {
      const next = {...board, cells: field.apply(board, o)};
      let value = 0;
      for (const id of new Set([cells[o.i].root.plant, cells[o.j].root.plant])) {
        value += field.stats(next, id).stage - stats(id).stage;
      }
      if (value || o.kind === 'trade') return value;
      const openings = b => field.sprout(b, o.i).length + field.sprout(b, o.j).length;
      return (openings(next) - openings(board)) / 10;
    }
    if (task) {
      const interrupts = ['plant', 'gear', 'hoe', 'dig', 'trade', 'skip', 'done'];
      const moves = options.filter(o => !interrupts.includes(o.kind));
      const pass = one('skip') || done;
      if (one('grow')) return best(all('grow'), growth);
      if (one('remove')) return best(all('remove'), o => -worth(o.name));
      if (one('soil')) return best(all('soil'), soil);
      if (one('destroy')) {
        const hit = best(all('destroy'), damage);
        if (pass && damage(hit) < 0 && ['剧毒吐息','黑色太阳'].includes(task.name)) return pass;
        return pass && damage(hit) < -2 && task.name !== '魔焰术' ? pass : hit;
      }
      if (one('swap')) return best(all('swap'), swap, 0) || pass || one('swap');
      if (one('rotate')) return best(all('rotate'), o => {
        const next = {...board, cells: field.apply(board, o)};
        return field.sprout(board, o.i).length - field.sprout(next, o.i).length;
      });
      if (one('sprout')) return best(all('sprout'), o => field.sprout(board, o.i).length);
      if (one('target')) return best(all('target'), o => {
        const t = stats(o.plant);
        return (t.stage ? 0 : 4) + t.length + (me.crops[plant(o.plant).name] ? 1 : 0);
      });
      if (one('copy') || one('steal')) return best(moves, o => worth(o.name));
      if (one('debt')) return best(all('debt'), o => players[o.id].devices.length);
      if (one('choice')) {
        if (task.kind === 'fast' && task.points === 0 && pass) return pass;
        const pay = task.kind === 'answer' && players[task.id].devices.length <= 1;
        return best(all('choice'), o => ({yes: 6, grow: 5, score: round >= 7 ? 4 : 2,
          coins: 3, pay: pay ? 2 : 0, give: 1}[o.value] ?? 0));
      }
      if (task.kind === 'grow' && task.plant == null && !task.ids && !moves.length) {
        const seed = best(all('plant'), site);
        if (seed) return seed;
      }
      return moves[0] || pass || options[0];
    }

    const plays = all('play'), uses = all('use');
    const seed = best(all('plant'), site);
    const money = plays.find(o => o.name === '一枚银币' || o.name === '每日委托');
    if (money) return money;
    if (seed && (own.every(p => stats(p.id).stage) ||
        (me.devices.includes('护佑图腾') && !me.inactive.includes('护佑图腾')) ||
        plays.some(o => o.name === '丰收灵鸟之歌'))) return seed;
    const active = uses.find(o => o.name !== '「除草霸王」9000型');
    if (active) return active;
    const play = best(plays, o => {
      if (o.name === '召唤恶魔' && me.score >= 6 && !harvest) return -1;
      if (o.name === '损坏的战斗机器人' && !me.coins) return -1;
      return ({格洛精灵提取物: 8, 能量饮料: 7, 黑市追债人: 6, 点石成金: 1}[o.name] ?? 3);
    }, 0);
    if (play) return play;
    const flower = all('marigold').find(o => {
      const t = stats(o.plant);
      return t.length ? t.roots.some(i => field.sprout(board, i).length) : !cells[entry(plant(o.plant))].root;
    });
    if (flower && (harvest || round >= 8)) return flower;
    const buy = best(all('buy'), o => {
      if (round === 10) return o.name === '运算核心' ? 1 : 0;
      const value = worth(o.name);
      if (cards[o.name].type === '设备') return value * Math.min(1, (10 - round) / 3);
      if (!me.discard.some(n => n !== '召唤恶魔' && worth(n) < value)) return 0;
      return value;
    }, 0);
    const save = one('gear') || one('hoe');
    if (save && round < 10 && s.market.some(name => name && worth(name) > (buy ? worth(buy.name) : 3) + 1 &&
        cards[name].cost > me.coins && cards[name].cost <= me.coins + me.gear + me.hoe)) return save;
    if (buy) return buy;
    if (flower) return flower;
    if (one('gear') && me.coins === 1 && own.some(p => p.name === '金盏花')) return one('gear');
    if (uses.length && (round === 10 || me.gear > 2)) return uses[0];
    const dig = harvest && best(all('dig'), damage, 5);
    const trade = harvest && own.length > 1 && best(all('trade').filter(o =>
      cells[o.i].root.plant !== cells[o.j].root.plant), swap, 0);
    return dig || trade || one('end') || options[0];
  }

  return {pick};
})();

if (typeof module !== 'undefined') module.exports = Bot;
