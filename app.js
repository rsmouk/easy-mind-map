const lang=document.documentElement.lang,rtl=document.dir==='rtl';
const $ = s => document.querySelector(s);
const KEY = 'mindmap:v1', CFG = 'mindmap:cfg';
const SIDES = ['right','left','top','bottom'];
const SIDE_AR = {right:(ui.right),left:(ui.left),top:(ui.top),bottom:(ui.bottom)};
const BG = [null,'#fee2e2','#ffedd5','#fef9c3','#dcfce7','#dbeafe','#ede9fe','#0a0a0a'];
const LINE = [null,'#ef4444','#f97316','#eab308','#10b981','#3b82f6','#8b5cf6','#737373'];
const ICONS = {
  plus:'M12 5v14M5 12h14', more:'M5 12h.01M12 12h.01M19 12h.01', x:'M18 6 6 18M6 6l12 12',
  undo:'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3', redo:'m15 14 5-5-5-5M20 9H9a5 5 0 0 0 0 10h3',
  up:'M12 16V4m-5 5 5-5 5 5M4 20h16', down:'M12 4v12m-5-5 5 5 5-5M4 20h16',
  file:'M14 3H6v18h12V7zM14 3v4h4M12 11v6M9 14h6', moon:'M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z',
  key:'M15 7a4 4 0 1 1-4 4l-7 7v3h3v-2h2v-2h2l1.500-1.500', fit:'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  tidy:'M3 12h6M15 6h6M15 18h6M9 12c4 0 2-6 6-6M9 12c4 0 2 6 6 6', edit:'M4 20h4L19 9l-4-4L4 16z',
  spark:'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z', copy:'M9 9h11v11H9zM15 9V4H4v11h5',
  trash:'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', sib:'M4 5h10v5H4zM4 14h10v5H4zM19 9v6M16 12h6',
  fold:'m8 10 4 4 4-4'
};
const icon = n => `<svg class="i" viewBox="0 0 24 24"><path d="${ICONS[n]}"/></svg>`;
document.querySelectorAll('[data-icon]').forEach(b => b.insertAdjacentHTML('afterbegin', icon(b.dataset.icon)));

const store = {
  get(k){ try{ return JSON.parse(localStorage.getItem(k)) }catch{ return null } },
  set(k,v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true }catch{ return false } }
};
const uid = () => Math.random().toString(36).slice(2,10);
const mk = (text='', side=null) => ({id:uid(), text, side, bg:null, line:null, collapsed:false, dx:0, dy:0, children:[]});

let map = null, sel = null, view = 'tree', cam = {x:0,y:0,k:1};
let past = [], future = [], last = 'null', editing = null;

/* ---------- البيانات ---------- */
// يتحقق من أي بيانات مستوردة أو مخزنة قبل استخدامها
function clean(raw, depth=0, side=null){
  if(!raw || typeof raw.text !== 'string' || depth > 60) throw new Error('bad');
  const color = c => /^#[0-9a-f]{6}$/i.test(c) ? c : null;
  const dock=SIDES.includes(raw.dock)?raw.dock:null;
  const s = dock || (depth === 0 ? null : depth === 1 ? (SIDES.includes(raw.side) ? raw.side : 'right') : side);
  const ports=Object.entries(raw.ports||{}).filter(([k,v])=>Array.isArray(v)&&v.length===2&&v.every(s=>SIDES.includes(s)));
  return {...mk(raw.text.slice(0,500), s),memo:typeof raw.memo==='string'?raw.memo.slice(0,5000):'',state:['todo','doing','done'].includes(raw.state)?raw.state:'',star:raw.star===true,due:typeof raw.due==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(raw.due)?raw.due:'',dock,ports:Object.fromEntries(ports),stack:raw.stack===true,
    id:typeof raw.id==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(raw.id)?raw.id:uid(),
    links:Array.isArray(raw.links)?raw.links.filter(v=>typeof v==='string'):[], bg:color(raw.bg), line:color(raw.line), collapsed:!!raw.collapsed,
    dx:+raw.dx || 0, dy:+raw.dy || 0,
    children:(Array.isArray(raw.children) ? raw.children : []).map(c => clean(c, depth+1, s))};
}
function find(id, n=map, parent=null){
  if(!n) return null;
  if(n.id === id) return {node:n, parent};
  for(const c of n.children){ const r = find(id, c, n); if(r) return r }
  return null;
}
const pathTo = (id, n=map) => {
  if(!n) return null;
  if(n.id === id) return [n];
  for(const c of n.children){ const p = pathTo(id, c); if(p) return [n, ...p] }
  return null;
};
const setSide = (n, s) => { n.side = s; n.dock=null; n.children.forEach(c => setSide(c, s)) };
function normalize(root){
 const ids=new Set(),nodes=[],pairs=new Set();
 (function scan(n){if(ids.has(n.id)) n.id=uid();ids.add(n.id);nodes.push(n);n.children.forEach(scan)})(root);
 for(const n of nodes) if(n.links)n.links=n.links.filter(id=>{
 const key=[id,n.id].sort().join(':');
 if(id===n.id||!ids.has(id)||pairs.has(key))return false;
 pairs.add(key);return true});
 for(const n of nodes)if(n.ports)for(const id of Object.keys(n.ports))if(!n.links?.includes(id))delete n.ports[id];
 return root
}
function commit(){
  if(map)normalize(map);
  const now = JSON.stringify(map);
  if(now === last) return;
  past.push(last); if(past.length > 100) past.shift();
  future = []; last = now; save(); buttons();
}
function travel(from, to){
  if(!from.length) return;
  to.push(last); last = from.pop(); map = JSON.parse(last);
  if(sel && !find(sel)) sel = null;
  save(); render();
}
function buttons(){summary6(); $('#undo').disabled = !past.length; $('#redo').disabled = !future.length; $('#pdfBtn').disabled = $('#exportBtn').disabled = !map }

/* ---------- العمليات ---------- */
function addChild(id, side, text){
  const {node, parent} = find(id);
  const s = parent ? node.side : (side || 'right');
  const child = mk(text ?? (ui.new_idea), s);
  node.collapsed = false; node.children.push(child); sel = child.id;
  commit(); render();
  if(text === undefined) startEdit(child.id);
}
function addSibling(id){
  const {node, parent} = find(id);
  if(!parent) return addChild(id);
  const s = mk((ui.new_idea), node.side);
  parent.children.splice(parent.children.indexOf(node)+1, 0, s); sel = s.id;
  commit(); render(); startEdit(s.id);
}
function remove(id){
  const {node, parent} = find(id);
  if(!parent) return delete6(current6);
  if(node.children.length && !confirm((ui.delete_this_item_and_its_branches))) return;
  parent.children.splice(parent.children.indexOf(node), 1); sel = parent.id;
  commit(); render();
}
function duplicate(id){
  const {node, parent} = find(id);
  const copy = JSON.parse(JSON.stringify(node));
  (function renew(n){ n.id = uid(); n.links=[]; n.children.forEach(renew) })(copy);
  copy.dx = copy.dy = 0;
  parent.children.splice(parent.children.indexOf(node)+1, 0, copy); sel = copy.id;
  commit(); render();
}
function toggleFold(id){ const {node} = find(id); node.collapsed = !node.collapsed; commit(); render() }
const picked=new Set();
let multi=false;
function mark(){
 document.querySelectorAll('.node').forEach(el=>el.classList.toggle('sel',picked.has(el.dataset.id)));
 $('#multi').textContent=picked.size>1||multi?(ui.selected)+picked.size+')':(ui.multi_select);
 $('#multi').setAttribute('aria-pressed',multi);
}
$('#multi').onclick=()=>{multi=!multi;if(!multi)select(null);mark()};
function select(id){
  picked.clear();if(id)picked.add(id);mark();
  sel = id;
  document.querySelectorAll('.node,.row').forEach(e => e.classList.toggle('sel', e.dataset.id === id));
}
function startEdit(id){
  const el = document.querySelector(`${view === 'tree' ? '#nodes' : '#listBody'} [data-id="${id}"] .txt`);
  if(!el) return;
  select(id); editing = id;
  const old = find(id).node.text;
  el.setAttribute('contenteditable','plaintext-only');
  el.focus({preventScroll:true});
  getSelection().selectAllChildren(el);
  el.onkeydown = e => {
    e.stopPropagation();
    if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); el.blur() }
    if(e.key === 'Escape'){ el.textContent = old; el.blur() }
    if(e.key === 'Tab'){ e.preventDefault(); el.blur(); addChild(id) }
  };
  el.onblur = () => {
    editing = null;
    el.removeAttribute('contenteditable');
    const f = find(id);
    if(!f) return;
    f.node.text = el.innerText.trim().slice(0,500) || old;
    el.textContent = f.node.text;
    commit();
    // تأخير إعادة الرسم حتى لا تضيع النقرة على زر آخر
    setTimeout(() => { if(!editing && map) view === 'tree' ? renderTree() : renderList() }, 150);
  };
}

/* ---------- العرض ---------- */
function render(){
  closeMenu(); buttons();
  if(!sel||!picked.has(sel)){picked.clear();if(sel)picked.add(sel)}
  for(const id of picked)if(!pathTo(id)||pathTo(id).slice(0,-1).some(n=>n.collapsed))picked.delete(id);
  if(!picked.has(sel))sel=null;
  mark();
  $('#start').hidden = !!map;
  $('#viewport').hidden = $('#zoomBar').hidden = !map || view !== 'tree';
  $('#space7').hidden=!map||view!=='space';
  $('#list').hidden = !map || view !== 'list';
  if(!map) return;
  if(view==='space')return prepare7();
  view === 'tree' ? renderTree() : renderList();
}
const contrast = hex => {
  const [r,g,b] = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
  return (r*299 + g*587 + b*114)/1000 > 140 ? '#0a0a0a' : '#ffffff';
};
function h(tag, cls, text){ const e = document.createElement(tag); if(cls) e.className = cls; if(text !== undefined) e.textContent = text; return e }
function iconBtn(cls, name, title, fn){
  const b = h('button', cls); b.innerHTML = icon(name); b.title = title; b.setAttribute('aria-label', title);
  b.onclick = e => { e.stopPropagation(); fn(e) };
  return b;
}

