const Game = ((C, M, F) => {
  const seeds = ['人工荆棘','小麦','杂交魔芋','石蒜','萝卜','金盏花'];
  const roles = ['沼泽女巫','实验室实习生','废土旅者','格洛精灵国王'];
  const harvests = [4,7,10];
  const supply = ['每日委托','向日葵'];
  const repeat = (n, x) => Array(n).fill(x);
  const player = s => s.players[s.turn];
  const order = s => s.players.map((_,i) => (s.first+i)%s.players.length);
  const plant = (s,id) => s.plants.find(t => t.id === id);
  const mine = s => s.plants.filter(t => t.owner === s.turn && !t.harvested);
  const has = (p,name) => p.devices.includes(name) && !p.inactive.includes(name);
  const rootOwner = (s,i) => plant(s,s.cells[i].root.plant).owner;
  const log = (s,text) => s.log.push({round:s.round,text});
  function random(s,n) {
    s.rng = (Math.imul(1664525,s.rng)+1013904223)>>>0;
    return Math.floor(s.rng / 4294967296*n);
  }
  function shuffle(s,a) {
    for (let i=a.length-1;i>0;i--) {
      const j=random(s,i+1);
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  function roll(s) {
    s.die = random(s,6)+1;
    return s.die;
  }
  function draw(s,deck,discard) {
    if (!deck.length) deck.push(...shuffle(s,discard.splice(0)));
    return deck.pop();
  }
  function create({count=2,humans=1,first=0,roles:useRoles=true,seed=Date.now(),colors=M.colors}) {
    const s={rng:seed>>>0, first,turn:first, round:1, phase:'draft', queue:[],log:[],plants:[],serial:0,
      seedBin:[], waiting:[], stock:{每日委托:20,向日葵:30-count*3}, removed:[]};
    s.map=random(s,M[count].length);
    const rows=M[count][s.map];
    s.w=rows[0].length;
    s.h=rows.length;
    s.cells=Array.from(rows.join(''), v=>({soil:v==='P'?-1:v==='F'?1:0,stone:v==='S',root:null}));
    s.shop=shuffle(s,Object.keys(C).flatMap(n=>C[n].faction==='常驻'?[]:repeat(C[n].count,n)));
    s.market=s.shop.splice(-6);
    s.seedDeck=shuffle(s,seeds.flatMap(n=>repeat(5,n)));
    const cast=shuffle(s,roles.slice());
    const roots=Object.keys(M.roots).flatMap(k=>repeat(M.roots[k].count,k));
    s.players=Array.from({length:count},(_,id)=>({
      id, color:colors[id], bot:id>=humans, name:id>=humans?'电脑 '+id:humans===1?'你':'玩家 '+(id+1),
      role:useRoles?cast[id]:'',score:0,gear:0,hoe:0,coins:0,devices:[],inactive:[],samples:[],
      crops:Object.fromEntries(seeds.map(n=>[n,0])), roots:shuffle(s,roots.slice()),trash:[],
      deck:shuffle(s,[...repeat(9,'一枚银币'),...repeat(3,'向日葵')]),discard:[],hand:[],
      seeds:s.seedDeck.splice(-6), picked:0
    }));
    compensate(s);
    return s;
  }
  function compensate(s) {
    const ids=order(s);
    s.players[ids[ids.length===2?1:2]].gear++;
    if (ids.length===4) s.players[ids[3]].hoe++;
    log(s,s.players[s.first].name+' 获得先手');
  }
  function startRound(s) {
    s.position=0;
    for (const p of s.players) {
      if ([1,5,9].includes(s.round)) p.hoe++;
      if ([3,7].includes(s.round)) p.gear++;
      if (p.role==='废土旅者' && [1,5,8].includes(s.round)) p.gear++;
    }
    const lab=s.players.find(p=>p.role==='实验室实习生');
    if (s.round===6 && lab) {
      s.phase='lab'; s.turn=lab.id; s.flips=[];
    } else startTurn(s);
  }
  function startTurn(s) {
    s.phase='action'; s.turn=order(s)[s.position];
    s.turnData={grows:0,bonus:0,wheat:[],used:[],harvested:0};
    const p=player(s);
    for(let i=0;i<4;i++) p.hand.push(draw(s,p.deck,p.discard));
    log(s,p.name+' 开始行动');
  }
  function finishTurn(s) {
    if (++s.position<s.players.length) return startTurn(s);
    if (s.players.length===2) {
      const i=roll(s)-1;
      const name=s.market[i];
      if (name) {
        takeMarket(s,i,name);
        log(s,'后手掷出 '+s.die+'，第 '+s.die+' 格移走「'+name+'」');
      }
    }
    if (!harvests.includes(s.round)) {
      s.round++;
      return startRound(s);
    }
    // 所有玩家都已结束回合，才从共用版图撤走收获过的根。
    for (const c of s.cells) {
      if (!c.root) continue;
      const t=plant(s,c.root.plant);
      if (t.harvested) {
        s.players[t.owner].trash.push(c.root.shape);
        c.root=null;
      }
    }
    s.plants=s.plants.filter(t=>!t.harvested);
    s.waiting=order(s).filter(i=>s.players[i].picked);
    for(const id of s.waiting) {
      const p=s.players[id];
      for(let i=0;i<2*p.picked;i++) p.seeds.push(draw(s,s.seedDeck,s.seedBin));
    }
    refill(s);
  }
  function refill(s) {
    if (s.waiting.length) {
      s.phase='refill'; s.turn=s.waiting.shift();
    } else if (s.round===10) {
      s.phase='over';
    } else {
      s.phase='first';
      s.turn=order(s).reduce((a,b)=>s.players[a].score<s.players[b].score?a:b);
    }
  }
  function harvest(s,a) {
    const p=player(s), t=plant(s,a.plant);
    t.harvested=true;
    s.seedBin.push(t.name);
    p.picked++;
    if (!a.stage) {
      log(s,p.name+' 清除未成熟的'+t.name);
      return finishTurn(s);
    }
    const n=a.stage===1?1:t.name==='萝卜'?3:2;
    p.crops[t.name]+=n;
    if (a.stage===1) p.gear++;
    else p.hoe++;
    if (p.role==='沼泽女巫' && F.stats(s,t.id).poison) {
      p.score+=3;
      log(s,'沼泽女巫收获经过毒土的作物，+3 分');
    }
    log(s,p.name+' 收获'+t.name+' × '+n+'，获得'+(a.stage===1?'齿轮':'万能锄头'));
    s.turnData.harvested++;
  }
  function ranking(s) {
    const rows=s.players.map(p=>{
      const types=seeds.filter(n=>p.crops[n]);
      const count=types.reduce((v,n)=>v+p.crops[n],0);
      const quantity=count*2, diversity=[0,0,2,7,12,17,24][types.length];
      const specialty=types.filter(n=>s.players.every(q=>q===p || q.crops[n]<p.crops[n]))
        .reduce((v,n)=>v+(s.players.length-1)*p.crops[n],0);
      const base=p.score, hoes=p.hoe;
      const value=p.devices.reduce((v,n)=>v+C[n].cost,0);
      let extra=p.role==='废土旅者'?p.gear+hoes:0;
      if (p.devices.includes('运算核心')) extra+=[...p.deck,...p.hand,...p.discard,...p.devices].filter(n=>C[n].faction==='机械').length;
      return {id:p.id,base,quantity,diversity,specialty,hoes,extra,count,value,total:base+quantity+diversity+specialty+hoes+extra};
    });
    const compare=(a,b)=>b.total-a.total || b.count-a.count || b.value-a.value;
    rows.sort(compare);
    rows.forEach((v,i)=>v.rank=i && !compare(v,rows[i-1])?rows[i-1].rank:i+1);
    return rows;
  }
  function combinations(n,k,i=0) {
    if (!k) return [[]];
    const result=[];
    for (;i<=n-k;i++) for(const tail of combinations(n,k-1,i+1)) result.push([i,...tail]);
    return result;
  }
  function keepCounts(s) {
    const p=player(s);
    return s.phase==='draft'?(p.role==='格洛精灵国王'?[3,4]:[3]):[p.seeds.length-p.picked];
  }
  function keep(s,indices) {
    const p=player(s);
    const dropped=p.seeds.filter((_,i)=>!indices.includes(i));
    p.seeds=indices.map(i=>p.seeds[i]);
    s.seedBin.push(...dropped);
    p.picked=0;
    if (s.phase==='refill') return refill(s);
    s.turn=(s.turn+1)%s.players.length;
    if (s.turn===s.first) startRound(s);
  }
  function market(s) {
    const cards=s.market.map((name,i)=>({name,i})).filter(a=>a.name);
    for(const name of supply) if (s.stock[name]) cards.push({name,i:-1});
    return cards;
  }
  function takeMarket(s,i,name) {
    if (i===-1) s.stock[name]--;
    else s.market[i]=s.shop.pop()||null;
  }
  function price(s,name) {
    const p=player(s), {grows,used}=s.turnData;
    const discount=C[name].faction==='自然' && has(p,'林语图腾') && grows>=3 && !used.includes('林语图腾');
    return Math.max(0,C[name].cost-(discount?2:0));
  }
  function removable(p) {
    return (p.discard.length?p.discard:p.hand).flatMap((name,i)=>name==='召唤恶魔'?[]:[{kind:'remove',name,i}]);
  }
  function buy(s,{name,cost,i}) {
    const p=player(s);
    p.coins-=cost;
    if (cost<C[name].cost) s.turnData.used.push('林语图腾');
    takeMarket(s,i,name);
    if (C[name].type==='设备') {
      p.devices.push(name);
      p.inactive.push(name);
    } else {
      p.deck.push(name);
      s.queue.push({kind:'remove',name});
    }
    if (has(p,'运算核心') && C[name].faction==='机械') p.gear++;
    for(const other of s.players) if(other!==p && has(other,'机器商人') && C[name].cost>=4) other.gear++;
    log(s,p.name+' 花 '+cost+' 银币买下「'+name+'」');
  }
  const step=(kind,name,data={})=>({kind,name,...data});
  const grow=(name,n=1,data={})=>Array.from({length:n},()=>step('grow',name,data));
  function resolve(s,name) {
    const p=player(s), own=mine(s), q=s.queue;
    const ask=(kind,data)=>q.unshift(step(kind,name,data));
    const growth=(n=1,data)=>q.unshift(...grow(name,n,data));
    switch(name) {
      case '一枚银币': p.coins++; break;
      case '每日委托': p.coins+=2; break;
      case '向日葵': case '无菌栽培': case '刺鼻的药水瓶': case '万能洒水机': growth(); break;
      case '土壤清洁套装': case '石化催化石': case '萃取阳光': case '生态球': ask('soil'); break;
      case '格洛精灵提取物': s.turnData.bonus+=2; ask('soil'); break;
      case '点石成金': if (own.some(t=>F.stats(s,t.id).stones)) p.coins+=3; break;
      case '速长灵': growth(2,{fast:true}); break;
      case '剧毒吐息': case '碎根术': case '魔焰术': case '好奇的牛仔小猫': ask('destroy'); break;
      case '黑色太阳': ask('destroy',{left:3}); break;
      case '黑暗之手': ask('rotate'); break;
      case '黑市追债人': ask('debt'); break;
      case '召唤恶魔': p.score=Math.max(0,p.score-6); ask('choice'); break;
      case 'T800型园丁机器人': growth(s.players.every(a=>a.score>=p.score)?3:2); break;
      case '仿生鹦鹉': ask('copy'); break;
      case '可控核聚变': growth(p.devices.length>=2?4:3); break;
      case '损坏的战斗机器人': ask('pay'); break;
      case '能言善辩的机器女仆': ask('choice'); break;
      case '能量饮料': q.unshift(...grow(name),step('coin',name)); break;
      case '丰收灵鸟之歌':
        if(own.length) ask('song',{ids:own.map(t=>t.id)});
        break;
      case '分杈术': q.unshift(...grow(name),step('swap',name)); break;
      case '发芽术': ask('sprout'); break;
      case '试验田': case '古老的丰饶魔杖': case '落英术': ask('target'); break;
      case '赞美太阳之舞': {
        const n=Math.max(1,Math.floor(roll(s)/2));
        log(s,'掷出 '+s.die+'，成长 '+n+' 次'); growth(n); break;
      }
      case '「除草霸王」9000型': p.gear-=2; p.hoe++; break;
      case '标本收藏架': ask('samples'); break;
      default: throw Error('未识别的效果 '+name);
    }
  }
  function play(s,name,copy=null) {
    const p=player(s);
    const after=[];
    if (name.includes('术') && has(p,'古老的秘术书')) after.push(step('repeat',name));
    if (C[name].faction==='巫术') after.push(step('wand',name));
    after.push(step('discard',name,{copy}));
    s.queue.unshift(...after);
    log(s,p.name+(copy?' 模仿':' 打出')+'「'+name+'」');
    resolve(s,name);
  }
  // 只翻开当前这次成长的根。其余成长和护佑图腾在前一项完成后才结算。
  function advance(s) {
    const p=player(s);
    while(s.queue.length) {
      const q=s.queue[0];
      if (q.kind==='grow') {
        if (!q.shape) q.shape=draw(s,p.roots,p.trash);
        if (q.shape || (p.hoe && !has(p,'标本收藏架') && F.destroy(s).some(i=>rootOwner(s,i)===p.id))) break;
        log(s,'根系已耗尽，无法成长');
      } else if (q.kind==='discard') {
        if (q.copy) takeMarket(s,q.copy.i,q.name);
        else p.discard.push(q.name);
      } else if (q.kind==='coin') p.coins++;
      else if (q.kind==='wand' && (!has(p,'古老的共鸣魔杖') || s.turnData.used.includes('古老的共鸣魔杖'))) { /* 巫术结算后才检查设备，包括刚取得的魔杖。 */ }
      else break;
      s.queue.shift();
    }
  }
  function targetOK(s,t,name) {
    const stats=F.stats(s,t.id);
    if (name==='古老的丰饶魔杖') return !stats.poison;
    if (name==='试验田') return stats.poison && stats.fertile && stats.roots.length>stats.fertile+stats.poison;
    return true;
  }
  function tasks(s,q) {
    const p=player(s), name=q.name;
    const choice=(...values)=>values.map(value=>({kind:'choice',value}));
    const ids=s.cells.map((_,i)=>i);
    const {grows,bonus,wheat}=s.turnData;
    switch(q.kind) {
      case 'grow':
        if (!q.shape) return [];
        return F.growth(s,s.turn,q.shape).filter(a=>
          (q.plant==null || a.plant===q.plant) && (!q.ids || q.ids.includes(a.plant)) &&
          (!q.sites || q.sites.includes(a.i))
        ).map(a=>({kind:'grow',...a,points:q.noScore?0:F.score(s,a,wheat.includes(a.plant),bonus)+(has(p,'圣树灵枝') && grows>=2?2:0)}));
      case 'remove': return removable(p);
      case 'song': return q.ids.map(plant=>({kind:'target',plant,name}));
      case 'target': return mine(s).filter(t=>targetOK(s,t,name)).map(t=>({kind:'target',plant:t.id,name}));
      case 'soil': case 'wand':
        return ids.flatMap(i=>{
          const c=s.cells[i];
          if (name==='土壤清洁套装' && c.soil!==-1) return [];
          if (name==='石化催化石' && !F.near(s,i).some(k=>s.cells[k].stone)) return [];
          const levels=q.kind==='wand'?[-1,1]:name==='魔焰术'?[-1]:
            ['土壤清洁套装','萃取阳光'].includes(name)?[1]:[Math.min(1,c.soil+1)];
          return levels.map(soil=>({kind:'soil',i,soil}));
        });
      case 'destroy': return F.destroy(s).filter(i=>{
        if (name==='黑色太阳') return s.cells[i].soil===-1;
        if (name==='碎根术') return rootOwner(s,i)!==s.turn;
        if (name==='好奇的牛仔小猫') return rootOwner(s,i)===s.turn;
        return true;
      }).map(i=>({kind:'destroy',i}));
      case 'rotate': return F.rotate(s).filter(a=>rootOwner(s,a.i)!==s.turn).map(a=>({kind:'rotate',...a}));
      case 'swap': return F.swap(s,s.turn).map(a=>({kind:'swap',...a}));
      case 'sprout': return ids.filter(i=>s.cells[i].root && rootOwner(s,i)===s.turn && F.sprout(s,i).length).map(i=>({kind:'sprout',i}));
      case 'choice': return name==='召唤恶魔'?choice('grow','coins'):choice('score','coins');
      case 'repeat': case 'totem': case 'optional': case 'fast': return choice('yes');
      case 'pay': return p.coins?choice('pay'):[];
      case 'copy': return market(s).filter(a=>C[a.name].type==='行动').map(a=>({kind:'copy',...a}));
      case 'debt': return s.players.filter(o=>o!==p).map(o=>({kind:'debt',id:o.id}));
      case 'answer': {
        const o=s.players[q.id];
        return [...(o.score>=2*o.devices.length?choice('pay'):[]),...(o.devices.length?choice('give'):[])];
      }
      case 'steal': return s.players[q.id].devices.map(name=>({kind:'steal',name}));
      case 'samples': return combinations(p.samples.length,3).filter(group=>new Set(group.map(i=>p.samples[i].shape[0])).size===3)
        .map(indices=>({kind:'samples',indices}));
      default: throw Error('未知选择 '+q.kind);
    }
  }
  function options(s) {
    const p=player(s);
    if (s.phase==='over') return [];
    if (['draft','refill'].includes(s.phase)) return keepCounts(s).flatMap(k=>combinations(p.seeds.length,k).map(indices=>({kind:'keep',indices})));
    if (s.phase==='lab') return [...s.cells.flatMap((c,i)=>c.soil && !s.flips.includes(i)?[{kind:'flip',i}]:[]),{kind:'done'}];
    if (s.phase==='first') return s.players.map(o=>({kind:'first',id:o.id}));
    if (s.phase==='harvest') {
      const all=mine(s).map(t=>({kind:'harvest',plant:t.id,stage:F.stats(s,t.id).stage}));
      const mature=all.filter(a=>a.stage);
      return [...(mature.length || s.turnData.harvested?mature:all),{kind:'done'}];
    }
    const q=s.queue[0], a=q?tasks(s,q):[];
    if(q?.kind==='answer') return a;
    if(q) {
      if(!a.length || !['debt','copy','choice','steal','remove','song'].includes(q.kind)) a.push({kind:'skip'});
    } else {
      p.hand.forEach((name,i)=>a.push({kind:'play',i,name}));
      for(const item of market(s)) {
        const cost=price(s,item.name);
        if(cost<=p.coins && (C[item.name].type==='设备'||removable(p).length)) {
          a.push({kind:'buy',...item,cost});
          if (cost<C[item.name].cost && C[item.name].cost<=p.coins) a.push({kind:'buy',...item,cost:C[item.name].cost});
        }
      }
      if (p.coins>=2) for(const t of mine(s)) if(t.name==='金盏花') a.push({kind:'marigold',plant:t.id});
      for(const name of p.devices) {
        if (!has(p,name) || s.turnData.used.includes(name)) continue;
        if (['生态球','万能洒水机'].includes(name) ||
          (name==='试验田' && mine(s).some(t=>targetOK(s,t,name))) ||
          (name==='「除草霸王」9000型' && p.gear>=2) ||
          (name==='标本收藏架' && new Set(p.samples.map(x=>x.shape[0])).size>=3)) a.push({kind:'use',name});
      }
      a.push({kind:'end'});
    }
    const sites=F.sites(s);
    p.seeds.forEach((name,i)=>sites.forEach(v=>a.push({kind:'plant',name,i,...v})));
    if(p.gear) a.push({kind:'gear'});
    if(p.hoe) {
      a.push({kind:'hoe'});
      for(const i of F.destroy(s)) a.push({kind:'dig',i});
      for(const x of F.swap(s,p.id)) a.push({kind:'trade',...x});
    }
    return a;
  }
  function destroy(s,i) {
    const p=player(s),owner=rootOwner(s,i),{shape}=s.cells[i].root;
    if(has(p,'标本收藏架')) p.samples.push({shape,owner});
    else s.players[owner].trash.push(shape);
    s.cells=F.apply(s,i);
    log(s,p.name+' 摧毁了'+s.players[owner].name+'的一段根');
  }
  function interrupt(s,a) {
    const p=player(s);
    if(a.kind==='plant') {
      const t={id:++s.serial,owner:p.id,name:p.seeds.splice(a.i,1)[0],x:a.x,y:a.y,harvested:false};
      s.plants.push(t);
      if(has(p,'护佑图腾')) s.queue.push(step('totem','护佑图腾',{plant:t.id}));
      log(s,p.name+' 种下'+t.name);
    } else if(a.kind==='gear') {
      p.gear--; p.coins++;
    } else {
      p.hoe--;
      if(has(p,'圣树灵枝')) p.score++;
      s.turnData.used=s.turnData.used.filter(n=>n!=='生态球');
      if(a.kind==='hoe') p.coins++;
      if(a.kind==='dig') destroy(s,a.i);
      if(a.kind==='trade') s.cells=F.apply(s,a);
    }
  }
  function growAt(s,q,a) {
    const p=player(s), t=plant(s,a.plant), d=s.turnData;
    const fertile=s.cells[a.i].soil===1;
    s.cells=F.apply(s,a);
    d.grows++;
    // 发芽术每个分叉仅一次。中途用锄头移除新根也不能重复占用该落点。
    if(q.name==='发芽术') for(const next of s.queue) {
      if(next.kind!=='grow' || next.name!==q.name) break;
      next.sites=next.sites.filter(i=>i!==a.i);
    }
    if(fertile) {
      if(t.name==='小麦') d.wheat.push(t.id);
      for(const o of s.players) if(has(o,'未写完的植物实验报告')) o.score++;
    }
    if(q.fast && !q.noScore) s.queue.unshift(step('fast',q.name,{points:a.points}));
    else p.score+=a.points;
    log(s,p.name+' 的'+t.name+'成长'+(q.fast && !q.noScore?'':'，+'+a.points+' 分'));
    if(q.name==='刺鼻的药水瓶') {
      for(const i of F.near(s,a.i)) if(!s.cells[i].root) s.cells[i].soil=Math.max(-1,s.cells[i].soil-1);
    }
    if(q.name==='无菌栽培' && fertile) s.queue.unshift(...grow('追加成长',2));
  }
  function handle(s,a,q) {
    const p=player(s), name=q.name, line=s.queue;
    const ask=(kind,data)=>line.unshift(step(kind,name,data));
    const growth=(n=1,data)=>line.unshift(...grow(name,n,data));
    if(a.kind==='skip') {
      if(q.kind==='grow' && q.shape) p.trash.push(q.shape);
      return;
    }
    switch(q.kind) {
      case 'remove': {
        const source=p.discard.length?p.discard:p.hand;
        s.removed.push(...source.splice(a.i,1)); break;
      }
      case 'grow': growAt(s,q,a); break;
      case 'fast':
        p.score+=q.points;
        if(line[0]?.kind==='grow' && line[0].fast) line[0].noScore=true;
        log(s,'速长灵结算 +'+q.points+' 分'); break;
      case 'repeat': resolve(s,name); break;
      case 'totem': growth(1,{plant:q.plant}); break;
      case 'optional': growth(1,q.limit); break;
      case 'pay': p.coins--; growth(2); break;
      case 'choice':
        if(name==='召唤恶魔') {
          if(a.value==='coins') p.coins+=6;
          else growth(3);
        } else {
          const money=(roll(s)>=3)===(a.value==='coins');
          if(money) p.coins+=3;
          else p.score+=4;
          log(s,'机器女仆掷出 '+s.die+'，获得'+(money?' 3 银币':' 4 分'));
        }
        break;
      case 'soil': case 'wand':
        s.cells[a.i].soil=a.soil;
        if(q.kind==='wand') s.turnData.used.push('古老的共鸣魔杖');
        else if(name==='魔焰术') growth(2);
        else if(name==='萃取阳光') growth();
        else if(['土壤清洁套装','石化催化石'].includes(name)) ask('optional',{limit:{sites:[a.i]}});
        break;
      case 'song': {
        const ids=q.ids.filter(id=>id!==a.plant);
        if(ids.length) ask('song',{ids});
        growth(1,{plant:a.plant}); break;
      }
      case 'target': {
        const twice=name==='古老的丰饶魔杖' || (name==='落英术' && p.crops[plant(s,a.plant).name]);
        growth(twice?2:1,{plant:a.plant}); break;
      }
      case 'sprout': {
        const sites=F.sprout(s,a.i);
        growth(sites.length,{plant:s.cells[a.i].root.plant,sites}); break;
      }
      case 'destroy': {
        const o=s.players[rootOwner(s,a.i)];
        destroy(s,a.i);
        if(name==='好奇的牛仔小猫') p.coins+=3;
        if(name==='碎根术') growth();
        if(name==='魔焰术') ask('soil');
        if(name==='黑色太阳') {
          if(q.left>1) ask('destroy',{left:q.left-1});
          ask('optional',{limit:{}});
        }
        if(name==='剧毒吐息' && s.cells[a.i].soil===-1) {
          const paid=Math.min(3,o.score);
          o.score-=paid; p.score+=paid;
        }
        break;
      }
      case 'swap': s.cells=F.apply(s,a); break;
      case 'rotate':
        s.cells=F.apply(s,a);
        s.cells[a.i].soil=Math.max(-1,s.cells[a.i].soil-1);
        growth(); break;
      case 'debt': ask('answer',{id:a.id}); break;
      case 'answer': {
        const o=s.players[q.id], price=o.devices.length*2;
        if(a.value==='pay') {
          o.score-=price; p.score+=price;
          log(s,o.name+' 向'+p.name+'支付 '+price+' 分');
        } else ask('steal',{id:q.id});
        break;
      }
      case 'steal': {
        const o=s.players[q.id];
        p.devices.push(...o.devices.splice(o.devices.indexOf(a.name),1));
        if(a.name==='标本收藏架') p.samples=o.samples.splice(0);
        log(s,p.name+' 取得「'+a.name+'」并立即生效');
        break;
      }
      case 'copy': play(s,a.name,a); break;
      case 'samples':
        for(const i of a.indices.slice().reverse()) {
          const {owner,shape}=p.samples.splice(i,1)[0];
          s.players[owner].trash.push(shape);
        }
        p.score+=3; p.hoe++; break;
      default: throw Error('未处理的任务 '+q.kind);
    }
  }
  function act(s,a) {
    const p=player(s);
    if(!a || !options(s).some(x=>JSON.stringify(x)===JSON.stringify(a))) throw Error('非法操作 '+JSON.stringify(a));
    switch(a.kind) {
      case 'keep': return keep(s,a.indices);
      case 'first':
        s.first=a.id; s.round++;
        compensate(s); return startRound(s);
      case 'flip':
        s.cells[a.i].soil*=-1; s.flips.push(a.i);
        if(s.flips.length===4) startTurn(s);
        return;
      case 'done': return s.phase==='lab'?startTurn(s):finishTurn(s);
      case 'harvest': return harvest(s,a);
      case 'end':
        p.coins=0; p.discard.push(...p.hand.splice(0)); p.inactive=[];
        if(harvests.includes(s.round)) s.phase='harvest';
        else finishTurn(s);
        return;
      case 'plant': case 'gear': case 'hoe': case 'dig': case 'trade': interrupt(s,a); break;
      case 'play': p.hand.splice(a.i,1); play(s,a.name); break;
      case 'buy': buy(s,a); break;
      case 'marigold': p.coins-=2; s.queue.push(...grow('金盏花',1,{plant:a.plant})); break;
      case 'use':
        if(!['标本收藏架','「除草霸王」9000型'].includes(a.name)) s.turnData.used.push(a.name);
        log(s,p.name+' 使用「'+a.name+'」');
        resolve(s,a.name); break;
      default: handle(s,a,s.queue.shift());
    }
    advance(s);
  }
  const actor=s=>s.queue[0]?.kind==='answer'?s.queue[0].id:s.turn;
  return {create,options,act,actor,ranking,seeds,roles,harvests,keepCounts,price,market,order};
})(...(typeof module==='undefined'?[CARDS,MAPS,Field]:[require('./cards.js'),require('./maps.js'),require('./field.js')]));
if(typeof module!=='undefined') module.exports=Game;
