import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {normalizeIndex, restoredVault, prepareMigration, readIndexFile, verifyOriginals, INDEX_NAME} from '../migration.js';
import {saveOriginal} from '../vault-db.js';

const png = new File([await fs.readFile(new URL('fixtures/image.png',import.meta.url))], 'a.png', {type:'image/png'});
const mp4 = new File([await fs.readFile(new URL('fixtures/video.mp4',import.meta.url))], 'b.mp4', {type:'video/mp4'});
const seed = () => ({application:'pikko.',version:2,folders:[{id:'root',parentId:null,name:'2026-10 BigSpy'},{id:'brand',parentId:'root',name:'竞品',diskSegment:'竞品-fixed'}],assets:[
  {id:'image',folderId:'brand',title:'图片',notes:'保留备注',tags:['卖点'],rating:5,kind:'image',platform:'Meta',createdAt:'2026-10-28T00:00:00.000Z',status:'downloaded',size:png.size,relativePath:'Original/a.png',filename:'C:/old/Downloads/AdVault/Original/a.png',downloadId:7,tabId:8,sourcePage:'https://bigspy.com/adspy/creative/'+'a'.repeat(32)+'?app_type=1&search_flag=2&token=secret',research:{provider:'BigSpy',adId:'a'.repeat(32),runningDays:53,impressions:'100K',adText:'广告文案',appType:1,searchFlag:2}},
  {id:'video',folderId:'brand',title:'视频',rating:3,kind:'video',status:'imported',relativePath:'Original/b.mp4',size:mp4.size}
]});
const empty = () => ({schema:2,folders:[{id:'inbox',name:'待整理',parentId:null}],assets:[],settings:{localRoot:'C:/new/AdVault'}});
function directory(files = new Map([['Original/a.png',png],['Original/b.mp4',mp4]])) {
  const control = {files,writes:[],permission:'granted',failWrite:null};
  const handle = prefix => ({kind:'directory',name:prefix || 'AdVault',async queryPermission(){return control.permission;},async getDirectoryHandle(name,{create=false}={}){if(!create && ![...files.keys()].some(k=>k.startsWith(prefix+name+'/')))throw new DOMException('Missing directory','NotFoundError');return handle(prefix+name+'/');},async getFileHandle(name,{create=false}={}){
    const key=prefix+name;if(!create && !files.has(key))throw new DOMException('Missing file','NotFoundError');
    return {async getFile(){return files.get(key)},async createWritable(){let pending;return {async write(value){if(control.failWrite===key)throw Error('DISK_FULL');pending=value instanceof Blob?value:new Blob([value]);},async close(){files.set(key,pending);control.writes.push(key);},async abort(){pending=null;}}}};
  }});
  return {handle:handle(''),control};
}

test('new computer round trip preserves hierarchy, source, ratings and research while stripping old machine IDs',async()=>{
  const input=seed(), original=structuredClone(input), old=directory();
  await prepareMigration(input,old.handle);
  assert.deepEqual(input,original);
  assert.deepEqual(old.control.writes,[INDEX_NAME]);
  const moved=directory(new Map(old.control.files)); // fresh directory handle, no browser state
  const parsed=await readIndexFile(moved.control.files.get(INDEX_NAME));
  assert.equal(await verifyOriginals(parsed,moved.handle),2);
  const result=restoredVault(empty(),parsed);
  assert.deepEqual(result.folders,input.folders);
  for(const k of ['title','notes','tags','rating','createdAt','research'])assert.deepEqual(result.assets[0][k],input.assets[0][k]);
  assert.equal(result.assets[0].relativePath,'Original/a.png');
  assert(!JSON.stringify(result).includes('C:/'));assert(!('downloadId' in result.assets[0]));assert(!('tabId' in result.assets[0]));assert(!result.assets[0].sourcePage.includes('token='));
  assert.deepEqual(moved.control.writes,[]);assert.equal(moved.control.files.get('Original/a.png'),png);
});

test('legacy export accepts relative filenames; malformed, cyclic, duplicate, orphan and traversal indexes are rejected',async()=>{
  const old=seed();delete old.assets[0].relativePath;assert.equal(normalizeIndex(old).assets[0].relativePath,'Original/a.png');
  for(const mutate of [x=>x.application='other',x=>x.version=9,x=>x.folders.push(x.folders[0]),x=>x.folders[0].parentId='brand',x=>x.assets.push(x.assets[0]),x=>x.assets[0].folderId='missing',x=>x.assets[0].status='pending',x=>x.assets[0].relativePath='../secret',x=>x.assets[0].relativePath='a/%2e%2e/secret',x=>x.assets[0].relativePath='C:/secret',x=>x.assets[0].blobId='old-browser',x=>x.folders[0].diskSegment='../bad']){const input=seed();mutate(input);assert.throws(()=>normalizeIndex(input));}
  await assert.rejects(readIndexFile(new Blob(['not json'])),/JSON/);
  await assert.rejects(readIndexFile({size:21*1024*1024}),/20MB/);
});