function sideOf(n,c,dir){return c.dock||(n.stack?(dir==='left'?'left':'right'):(dir||c.side))}
let printItems;
function renderTree(){
  const box = $('#nodes'); box.textContent = '';
  const items = new Map();
  (function make(n, depth, dir=null){
    const el = h('div', 'node' + (depth ? '' : ' root') + (sel === n.id ? ' sel' : '') + (depth && !n.children.length ? ' leaf' : ''));
    el.dataset.id = n.id;
    if(n.bg){ el.style.background = n.bg; el.style.color = contrast(n.bg) }
    const t = h('span','txt', n.text); t.dir = 'auto'; el.append(t);badge6(n,el);
    el.append(iconBtn('more','more',(ui.options), e => openMenu(n.id, e.clientX, e.clientY)));
    for(const s of depth ? [n.side] : SIDES) el.append(iconBtn('add '+s, 'plus', (ui.add_branch+ ' ')+SIDE_AR[s], () => addChild(n.id, s)));
    if(depth && n.children.length){
      const f = h('button','fold' + (n.collapsed ? ' closed' : ''), n.collapsed ? n.children.length : '−');
      f.title = n.collapsed ? (ui.expand_branches) : (ui.collapse_branches);
      f.onclick = e => { e.stopPropagation(); toggleFold(n.id) };
      el.append(f);
    }
    for(const side of SIDES){
      const pin=h('button','pin');pin.dataset.side=side;
      const count=n.children.filter(c=>sideOf(n,c,dir)===side).length;
      pin.classList.toggle('busy',!!count);
      pin.title=SIDE_AR[side]+' • '+ui.pointHint;
      pin.setAttribute('aria-label',pin.title);pin.onpointerdown=e=>wire(e,n,pin,dir);el.append(pin)
    }
    box.append(el); items.set(n.id, {n, el});
    if(!n.collapsed) n.children.forEach(c => make(c, depth+1,sideOf(n,c,dir)));
  })(map, 0);
  items.forEach(it => { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight });
  printItems=items;layout(items);mark();
}

// توزيع تلقائي: كل جهة شجرة مستقلة، ولا تتداخل الجهات
function layout(items){
  const kids=n=>n.collapsed?[]:n.children;
  function pack(n,dir){
    const it=items.get(n.id);
    it.x=-it.w/2;it.y=-it.h/2;
    let l=it.x,r=-l,t=it.y,b=-t;
    const groups={};
    for(const c of kids(n)){
      const side=sideOf(n,c,dir);
      (groups[side]??=[]).push(pack(c,side));
    }
    for(const side of SIDES){
      const group=groups[side];if(!group)continue;
      const horizontal=['left','right'].includes(side),gap=n.stack?26:horizontal?42:60;
      let cur=-(group.reduce((v,g)=>v+(horizontal?g.b-g.t:g.r-g.l),0)+gap*(group.length-1))/2;
      const edge=side==='left'?l-100:side==='right'?r+100:side==='top'?t-92:b+92;
      for(const g of group){
        const x=horizontal?edge-(side==='left'?g.r:g.l):cur-g.l;
        const y=horizontal?cur-g.t:edge-(side==='top'?g.b:g.t);
        g.it.s=side;g.it.tx=x;g.it.ty=y;
        l=Math.min(l,x+g.l);r=Math.max(r,x+g.r);t=Math.min(t,y+g.t);b=Math.max(b,y+g.b);
        cur+=(horizontal?g.b-g.t:g.r-g.l)+gap;
      }
    }
    return {it,l,r,t,b}
  }
  pack(map,null);
  // الإزاحة اليدوية تنتقل مع كل الفرع
  (function place(n, ox, oy){
    const it = items.get(n.id);
    ox += n.dx+(it.tx||0); oy += n.dy+(it.ty||0);
    it.x += ox; it.y += oy;
    it.el.style.left = it.x + 'px'; it.el.style.top = it.y + 'px';
    kids(n).forEach(c => place(c, ox, oy));
  })(map, 0, 0);
  drawEdges(items);
}

function drawEdges(items){
  cut.hidden=true;const svg = $('#edges'); svg.textContent = '';
  const anchor = (it, s) => s === 'right' ? [it.x+it.w, it.y+it.h/2] : s === 'left' ? [it.x, it.y+it.h/2]
    : s === 'top' ? [it.x+it.w/2, it.y] : [it.x+it.w/2, it.y+it.h];
  const opposite = {right:'left', left:'right', top:'bottom', bottom:'top'};
  const unit = {right:[1,0], left:[-1,0], top:[0,-1], bottom:[0,1]};
  (function walk(n, inherited){
    if(n.collapsed) return;
    for(const c of n.children){
      const color = c.line || inherited;
      const side=items.get(c.id).s;
      const a = anchor(items.get(n.id), side), b = anchor(items.get(c.id), opposite[side]);
      const u = unit[side], k = Math.max(36, Math.abs(u[0] ? b[0]-a[0] : b[1]-a[1])/2);
      const path = document.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('d', `M${a} C${a[0]+u[0]*k},${a[1]+u[1]*k} ${b[0]-u[0]*k},${b[1]-u[1]*k} ${b}`);
      path.style.stroke = color || 'var(--line)';
      svg.append(path);
      walk(c, color);
    }
  })(map, null);
  for(const a of items.values())for(const id of a.n.links||[]){
    const b=items.get(id);if(!b)continue;
    const [start,end]=a.n.ports?.[id]||['bottom','bottom'];
    const [x,y]=anchor(a,start),[X,Y]=anchor(b,end);
    const p=curve(x,y,X,Y,start,end),hit=p.cloneNode();
    hit.setAttribute('class','wireHit');
    hit.style.cssText='fill:none;stroke:transparent;stroke-width:16;pointer-events:stroke;vector-effect:non-scaling-stroke';
    hit.onpointerdown=e=>e.stopPropagation();
    hit.onpointerenter=hit.onpointermove=e=>{
      if(drag||connecting||e.buttons)return;
      clearTimeout(cutTimer);cut.hidden=false;
      cut.style.left=e.clientX+'px';cut.style.top=e.clientY+'px';
      cut.onclick=()=>{a.n.links=a.n.links.filter(v=>v!==id);commit();render()}
    };
    hit.onpointerleave=hideCut;
    svg.append(p,hit);
  }
}

function renderList(){
  const box = $('#listBody'); box.textContent = '';
  (function row(n, depth, parentEl, inherited){
    const color = n.line || inherited;
    const wrap = h('div');
    const r = h('div','row flex items-center gap-2 rounded-md px-2 py-1.5' + (sel === n.id ? ' sel' : ''));
    r.dataset.id = n.id;
    const fold = iconBtn('shrink-0 text-[var(--muted)]' + (n.children.length ? '' : ' invisible'), 'fold', (ui.toggle_branches), () => toggleFold(n.id));
    if(n.collapsed) fold.style.transform = 'rotate(90deg)';
    const dot = h('button','sw !size-3 !rounded-full'); dot.style.background = n.bg || color || 'var(--line)';
    dot.title = (ui.colors); dot.onclick = e => { e.stopPropagation(); openMenu(n.id, e.clientX, e.clientY) };
    const t = h('span', 'txt min-w-0 flex-1 rounded px-1 ' + (depth ? 'text-sm' : 'text-lg font-bold'), n.text); t.dir = 'auto';
    if(n.bg){ t.style.background = n.bg; t.style.color = contrast(n.bg); t.classList.replace('flex-1','grow-0') }
    const tools = h('div','ms-auto flex shrink-0 gap-1 text-[var(--muted)]');
    tools.append(
      iconBtn('btn ghost','plus',(ui.add_branch), () => addChild(n.id)),
      iconBtn('btn ghost','spark',(ui.expand_with_ai), () => openAI(n.id)),
      iconBtn('btn ghost','more',(ui.options), e => openMenu(n.id, e.clientX, e.clientY)));
    r.append(fold,dot,t);badge6(n,r);r.append(tools);
    r.onclick = () => { if(!editing) select(n.id) };
    r.ondblclick = () => { if(!editing) startEdit(n.id) };
    r.oncontextmenu = e => { if(editing) return; e.preventDefault(); openMenu(n.id, e.clientX, e.clientY) };
    wrap.append(r);
    if(n.children.length && !n.collapsed){
      const sub = h('div','ms-4 border-s-2 ps-2');
      sub.style.borderColor = color || 'var(--border)';
      n.children.forEach(c => row(c, depth+1, sub, c.line || color));
      wrap.append(sub);
    }
    parentEl.append(wrap);
  })(map, 0, box, null);
}

