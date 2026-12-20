const Field = (() => {
  const tiles = (typeof module === 'undefined' ? MAPS : require('./maps.js')).roots;
  const directions = [0, 1, 2, 3]; // 上、右、下、左

  function mask(shape, rot = 0) {
    const m = tiles[shape].mask;
    return ((m << rot) | (m >> (4 - rot))) & 15;
  }

  const ports = root => root ? mask(root.shape, root.rot) : 0;
  const rotations = shape => directions.filter((d, i) =>
    directions.findIndex(r => mask(shape, r) === mask(shape, d)) === i);

  function adjacent({w, h}, i) {
    return [
      i >= w ? i - w : -1,
      i % w < w - 1 ? i + 1 : -1,
      i < (h - 1) * w ? i + w : -1,
      i % w ? i - 1 : -1
    ];
  }

  function near(s, i) {
    return adjacent(s, i).filter(j => j >= 0);
  }

  // 种子对应的第一格土壤和朝向种子的连接口。
  function entrance({w, h}, {x, y}) {
    if (y < 0) return [x, 1];
    if (y === h) return [(h - 1) * w + x, 4];
    return x < 0 ? [y * w, 8] : [y * w + w - 1, 2];
  }

  function sites(s) {
    const spots = [];
    function add(x, y) {
      const [i, bit] = entrance(s, {x, y});
      if (ports(s.cells[i].root) & bit) return; // 不得让一条根系连到第二颗种子
      if (!s.plants.some(p => p.x === x && p.y === y)) spots.push({x, y});
    }
    for (let x = 0; x < s.w; x++) {
      if (s.w !== 7 || s.h !== 5) add(x, -1);
      add(x, s.h);
    }
    for (let y = 0; y < s.h; y++) {
      add(-1, y);
      add(s.w, y);
    }
    return spots;
  }

  // 每一面指向该格的种子或根。仅接壤、没有相向连接口的两段根不连通。
  function incoming(s, i) {
    const ids = adjacent(s, i).map((j, d) => {
      const root = s.cells[j]?.root;
      return ports(root) & (1 << (d ^ 2)) ? root.plant : null;
    });
    for (const p of s.plants) {
      const [j, bit] = entrance(s, p);
      if (i === j) ids[Math.log2(bit)] = p.id;
    }
    return ids;
  }

  function pushes(s, i, p) {
    if (!s.cells[i].stone) return [null];
    if (p.name !== '人工荆棘') return [];
    return near(s, i).filter(j => !s.cells[j].stone && !s.cells[j].root);
  }

  function growth(s, owner, shape) {
    const moves = [];
    const turns = rotations(shape);
    s.cells.forEach((cell, i) => {
      if (cell.root) return;
      const faces = incoming(s, i);
      for (const rot of turns) {
        const bits = mask(shape, rot);
        const linked = new Set(faces.filter((id, d) => id !== null && (bits & (1 << d))));
        if (linked.size !== 1) continue;
        const [plant] = linked;
        const p = s.plants.find(p => p.id === plant);
        if (p.owner !== owner || p.harvested) continue;
        for (const push of pushes(s, i, p)) moves.push({i, plant, shape, rot, push});
      }
    });
    return moves;
  }

  function sprout(s, i) {
    const root = s.cells[i].root;
    if (!root) return [];
    const p = s.plants.find(p => p.id === root.plant);
    return adjacent(s, i).filter((j, d) => {
      if (j < 0 || !(ports(root) & (1 << d)) || s.cells[j].root) return false;
      // 根至少有两个接口，不能被迫接到另一株植物。
      return pushes(s, j, p).length && incoming(s, j).filter(id => id === null || id === p.id).length >= 2;
    });
  }

  // 摧毁、旋转、交换只检查最终布局。每个连通块必须通往且仅通往一枚同色种子。
  function reconnect(s, cells) {
    const seen = new Map();
    for (const p of s.plants) {
      const [start, bit] = entrance(s, p);
      if (!(ports(cells[start].root) & bit)) continue;
      const stack = [start];
      while (stack.length) {
        const i = stack.pop();
        if (seen.has(i)) {
          if (seen.get(i) !== p.id) return null;
          continue;
        }
        seen.set(i, p.id);
        const root = cells[i].root;
        if (root.plant !== p.id) {
          if (s.plants.find(other => other.id === root.plant).owner !== p.owner) return null;
          cells[i] = {...cells[i], root: {...root, plant: p.id}};
        }
        const bits = ports(root);
        adjacent(s, i).forEach((j, d) => {
          if (j >= 0 && bits & (1 << d) && ports(cells[j].root) & (1 << (d ^ 2))) stack.push(j);
        });
      }
    }
    return cells.some((cell, i) => cell.root && !seen.has(i)) ? null : cells;
  }

  // 输入为下方各函数返回的一项。荆棘推石和落根是一次不可拆分的操作。
  function apply(s, move) {
    const cells = s.cells.slice();
    if (typeof move === 'number') {
      cells[move] = {...cells[move], root: null};
    } else {
      const {i, j, rot, shape, plant, push} = move;
      if (shape) {
        cells[i] = {...cells[i], stone: false, root: {shape, rot, plant}};
        if (push != null) cells[push] = {...cells[push], stone: true};
        return cells;
      }
      if (j == null) {
        cells[i] = {...cells[i], root: {...cells[i].root, rot}};
      } else {
        cells[i] = {...cells[i], root: {...s.cells[j].root, rot: move.rotI}};
        cells[j] = {...cells[j], root: {...s.cells[i].root, rot: move.rotJ}};
      }
    }
    return reconnect(s, cells);
  }

  function destroy(s) {
    return s.cells.flatMap((cell, i) => cell.root && apply(s, i) ? [i] : []);
  }

  function rotate(s) {
    const moves = [];
    s.cells.forEach(({root}, i) => {
      if (!root) return;
      // 对称牌也可实际旋转，如直线转 180° 后仍然连通。
      const seen = new Set();
      for (const rot of directions) {
        const bits = mask(root.shape, rot);
        if (rot === root.rot || seen.has(bits)) continue;
        seen.add(bits);
        const move = {i, rot};
        if (apply(s, move)) moves.push(move);
      }
    });
    return moves;
  }

  function swap(s, owner) {
    const moves = [];
    const owners = s.cells.map(c => c.root && s.plants.find(p => p.id === c.root.plant).owner);
    for (let i = 0; i < s.cells.length; i++) {
      if (owners[i] == null || (owner != null && owners[i] !== owner)) continue;
      for (let j = i + 1; j < s.cells.length; j++) {
        if (owners[j] !== owners[i]) continue;
        for (const rotI of rotations(s.cells[j].root.shape)) {
          for (const rotJ of rotations(s.cells[i].root.shape)) {
            const move = {i, j, rotI, rotJ};
            if (apply(s, move)) moves.push(move);
          }
        }
      }
    }
    return moves;
  }

  function stats(s, plantId) {
    const p = s.plants.find(p => p.id === plantId);
    const roots = [];
    const rocks = new Set(), others = new Set();
    let poison = 0, fertile = 0, length = 0;
    s.cells.forEach(({root, soil}, i) => {
      if (root?.plant !== plantId) return;
      roots.push(i);
      if (p.name !== '萝卜' || i % s.w === p.x || Math.floor(i / s.w) === p.y) length++;
      if (soil === -1) poison++;
      if (soil === 1) fertile++;
      for (const j of near(s, i)) {
        const c = s.cells[j];
        if (c.stone) rocks.add(j);
        if (c.root && c.root.plant !== plantId) others.add(c.root.plant);
      }
    });
    const stones = rocks.size, neighbors = others.size;
    const stages = (one, two) => two ? 2 : one ? 1 : 0;
    const stage = {
      '小麦': stages(length >= 4 && fertile >= 1, length >= 6 && fertile >= 3),
      '萝卜': stages(length >= 3, length >= 5),
      '金盏花': stages(length >= 5, length >= 8),
      '石蒜': stages(length >= 4 && poison >= 1, length >= 5 && poison >= 2 && fertile >= 1),
      '人工荆棘': stages(length >= 4 && stones >= 1, length >= 7 && stones >= 3),
      '杂交魔芋': stages(length >= 4 && neighbors >= 1, length >= 6 && neighbors >= 3)
    }[p.name];
    return {roots, length, poison, fertile, stones, neighbors, stage};
  }

  function score(s, {i, plant}, wheatUsed = false, fertileBonus = 0) {
    const p = s.plants.find(p => p.id === plant);
    const {soil} = s.cells[i];
    let points = p.name === '石蒜' ? 1 : 1 + soil;
    if (soil === 1) {
      points += fertileBonus;
      if (p.name === '小麦' && !wheatUsed) points++;
    }
    if (p.name === '杂交魔芋') {
      // 成长加分包含种子；成熟条件只计根与根相邻。
      const others = new Set();
      for (const j of near(s, i)) if (s.cells[j].root) others.add(s.cells[j].root.plant);
      for (const seed of s.plants) if (entrance(s, seed)[0] === i) others.add(seed.id);
      others.delete(plant);
      if (others.size >= 2) points += 2;
    }
    return points;
  }

  return {mask, near, sites, growth, sprout, destroy, rotate, swap, apply, stats, score};
})();

if (typeof module !== 'undefined') module.exports = Field;
