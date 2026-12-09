import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../library.js',import.meta.url),'utf8').replaceAll('\r\n','\n');

test('refresh restores the pending-organization view as well as named products',()=>{
  for(const [saved,expected] of [['unassigned','unassigned'],['Adapundi','Adapundi'],['invalid','Jomdana']]){
    const context=vm.createContext({PRODUCTS:['Adapundi','Jomdana','Happycash'],localStorage:{getItem:()=>JSON.stringify({product:saved})}});
    vm.runInContext(source.slice(source.indexOf('const view ='),source.indexOf('let archive ='))+'\nglobalThis.product=view.product;',context);
    assert.equal(context.product,expected);
  }
});

test('platform tabs preserve time and starred filters; a different archive clears stale time constraints',()=>{
  const view={product:'Jomdana',competitor:null,month:null,mode:'starred',year:'2026',startMonth:10,endMonth:10,layout:'grid'};
  const context=vm.createContext({view,expandedCompetitors:new Set(),expandedArchiveMonths:new Set(),workspacePreferences:{},localStorage:{setItem(){}},render(){},$:()=>({})});
  vm.runInContext(source.slice(source.indexOf('function chooseArchive('),source.indexOf('\ntry {\n  const saved')),context);
  vm.runInContext(source.slice(source.indexOf('function selectArchivePlatform('),source.indexOf('\nfunction ',source.indexOf('function selectArchivePlatform(')+10)),context);
  context.selectArchivePlatform(null,null,'Meta');
  assert.deepEqual([view.mode,view.year,view.startMonth,view.endMonth],['starred','2026',10,10]);
  assert.equal(view.platform,'Meta');
  context.selectArchivePlatform('Adacash My','2026-11','Google');
  assert.deepEqual([view.year,view.startMonth,view.endMonth],['all',1,12]);
});

test('switching months preserves starred or recent mode; changing product or competitor opens its full archive',()=>{
  const view={product:'Jomdana',competitor:null,month:null,mode:'starred',layout:'grid'};
  let saved=0;
  const context=vm.createContext({view,expandedCompetitors:new Set(),expandedArchiveMonths:new Set(),workspacePreferences:{},localStorage:{setItem(){}},render(){},saveViewPreferences(){saved++;}});
  vm.runInContext(source.slice(source.indexOf('function chooseArchive('),source.indexOf('\ntry {\n  const saved')),context);
  context.chooseArchive({month:'2026-11'});assert.equal(view.mode,'starred');
  context.chooseArchive({month:null});assert.equal(view.mode,'starred');
  view.mode='recent';context.chooseArchive({month:'2026-10'});assert.equal(view.mode,'recent');
  context.chooseArchive({competitor:'Adacash My'});assert.equal(view.mode,'all');
  view.mode='starred';context.chooseArchive({product:'Happycash',competitor:null});assert.equal(view.mode,'all');
  view.mode='recent';context.chooseArchive({mode:'all'});assert.equal(view.mode,'all');
  view.layout='overview';view.mode='starred';context.chooseArchive({month:'2026-11'});
  assert.equal(view.layout,'grid');assert.equal(view.mode,'starred');assert.equal(saved,1);
  view.size=0;view.layout='overview';context.chooseArchive({month:'2026-10'});
  assert.equal(view.layout,'list');assert.equal(saved,2);
});

test('manual imports use their actual folder ancestry, including nested folders, rather than the current platform filter',async()=>{
  const folders=[{id:'root',name:'Jomdana'},{id:'fb',name:'FB',parentId:'root'},{id:'nested',name:'Examples',parentId:'fb'},{id:'gg',name:'GG',parentId:'root'},{id:'other',name:'Facebook ideas',parentId:'root'},{id:'cycle',name:'loop',parentId:'cycle'}];
  const nodes={},calls=[];let handler;
  const context=vm.createContext({Set,Map,folderById:id=>folders.find(f=>f.id===id),importBusy:false,importFolderId:'nested',view:{platform:'Google'},IMPORT_TYPES:new Map([['image/png','image']]),crypto:{randomUUID:()=> 'blob-id'},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},$:id=>nodes[id]??=(id==='import-input'?{addEventListener(_event,fn){handler=fn;}}:{}),async validateImportedOriginal(){},async saveOriginal(){},async rpc(message){calls.push(message);return{asset:{blobId:'blob-id'}};},async reloadState(){},folderPath:()=> 'Test',toast(){}});
  vm.runInContext(source.slice(source.indexOf('function importPlatform('),source.indexOf('function startImport()')),context);
  for(const [id,expected] of [['fb','Meta'],['nested','Meta'],['gg','Google'],['other','其他'],['cycle','其他'],['missing','其他']])assert.equal(context.importPlatform(id),expected);
  vm.runInContext(source.slice(source.indexOf("$('import-input').addEventListener('change'"),source.indexOf("$('clear-library').addEventListener")),context);
  await handler({target:{files:[{name:'test.png',type:'image/png',size:100}],value:''}});
  assert.equal(calls.length,1);assert.equal(calls[0].asset.platform,'Meta');assert.equal(calls[0].asset.folderId,'nested');
});