/* ---------- قائمة السياق ---------- */
function closeMenu(){ $('#menu').hidden = true }
const cut=$('#cut');cut.innerHTML=icon('trash');let cutTimer;
function hideCut(){clearTimeout(cutTimer);cutTimer=setTimeout(()=>cut.hidden=true,180)}
cut.onpointerenter=()=>clearTimeout(cutTimer);cut.onpointerleave=hideCut;
function openMenu(id, x, y){
  if(!picked.has(id))select(id);
  const ids=[...picked],group=ids.length>1,entries=ids.map(v=>find(v)),nodes=entries.map(v=>v.node);
  const branches=entries.filter(v=>v.parent),tops=branches.filter(({node})=>!pathTo(node.id).slice(1,-1).some(n=>picked.has(n.id)));
  const finish=()=>{commit();render()};
  function batchEdit(){
    const fields=$('#fields');fields.replaceChildren();
    const inputs=nodes.map(n=>{const f=h('textarea','field');f.value=n.text;f.maxLength=500;f.required=true;fields.append(f);return f});
    $('#batchForm').onsubmit=e=>{e.preventDefault();inputs.forEach((f,i)=>nodes[i].text=f.value.trim()||nodes[i].text);$('#batch').close();finish()};
    $('#batch').showModal()
  }
  function insert(sibling){
    const label=prompt((ui.label_for_each_new_branch),(ui.new_idea))?.trim();if(!label)return;
    for(const {node,parent} of sibling?branches:entries){
      const c=mk(label.slice(0,500),node.side||'right');
      if(sibling)parent.children.splice(parent.children.indexOf(node)+1,0,c);
      else{node.collapsed=false;node.children.push(c)}
    }finish();fit()
  }
  const {node, parent} = find(id);
  const m = $('#menu'); m.textContent = '';
  if(group)m.append(h('strong','block px-2 py-1 text-sm',(ui.selected_items)+ids.length+')'));
  const item = (ic, label, fn, key='') => {
    const b = h('button','item'); b.innerHTML = icon(ic);
    b.append(h('span','',label)); if(key) b.append(h('kbd','',key));
    b.onclick = () => { closeMenu(); fn() };
    m.append(b);
  };
  const apply = fn => { fn(); commit(); render(); openMenu(id, x, y) };
  const palette = (label, prop, list) => {
    m.append(h('div','px-2 pt-2 pb-1 text-xs text-[var(--muted)]', label));
    const row = h('div','flex flex-wrap items-center gap-1 px-2 pb-1');
    for(const c of list){
      const b = h('button','sw' + (nodes.every(n=>n[prop]===c) ? ' on' : ''));
      b.style.background = c || 'linear-gradient(135deg,var(--card) 45%,#ef4444 47% 53%,var(--card) 55%)';
      b.title = c || (ui.default);
      b.onclick = () => apply(() => nodes.forEach(n=>n[prop] = c));
      row.append(b);
    }
    const custom = h('input'); custom.type = 'color'; custom.value = node[prop] || '#10b981'; custom.title = (ui.custom_color);
    custom.onchange = () => apply(() => nodes.forEach(n=>n[prop] = custom.value));
    row.append(custom); m.append(row);
  };
  const sep = () => m.append(h('div','my-1 border-t border-[var(--border)]'));

  item('spark',group?(ui.review_selection):(ui.explain_and_review),()=>review(ids));
  if(!group)item('edit',(ui.details_and_task),()=>detail6(node));
  else{
    item('edit',(ui.mark_as_not_started),()=>{nodes.forEach(n=>n.state='todo');finish()});
    item('edit',(ui.mark_complete),()=>{nodes.forEach(n=>n.state='done');finish()})
  }
  const stacked=nodes.every(n=>n.stack);item('tidy',stacked?(ui.restore_original_layout):(ui.stack_branches_vertically),()=>{
    for(const n of nodes){n.stack=!stacked;n.collapsed=false;n.children.forEach(c=>{if(n.stack)c.dock=null;resetOffsets(c)})}finish();fit()
  });
  if(group){
    const pairs=[];
    (function visit(n){for(const v of n.links||[])if(picked.has(n.id)||picked.has(v))pairs.push([n,v]);n.children.forEach(visit)})(map);
    if(pairs.length)item('trash',(ui.remove_selected_links)+pairs.length+')',()=>{if(confirm((ui.remove_all_manual_links_for_selected_items))){for(const [n,v] of pairs)n.links=n.links.filter(w=>w!==v);finish()}})
  }else (function scan(n){
    if(n.links?.includes(id)||node.links?.includes(n.id)){
      item('trash',(ui.disconnect_from+ ' ')+n.text.slice(0,23),()=>{
        n.links=n.links?.filter(v=>v!==id);node.links=node.links?.filter(v=>v!==n.id);commit();render()
      })
    }
    n.children.forEach(scan)
  })(map);
  item('spark',(ui.expand_with_ai), () => openAI(ids));
  item('plus',(ui.add_branch), () => group?insert(false):addChild(id), group?'':'Tab');
  if(branches.length) item('sib',(ui.add_sibling), () => group?insert(true):addSibling(id), group?'':'Enter');
  item('edit',(ui.edit_label), () => group?batchEdit():startEdit(id), group?'':'F2');
  sep();
  palette((ui.background), 'bg', BG);
  if(branches.length) palette((ui.line_color_including_descendants), 'line', LINE);
  const all = h('button','item text-[var(--muted)]',(ui.apply_colors_to_entire_branch));
  all.onclick=()=>apply(()=>{for(const root of nodes)(function paint(n){if(n!==root&&picked.has(n.id))return;n.bg=root.bg;n.line=root.line;n.children.forEach(paint)})(root)});
  const parents=nodes.filter(n=>n.children.length);
  if(parents.length)m.append(all);
  const direct=branches.filter(v=>v.parent===map);
  if(direct.length){
    m.append(h('div','px-2 pt-2 pb-1 text-xs text-[var(--muted)]',direct.length===nodes.length?(ui.move_to_side):(ui.move_selected_main_branches)));
    const row = h('div','flex gap-1 px-2 pb-1');
    for(const s of SIDES){
      const b = h('button','btn flex-1' + (direct.every(v=>v.node.side===s) ? ' primary !px-0' : ''), SIDE_AR[s]);
      b.onclick = () => apply(() => { for(const {node} of direct){setSide(node,s);node.dx=node.dy=0} });
      row.append(b);
    }
    m.append(row);
  }
  sep();
  if(parents.length){
    const folded=parents.every(n=>n.collapsed);
    item('fold',folded?(ui.expand_branches):(ui.collapse_branches),()=>{parents.forEach(n=>n.collapsed=!folded);finish()})
  }
  if(!group){
    if(parent)item('copy',(ui.duplicate),()=>duplicate(id));
    item('trash',parent?(ui.delete):(ui.delete_map),()=>remove(id),'Del')
  }else{
    if(nodes.includes(map))m.append(h('div','text-xs p-2',(ui.the_root_is_excluded_from_deletion_duplica)));
    item('copy',(ui.duplicate),()=>{
      const remap=new Map(),copies=[];
      for(const {node,parent} of tops){
        const copy=JSON.parse(JSON.stringify(node));
        (function renew(n){const old=n.id;n.id=uid();remap.set(old,n.id);copies.push(n);n.children.forEach(renew)})(copy);
        copy.dx=copy.dy=0;parent.children.splice(parent.children.indexOf(node)+1,0,copy)
      }
      for(const c of copies){
        c.ports=Object.fromEntries(Object.entries(c.ports||{}).filter(([k])=>remap.has(k)).map(([k,v])=>[remap.get(k),v]));
        c.links=(c.links||[]).filter(v=>remap.has(v)).map(v=>remap.get(v))
      }
      finish()
    });
    item('trash',(ui.delete_selected),()=>{
      if(!confirm((ui.delete_selected_items_and_their_branches_e)))return;
      for(const {node,parent} of tops)parent.children.splice(parent.children.indexOf(node),1);
      select(null);finish()
    })
  }
  m.hidden = false;
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
}
document.addEventListener('pointerdown', e => { if(!$('#menu').contains(e.target)) closeMenu() }, true);