test('missing, mismatched, denied and disguised originals stop restore; never alter media',async()=>{
  for(const modify of [d=>d.control.files.delete('Original/b.mp4'),d=>d.control.files.set('Original/a.png',new Blob(['<html>not a photo</html>'])),d=>d.control.files.set('Original/a.png',new Blob([png,'extra'])),d=>d.control.permission='denied']){const d=directory();modify(d);await assert.rejects(verifyOriginals(normalizeIndex(seed()),d.handle));assert.equal(d.control.writes.length,0);}
  const vault=seed(),before=structuredClone(vault);assert.throws(()=>restoredVault(vault,seed()),/已有记录/);assert.deepEqual(vault,before);
});

test('failed preparation or index write preserves previous index and does not touch originals',async()=>{
  const d=directory(),previous=new Blob(['previous-index']);d.control.files.set(INDEX_NAME,previous);
  d.control.files.delete('Original/b.mp4');await assert.rejects(prepareMigration(seed(),d.handle),/找不到/);assert.equal(d.control.files.get(INDEX_NAME),previous);
  d.control.files.set('Original/b.mp4',mp4);d.control.failWrite=INDEX_NAME;await assert.rejects(prepareMigration(seed(),d.handle),/DISK_FULL/);assert.equal(d.control.files.get(INDEX_NAME),previous);assert.equal(d.control.files.get('Original/a.png'),png);
});

test('browser-only originals are materialized before index commit and restore without old IndexedDB',async()=>{
  const stores={preferences:new Map(),originals:new Map()};
  const db={objectStoreNames:{contains:n=>n in stores},transaction(name){const tx={objectStore(){return {get:k=>request(()=>stores[name].get(k)),put:(v,k)=>request(()=>stores[name].set(k,v))}}};function request(fn){const r={};queueMicrotask(()=>{r.result=fn();r.onsuccess?.();queueMicrotask(()=>tx.oncomplete?.())});return r;}return tx;}};
  globalThis.indexedDB={open(){const r={};queueMicrotask(()=>{r.result=db;r.onsuccess?.()});return r;}};
  await saveOriginal('browser-copy',png);const input=seed();input.assets[0].blobId='browser-copy';delete input.assets[0].relativePath;
  const d=directory(),result=await prepareMigration(input,d.handle);assert.equal(result.browserCopies,1);assert.equal(d.control.writes.at(-1),INDEX_NAME);assert(!result.index.assets[0].blobId);assert.match(result.index.assets[0].relativePath,/^pikko-portable\//);
  stores.originals.clear();assert.equal(await verifyOriginals(result.index,d.handle),2);
});

test('actual background restore is library-only, serialized, backed up and rejects repeat or busy imports',async()=>{
  const local={vault:empty()},session={},listeners={};let fail=false;
  const storage=area=>({async get(keys){return Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,structuredClone(area[k])]));},async set(value){if(fail&&area===local)throw Error('QUOTA');Object.assign(area,structuredClone(value));},async remove(keys){for(const k of Array.isArray(keys)?keys:[keys])delete area[k];}});
  const event={addListener(){}};globalThis.chrome={storage:{local:storage(local),session:storage(session)},runtime:{id:'qa',onMessage:{addListener(fn){listeners.message=fn}}},downloads:{onDeterminingFilename:event,onChanged:event,onErased:event,onCreated:event,async search(){return []}},tabs:{async sendMessage(){}}};
  await import('../background.js?migration-test');
  const sender={id:'qa',url:'chrome-extension://qa/library.html'},call=(msg,from=sender)=>new Promise(r=>listeners.message(msg,from,r)),msg={type:'library.restore',index:seed()};
  const baseline=structuredClone(local.vault);assert.match((await call(msg,{id:'qa',url:'https://bigspy.com',tab:{url:'https://bigspy.com'}})).error,/素材库/);
  session.arm={};assert.match((await call(msg)).error,/采集/);delete session.arm;
  fail=true;assert.match((await call(msg)).error,/QUOTA/);assert.deepEqual(local.vault,baseline);assert.equal(local.vaultMigrationBackup,undefined);fail=false;
  const results=await Promise.all([call(msg),call(msg)]);assert.equal(results.filter(r=>r.ok).length,1);assert.match(results.find(r=>r.error).error,/已有记录/);assert.equal(local.vault.assets.length,2);assert.deepEqual(local.vaultMigrationBackup.vault,baseline);assert(!local.vault.assets[0].downloadId);
});
