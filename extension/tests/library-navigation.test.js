import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('note editor removes only exact generated metric boilerplate and preserves real annotations',()=>{
  const source=fs.readFileSync(new URL('../library.js',import.meta.url),'utf8'),context=vm.createContext({});
  vm.runInContext(source.slice(source.indexOf('function titleForEditor('),source.indexOf('function markDetailDirty()')),context);
  assert.equal(context.titleForEditor({title:'Nimbura · abc123',research:{provider:'BigSpy',adId:'abc123'}}),'Nimbura');
  assert.equal(context.titleForEditor({title:'My custom abc123',research:{provider:'BigSpy',adId:'abc123'}}),'My custom abc123');
  const generated='BigSpy 4 天；本期新素材；2026-11-15 至 2026-11-18。';
  assert.equal(context.noteForEditor({notes:generated,research:{provider:'BigSpy'}}),'');
  assert.equal(context.noteForEditor({notes:generated+' 开头三秒很好',research:{provider:'BigSpy'}}),generated+' 开头三秒很好');
  assert.equal(context.noteForEditor({notes:'人物口播节奏很好',research:{provider:'BigSpy'}}),'人物口播节奏很好');
  assert.equal(context.noteForEditor({notes:generated}),generated);
});

test('view size snaps to six presets with a three-column step between medium and large',()=>{
  const source=fs.readFileSync(new URL('../library.js',import.meta.url),'utf8');
  const context=vm.createContext({});
  vm.runInContext(source.slice(source.indexOf('function viewSizePreset('),source.indexOf('function renderViewSize()')),context);
  assert.equal(context.viewSizePreset().label,'中图');
  assert.deepEqual([0,25,50,62.5,75,100].map(n=>context.viewSizePreset(n).label),['列表','小图','中图','三列','大图','超大图']);
  assert.equal(context.viewSizePreset(50).next,62.5);
  assert.equal(context.viewSizePreset(75).previous,62.5);
  assert.equal(context.viewSizePreset(62.5).previous,50);
  assert.equal(context.viewSizePreset(62.5).next,75);
  assert.equal(context.viewSizePreset(32).value,25);
  assert.equal(context.viewSizePreset(42).value,50);
  assert.equal(context.viewSizePreset(-10).value,0);
  assert.equal(context.viewSizePreset(200).value,100);
  assert.equal(context.viewSizePreset(NaN).value,50);
  assert.deepEqual([25,50,62.5,75,100].map(n=>context.viewSizePreset(n).columns),[6,4,3,2,1]);
  assert.deepEqual([0,25,50,62.5,75,100].map(n=>context.viewSizePreset(n).position),[0,20,40,60,80,100]);
  assert.equal(context.sliderPreset(54.5).value,62.5);
  assert.equal(context.sliderPreset(78).value,75);
});

test('slider follows the pointer without rewriting or saving until release, then snaps and supports keyboard steps',()=>{
  const source=fs.readFileSync(new URL('../library.js',import.meta.url),'utf8'),events={};
  let saves=0;
  const range={value:'40',setAttribute(){},addEventListener(type,fn){events[type]=fn;},dispatchEvent(event){events[event.type]?.({target:this});}};
  const nodes={'view-size':range,'view-size-label':{},'asset-grid':{style:{}},'overview-view':{classList:{toggle(){}},setAttribute(){}}};
  const view={size:50,layout:'grid'};
  const scope=vm.createContext({view,sliderDragging:false,$:id=>nodes[id],saveViewPreferences(){saves++;},render(){scope.renderViewSize();},Event:class{constructor(type){this.type=type;}}});
  vm.runInContext(source.slice(source.indexOf('function viewSizePreset('),source.indexOf('function renderPeriodControls()')),scope);
  vm.runInContext(source.slice(source.indexOf("$('view-size').addEventListener('pointerdown'"),source.indexOf("$('overview-view').addEventListener")),scope);
  events.pointerdown();range.value='54.5';events.input({target:range});
  assert.equal(range.value,'54.5');assert.equal(saves,0);assert.equal(view.size,62.5);assert.equal(nodes['asset-grid'].style.gridTemplateColumns,'repeat(3,minmax(0,1fr))');
  range.value='78';events.input({target:range});assert.equal(range.value,'78');assert.equal(saves,0);assert.equal(view.size,75);
  events.change();assert.equal(Number(range.value),80);assert.equal(saves,1);assert.equal(nodes['asset-grid'].style.gridTemplateColumns,'repeat(2,minmax(0,1fr))');
  events.keydown({key:'ArrowLeft',target:range,preventDefault(){}});
  assert.equal(Number(range.value),60);assert.equal(view.size,62.5);assert.equal(saves,2);
});