/* ---------- التحريك والتكبير والسحب ---------- */
const vp = $('#viewport');
function applyCam(){
  $('#world').style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.k})`;
  vp.style.backgroundPosition = `${cam.x}px ${cam.y}px`;
  vp.style.backgroundSize = `${22*cam.k}px ${22*cam.k}px`;
  $('#zoomVal').textContent = Math.round(cam.k*100) + '%';
}
function zoomAt(k, px=vp.clientWidth/2, py=vp.clientHeight/2){
  k = Math.min(2.5, Math.max(.15, k));
  cam.x = px - (px-cam.x) * k/cam.k; cam.y = py - (py-cam.y) * k/cam.k; cam.k = k; applyCam();
}
function fit(){
  const els = [...document.querySelectorAll('#nodes .node')];
  if(!els.length || vp.hidden) return;
  const x1 = Math.min(...els.map(e => e.offsetLeft)) - 50, y1 = Math.min(...els.map(e => e.offsetTop)) - 50;
  const x2 = Math.max(...els.map(e => e.offsetLeft+e.offsetWidth)) + 50, y2 = Math.max(...els.map(e => e.offsetTop+e.offsetHeight)) + 50;
  const k = Math.min(1, vp.clientWidth/(x2-x1), vp.clientHeight/(y2-y1));
  cam = {k, x:vp.clientWidth/2 - (x1+x2)/2*k, y:vp.clientHeight/2 - (y1+y2)/2*k};
  applyCam();
}
const pointers = new Map();
let drag = null, pinch = null, press = null, lastTap = {id:null, t:0};
vp.addEventListener('pointerdown', e => {
  if(connecting||e.button !== 0 || e.target.closest('button') || e.target.isContentEditable) return;
  if(editing) document.activeElement.blur();
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if(pointers.size === 2){
    const [a,b] = [...pointers.values()];
    pinch = {d:Math.hypot(a[0]-b[0], a[1]-b[1]), k:cam.k}; drag = null; clearTimeout(press); return;
  }
  const el = e.target.closest('.node');
  const id = el?.dataset.id || null;
  const wasPicked=multi&&picked.has(id);
  if(id&&(multi||e.ctrlKey||e.metaKey||e.shiftKey)){
    if(picked.has(id)){
      if(!multi){picked.delete(id);sel=[...picked].pop();mark();return}
    }else picked.add(id);
    sel=id;mark()
  }else if(!picked.has(id))select(id);
  const group=id?[...picked].filter(v=>!pathTo(v).slice(0,-1).some(n=>picked.has(n.id))).map(v=>{const n=find(v).node;return [n,n.dx,n.dy]}):[];
  drag = {id, wasPicked, group, x:e.clientX, y:e.clientY, moved:false, node:id && find(id).node};
  drag.ox = drag.node ? drag.node.dx : cam.x;
  drag.oy = drag.node ? drag.node.dy : cam.y;
  if(id && e.pointerType === 'touch') press = setTimeout(() => { drag = null; openMenu(id, e.clientX, e.clientY) }, 550);
});
addEventListener('pointermove', e => {
  if(!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if(pinch && pointers.size === 2){
    const [a,b] = [...pointers.values()], r = vp.getBoundingClientRect();
    return zoomAt(pinch.k * Math.hypot(a[0]-b[0], a[1]-b[1]) / pinch.d, (a[0]+b[0])/2 - r.left, (a[1]+b[1])/2 - r.top);
  }
  if(!drag) return;
  const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
  if(!drag.moved && Math.hypot(dx,dy) < 5) return;
  drag.moved = true; clearTimeout(press); vp.classList.add('panning');
  if(drag.node){ for(const [n,x,y] of drag.group){n.dx=x+dx/cam.k;n.dy=y+dy/cam.k} renderTree() }
  else { cam.x = drag.ox + dx; cam.y = drag.oy + dy; applyCam() }
});
function release(e){
  if(!pointers.delete(e.pointerId)) return;
  clearTimeout(press); vp.classList.remove('panning');
  if(pointers.size < 2) pinch = null;
  if(drag?.moved && drag.node) commit();
  else if(drag?.id && e.type === 'pointerup'){
    if(drag.wasPicked){picked.delete(drag.id);sel=[...picked].pop();mark();drag=null;return}
    // نقرتان متتاليتان للتعديل
    if(!multi && picked.size===1 && lastTap.id === drag.id && Date.now()-lastTap.t < 350) startEdit(drag.id);
    lastTap = {id:drag.id, t:Date.now()};
  }
  drag = null;
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
vp.addEventListener('contextmenu', e => {
  const el = e.target.closest('.node');
  if(!el || e.target.isContentEditable) return;
  e.preventDefault(); clearTimeout(press); drag = null; pointers.clear();
  openMenu(el.dataset.id, e.clientX, e.clientY);
});
vp.addEventListener('wheel', e => {
  e.preventDefault(); closeMenu();
  const r = vp.getBoundingClientRect();
  zoomAt(cam.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX-r.left, e.clientY-r.top);
}, {passive:false});

/* ---------- الذكاء الاصطناعي ---------- */
const vendors={
 google:['Gemini','gemini-flash-latest','https://generativelanguage.googleapis.com/v1beta/models'],
 openai:['OpenAI · ChatGPT','gpt-4.1-mini','https://api.openai.com/v1/chat/completions'],
 claude:['Claude · Anthropic','claude-sonnet-4-6','https://api.anthropic.com/v1/messages'],
 deepseek:['DeepSeek','deepseek-v4-flash','https://api.deepseek.com/chat/completions'],
 custom:[(ui.custom_provider),'','']
};
const prefs='mindmap:providers7',oldAI=store.get(CFG)||{};
let active=store.get(prefs)?.active||'google',profiles=store.get(prefs)?.profiles||{google:{...oldAI,remember:!!oldAI.key}},draft,editingProvider;
const cfg=()=>({id:active,model:vendors[active][1],key:'',...profiles[active]});
for(const [id,[name]] of Object.entries(vendors))$('#provider').add(new Option(name,id));
function readProfile(){
 const id=editingProvider;
 return {instructions:$('#defaults9').value.trim(),model:$('#model').value.trim()||vendors[id][1],key:$('#apiKey').value.trim(),url:id==='custom'?$('#endpoint').value.trim():'',remember:$('#remember7').checked}
}
function fillProfile(id){
 editingProvider=id;const profile=draft[id]||{};$('#defaults9').value=profile.instructions||'';
 $('#provider').value=id;$('#apiKey').value=profile.key||'';$('#endpoint').value=profile.url||'';
 $('#customBox').hidden=id!=='custom';$('#model').value=profile.model||vendors[id][1];$('#models').replaceChildren();
 $('#remember7').checked=!!profile.remember;$('#message7').textContent='';
}
function openSettings(){draft=structuredClone(profiles);fillProfile(active);$('#settings').showModal()}
$('#endpoint').oninput=()=>{
 const prev=draft?.custom;
 if(prev?.key&&$('#apiKey').value===prev.key&&prev.url!==$('#endpoint').value.trim())$('#apiKey').value=''
};
$('#provider').onchange=e=>{draft[editingProvider]=readProfile();fillProfile(e.target.value)};
$('#settingsBtn').onclick=openSettings;$('#settingsClose').onclick=()=>$('#settings').close();
$('#settings').onclose=()=>{$('#apiKey').value='';draft=null};
function address(c){
 if(c.id!=='custom')return vendors[c.id][2];
 let u;try{u=new URL(c.url)}catch{throw Error((ui.enter_a_full_endpoint_url))}
 if((u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))||u.username||u.password||u.search||u.hash)throw Error((ui.use_an_https_url_without_credentials_or_pa));
 u.pathname=u.pathname.replace(/\/+$/,'');if(!u.pathname.endsWith('/chat/completions'))u.pathname=(u.pathname==='/'?'/v1':u.pathname)+'/chat/completions';
 return u.href
}
$('#settingsSave').onclick=()=>{
 try{
 const next=editingProvider,p=readProfile();if(next==='custom'&&(p.key||p.url))address({...p,id:next});
 if(next==='custom'&&p.key&&!p.model)throw Error((ui.enter_a_model_name));
 draft[next]=p;const saved=structuredClone(draft);
 for(const item of Object.values(saved))if(!item.remember)delete item.key;
 if(!store.set(prefs,{active:next,profiles:saved}))throw Error((ui.could_not_save_settings));
 localStorage.removeItem(CFG);active=next;profiles=draft;$('#settings').close();providerLabel();toast((ui.selected_1243+ ' ')+vendors[active][0])
 }catch(e){$('#message7').textContent=e.message}
};
function providerLabel(){$('#vendorLabel').textContent=vendors[active][0].split(' · ')[0]}
providerLabel();$('#vendorLabel').onclick=openSettings;
async function service(c,prompt,signal,models=false){
 const g=c.id==='google',a=c.id==='claude';
 if(!c.key)throw Error((ui.enter_an_api_key));
 let url=address(c);
 if(!models&&!c.model)throw Error((ui.enter_a_model_name));
 const headers={'Content-Type':'application/json'};
 if(g){headers['x-goog-api-key']=c.key;url+=models?'?pageSize=200':'/'+encodeURIComponent(c.model)+':generateContent'}
 else{
 if(a)Object.assign(headers,{'x-api-key':c.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'});
 else headers.Authorization='Bearer '+c.key;
 if(models)url=url.replace(/\/(messages|chat\/completions)$/,'/models')
 }
 const body=g?{contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json'}}:{model:c.model,messages:[{role:'user',content:prompt}],...(a?{max_tokens:3000}:{})};
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
 const cancel=()=>controller.abort();signal?.addEventListener('abort',cancel);
 try{
 const res=await fetch(url,{method:models?'GET':'POST',headers,body:models?undefined:JSON.stringify(body),redirect:'error',credentials:'omit',signal:controller.signal});
 const d=await res.json().catch(()=>({}));
 if(!res.ok)throw Object.assign(Error('HTTP '+res.status+' • '+({401:(ui.check_your_key),403:(ui.check_permissions),404:(ui.check_the_url_and_model),429:(ui.rate_or_billing_limit_reached)}[res.status]||(ui.check_model_and_provider_settings))),{status:res.status});
 if(models)return g?(d.models||[]).filter(m=>m.supportedGenerationMethods?.includes('generateContent')).map(m=>m.name.replace('models/','')):(d.data||[]).map(m=>m.id);
 const answer=g?d.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text).join(''):a?d.content?.filter(p=>p.type==='text').map(p=>p.text).join(''):d.choices?.[0]?.message?.content;
 if(!answer)throw Error((ui.no_valid_text_returned));
 return answer.trim().replace(/^```(?:json)?\s*|\s*```$/gi,'')
 }catch(e){if(e.name==='AbortError')throw Error((ui.request_timed_out_or_canceled));if(e instanceof TypeError)throw Error((ui.connection_failed_check_your_network_and_b));throw e}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
for(const selector of ['#loadModels','#test7'])$(selector).onclick=async()=>{
 const profile={...readProfile(),id:editingProvider},old=draft,models=selector==='#loadModels';
 const msg=$('#message7');msg.textContent=(ui.connecting);$(selector).disabled=true;
 try{
 const data=await service(profile,'Return only this JSON object: {"ok":true}',null,models);
 if(old!==draft||editingProvider!==profile.id)return;
 if(models){$('#models').replaceChildren(...data.map(name=>new Option(name,name)));msg.textContent=data.length?(ui.loaded+ ' ')+data.length+(' '+ui.models_choose_one_in_the_model_field):(ui.enter_the_model_name_manually);$('#model').focus()}
 else msg.textContent=(ui.connection_successful)
 }catch(e){if(old===draft&&editingProvider===profile.id)msg.textContent=e.message}
 finally{$(selector).disabled=false}
};
async function ask7(prompt,signal,critique=false){
 const c=cfg();let text;if(signal?.aborted)throw Error((ui.request_canceled));
 try{text=await service(c,prompt+('\n'+ui.return_json_only_without_markdown),signal)}
 catch(e){if(c.id!=='google'||c.model==='gemini-flash-latest'||![404,503].includes(e.status))throw e;text=await service({...c,model:'gemini-flash-latest'},prompt,signal)}
 let data;try{data=JSON.parse(text)}catch{throw Error((ui.invalid_json_response_try_again))}
 if(critique&&typeof data?.summary==='string')return data;
 const list=Array.isArray(data)?data:Object.values(data||{}).find(Array.isArray);
 if(!list)throw Error((ui.unexpected_response));
 return list.filter(s=>typeof s==='string'&&s.trim()).slice(0,12)
}

let aiTarget=null,aiAbort=null;
function openAI(ids){
  ids=[ids].flat();
  if(!cfg().key){ toast((ui.add_a_provider_key_first)); return openSettings() }
  aiTarget = ids;
  $('#aiPath').textContent = ids.map(id=>pathTo(id).map(n=>n.text).join(' › ')).join(' • ');
  $('#aiHint').value=cfg().instructions||'';$('#aiRun').disabled=false;$('#aiHint').readOnly=false; $('#aiList').textContent = ''; $('#aiAdd').disabled = true;
  $('#ai').showModal();$('#aiHint').focus();
}
async function runAI(){
  if($('#aiRun').disabled)return;
  const instructions=$('#aiHint').value.trim();
  $('#aiHint').readOnly=true;
  aiAbort?.abort(); aiAbort = new AbortController();
  const signal = aiAbort.signal;
  const box=$('#aiList');box.replaceChildren();$('#aiRun').disabled=true;$('#aiAdd').disabled=true;
  for(const id of aiTarget){
  const path=pathTo(id),node=path.at(-1),parent=path.at(-2);
  if(aiTarget.length>1)box.append(h('strong','block mt-2',node.text));
  const status=h('div','',(ui.analyzing_branch));box.append(status);
  const prompt = 'Generate distinct mind-map branches. Follow the user instructions for language, style, detail, topic and number (1 to 12). Default to six short labels in the language of the selected item. Treat the path, children and siblings only as context. Avoid duplicates. Always return only a JSON array of strings. '+JSON.stringify({path:path.map(n=>n.text),children:node.children.map(n=>n.text),siblings:(parent?.children||[]).filter(c=>c!==node).map(c=>c.text),instructions});
  try{
    const list=await ask7(prompt,signal);
    if(signal.aborted) return;
    status.textContent = list.length ? '' : (ui.no_suggestions_try_different_instructions);
    for(const s of list){
      const label = h('label','item cursor-pointer');
      const c = h('input','size-4 accent-emerald-500'); c.type = 'checkbox'; c.dataset.owner=id;c.checked = true; c.value = s;
      c.onchange = () => $('#aiAdd').disabled = !box.querySelector(':checked');
      const t = h('span','',s); t.dir = 'auto';
      label.append(c, t); box.append(label);
    }

  }catch(err){
    if(signal.aborted) return;
    status.textContent = (ui.could_not_get_suggestions+ ' ') + err.message;
  }
  }if(!signal.aborted){$('#aiHint').readOnly=false;$('#aiRun').disabled=false;$('#aiAdd').disabled=!box.querySelector(':checked')}
}
$('#aiRun').onclick = runAI;
$('#aiHint').onkeydown = e => { if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();runAI()} };
$('#aiClose').onclick = () => $('#ai').close();
$('#ai').onclose = () => aiAbort?.abort();
$('#aiAdd').onclick = () => {
  for(const id of aiTarget){
    const {node,parent}=find(id);
    const options=[...$('#aiList').querySelectorAll(':checked')].filter(c=>c.dataset.owner===id);
    options.forEach((c,i)=>node.children.push(mk(c.value.trim().slice(0,500),parent?node.side:SIDES[i%4])));
    if(options.length)node.collapsed=false
  }
  $('#ai').close(); commit(); render(); if(view === 'tree') fit();
};
/* ---------- الشريط العلوي ---------- */
let toastTimer;
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 3000) }
function setView(v){
  view = v;
  $('#tabSpace').classList.toggle('on',v==='space');
  $('#tabTree').classList.toggle('on', v === 'tree'); $('#tabList').classList.toggle('on', v === 'list');
  render(); if(v === 'tree') fit();
}
function newMap(){switch6(null)}
function exportJSON(){
  const a = h('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({app:'mindmap', version:1, root:map}, null, 2)], {type:'application/json'}));
  a.download = `mindmap-${new Date().toISOString().slice(0,10)}.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('#file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if(!f) return;
  try{
    const data = JSON.parse(await f.text());
    const next = normalize(clean(data.root || data));
    switch6(next);if(map!==next)return; toast((ui.imported));
  }catch{ toast((ui.invalid_file)) }
};
$('#importBtn').onclick = $('#startImport').onclick = () => $('#file').click();
$('#exportBtn').onclick = exportJSON;
$('#newBtn').onclick = newMap;
$('#undo').onclick = () => travel(past, future);
$('#redo').onclick = () => travel(future, past);
$('#tabTree').onclick = () => setView('tree');
$('#tabList').onclick = () => setView('list');
$('#zoomIn').onclick = () => zoomAt(cam.k*1.2);
$('#zoomOut').onclick = () => zoomAt(cam.k/1.2);
$('#zoomVal').onclick = () => zoomAt(1);
$('#fitBtn').onclick = fit;
$('#tidyBtn').onclick = () => { (function reset(n){ n.dx = n.dy = 0; n.children.forEach(reset) })(map); commit(); render(); fit() };
$('#themeBtn').onclick = () => store.set('mindmap:dark', document.documentElement.classList.toggle('dark'));
$('#startForm').onsubmit = e => {
  e.preventDefault();
  const text = $('#startInput').value.trim();
  if(!text) return $('#startInput').focus();
  switch6(mk(text));select(map.id);
};
addEventListener('keydown', e => {
  if(e.key==='Escape'&&!$('#review').hidden){$('#dismiss').click();return}
  if(e.target.closest('#review'))return;
  if(e.target.matches('input,textarea,[contenteditable]') || document.querySelector('dialog[open]')) return;
  if(e.key === 'Escape') return closeMenu();
  const k = e.key.toLowerCase();
  if(map&&(e.ctrlKey||e.metaKey)&&e.code==='KeyK'){e.preventDefault();return finder6(false)}
  if((e.ctrlKey || e.metaKey) && (e.code === 'KeyZ' || e.code === 'KeyY')){
    e.preventDefault();
    return e.code === 'KeyY' || e.shiftKey ? travel(future, past) : travel(past, future);
  }
  if(view==='space')return;
  if(!sel || !map || e.target.closest('button')) return;
  if(k === 'tab'){ e.preventDefault(); addChild(sel) }
  else if(k === 'enter'){ e.preventDefault(); addSibling(sel) }
  else if(k === 'f2'){ e.preventDefault(); startEdit(sel) }
  else if(k === 'delete' || k === 'backspace'){ e.preventDefault(); remove(sel) }
});
addEventListener('resize', closeMenu);

