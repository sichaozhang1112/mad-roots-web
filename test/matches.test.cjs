const {test}=require('node:test');
const assert=require('node:assert/strict');
const Game=require('../docs/game.js');
const Bot=require('../docs/bot.js');
const cards=require('../docs/cards.js');

// 只准读取公开状态和自己当前的手牌。抽牌结果、剩余根系顺序不应参与策略。
function publicTurn(s) {
  const players=s.players.map(p=>{
    const {hand,seeds,deck,roots,trash,discard,...visible}=p;
    if(p.id===Game.actor(s)) Object.assign(visible,{hand,seeds,discard});
    return new Proxy(visible,{get(obj,key) {
      if(key in p && !(key in obj)) throw Error('电脑试图读取隐藏信息 '+key);
      return obj[key];
    }});
  });
  const {shop,seedDeck,rng,...board}=s;
  return {...board,players};
}

for(const count of [2,3,4]) test(count+' 人完整对局不会因插入、换先手或补种中断，牌和根系守恒',()=>{
  const played=new Set();
  for(let seed=1;seed<=50;seed++) {
    const s=Game.create({count,humans:0,seed,first:seed%count,roles:seed%5!==0});
    let turns=0,steps=0;
    while(s.phase!=='over') {
      assert.ok(++steps<2000,'第 '+seed+' 局无法结束');
      const options=Game.options(s);
      const a=Bot.pick(publicTurn(s),options);
      assert.ok(options.includes(a));
      if(a.kind==='play') played.add(a.name);
      if(a.kind==='end') turns++;
      Game.act(s,a);
      if(a.kind!=='end') continue;
      for(const p of s.players) {
        assert.equal(p.deck.length+p.hand.length+p.discard.length,12);
        const planted=new Set(s.plants.filter(t=>t.owner===p.id).map(t=>t.id));
        const onBoard=s.cells.filter(c=>c.root && planted.has(c.root.plant)).length;
        const stored=s.players.reduce((n,other)=>n+other.samples.filter(r=>r.owner===p.id).length,0);
        assert.equal(onBoard+stored+p.roots.length+p.trash.length,21);
        assert.ok(p.score>=0 && p.coins>=0 && p.gear>=0 && p.hoe>=0);
      }
    }
    assert.equal(turns,count*10);
    assert.equal(s.round,10);
    assert.equal(Game.ranking(s)[0].rank,1);
    assert.equal(s.seedDeck.length+s.seedBin.length+s.players.reduce((n,p)=>n+p.seeds.length,0)+s.plants.length,30);
  }
  assert.ok([...played].every(n=>cards[n].type==='行动'));
  assert.ok(played.size>=24,'应覆盖常驻牌及多个派系的特殊牌');
});
