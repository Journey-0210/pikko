import test from 'node:test';
import assert from 'node:assert/strict';
import {buildArchive} from '../archive.js';

test('product archive combines the same competitor and month across sources without changing stored folders',()=>{
  const folders=[
    {id:'old',name:'2026-10 BigSpy'}, {id:'a',parentId:'old',name:'Tambadana'}, {id:'af',parentId:'a',name:'FB'},
    {id:'official',name:'2026-10 非 BigSpy'}, {id:'b',parentId:'official',name:'Tambadana'}, {id:'bg',parentId:'b',name:'GG'},
    {id:'product',name:'Adapundi'}, {id:'competitor',parentId:'product',name:'AdaKami'}, {id:'month',parentId:'competitor',name:'2026-11'},
    {id:'unknown',name:'Unrelated research'}, {id:'cycle',parentId:'cycle',name:'Cycle'}
  ];
  const assets=[{id:'1',folderId:'af'},{id:'2',folderId:'bg'},{id:'3',folderId:'month'},{id:'4',folderId:'unknown'},{id:'5',folderId:'missing'}];
  const before=JSON.stringify({folders,assets});
  const archive=buildArchive(folders,assets,{old:'Jomdana',official:'Jomdana'});
  assert.deepEqual(archive.competitors('Jomdana'),[{name:'Tambadana',count:2}]);
  assert.deepEqual(archive.months('Jomdana','Tambadana'),['2026-10']);
  assert.deepEqual(assets.filter(a=>archive.matches(a,{product:'Jomdana',competitor:'Tambadana',month:'2026-10'})).map(a=>a.id),['1','2']);
  assert.equal(archive.entries.get('month').product,'Adapundi');
  assert.equal(archive.entries.get('month').competitor,'AdaKami');
  assert.equal(archive.matches(assets[2],{product:'Jomdana'}),false);
  assert.equal(archive.matches(assets[3],{product:'unassigned'}),true);
  assert.equal(archive.matches(assets[4],{product:'unassigned'}),true);
  assert.equal(JSON.stringify({folders,assets}),before);
});

test('monthly navigation includes empty months and sorts newest first; download date does not assign a month',()=>{
  const folders=[{id:'p',name:'Happycash'},{id:'m10',name:'2026-10',parentId:'p'},{id:'brand',name:'Competitor',parentId:'m10'},{id:'m11',name:'2026-11',parentId:'p'},{id:'undated',name:'Reference',parentId:'p'}];
  const archive=buildArchive(folders,[{folderId:'undated',createdAt:'2026-11-18'}]);
  assert.deepEqual(archive.months('Happycash'),['2026-11','2026-10']);
  assert.equal(archive.entries.get('brand').competitor,'Competitor');
  assert.equal(archive.entries.get('undated').month,null);
  assert.deepEqual(archive.competitors('Jomdana'),[]);
});