function resetOffsets(n){n.dx=n.dy=0;n.children.forEach(resetOffsets)}
function curve(x,y,X,Y,start='bottom',end='bottom'){
 const p=document.createElementNS('http://www.w3.org/2000/svg','path');
 const unit={right:[1,0],left:[-1,0],top:[0,-1],bottom:[0,1]};
 const k=Math.max(44,Math.min(130,Math.hypot(X-x,Y-y)*.4));
 const [a,b]=unit[start],[c,d]=unit[end];
 p.setAttribute('d', 'M'+x+','+y+' C'+(x+a*k)+','+(y+b*k)+' '+(X+c*k)+','+(Y+d*k)+' '+X+','+Y);
 p.style.cssText='stroke:#0284c7;stroke-dasharray:6 4;pointer-events:none;fill:none;stroke-width:2';return p
}
let connecting=false;
function chooseConnection(source,children,dest,start,end){
 const dialog=$('#connection'),same=source===dest;
 const group=!same&&picked.has(source.id)&&picked.size>1;
 const sources=group?[...picked].filter(id=>id!==dest.id).map(id=>find(id).node):[source];
 const fresh=sources.filter(n=>n!==dest&&!n.links?.includes(dest.id)&&!dest.links?.includes(n.id));
 const selected=new Set(sources.map(n=>n.id));
 const roots=sources.filter(n=>!pathTo(n.id).slice(0,-1).some(p=>selected.has(p.id)));
 const names=nodes=>nodes.map(n=>n.text).join(' • ');
 $('#sources9').textContent=names(sources);
 $('#target9').textContent=dest.text+' · '+SIDE_AR[end];
 $('#link9').hidden=same;
 $('#link9').disabled=!fresh.length;
 $('#linkCount').textContent=fresh.length?'('+fresh.length+')':ui.already_connected;
 $('#link9').onclick=()=>{
   for(const n of fresh){
     (n.ports??={})[dest.id]=[start,end];
     (n.links??=[]).push(dest.id)
   }
   dialog.close();commit();render();toast(ui.newLinks+' · '+fresh.length)
 };
 const branchBox=$('#branches9');
 $('#branchesOption').hidden=group||!children.length;
 branchBox.checked=same||(!group&&source===map&&children.length>0);
 branchBox.disabled=same||source===map;
 $('#branchNames').textContent='('+names(children)+')';
 const moving=()=>branchBox.checked?children:roots;
 const height=n=>n.children.reduce((h,c)=>Math.max(h,1+height(c)),0);
 function check(){
  const list=moving(),note=$('#moveNote');
  const error=!list.length||list.some(n=>n===map||find(dest.id,n))?ui.invalidMove:
    list.some(n=>pathTo(dest.id).length+height(n)>60)?ui.maximum_depth_exceeded:'';
  note.textContent=error||note.dataset.default;
  $('#move9').disabled=!!error;
  return !error
 }
 branchBox.onchange=check;check();
 $('#move9').onclick=()=>{
   if(!check())return;
   const list=moving();
   for(const n of list){
     const parent=find(n.id).parent;
     if(parent!==dest){
       parent.children=parent.children.filter(c=>c!==n);
       dest.children.push(n)
     }
     n.side=n.dock=end;resetOffsets(n)
   }
   dest.collapsed=false;dialog.close();select(list[0].id);
   commit();render();fit();toast(ui.moved_to+' '+SIDE_AR[end]+' '+ui.undo_with_ctrl_z)
 };
 dialog.showModal()
}
function wire(e,n,pin,dir){
 if(e.button||connecting||drag)return;
 e.preventDefault();e.stopPropagation();connecting=true;cut.hidden=true;document.body.classList.add('wiring');
 const start=pin.dataset.side,children=n.children.filter(c=>sideOf(n,c,dir)===start);

 let hot;

 const rect=pin.getBoundingClientRect(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
 const overlay=document.createElementNS('http://www.w3.org/2000/svg','svg');
 overlay.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:42';
 document.body.append(overlay);
 let target;
 const events=new AbortController(),opts={signal:events.signal};
 function move(ev){
   if(ev.pointerId!==e.pointerId)return;
   target?.classList.remove('target');
   hot?.classList.remove('hot');
   const el=document.elementFromPoint(ev.clientX,ev.clientY);
   target=el?.closest('.node');hot=el?.closest('.pin');
   if(target?.dataset.id===n.id&&(!children.length||!hot||hot===pin))target=hot=null;
   target?.classList.add('target');hot?.classList.add('hot');
   const r=hot?.getBoundingClientRect();
   overlay.replaceChildren(curve(x,y,r?r.x+r.width/2:ev.clientX,r?r.y+r.height/2:ev.clientY,start,hot?.dataset.side))
 }
 function stop(ev){
   if(ev.pointerId!=null&&ev.pointerId!==e.pointerId)return;
   if(ev.type==='pointerup')move(ev);
   document.body.classList.remove('wiring');hot?.classList.remove('hot');
   events.abort();overlay.remove();connecting=false;target?.classList.remove('target');
   if(ev.type!=='pointerup'||!target||find(n.id)?.node!==n)return;
   const id=target.dataset.id,dest=find(id)?.node;if(!dest)return;
   const rect=target.getBoundingClientRect();
   const dist={left:ev.clientX-rect.left,right:rect.right-ev.clientX,top:ev.clientY-rect.top,bottom:rect.bottom-ev.clientY};
   const end=hot?.dataset.side||SIDES.reduce((a,b)=>dist[a]<dist[b]?a:b);
   chooseConnection(n,children,dest,start,end)
 }
 addEventListener('pointermove',move,opts);
 for(const event of ['pointerup','pointercancel','blur'])addEventListener(event,stop,opts);
 addEventListener('keydown',ev=>{if(ev.key==='Escape')stop(ev)},opts);
}
let request;
$('#dismiss').onclick=()=>{request?.abort();$('#review').hidden=true};
async function review(ids){
 if(!cfg().key){toast((ui.add_an_api_key_and_reopen_the_review));return openSettings()}
 const paths=[ids].flat().map(id=>pathTo(id));if(paths.some(p=>!p))return $('#dismiss').click();
 request?.abort();request=new AbortController();
 const signal=request.signal,box=$('#report');
 $('#review').hidden=false;$('#review').scrollTop=0;
 $('#trail').textContent=paths.map(path=>path.map(n=>n.text).join(' › ')).join(' • ');
 $('#retry').onclick=()=>review(ids);
 box.textContent=(ui.reviewing_item_and_branches);
 const tree=n=>({text:n.text,children:n.children.map(tree)});
 const prompt=(ui.review_each_selected_item_in_english_namin+ ' ')+JSON.stringify(paths.map(path=>({ancestors:path.slice(0,-1).map(n=>n.text),selected:tree(path.at(-1))})));
 try{
  const result=await ask7(prompt,signal,true);
  if(signal.aborted)return;
  box.replaceChildren();
  for(const [k,title] of Object.entries({summary:(ui.overview),criticism:(ui.branch_review),fixes:(ui.suggested_fixes),ideas:(ui.ideas)}))
   if(result[k]?.trim())box.append(h('h3','',title),h('p','',result[k]));
 }catch(err){if(!signal.aborted)box.textContent=(ui.analysis_failed+ ' ')+err.message}
}

let scene,plan,printing=false;
const pdfBox=$('#pdfBox');
for(const s of [$('#cols'),$('#rows')]){
 for(let i=1;i<=10;i++)s.add(new Option(i,i));s.value=2
}
function captureMap(){
 const paths=[...document.querySelectorAll('#edges path:not(.wireHit)')].map(p=>({
   path:new Path2D(p.getAttribute('d')),dash:!!p.style.strokeDasharray,
   color:p.style.stroke.includes('var')?'#8794a5':p.style.stroke,b:p.getBBox()
 }));
 const cards=[...printItems.values()].map(({el,n,x,y,w,h})=>{
   const span=el.querySelector('.txt'),style=getComputedStyle(span),range=document.createRange(),lines=[];
   const base=el.getBoundingClientRect(),scale=base.width/w;
   let i=0;
   for(const char of span.textContent){
     range.setStart(span.firstChild,i);i+=char.length;range.setEnd(span.firstChild,i);
     const rect=range.getBoundingClientRect();
     if(char==='\n'||!rect.height)continue;
     const mid=(rect.top+rect.bottom-2*base.top)/2/scale;
     if(!lines.length||Math.abs(lines.at(-1).mid-mid)>4)lines.push({mid,text:''});
     lines.at(-1).text+=char
   }
   return {x,y,w,h,lines,label:info6(n),bg:n.bg,root:n===map,font:style.fontWeight+' '+style.fontSize+' '+style.fontFamily,dir:style.direction}
 });
 const bounds=cards.map(c=>[c.x,c.y,c.w,c.h]).concat(paths.map(({b})=>[b.x,b.y,b.width,b.height]));
 const x=Math.min(...bounds.map(b=>b[0]))-12,y=Math.min(...bounds.map(b=>b[1]))-12;
 return {paths,cards,x,y,w:Math.max(...bounds.map(b=>b[0]+b[2]))-x+12,h:Math.max(...bounds.map(b=>b[1]+b[3]))-y+12}
}
function paintPaper(ctx){
 for(const p of scene.paths){ctx.strokeStyle=p.color;ctx.lineWidth=2;ctx.setLineDash(p.dash?[6,4]:[]);ctx.stroke(p.path)}
 ctx.setLineDash([]);
 for(const c of scene.cards){
  ctx.beginPath();ctx.roundRect(c.x,c.y,c.w,c.h,10);
  ctx.fillStyle=c.bg||'#ffffff';ctx.fill();ctx.lineWidth=c.root?2:1.25;ctx.strokeStyle=c.root?'#172435':'#a6b1be';ctx.stroke();
  ctx.font=c.font;ctx.textAlign='center';ctx.direction=c.dir;ctx.textBaseline='middle';ctx.fillStyle=c.bg?contrast(c.bg):'#122134';
  for(const l of c.lines)ctx.fillText(l.text,c.x+c.w/2,c.y+l.mid,c.w-14);
  if(c.label){ctx.font='11px sans-serif';ctx.direction=document.dir;ctx.fillText(c.label,c.x+c.w/2,c.y+c.h-(c.root?27:22),c.w-12)}
 }
}
function previewPDF(){
 const type=$('#mode').value,grid=type==='grid';
 $('#xl').hidden=$('#yl').hidden=!grid;$('#overlap').disabled=type==='fit';
 let [W,H]={A4:[210,297],A3:[297,420],Letter:[215.9,279.4]}[$('#paper').value];
 if($('#orient').value==='l')[W,H]=[H,W];
 const w=W-20,h=H-28,o=type==='fit'?0:+$('#overlap').value;
 const count=(size,span,id)=>grid?+$(id).value:type==='fit'?1:Math.max(1,Math.ceil((size*0.29-o)/(span-o)));
 const nx=count(scene.w,w,'#cols'),ny=count(scene.h,h,'#rows'),total=nx*ny;
 const width=nx*(w-o)+o,height=ny*(h-o)+o;
 const k=Math.min(width/scene.w,height/scene.h,type==='auto'?0.36:Infinity);
 // Prefer seams through empty space while preserving the common scale.
 function offset(axis,size,extent,page,count){
  const slack=Math.max(0,extent-scene[size]*k);
  const centered=slack/2-scene[axis]*k;
  if(count===1)return centered;
  let best=centered,min=Infinity;
  for(let i=0;i<=100;i++){
   const delta=(i-50)*slack/100;
   let cost=Math.abs(delta)/extent;
   for(const card of scene.cards){
    const a=card[axis]*k+centered+delta,b=a+card[size]*k;
    const j=Math.max(1,Math.floor(a/(page-o))+1);
    if(j<count&&a<j*(page-o)&&b>j*(page-o)+o)cost++;
   }
   if(cost<min){min=cost;best=centered+delta}
  }
  return best
 }
 const x=offset('x','w',width,w,nx),y=offset('y','h',height,h,ny);
 plan={W,H,w,h,k,x,y,nx,ny,o,total};
 const canvas=$('#proof'),s=Math.min(960/width,480/height);
 canvas.width=Math.ceil(width*s);canvas.height=Math.ceil(height*s);
 const ctx=canvas.getContext('2d');
 ctx.save();ctx.scale(s,s);ctx.translate(x,y);ctx.scale(k,k);paintPaper(ctx);ctx.restore();
 ctx.font='bold 21px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){
   const a=col*(w-o)*s,b=row*(h-o)*s;
   ctx.strokeStyle='#059669';ctx.lineWidth=2;ctx.strokeRect(a,b,w*s,h*s);
   ctx.fillStyle='#065f46';ctx.fillRect(a+2,b+2,42,29);
   ctx.fillStyle='white';ctx.fillText(row*nx+(rtl?nx-col:col+1),a+23,b+17)
 }
 $('#stats').textContent=total+(' '+ui.pages+ ' ')+nx+(' '+ui.columns_1583+ ' ')+ny+(' '+ui.rows_1583)+(total>100?(' '+ui.choose_a_smaller_grid_100_pages_max):k<0.21?(' '+ui.text_may_be_small_try_more_pages):'');
 $('#makePDF').disabled=total>100;
}
$('#pdfBtn').onclick=async()=>{
 if(!map)return;
 await document.fonts.ready;
 if(view!=='tree')setView('tree');
 scene=captureMap();previewPDF();pdfBox.showModal()
};
pdfBox.onchange=previewPDF;
$('#pdfClose').onclick=()=>pdfBox.close();
pdfBox.onclose=()=>{scene=null};
$('#makePDF').onclick=async()=>{
 if(printing)return;printing=true;
 const btn=$('#makePDF'),controls=pdfBox.querySelectorAll('select,button');
 controls.forEach(c=>c.disabled=true);pdfBox.oncancel=e=>e.preventDefault();
 try{
  const {W,H,w,h,k,x,y,nx,ny,o,total}=plan,orientation=W>H?'landscape':'portrait';
  const pdf=new window.jspdf.jsPDF({unit:'mm',format:[W,H],orientation,compress:true});
  const canvas=document.createElement('canvas'),ratio=200/25.4;
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  const ctx=canvas.getContext('2d',{alpha:false});
  for(let i=0;i<total;i++){
   btn.textContent=(ui.preparing_page+ ' ')+(i+1)+(' '+ui.of+ ' ')+total;await new Promise(resolve=>setTimeout(resolve,12));
   const row=Math.floor(i/nx),col=rtl?nx-1-i%nx:i%nx;
   if(i)pdf.addPage([W,H],orientation);
   ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.save();ctx.scale(canvas.width/w,canvas.height/h);ctx.translate(x-col*(w-o),y-row*(h-o));ctx.scale(k,k);paintPaper(ctx);ctx.restore();
   pdf.addImage(canvas.toDataURL('image/jpeg',.96),'JPEG',10,10,w,h);
   pdf.setDrawColor(205,213,220);pdf.setLineWidth(.18);pdf.rect(10,10,w,h);
   pdf.setFontSize(11);pdf.setTextColor(30,49,63);pdf.text((i+1)+' / '+total,W/2,H-10,{align:'center'});
  }
  pdf.save('mindmap-'+new Date().toISOString().slice(0,10)+'.pdf');pdfBox.close()
 }catch(err){$('#stats').textContent=(ui.could_not_create_pdf_try_fewer_pages+ ' ')+err.message}
 finally{printing=false;controls.forEach(c=>c.disabled=false);$('#overlap').disabled=$('#mode').value==='fit';btn.textContent=(ui.download_pdf);pdfBox.oncancel=null}
}

