(() => {
  const el=id=>document.getElementById(id);
  const app=el('app'), dialog=el('dialog'), tip=el('tip');
  const saveKey='mad-roots.v1';
  let s, moves=[], select=[], focus=null, hidden=false, timer, muted=false, audio, notice, home=true, saved, persisted=true;
  const setup={count:2,solo:true,first:0,roles:true,colors:[...MAPS.colors]};
  const names={Red:'红',Green:'绿',Yellow:'黄',Purple:'紫'};
  const colors={Red:'#fe7469',Green:'#73d79c',Yellow:'#ffcf4f',Purple:'#be98ff'};
  const school={自然:'#427645',机械:'#a35a24',化学:'#365f9d',巫术:'#784787',常驻:'#58546a'};
  const power=['收获经过有毒土壤的植物时，获得 3 分。','第 6 轮开始前，可翻转最多 4 块有毒或肥沃土壤。','第 1、5、8 轮各得 1 个齿轮。终局每个齿轮和锄头额外加 1 分。','开局可以多保留 1 张种子牌。'];
  const cropInfo=[
    ['生长遇石，可先向邻格推开石头。','长 4 · 邻接 1 块石头','长 7 · 邻接 3 块石头'],
    ['每回合首次在肥沃土壤成长，额外得 1 分。','长 4 · 经过 1 块肥土','长 6 · 经过 3 块肥土'],
    ['成长点与另外两株植物的根或种子相邻，额外得 2 分。','长 4 · 邻接 1 株的根','长 6 · 邻接 3 株的根'],
    ['在任何土壤上成长，基础得分都是 1 分。','长 4 · 经过 1 块毒土','长 5 · 1 块肥土、2 块毒土'],
    ['只计算与种子在同一直线上的根。','长 3','长 5 · 奖励 3 枚萝卜'],
    ['支付 2 银币可让这株植物成长 1 次，次数不限。','长 5','长 8']
  ];
  const icons={
    sound:'M4 9h4l5-4v14l-5-4H4z M16 9q3 3 0 6 M19 6q6 6 0 12',
    muted:'M4 9h4l5-4v14l-5-4H4z M17 10l5 5m0-5-5 5',
    full:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
    book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
    close:'M5 5l14 14M5 19L19 5',arrow:'M3 12h17m-7-7 7 7-7 7',
    play:'M6 3l14 9-14 9z',minus:'M5 12h14',plus:'M5 12h14M12 5v14',
    menu:'M4 6h16M4 12h16M4 18h16',
    people:'M12 21v-2a5 5 0 0 0-10 0v2 M10.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M15 5q6 2 0 7 M16 15q5 0 5 6',
    bot:'M4 7h16v12H4zM12 7V3m-2 0h4M8 12v2m8-2v2M2 11v4m20-4v4',
    log:'M6 4h14v16H6zM3 8h4m-4 4h4m-4 4h4m3-8h6m-6 4h4',
    shop:'M4 11v9h16v-9M3 10l2-6h14l2 6q-2 4-6 0-3 4-6 0-4 4-6 0 M10 20v-5h4v5',
    leaf:'M4 21l10-12M7 17C2 9 9 5 20 3c0 10-4 18-13 14z',
    star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
    check:'M4 12l5 5L20 6',back:'M21 12H4m7-7-7 7 7 7',turn:'M20 11a8 8 0 1 0-1 6m1-13v7h-7'
  };
  const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>';
  const file=path=>path;
  const img=(path,cls='',alt='')=>'<img draggable="false" class="'+cls+'" src="'+file(path)+'" alt="'+alt+'">';
  const art=(k,c='',alt='')=>img('assets/'+k+'.webp',c,alt);
  const token=n=>art('token'+(Game.seeds.indexOf(n)+1),'token',n);
  const bag=n=>art('bag'+[1,5,3,2,4,6][Game.seeds.indexOf(n)],'token',n);
  const seedImage=n=>'assets/seed'+(Game.seeds.indexOf(n)+1)+'.webp';
  const roleImage=n=>'assets/role'+(Game.roles.indexOf(n)+1)+'.webp';
  const btn=(cmd,label,cls='',props='')=>'<button type="button" data-cmd="'+cmd+'" class="'+cls+'" '+props+'>'+label+'</button>';
  const circle=(cmd,k,label)=>btn(cmd,icon(k),'circle','title="'+label+'" aria-label="'+label+'"');
  const tools=()=>'<div class="tools">'+circle('sound',muted?'muted':'sound',muted?'打开音效':'关闭音效')+circle('full','full','切换全屏')+(home?'':circle('log','log','对局记录')+circle('help','book','游戏规则')+circle('menu','menu','游戏菜单'))+'</div>';
  const me=()=>s.players[s.turn], actor=()=>s.players[Game.actor(s)];
  const plant=id=>s.plants.find(t=>t.id===id);
  const by=k=>moves.filter(a=>a.kind===k);
  const one=k=>moves.find(a=>a.kind===k);
  const action=(a,label,cls='',props='')=>btn(a?'do:'+moves.indexOf(a):'none',label,cls,a?props:'disabled '+props);
  const cardTip=n=>'data-tip="'+CARDS[n].image+'"';
  const point=i=>String.fromCharCode(65+i%s.w)+(1+Math.floor(i/s.w));
  const coord=t=>t.y<0?'上'+(t.x+1):t.y===s.h?'下'+(t.x+1):t.x<0?'左'+(t.y+1):'右'+(t.y+1);
  const dot=p=>'<i class="dot" style="--c:'+colors[p.color]+'"></i>';
  const gold='<span class="coin">'+img(CARDS['一枚银币'].image,'','银币')+'</span>';
  function chime(up=false) {
    if(muted || !window.AudioContext) return;
    audio??=new AudioContext();
    if(audio.state==='suspended') audio.resume();
    const t=audio.currentTime;
    (up?[392,523,659]:[400]).forEach((hz,i)=>{
      const at=t+i*.07, g=audio.createGain(), o=audio.createOscillator();
      o.type='triangle'; o.frequency.setValueAtTime(hz,at);
      o.frequency.exponentialRampToValueAtTime(up?hz:175,at+.06);
      g.gain.setValueAtTime(.075,at); g.gain.exponentialRampToValueAtTime(.0001,at+.19);
      o.connect(g); g.connect(audio.destination); o.start(at); o.stop(at+.2);
    });
  }
  function toast(t) {
    clearTimeout(notice);
    el('toast').textContent=t; el('toast').className='show';
    notice=setTimeout(()=>el('toast').className='',2200);
  }
  function close() {
    dialog.close(); dialog.innerHTML=''; tip.innerHTML='';
  }
  function modal(title,html,cls='') {
    tip.innerHTML='';
    dialog.className=cls;
    dialog.innerHTML='<div class="modalhead"><h2>'+title+'</h2>'+circle('close','close','关闭')+'</div>'+html;
    if(!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
  }
  function readSave() {
    try { saved=JSON.parse(localStorage.getItem(saveKey)); } catch { saved=null; }
  }
  function save() {
    saved=s;
    try { localStorage.setItem(saveKey,JSON.stringify(s)); persisted=true; } catch { persisted=false; toast('浏览器未允许本地存档，请保持页面打开'); }
  }
  function landing() {
    home=true; clearTimeout(timer); close();
    const resume=saved && saved.phase!=='over';
    const mode=(key,title,artwork,selected)=>btn('mode:'+key,
      art('ui/'+artwork)+'<strong>'+title+'</strong><i class="tick"></i>',
      selected?'active':'','aria-pressed="'+selected+'"');
    const numbers=[2,3,4].map(i=>btn('count:'+i,i+' 人',setup.count===i?'active':'','aria-pressed="'+(setup.count===i)+'"')).join('');
    app.innerHTML='<main class="hero"><div class="scene"></div>'+
      '<header>'+art('studio','studio','PeaBox Studio')+tools()+'</header>'+
      '<section class="titlebox">'+art('logo','logo','末日大锄地 · Mad Roots')+
      '<div class="lobby'+(resume?' has-save':'')+'"><div class="filing">'+art('ui/serial')+art('ui/stamp')+'</div>'+
      '<h1>种植竞赛报名表</h1><div class="modes">'+mode('solo','人机对战','robot',setup.solo)+
      mode('group','同屏对战','team',!setup.solo)+'</div>'+
      '<div class="counts"><b>参赛人数</b>'+numbers+'</div>'+
      btn('setup',(resume?'新开一局':'开始游戏')+art('ui/arrow'),resume?'secondary new':'primary start')+
      (resume?btn('resume','继续游戏<small>第 '+saved.round+' 轮</small>'+art('ui/arrow'),'primary resume'):'')+
      '<div class="links">'+btn('help',icon('book')+'游戏规则')+btn('world',icon('leaf')+'废土图鉴')+'</div>'+
      art('ui/radish','radish')+'</div></section>'+
      '<footer><span>V1.1.1</span><span>© Peabox Studio</span></footer></main>';
  }
  function configure() {
    const {count,solo,colors:order}=setup;
    modal('开局设置','<div class="config">'+
      '<p>'+icon(solo?'bot':'people')+(solo?'人机对战 · 你和 '+(count-1)+' 名电脑玩家':'同屏对战 · '+count+' 名玩家轮流操作')+'</p>'+
      '<div class="setting"><b>角色能力</b>'+btn('roles',setup.roles?'开启 '+icon('check'):'关闭','toggle '+(setup.roles?'on':''))+'</div>'+
      '<small>开启后随机分配角色。初次游玩可以关闭。</small>'+
      '<h3>座次与颜色</h3>'+order.slice(0,count).map((c,i)=>'<div class="setting"><b>'+(solo?i?'电脑 '+i:'你':'玩家 '+(i+1))+'</b><div class="swatches">'+MAPS.colors.map(k=>btn('color:'+i+':'+k,k===c?icon('check'):'','swatch','style="--c:'+colors[k]+'" aria-label="'+names[k]+'色"')).join('')+'</div>'+
        btn('first:'+i,i===setup.first?'先手':'设为先手',i===setup.first?'on':'')+'</div>').join('')+
      '<small>最近去过农场的人先手，依座次轮流行动。</small></div>'+
      btn('launch',saved && saved.phase!=='over'?'替换当前存档并开局':'进入试验田 '+icon('arrow'),'primary wide'));
  }
  function reference(tab='rules') {
    const rules=[
      ['开局与轮次','从 6 张种子中保留 3 张，格洛精灵国王可多留 1 张。每人有 9 张一枚银币、3 张向日葵和 21 张根系牌。共 10 轮，每人每轮行动一次。第 1、5、9 轮各得一把锄头，第 3、7 轮各得一个齿轮。'],
      ['行动与购买','抽 4 张牌。种植、打牌、买牌、使用道具的顺序和次数不限。打出的牌结算完才进弃牌堆。买到的行动牌放在抽牌堆顶，永久移除一张弃牌，无弃牌时移除手牌。新购设备回合结束后生效。回合结束清空银币，弃掉剩余手牌。'],
      ['种植与成长','选择种子，在版图边缘种下。向日葵等牌能让种子成长，翻根后仍可插入种植或用锄头。选发光格，调整朝向后确认。根必须接入自己的一株植物，不能接到另一株。每次只翻一张，也可以弃掉。普通土壤得 1 分，黄圈肥土 2 分，紫叉毒土 0 分，灰石阻挡成长。'],
      ['齿轮与万能锄头','都能留到后续轮次或兑换 1 银币。万能锄头也可以摧毁任一合法根，或交换自己的两段根并旋转。操作后所有根仍须各自只连接一颗同色种子。'],
      ['第 4、7、10 轮收获','回合结束可收获任意成熟植物。一级得 1 个作物标记和齿轮，二级得 2 个标记和万能锄头，二级萝卜得 3 个标记。无成熟植物时可清除一株，不得奖励。轮末统一撤根，每收一株抽两张再弃一张，可弃未种旧牌。最低分者指定下轮先手，并列时由本轮较晚行动者指定。第三位得齿轮，第四位得锄头。'],
      ['终局计分','每个作物标记 2 分。种类达 2 至 6 种，依次加 2、7、12、17、24 分。某种标记独自最多，该种每枚额外加「人数减一」分。每把剩余万能锄头再加 1 分，另计角色与设备效果。同分先比标记总数，再比设备总价，仍相同则并列。'],
      ['双人变体','三人版图顶端两行和相邻地表禁用。每次确定先手，后手获得一个齿轮。每轮结束系统替后手掷骰，按从左到右、从上到下的编号替换一张流动市场牌。']
    ];
    const lore='<p>魔法核弹让旧大陆与秘境一同化为荒漠。几百年后，联合研究所公开了土壤改良成果。敌对的阵营第一次在同一块试验田里相遇。</p><p>南方机械帮要让收割机重新转起来，游民希望圣树重生，沼泽密教靠作物延续生存，联合研究所则在等待实验结果。</p>';
    const tabs=[['rules','规则'],['crops','作物'],['cards','卡牌'],['world','世界与角色']];
    const inner=tab==='rules'?rules.map(([a,b])=>'<h3>'+a+'</h3><p>'+b+'</p>').join(''):
      tab==='world'?lore+'<div class="gallery roles">'+Game.roles.map((n,i)=>'<section>'+img(roleImage(n))+'<b>'+n+'</b><p>'+power[i]+'</p></section>').join('')+'</div>':
      tab==='crops'?Game.seeds.map((n,i)=>'<section class="cropref">'+token(n)+'<div><h3>'+n+'</h3>'+cropInfo[i].join('<br>')+'</div></section>').join(''):
      '<div class="gallery">'+Object.values(CARDS).map(c=>img(c.image)).join('')+'</div>';
    modal('废土手册','<nav>'+tabs.map(([k,n])=>btn('ref:'+k,n,k===tab?'on':'')).join('')+'</nav><article>'+inner+'</article>','guide');
  }
  function portrait(p) {
    const face=p.role?img(roleImage(p.role),'face')+art('ui/ring'+(Game.roles.indexOf(p.role)+1),'ring'):icon(p.bot?'bot':'people');
    return '<div class="avatar" style="--c:'+colors[p.color]+'">'+face+'</div>';
  }
  function calendar() {
    // 以实体季节板十个圆心放置回合标记，奇偶轮分居上下两排。
    const position='--x:'+(27.8+(s.round-1)*7.23)+'%;--y:'+(s.round%2?35:65)+'%';
    return '<div class="calendar" style="'+position+'">'+art('ui/calendar','','季节记录')+'<i></i></div>';
  }
  function header() {
    const dual=s.players.length===2;
    const label=(dual?'双人局 · ':'')+'第 '+s.round+' 轮'+(Game.harvests.includes(s.round)?' · 收获季':'');
    return '<header class="bar">'+btn('menu',art('logo','','末日大锄地'),'corner')+
      '<div class="track'+(dual?' dual-label':'')+'" aria-label="'+label+'"><b>'+label+'</b>'+(dual?'':calendar())+'</div>'+tools()+'</header>';
  }
  function draft() {
    const p=me(), isDraft=s.phase==='draft', counts=Game.keepCounts(s);
    const keep=by('keep').find(a=>a.indices.length===select.length && a.indices.every(i=>select.includes(i)));
    return '<main class="draft"><div class="seedhead">'+portrait(p)+'<div><b>'+p.name+' · '+(p.role||names[p.color]+'方')+'</b><small>'+(p.role?power[Game.roles.indexOf(p.role)]:'本局关闭角色能力')+'</small></div></div>'+
      '<h1>'+(isDraft?'选择初始种子':'补充种子')+'</h1><p>从 '+p.seeds.length+' 张中保留 '+counts.join(' 或 ')+' 张，未选中的将公开弃置</p>'+
      '<div class="seeds" style="--n:'+p.seeds.length+'">'+p.seeds.map((n,i)=>{
        const info=cropInfo[Game.seeds.indexOf(n)];
        return btn('seed:'+i, img(seedImage(n),'',n)+'<b>'+(!isDraft && i<p.seeds.length-2*p.picked?'原有 · ':'')+n+'</b><small>'+info[0]+'</small><i>'+icon('check')+'</i>',select.includes(i)?'chosen':'','data-tip="'+seedImage(n)+'"');
      }).join('')+'</div><div class="draftbuttons">'+btn('peek','查看试验田','secondary')+action(keep,'确认保留　'+select.length+' / '+Math.max(...counts)+' '+icon('arrow'),'primary')+'</div></main>';
  }
  function marketView() {
    return '<section class="market panel"><h3>'+art('ui/robot')+'卡牌市场<small>余 '+s.shop.length+' 张</small></h3><div class="offers">'+Game.market(s).map(({name:n,i})=>{
      const c=CARDS[n], cost=s.turnData?Game.price(s,n):c.cost;
      const enabled=by('buy').some(a=>a.i===i && a.name===n) || by('copy').some(a=>a.name===n);
      return btn('shop:'+i+':'+n,'<div class="tilepic">'+img(c.image)+'<em>'+cost+'</em><span>'+(i<0?'余 '+s.stock[n]:'＃'+(i+1))+'</span></div><strong>'+n+'</strong>',
        'offer '+(enabled?'afford ':'')+(i<0?'basic':''),cardTip(n)+' style="--f:'+school[c.faction]+'"');
    }).join('')+'</div></section>';
  }
  function playersView() {
    return '<div class="players">'+Game.order(s).map((id,i)=>{
      const p=s.players[id];
      return btn('profile:'+id,portrait(p)+'<div><b>'+p.name+(i?'':' <small>先手</small>')+'</b><small>'+art('gear')+p.gear+art('hoe')+p.hoe+'　作物 '+Object.values(p.crops).reduce((a,b)=>a+b,0)+'</small></div><strong>'+p.score+'<small> 分</small></strong>',
        'player '+(p===actor()?'current':''),'style="--c:'+colors[p.color]+'"');
    }).join('')+'</div>';
  }
  function profile(p) {
    modal(dot(p)+p.name+'　'+p.score+' 分','<div class="profile">'+(p.role?img(roleImage(p.role)):'')+
      '<div><h3>'+(p.role||'无角色')+'</h3><p>'+(p.role?power[Game.roles.indexOf(p.role)]:'')+'</p><h3>已收获</h3><div class="crops">'+Game.seeds.map(n=>'<b>'+bag(n)+p.crops[n]+'</b>').join('')+'</div>'+
      '<h3>设备区</h3>'+equipment(p)+'</div></div>','profilebox');
  }
  function equipment(p) {
    return p.devices.map(name=>btn('device:'+p.id+':'+name,name+(p.inactive.includes(name)?' · 待机':name==='标本收藏架'?' ×'+p.samples.length:''),
      by('use').some(a=>a.name===name) && p===me()?'on':'',cardTip(name))).join('')||'<small>暂无设备</small>';
  }
  function resources() {
    const p=me();
    return '<div class="resources"><div>'+gold+'<b>'+p.coins+'</b><small>银币</small></div>'+
      btn('gear',art('gear')+'<b>'+p.gear+'</b><small>齿轮</small>','',one('gear')?'title="消耗一个齿轮兑换 1 银币"':'disabled')+
      btn('hoes',art('hoe')+'<b>'+p.hoe+'</b><small>锄头</small>','',one('hoe')?'':'disabled')+'</div>';
  }
  function ownView() {
    const p=me();
    return '<section class="side panel">'+playersView()+resources()+
      '<h3>'+art('ui/farm')+'我的种子'+btn('bin','弃种 '+s.seedBin.length)+'</h3><div class="tray">'+
      p.seeds.map((n,i)=>btn('plant:'+i,token(n)+'<small>'+n+'</small>',focus?.seed===i?'picked':'','data-tip="'+seedImage(n)+'" '+(by('plant').some(a=>a.i===i)?'':'disabled'))).join('')+
      s.plants.filter(t=>t.owner===p.id).map(t=>{
        const {length,stage}=Field.stats(s,t.id);
        return btn('inspect:'+t.id,token(t.name)+'<small>'+(t.harvested?'已收':stage?'成熟 '+stage:'长 '+length)+'</small>','planted','data-tip="'+seedImage(t.name)+'"');
      }).join('')+'</div><h3>设备区<small>根系余 '+p.roots.length+'</small></h3><div class="devices">'+equipment(p)+'</div></section>';
  }
  function rootImg(r,owner) {
    return '<img class="root" style="transform:rotate('+(r.rot*90)+'deg)" src="'+file('assets/board/'+s.players[owner].color+'_'+r.shape+'.webp')+'" alt="'+r.shape[0]+' 形根">';
  }
  function highlights() {
    if(actor().bot || hidden) return [];
    if(focus?.kind) return by(focus.kind);
    if(focus?.seed!=null) return by('plant').filter(a=>a.i===focus.seed);
    return moves.filter(a=>['grow','rotate','destroy','swap','sprout','soil','target','harvest','flip'].includes(a.kind));
  }
  function board(peek=false) {
    const {w,h}=s, mark=peek?[]:highlights();
    const dual=s.players.length===2;
    // 双人版图保留顶部地表和两排禁用土壤，游戏坐标仍从第一排可用土壤开始。
    let body=dual?'<div class="closed-rows"><span>上方两行禁用</span>'+calendar()+'</div>':'';
    const selected=focus?.moves?.[focus.index];
    for(let y=dual?0:-1;y<=h;y++) for(let x=-1;x<=w;x++) {
      if(x<0 || x>=w || y<0 || y>=h) {
        const t=s.plants.find(t=>t.x===x && t.y===y);
        const a=mark.find(a=>a.kind==='plant'?a.x===x && a.y===y:t && a.plant===t.id && ['target','harvest'].includes(a.kind));
        if(t) {
          const stage=Field.stats(s,t.id).stage;
          body+=btn(a?'do:'+moves.indexOf(a):'inspect:'+t.id,token(t.name)+(stage?'<b>'+stage+'</b>':''),
            'edge plant '+(a?'lit ':'')+(t.harvested?'faded':''),'style="--c:'+colors[s.players[t.owner].color]+'" aria-label="'+t.name+' '+coord(t)+'"');
        } else if(a) body+=action(a,icon('plus'),'edge lit','aria-label="种在'+coord(a)+'"');
        else body+='<div class="edge">'+((x<0 || x===w) && (y<0 || y===h)?'':'<i></i>')+'</div>';
        continue;
      }
      const i=y*w+x, c=s.cells[i];
      let r=c.root;
      const valid=mark.some(a=>a.kind!=='plant' && (focus?.pair!=null?(a.i===focus.pair && a.j===i)||(a.j===focus.pair && a.i===i):a.i===i || a.j===i));
      const preview=selected && (selected.i===i || selected.j===i);
      if(preview) {
        if(selected.kind==='grow') r=selected;
        else if(selected.kind==='rotate') r={...r,rot:selected.rot};
        else if(selected.j!=null) r=i===selected.i?{...s.cells[selected.j].root,rot:selected.rotI}:{...s.cells[selected.i].root,rot:selected.rotJ};
      }
      const stone=(c.stone && !(selected?.push!=null && i===selected.i)) || selected?.push===i;
      const sym=c.soil?art('board/'+(c.soil===1?'fertile':'poison'),'terrain'):'';
      body+=btn('cell:'+i,(r?rootImg(r,plant(r.plant).owner):'')+sym+(stone?art('board/stone','stone'):'')+
        (valid && !r && !stone?icon('plus'):''),
        'cell '+(valid?'lit ':'')+(r?'rooted ':'')+(preview || i===focus?.pair || i===selected?.push?'preview':''),
        'aria-label="'+point(i)+' '+['有毒','普通','肥沃'][c.soil+1]+'土壤'+(stone?' 石头':'')+'"');
    }
    return '<div class="board '+(dual?'dual':'')+'" style="--cols:'+(w+2)+';--board:url('+file('assets/board/board'+(w===8?4:3)+'.webp')+')">'+body+'</div>';
  }
  function inspect(t) {
    const st=Field.stats(s,t.id), info=cropInfo[Game.seeds.indexOf(t.name)];
    independent(t.name,img(seedImage(t.name)),'<b>'+dot(s.players[t.owner])+s.players[t.owner].name+' · '+coord(t)+'</b><p>'+info[0]+'</p><b>当前长度 '+st.length+' · '+(t.harvested?'已收获':st.stage?'成熟 '+st.stage+' 级':'未成熟')+'</b><p>肥土 '+st.fertile+'　毒土 '+st.poison+'<br>相邻石头 '+st.stones+'　相邻植物 '+st.neighbors+'</p>'+info.slice(1).join('<br>')+
      by('marigold').filter(a=>a.plant===t.id).map(a=>action(a,'支付 2 银币成长','primary wide')).join(''));
  }
  function independent(title,pic,html) {
    modal(title,'<div class="detail">'+pic+'<section>'+html+'</section></div>','detailbox');
  }
  function shop(i,n,owner) {
    const c=CARDS[n];
    const acts=owner!=null?by('use').filter(a=>a.name===n && owner===s.turn):moves.filter(a=>['copy','buy'].includes(a.kind) && a.i===i && a.name===n);
    const cost=Game.price(s,n);
    let note=owner!=null?(s.players[owner].inactive.includes(n)?'回合结束后生效':'持续设备'):(s.queue.length?'请先完成当前效果':me().coins<cost?'还差 '+(cost-me().coins)+' 银币':'当前无法购买');
    const label=a=>a.kind==='copy'?'模仿并移出游戏':a.kind==='use'?'发动设备':(acts.length>1 && a.cost===cost?'优惠 · ':'')+a.cost+' 银币购买';
    independent(n,img(c.image),'<b>'+c.faction+' · '+c.type+'</b><p>'+c.text+'</p>'+
      (acts.length?acts.map(a=>action(a,label(a),'primary wide')).join(''):'<small>'+note+'</small>'));
  }
  function prompt() {
    const q=s.queue[0], p=me();
    const back=btn('cancel','取消');
    const skip=one('skip')?action(one('skip'),q.kind==='grow'?'放弃成长':'跳过'):'';
    const yes=(a,label)=>action(a,label,'primary');
    if(actor().bot) return '<b>'+actor().name+' 正在行动…</b>'+btn('fast','快速结算');
    if(focus?.moves) {
      const {index,moves:list}=focus, a=list[index];
      const label=a.kind==='grow'?plant(a.plant).name+' +'+a.points+' 分'+(a.push!=null?' · 推向 '+point(a.push):''):a.kind==='rotate'?'旋转根系':'交换根系';
      return back+(list.length>1?btn('rotate',icon('turn')+(index+1)+'/'+list.length,'','title="切换方向或推石位置"'):'')+yes(a,label+'　确认');
    }
    if(focus?.seed!=null) return token(p.seeds[focus.seed])+'<b>点击高亮位置种下'+p.seeds[focus.seed]+'</b>'+back;
    if(focus?.kind || focus?.pair!=null) return '<b>'+(focus.kind==='dig'?'选择要摧毁的根':focus.pair!=null?'选择第二段根':'选择自己的第一段根')+'</b>'+back;
    if(s.phase==='first') return '<b>'+p.name+' 指定下轮先手</b>'+by('first').map(a=>action(a,dot(s.players[a.id])+s.players[a.id].name)).join('');
    if(s.phase==='harvest') {
      const ready=by('harvest');
      return '<b>'+(ready.length?(ready[0].stage?'点发光的作物收获':'无成熟作物，可清除一株'):'收获季')+'</b>'+yes(one('done'),'完成收获');
    }
    if(s.phase==='lab') return '<b>翻转肥土或毒土 '+s.flips.length+' / 4</b>'+yes(one('done'),'完成');
    if(!q) return '<b>'+dot(p)+p.name+' 的回合</b><span>'+(p.seeds.length && !s.plants.some(t=>t.owner===p.id)?'点种子种植，或先打出向日葵':p.hand.length?'点手牌出牌，点市场买牌':'可购买卡牌或结束回合')+'</span>';
    if(q.kind==='grow' && !q.shape) return '<b>根系用尽，可用锄头回收自己的根</b>'+skip;
    if(q.kind==='grow') return '<div class="miniRoot">'+rootImg(q,p.id)+'</div><b>'+(by('grow').length?'选择发光格落根':one('plant')?'无落点，可先种下种子':'无落点，可用锄头或放弃')+'</b>'+skip;
    const ask={soil:'选择要改变的土壤',wand:'共鸣魔杖 · 选择土壤',target:'选择发光的作物',song:'选择下一株成长的作物',destroy:'选择可摧毁的根',rotate:'选择对手的根',swap:'选择要交换的根',sprout:'选择发芽的根',copy:'选一张市场行动牌模仿',samples:'交出三种不同的根',remove:'永久移除一张'+(p.discard.length?'弃牌':'手牌'),steal:'选择取得的设备',debt:'选择追债对象'};
    const list=['remove','samples','debt','steal'];
    if(ask[q.kind]) {
      const can=highlights().length || list.includes(q.kind) || one('copy');
      return '<b>'+(can?ask[q.kind]:'目前无有效目标')+'</b>'+(list.includes(q.kind)?btn('choose','选择','primary'):'')+skip;
    }
    const titles={repeat:'秘术书 · 再次结算？',totem:'图腾 · '+plant(q.plant)?.name+'成长？',optional:'立即成长？',pay:'战斗机器人',choice:q.name==='召唤恶魔'?'恶魔的馈赠':'向女仆索要',fast:'本次计分？',answer:actor().name+' 决定'};
    const labels={pay:q.kind==='answer'?'支付 '+actor().devices.length*2+' 分':'支付 1 银币',give:'让出设备',coins:q.name==='召唤恶魔'?'6 银币':'3 银币',grow:'成长 3 次',score:'4 分',yes:q.kind==='fast'?'结算 '+q.points+' 分':'确定'};
    return '<b>'+titles[q.kind]+'</b>'+by('choice').map(a=>yes(a,labels[a.value])).join('')+skip;
  }
  function choose() {
    const k=s.queue[0].kind;
    let options=by(k);
    if(k==='remove') options=options.filter((a,i,b)=>b.findIndex(x=>x.name===a.name)===i);
    const label=a=>k==='debt'?s.players[a.id].name+' · '+s.players[a.id].devices.length+' 件设备':k==='samples'?a.indices.map(i=>me().samples[i].shape[0]).join(' + '):a.name;
    modal({remove:'从游戏中永久移除一张牌',samples:'选择三种不同的标本',steal:'选择一件设备',debt:'选择追债对象'}[k],'<div class="choices">'+options.map(a=>action(a,(CARDS[a.name]?img(CARDS[a.name].image):'')+label(a))).join('')+'</div>','guide');
  }
  function bottom() {
    const p=me(), busy=s.queue.length || s.phase!=='action', q=s.queue[0];
    const secret=actor().id!==s.turn || p.bot;
    const cards=secret?[]:p.hand;
    const label=actor().bot?'电脑行动中':q?q.name:s.phase==='lab'?'实验室实习生':s.phase==='harvest'?'收获季':s.phase==='first'?'决定先手':'手牌';
    const end=one('end');
    return '<section class="handbar"><div class="deck">'+art('back')+'<span>牌堆 '+p.deck.length+'</span></div>'+
      '<div class="handtitle"><b>'+label+'</b><small>'+(q?'效果结算中':secret?'请稍候':cards.length+' 张手牌')+'</small></div>'+
      '<div class="hand">'+(secret?'<span>'+s.log.at(-1).text+'</span>':
      cards.map((n,i)=>btn('hand:'+i,img(CARDS[n].image,'',n)+'<span>'+n+'</span>','held','style="--f:'+school[CARDS[n].faction]+'" '+cardTip(n)+(busy?' aria-disabled="true"':''))).join('')||'<small>本回合手牌已用完</small>')+'</div>'+
      btn('discard',(p.discard.length?img(CARDS[p.discard.at(-1)].image):icon('log'))+'<span>弃牌 '+p.discard.length+'</span>','deck')+
      (end?btn('end','结束回合 '+art('ui/arrow'),'primary end'):btn('log','对局记录','secondary end'))+'</section>';
  }
  function result() {
    const rows=Game.ranking(s);
    const winners=rows.filter(r=>r.rank===1).map(r=>s.players[r.id].name);
    return '<main class="results panel"><h1>'+winners.join('、')+(winners.length>1?' 并列第一':' 获胜')+'</h1><p>10 轮种植竞赛结束</p><div class="scores">'+
      rows.map(r=>'<div>'+portrait(s.players[r.id])+'<b>第 '+r.rank+' 名 · '+s.players[r.id].name+'</b><strong>'+r.total+' 分</strong>'+
        ['过程得分','数量得分','多样性得分','专业性得分','万能锄头奖励','角色与设备奖励','作物标记总数','设备总价'].map((n,i)=>'<p>'+n+'<b>'+[r.base,r.quantity,r.diversity,r.specialty,r.hoes,r.extra,r.count,r.value][i]+'</b></p>').join('')+'</div>').join('')+'</div>'+btn('log','查看记录','secondary')+btn('home','返回首页','primary')+'</main>';
  }
  function render() {
    clearTimeout(timer); tip.innerHTML='';
    if(home) return landing();
    const bot=actor().bot && s.phase!=='over';
    const waiting=hidden && s.phase!=='over' && !bot;
    const drafting=['draft','refill'].includes(s.phase);
    const answering=s.queue[0]?.kind==='answer';
    let content;
    if(s.phase==='over') content=result();
    else if(waiting || (drafting && bot)) content='<main class="handoff">'+portrait(actor())+'<h1>'+actor().name+(bot?' 正在选种':'，轮到你了')+'</h1><p>'+(actor().role||'')+'</p>'+(bot?'':btn('ready','我已接手 '+icon('arrow'),'primary'))+'</main>';
    else if(drafting) content=draft();
    else {
      content='<main class="table '+(bot?'thinking':'')+'">'+marketView()+'<section class="middle"><div class="note">'+(s.phase==='harvest'?art('ui/wheat')+'第 '+s.round+' 轮收获季':s.log.at(-1).text)+'</div><div class="plot">'+board()+'</div><div class="prompt">'+prompt()+'</div></section>'+
        (bot || answering?'<section class="panel side">'+playersView()+'<div class="public">'+(answering?'黑市追债人 · 支付分数或让对方选择一件设备':me().name+' 的行动')+'<p>'+s.log.at(-1).text+'</p></div></section>':ownView())+
        bottom()+'</main>';
    }
    app.innerHTML='<div class="game phase-'+s.phase+'">'+header()+content+'</div>';
    if(bot) timer=setTimeout(computer, drafting?260:310);
    // 从手牌、市场或种子栏切回选格时，别把地图上沿留在屏幕外。
    const target=app.querySelector('.board .lit');
    if(target) {
      const middle=target.closest('.middle');
      const rect=middle.getBoundingClientRect();
      if(rect.top<0 || rect.bottom>innerHeight) middle.scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  function step(a,quick=false) {
    const before=Game.actor(s), last=s.turn;
    close();
    Game.act(s,a);
    moves=Game.options(s); focus=null; select=[];
    if(!quick) save();
    if(s.players.filter(p=>!p.bot).length>1 && before!==Game.actor(s)) hidden=true;
    if(quick) return;
    if(!s.players[last].bot && (a.kind==='grow' || a.kind==='harvest' || a.kind==='buy' || s.phase==='over')) chime(true);
    render();
    if(s.phase==='action' && !hidden && !actor().bot && ['remove','samples','debt','steal'].includes(s.queue[0]?.kind)) choose();

  }
  function computer(fast=false) {
    if(home || s.phase==='over' || !actor().bot) return;
    if(dialog.open) { timer=setTimeout(computer,350); return; }
    if(!fast) return step(Bot.pick(s,moves));
    clearTimeout(timer);
    while(s.phase!=='over' && actor().bot) step(Bot.pick(s,moves),true);
    save(); render();
  }
  function enter() {
    home=false; select=[]; focus=null; hidden=s.players.filter(p=>!p.bot).length>1;
    moves=Game.options(s); close(); render();
  }
  function cell(i) {
    const c=s.cells[i];
    let options=highlights().filter(a=>a.kind!=='plant' && (a.i===i || a.j===i));
    if(!options.length) {
      if(c.root) inspect(plant(c.root.plant));
      else toast(point(i)+' · '+['有毒土壤 · 0 分','普通土壤 · 1 分','肥沃土壤 · 2 分'][c.soil+1]+(c.stone?' · 石头阻挡':''));
      return;
    }
    const a=options[0];
    if(a.kind==='soil' && options.length>1) return modal('改变土壤',options.map(x=>action(x,x.soil===1?'肥沃土壤':'有毒土壤','secondary')).join(''));
    if(a.j!=null) {
      if(focus?.pair==null) {focus={kind:a.kind,pair:i};return render();}
      const pair=focus.pair;
      options=options.filter(x=>i!==pair && (x.i===pair || x.j===pair));
      if(!options.length) return toast('请选择另一段高亮的根');
    }
    if(['trade','swap','grow','rotate'].includes(a.kind)) {
      if(focus?.moves && focus.moves[0].i===i && a.j==null) focus.index=(focus.index+1)%focus.moves.length;
      else focus={kind:a.kind,moves:options,index:0};
      return render();
    }
    if(['dig','destroy'].includes(a.kind)) return modal('摧毁 '+point(i)+' 的根？','<p>这段根属于'+s.players[plant(c.root.plant).owner].name+'的'+plant(c.root.plant).name+'。</p>'+action(a,'确认摧毁','primary wide'));
    step(a);
  }
  function browse(title,list) {
    modal(title,list.length?'<div class="gallery">'+list.map(n=>img(CARDS[n]?.image||seedImage(n),'',n)).join('')+'</div>':'<p>暂无卡牌</p>','guide');
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-cmd]');
    if(!b) return;
    const [cmd,v,n]=b.dataset.cmd.split(':'), i=Number(v);
    chime();
    if(!home && s.phase!=='over' && actor().bot && !['fast','menu','log','sound','full','help','ref','close','home','profile'].includes(cmd)) return;
    switch(cmd) {
      case 'do': {
        const a=moves[i];
        if(a.kind==='harvest') {
          const t=plant(a.plant);
          return modal((a.stage?'收获':'清除')+t.name+'？','<p>'+(a.stage?'获得 '+(a.stage===1?1:t.name==='萝卜'?3:2)+' 枚作物标记和 1 个'+(a.stage===1?'齿轮':'万能锄头'):'没有植物成熟。可清除一株并在轮末补种，本次没有奖励。')+'</p>'+btn('pick:'+i,'确认','primary wide'));
        }
        return step(a);
      }
      case 'pick':return step(moves[i]);
      case 'mode':setup.solo=v==='solo';return landing();
      case 'count':setup.count=i;setup.first=Math.min(setup.first,i-1);return landing();
      case 'setup':return configure();
      case 'color': {
        const a=setup.colors,j=a.indexOf(n); [a[i],a[j]]=[a[j],a[i]]; return configure();
      }
      case 'first':setup.first=i;return configure();
      case 'roles':setup.roles=!setup.roles;return configure();
      case 'launch':s=Game.create({...setup,humans:setup.solo?1:setup.count,colors:setup.colors});save();chime(true);return enter();
      case 'resume':s=saved;return enter();
      case 'home':return landing();
      case 'ready':hidden=false;return render();
      case 'seed': {
        if(select.includes(i)) select=select.filter(k=>k!==i);
        else if(select.length===Math.max(...Game.keepCounts(s))) return toast('已选满，点击已选种子可取消');
        else select.push(i);
        return render();
      }
      case 'peek':return modal('试验田 · '+s.w+' × '+s.w,
        '<div class="plot">'+board(true)+'</div>'+
        (s.players.length===2?'<p>双人局使用季节板下方的 7 × 5 格土壤。</p>':'')+
        '<p>黄圈为肥土，紫叉为毒土，石头阻挡成长。</p>'+
        '<h3>座次与角色</h3>'+Game.order(s).map(id=>{const p=s.players[id]; return '<p>'+dot(p)+p.name+'　'+(p.role||'无角色')+'</p>';}).join('')+
        '<h3>市场</h3><div class="gallery">'+Game.market(s).map(a=>img(CARDS[a.name].image)).join('')+'</div>','look');
      case 'menu':return modal('游戏菜单',(persisted?'<p>本局已在浏览器本地自动保存。</p>':'<p>浏览器未允许本地存档，关闭页面会丢失进度。</p>')+btn('close','继续游戏','primary wide')+
        (!hidden && !actor().bot && me()===actor() && ['action','harvest','lab','first'].includes(s.phase)?
        btn('discard','我的弃牌堆','secondary wide')+btn('bin','公共种子弃牌区','secondary wide'):'')+
        btn('home','返回首页','secondary wide'));
      case 'help':return reference();
      case 'world':return reference('world');
      case 'ref':return reference(v);
      case 'sound':muted=!muted; b.innerHTML=icon(muted?'muted':'sound'); b.title=muted?'打开音效':'关闭音效';b.setAttribute('aria-label',b.title);return;
      case 'full':
        if(!document.fullscreenEnabled) return toast('当前浏览器不支持全屏');
        return (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('当前浏览器不支持全屏'));
      case 'close':return close();
      case 'fast':return computer(true);
      case 'log':return modal('对局记录','<div class="history">'+s.log.slice().reverse().map(x=>'<p><small>第 '+x.round+' 轮</small>'+x.text+'</p>').join('')+'</div>');
      case 'cancel':focus=null;return render();
      case 'cell':return cell(i);
      case 'hand': {
        const a=by('play').find(x=>x.i===i);
        if(a && e.pointerType==='touch') return independent(a.name,img(CARDS[a.name].image),'<p>'+CARDS[a.name].text+'</p>'+action(a,'打出此牌','primary wide'));
        if(a) return step(a);
        return toast('请先完成当前效果');
      }
      case 'rotate':focus.index=(focus.index+1)%focus.moves.length;return render();
      case 'plant':focus=focus?.seed===i?null:{seed:i};return render();
      case 'profile':return profile(s.players[i]);
      case 'inspect':return inspect(plant(i));
      case 'bin':return browse('公共种子弃牌区',s.seedBin);
      case 'discard':if(!me().bot && me()===actor()) return browse('我的弃牌堆',me().discard);return;
      case 'shop':return shop(i,n);
      case 'device':return shop(-1,n,i);
      case 'gear':return modal('使用齿轮','<p>齿轮可以保留到下一轮。兑换出的银币会在本回合结束时清空。</p>'+action(one('gear'),'兑换 1 银币','primary wide'));
      case 'hoes':return modal('使用万能锄头','<div class="actions">'+action(one('hoe'),'兑换 1 银币','secondary')+btn('tool:dig','摧毁一段根','secondary',one('dig')?'':'disabled')+btn('tool:trade','交换自己的两段根','secondary',one('trade')?'':'disabled')+'</div><p>只能选择操作后仍与种子相连的根。未使用的锄头终局每把得 1 分。</p>');
      case 'tool':close();focus={kind:v};return render();
      case 'choose':return choose();
      case 'end':if(me().coins || me().hand.length) return modal('结束回合？','<p>将弃掉剩余 '+me().hand.length+' 张手牌，清空 '+me().coins+' 银币。</p>'+action(one('end'),'确认结束','primary wide'));return step(one('end'));
    }
  });
  document.addEventListener('pointerover',e=>{
    if(e.pointerType!=='mouse') return;
    const b=e.target.closest('[data-tip]');
    if(!b || dialog.open || home || actor().bot) {tip.innerHTML='';return;}
    const r=b.getBoundingClientRect();
    tip.innerHTML=img(b.dataset.tip);
    tip.style.left=(r.left>innerWidth/2?r.left-tip.offsetWidth-14:r.right+14)+'px';
    tip.style.top=Math.max(8,Math.min(innerHeight-tip.offsetHeight-8,r.y+r.height/2-tip.offsetHeight/2))+'px';
  });
  document.addEventListener('pointerout',e=>{ if(!e.relatedTarget || !e.relatedTarget.closest?.('[data-tip]')) tip.innerHTML=''; });
  document.addEventListener('keydown',e=>{if(e.key==='Escape' && !dialog.open && focus) {focus=null;render();}});
  dialog.onclick=e=>{if(e.target===dialog && !e.target.closest('button')) {
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) close();
  }};
  readSave(); landing();
})();