test('file edges retain a selected older month, show real totals and ratings, and link to all months',()=>{
  const source=fs.readFileSync(new URL('../library.js',import.meta.url),'utf8'),properties={};
  const node=(tag,className,text)=>({tag,className,text,children:[],dataset:{},attributes:{},events:{},style:{setProperty(){}},append(...children){this.children.push(...children);},replaceChildren(){this.children=[];},setAttribute(k,v){this.attributes[k]=v;},addEventListener(type,fn){this.events[type]=fn;}});
  const rack=node('nav'),view={product:'Jomdana',competitor:'Brand',month:'2026-08'},state={assets:[{month:'2026-08',rating:5},{month:'2026-08',rating:0},{month:'2026-11',rating:5}]};
  rack.classList={toggle(){}};
  const selected=[];
  const scope=vm.createContext({view,state,$:()=>rack,element:node,document:{documentElement:{style:{setProperty(k,v){properties[k]=v;}}}},archive:{months:()=>['2026-11','2026-10','2026-09','2026-08'],matches:(a,query)=>a.month===query.month},chooseArchive(value){selected.push(value.month);},saveViewPreferences(){},render(){}});
  vm.runInContext(source.slice(source.indexOf('function renderFolderSpines('),source.indexOf('function renderBreadcrumb(')),scope);scope.renderFolderSpines();
  const tabs=rack.children[1].children;
  assert.deepEqual(tabs.map(t=>t.dataset.month),['2026-11','2026-10','2026-08']);
  assert.equal(tabs[2].attributes['aria-current'],'page');assert(tabs[2].title.includes('2 份素材 · 1 份五星素材'));
  tabs[0].events.click();assert.equal(selected[0],'2026-11');rack.children[0].events.click();assert.equal(selected[1],null);
  rack.children[2].events.click();assert.equal(view.layout,'overview');assert.equal(view.month,null);
  scope.archive.months=()=>[];scope.renderFolderSpines();assert.equal(rack.hidden,true);assert.equal(properties['--spine-space'],'18px');
});

test('detail navigation stays in the displayed sequence, clamps boundaries and ignores editing keys or blocked saves',async()=>{
  const source=fs.readFileSync(new URL('../library.js',import.meta.url),'utf8');
  const nodes={'detail-prev':{},'detail-next':{},'detail-position':{},'asset-dialog':{open:true},'confirm-dialog':{open:false}};
  let keydown,opened=[];
  for(const id of ['detail-prev','detail-next'])nodes[id].addEventListener=()=>{};
  const context=vm.createContext({state:{assets:[{id:'a'},{id:'b'},{id:'c'}]},detailNavigation:['b','a','c'],detailAssetId:'b',detailSaving:false,confirmResolver:null,$:id=>nodes[id],document:{addEventListener(_type,handler){keydown=handler;}},async openDetail(id){opened.push(id);context.detailAssetId=id;}});
  vm.runInContext(source.slice(source.indexOf('function updateDetailNavigation()'),source.indexOf('function closeDetail()')),context);
  context.updateDetailNavigation();assert.equal(nodes['detail-prev'].disabled,true);assert.equal(nodes['detail-position'].value,'1 / 3');
  await context.navigateDetail(-1);assert.deepEqual(opened,[]);
  await context.navigateDetail(1);assert.deepEqual(opened,['a']);
  context.detailSaving=true;await context.navigateDetail(1);assert.equal(opened.length,1);
  context.detailSaving=false;context.confirmResolver=()=>{};await context.navigateDetail(1);assert.equal(opened.length,1);context.confirmResolver=null;
  keydown({key:'ArrowRight',target:{closest:()=>true}});assert.equal(opened.length,1,'Editing arrows must not navigate');
  keydown({key:'ArrowRight',defaultPrevented:true,target:{closest:()=>false}});assert.equal(opened.length,1,'Zoom panning already handled the key');
  keydown({key:'ArrowRight',target:{closest:()=>false},preventDefault(){}});assert.equal(opened.at(-1),'c');
  context.updateDetailNavigation();assert.equal(nodes['detail-next'].disabled,true);assert.equal(nodes['detail-position'].value,'3 / 3');
  await context.navigateDetail(1);assert.equal(opened.length,2);
  context.state.assets=context.state.assets.filter(a=>a.id!=='a');context.updateDetailNavigation();assert.equal(nodes['detail-position'].value,'2 / 2');
});