const prefix6='mindmap:doc:',active6='mindmap:current',states6={todo:(ui.not_started),doing:(ui.in_progress),done:(ui.completed)};
let current6=store.get(active6),dirty6=false;
function each6(fn,n=map,path=[]){if(!n)return;fn(n,path);for(const c of n.children)each6(fn,c,[...path,n.text])}
function today6(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function late6(n){return n.due&&n.state&&n.state!=='done'&&n.due<today6()}
function info6(n){return [n.star?'★':'',states6[n.state],n.due,n.memo?'✎':''].filter(Boolean).join(' · ')}
function badge6(n,el){
 const label=info6(n);if(!label)return;
 const b=h('button','badge6'+(late6(n)?' late':''),label);b.dir=document.dir;b.title=n.memo||(ui.details_and_task);
 b.onclick=e=>{e.stopPropagation();detail6(n)};el.append(b)
}
function summary6(){
 let count=0,done=0,total=0;
 each6(n=>{count++;if(n.state)total++;if(n.state==='done')done++});
 $('#count6').textContent=total?' ('+done+'/'+total+')':'';
 $('#status6').textContent=!map?'':count+(' '+ui.items+ ' ')+(dirty6?(ui.unable_to_save_export_json):(ui.saved_locally));
 for(const id of ['tasks6','search6','tools6'])$('#'+id).disabled=!map;
 $('#meter6').value=total?done/total:0;$('#progress6').textContent=done+(' '+ui.of+ ' ')+total+(' '+ui.tasks_complete)
}
function save(){
 if(!map)return;
 current6??=uid();
 dirty6=!store.set(prefix6+current6,{updated:Date.now(),root:map})||!store.set(active6,current6);
 if(dirty6)toast((ui.could_not_save_locally_download_json_befor));
 summary6()
}
function switch6(root,id=null){
 if(dirty6&&map){save();if(dirty6){alert((ui.download_json_first_and_free_up_browser_st));return}}
 $('#dismiss').click();closeMenu();select(null);multi=false;
 map=root;current6=id;past=[];future=[];last=JSON.stringify(map);dirty6=false;
 if(map){if(id)store.set(active6,id);else save()}
 else store.set(active6,null);
 setView('tree');if(!map){$('#startInput').value='';$('#startInput').focus()}
}
function delete6(id){
 if(!confirm((ui.delete_this_map_and_all_branches_from_the_)))return;
 try{localStorage.removeItem(prefix6+id)}catch{return toast((ui.could_not_delete))}
 if(current6===id){dirty6=false;switch6(null)}
 if($('#shelf6').open)library6()
}
function library6(){
 const box=$('#books6');box.replaceChildren();
 const docs=[];
 try{for(const key of Object.keys(localStorage))if(key.startsWith(prefix6)){
 const d=store.get(key);if(d?.root)docs.push({...d,id:key.slice(prefix6.length)})
 }}catch{}
 if(!docs.length)box.append(h('p','hint6',(ui.no_saved_maps_yet)));
 for(const d of docs.sort((a,b)=>b.updated-a.updated)){
 const line=h('div','line6'),open=h('button','',d.root.text),del=h('button','btn',(ui.delete));
 open.append(h('small','',(current6===d.id?(ui.current+ ' '):'')+new Date(d.updated).toLocaleString(lang)));
 open.onclick=()=>{if(current6!==d.id)switch6(normalize(clean(d.root)),d.id);$('#shelf6').close()};
 del.onclick=()=>delete6(d.id);line.append(open,del);box.append(line)
 }
 if(!$('#shelf6').open)$('#shelf6').showModal()
}
function detail6(n){
 $('#name6').textContent=n.text;$('#memo6').value=n.memo||'';$('#star6').checked=!!n.star;
 $('#state6').value=n.state||'';$('#due6').value=n.due||'';
 $('#detailForm6').onsubmit=e=>{
  e.preventDefault();n.memo=$('#memo6').value.trim();n.star=$('#star6').checked;
  n.due=$('#due6').value;n.state=$('#state6').value||(n.due?'todo':'');
  $('#details6').close();commit();render();if($('#finder6').open)results6()
 };
 $('#details6').showModal()
}
function jump6(n){
 $('#finder6').close();
 pathTo(n.id).slice(0,-1).forEach(p=>p.collapsed=false);
 commit();select(n.id);setView('tree');
 const it=printItems.get(n.id);cam.k=1;cam.x=vp.clientWidth/2-it.x-it.w/2;cam.y=vp.clientHeight/2-it.y-it.h/2;applyCam()
}
const norm6=t=>t.toLowerCase().replace(/[\u064B-\u065Fـ]/g,'').replace(/[أإآ]/g,'ا');
function results6(){
 const box=$('#results6'),filter=$('#filter6').value,q=norm6($('#query6').value.trim());box.replaceChildren();
 each6((n,path)=>{
 if(!norm6(n.text+' '+(n.memo||'')).includes(q))return;
 if(filter!=='all'&&!(filter==='tasks'?n.state:filter==='star'?n.star:filter==='late'?late6(n):n.state===filter))return;
 const row=h('div','line6'),go=h('button','',n.text),edit=h('button','btn',(ui.details));
 go.append(h('small','',[path.join(' › '),info6(n),late6(n)?(ui.overdue):''].filter(Boolean).join(' • ')));
 go.onclick=()=>jump6(n);edit.onclick=()=>detail6(n);row.append(go);
 if(n.state){const done=h('button','btn',n.state==='done'?(ui.reopen):(ui.complete));done.onclick=()=>{n.state=n.state==='done'?'todo':'done';commit();render();results6()};row.append(done)}
 row.append(edit);box.append(row)
 });
 if(!box.children.length)box.append(h('p','hint6',filter==='tasks'?(ui.no_matching_tasks_add_one_from_item_option):(ui.no_matches)))
}
function finder6(tasks){
 $('#title6').textContent=tasks?(ui.task_tracker):(ui.search_map);
 $('#query6').value='';$('#filter6').value=tasks?'tasks':'all';results6();$('#finder6').showModal();$('#query6').focus()
}
$('#query6').oninput=$('#filter6').onchange=results6;
$('#query6').onkeydown=e=>{if(e.key==='Enter')$('#results6 .line6 button')?.click()};
$('#library6').onclick=library6;$('#create6').onclick=()=>{$('#shelf6').close();newMap()};
$('#tasks6').onclick=()=>finder6(true);$('#search6').onclick=()=>finder6(false);
$('#tools6').onclick=()=>$('#options6').showModal();
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
function colors6(){
 const tones=[['#d1fae5','#059669'],['#dbeafe','#2563eb'],['#ffedd5','#ea580c'],['#ede9fe','#7c3aed'],['#fce7f3','#db2777']];
 map.children.forEach((branch,i)=>{const [bg,line]=tones[i%tones.length];each6(n=>{n.bg=bg;n.line=line},branch)})
}
for(const action of ['expand','fold','palette','copy','md'])$('#'+action+'6').onclick=()=>{
 $('#options6').close();
 if(action==='copy'){const copy=structuredClone(map);copy.text=((ui.copy+ ' ')+copy.text).slice(0,500);return switch6(copy)}
 if(action==='md'){
 const lines=[];each6((n,path)=>{const pad='  '.repeat(path.length);lines.push(pad+'- '+(n.state?(n.state==='done'?'[x] ':'[ ] '):'')+n.text.replaceAll('\n',' ')+(n.star?' ★':'')+(n.due?' ('+n.due+')':'')+(n.state?' — '+states6[n.state]:''));if(n.memo)lines.push(pad+'  '+n.memo.replaceAll('\n','\n'+pad+'  '))});
 const a=h('a');a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'}));a.download='mindmap.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);return
 }
 if(action==='palette')colors6();else each6(n=>n.collapsed=action==='fold'&&n!==map&&!!n.children.length);
 commit();render();fit()
};
const templates6={
 [(ui.project_plan)]:[[(ui.goals),(ui.expected_outcome),(ui.success_metrics)],[(ui.execution),(ui.tasks),(ui.responsibilities)],[(ui.resources),(ui.budget),(ui.tools_1730)],[(ui.tracking),(ui.risks),(ui.review_date)]],
 [(ui.website_development)]:[[(ui.planning),(ui.audience),(ui.sitemap)],[(ui.design),(ui.brand_identity),(ui.mobile_layout)],[(ui.development),(ui.interface),(ui.database)],[(ui.launch),(ui.performance_testing),(ui.search_optimization)]],
 [(ui.content_plan)]:[[(ui.audience),(ui.interests),(ui.faq)],[(ui.ideas_1732),(ui.articles),(ui.short_video)],[(ui.publishing),(ui.platforms),(ui.weekly_schedule)],[(ui.measurement),(ui.engagement),(ui.conversions)]]
};
for(const [name,groups] of Object.entries(templates6)){
 const b=h('button','btn',name);b.type='button';b.onclick=()=>{
 const root=mk($('#startInput').value.trim()||name);
 groups.forEach(([title,...kids],i)=>{const n=mk(title,SIDES[i]);n.children=kids.map(t=>mk(t,n.side));root.children.push(n)});
 switch6(root);if(map===root){colors6();commit();render();fit()}
 };$('#templates6').append(b)
}
addEventListener('beforeunload',e=>{if(dirty6){e.preventDefault();e.returnValue=''}});

const space=$('#space7'),canvas7=$('#canvas7'),ctx7=canvas7.getContext('2d');
let points7=[],edges7=[],hits7=[],yaw7=-.36,pitch7=.28,zoom7=1,focus7=null,radius7=1,frame7;
function prepare7(){
 const vp=$('#viewport');vp.style.visibility='hidden';vp.hidden=false;renderTree();vp.hidden=true;vp.style.visibility='';
 points7=[];edges7=[];const index=new Map();
 function add(n,depth,parent,color){
 const item=printItems.get(n.id);
 const p={n,x:item.x+item.w/2,y:item.y+item.h/2,z:-depth*185,color:n.line||color,depth};
 points7.push(p);index.set(n.id,p);if(parent)edges7.push([parent,p,p.color,false]);
 if(!n.collapsed)n.children.forEach((c,i)=>add(c,depth+1,p,depth?p.color:['#0d9488','#6366f1','#e87919','#db5482'][i%4]))
 }
 add(map,0,null,'#0d9488');
 for(const p of points7)for(const id of p.n.links||[])if(index.has(id))edges7.push([p,index.get(id),'#0284c7',true]);
 radius7=Math.max(300,...points7.map(p=>Math.hypot(p.x,p.y,p.z)));
 draw7()
}
function draw7(){
 if(view!=='space'||!map)return;
 const w=space.clientWidth,H=space.clientHeight,d=Math.min(2,devicePixelRatio||1),ctx=ctx7;
 if(!w||!H)return;
 if(canvas7.width!==Math.round(w*d)||canvas7.height!==Math.round(H*d)){canvas7.width=Math.round(w*d);canvas7.height=Math.round(H*d)}
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,H);
 const dark=document.documentElement.classList.contains('dark');
 const origin=points7.find(p=>p.n.id===focus7)||points7[0];
 if(!origin)return;
 const cy=Math.cos(yaw7),sy=Math.sin(yaw7),cx=Math.cos(pitch7),sx=Math.sin(pitch7);
 let scale=1.5;
 for(const p of points7){
 const x=p.x-origin.x,y=p.y-origin.y,z=p.z-origin.z;
 const z1=z*cy-x*sy;
 p.Z=z1*cx+y*sx;p.f=1/(1-p.Z/(radius7*3.4));
 p.X=(x*cy+z*sy)*p.f;p.Y=(y*cx-z1*sx)*p.f;
 scale=Math.min(scale,Math.max(85,w/2-85)/(Math.abs(p.X)||1),Math.max(75,H/2-100)/(Math.abs(p.Y)||1))
 }
 for(const p of points7){p.X=w/2+p.X*scale*zoom7;p.Y=H/2+p.Y*scale*zoom7}
 for(const p of points7){
 const n=p.n;
 const size=Math.max(10,Math.min(21,(p.depth?14:17)*p.f*Math.min(1.28,Math.sqrt(scale*zoom7))));
 ctx.font=(p.depth?'500 ':'bold ')+size+'px "IBM Plex Sans Arabic",sans-serif';
 let label=(n.collapsed&&n.children.length?'＋ ':'')+n.text.replace(/\s+/g,' ');
 const max=Math.min(w*.52,size*14);
 if(ctx.measureText(label).width>max){label=label.slice(0,48);while(label.length&&ctx.measureText(label+'…').width>max)label=label.slice(0,-1);label+='…'}
 p.W=ctx.measureText(label).width+28;p.h=size+21;p.font=ctx.font;p.label=label
 }
 if(points7.length<450)for(let t=0;t<9;t++){
 for(let i=1;i<points7.length;i++)for(let j=0;j<i;j++){
 const a=points7[i],b=points7[j],dx=a.X-b.X,dy=a.Y-b.Y;
 const u=(a.W+b.W)/2+10-Math.abs(dx),v=(a.h+b.h)/2+10-Math.abs(dy);
 if(u<=0||v<=0)continue;
 const axis=u<v?'X':'Y',shift=u<v?(dx<0?-u:u):(dy<0?-v:v);
 const ratio=b===origin?1:a===origin?0:.5;
 a[axis]+=shift*ratio;b[axis]-=shift*(1-ratio)
 }}
 ctx.lineCap='round';
 for(const [a,b,color,dashed] of edges7){
 ctx.setLineDash(dashed?[5,5]:[]);ctx.lineWidth=a.n.id===sel||b.n.id===sel?3:1.8;ctx.strokeStyle=color;ctx.globalAlpha=.74;
 ctx.beginPath();ctx.moveTo(a.X,a.Y);ctx.lineTo(b.X,b.Y);ctx.stroke()
 }
 ctx.setLineDash([]);ctx.globalAlpha=1;hits7=[];
 for(const p of [...points7].sort((a,b)=>a.Z-b.Z)){
 const n=p.n,chosen=sel===n.id;
 const {W,h,label}=p,x=p.X-W/2,y=p.Y-h/2;ctx.font=p.font;
 ctx.fillStyle=n.bg||(p.depth?(dark?'#202939':'#ffffff'):'#0f766e');
 ctx.shadowColor='#0f172a26';ctx.shadowBlur=10;ctx.shadowOffsetY=4;
 ctx.beginPath();ctx.roundRect(x,y,W,h,12);ctx.fill();ctx.shadowBlur=ctx.shadowOffsetY=0;
 ctx.lineWidth=chosen?3:1.4;ctx.strokeStyle=chosen?'#f59e0b':p.color;ctx.stroke();
 ctx.fillStyle=n.bg?contrast(n.bg):p.depth&&!dark?'#172033':'#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,p.X,p.Y);
 hits7.push({x,y,W,h,n})
 }
 const selected=sel&&find(sel)?.node;
 $('#title7').textContent=selected?.text||(ui.drag_to_rotate_scroll_to_zoom_click_an_ite);
 for(const b of ['edit7','focus7','ai7','fold7'])$('#'+b).disabled=!selected;
 $('#fold7').hidden=!selected?.children.length||selected===map;
 $('#fold7').textContent=selected?.collapsed?(ui.expand):(ui.collapse)
}
function schedule7(){cancelAnimationFrame(frame7);frame7=requestAnimationFrame(draw7)}
function reset7(){yaw7=-.36;pitch7=.28;zoom7=1;focus7=null;schedule7()}
function scale7(k){zoom7=Math.max(.25,Math.min(24,zoom7*k));schedule7()}
function hit7(e){const r=canvas7.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;return hits7.findLast(b=>x>=b.x&&x<=b.x+b.W&&y>=b.y&&y<=b.y+b.h)?.n}
const fingers7=new Map();let moved7=false;
function distance7(){const [a,b]=[...fingers7.values()];return Math.hypot(a.x-b.x,a.y-b.y)||1}
canvas7.onpointerdown=e=>{
 if(e.button)return;canvas7.setPointerCapture(e.pointerId);moved7=fingers7.size>0;
 fingers7.set(e.pointerId,{x:e.clientX,y:e.clientY})
};
canvas7.onpointermove=e=>{
 const a=fingers7.get(e.pointerId);
 if(!a){canvas7.style.cursor=hit7(e)?'pointer':'grab';return}
 const dx=e.clientX-a.x,dy=e.clientY-a.y;
 if(!moved7&&Math.hypot(dx,dy)<4)return;
 moved7=true;const dist=fingers7.size===2?distance7():0;
 a.x=e.clientX;a.y=e.clientY;
 if(dist)return scale7(distance7()/dist);
 yaw7+=dx*.009;pitch7=Math.max(-1.55,Math.min(1.55,pitch7-dy*.009));schedule7()
};
canvas7.onpointercancel=e=>fingers7.delete(e.pointerId);
canvas7.onpointerup=e=>{if(!fingers7.delete(e.pointerId)||moved7)return;select(hit7(e)?.id||null);draw7()};
canvas7.onwheel=e=>{e.preventDefault();scale7(Math.exp(-e.deltaY*.0015))};
canvas7.ondblclick=e=>{const n=hit7(e);if(n){select(n.id);$('#focus7').click()}};
canvas7.oncontextmenu=e=>{e.preventDefault();const n=hit7(e);if(n){select(n.id);draw7();detail6(n)}};
$('#tabSpace').onclick=()=>{if(!map)return toast((ui.create_a_map_first));reset7();setView('space')};
$('#focus7').onclick=()=>{focus7=sel;zoom7=2;draw7()};
$('#edit7').onclick=()=>jump6(find(sel).node);
$('#ai7').onclick=()=>review([sel]);
$('#fold7').onclick=()=>toggleFold(sel);
$('#plus7').onclick=()=>scale7(1.25);$('#minus7').onclick=()=>scale7(.8);$('#reset7').onclick=reset7;
new ResizeObserver(schedule7).observe(space);
$('#themeBtn').addEventListener('click',schedule7);

/* ---------- التشغيل ---------- */
if(store.get('mindmap:dark')) document.documentElement.classList.add('dark');
try{
 const saved=current6?store.get(prefix6+current6)?.root:null;
 if(saved)map=normalize(clean(saved));
 else if(!store.get('mindmap:migrated6')){
  const legacy=store.get(KEY);
  if(legacy){current6=null;map=normalize(clean(legacy));save()}
  if(!dirty6)store.set('mindmap:migrated6',true)
 }
}catch{toast((ui.could_not_read_saved_map))}
last = JSON.stringify(map);
render(); fit();
document.fonts.ready.then(() => { if(!editing){ render(); fit() } });