import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {researchSortValue} from '../research.js';
const research=value=>({provider:'BigSpy',adId:'123',...value});

test('metric sorting compares source units as numbers and keeps unknown values distinct from zero',()=>{
  for(const [value,expected] of [['950K',950000],['1.2M',1200000],['2b',2000000000],['9.9K',9900],['1,234',1234],['1.2万',12000],['2亿',200000000],['3K+',3000],['0',0],['—',-1],['1K–2K',-1],['not available',-1]])assert.equal(researchSortValue(research({impressions:value}),'impressions'),expected);
  assert.equal(researchSortValue(research({runningDays:0}),'runningDays'),0);
  assert.equal(researchSortValue(research({}),'runningDays'),-1);
  assert.equal(researchSortValue(research({firstSeen:'2026-99-99'}),'firstSeen'),-1);
  assert.equal(researchSortValue(null,'score'),-1);
});

test('displayed assets use numeric data sorts with missing values last and stable rating tie breaks',()=>{
  const state={assets:[
    {id:'missing',rating:5,createdAt:'2026-11-18'},
    {id:'million',rating:3,research:research({impressions:'1.2M',score:'2K',popularity:'0',runningDays:0,firstSeen:'2026-11-16'}),createdAt:'2026-11-01'},
    {id:'thousand',rating:5,research:research({impressions:'950K',score:'12K',popularity:'800',runningDays:50,firstSeen:'2026-11-01'}),createdAt:'2026-11-01'},
    {id:'zero',rating:1,research:research({impressions:'0',score:'0',popularity:'800',runningDays:2,firstSeen:'2026-11-17'}),createdAt:'2026-11-01'}
  ]};
  const view={mode:'all',folderId:null,search:'',kind:'all',platform:'all',rating:0,sort:'impressions'};
  const source=fs.readFileSync(new URL('../library.js',import.meta.url),'utf8');
  const scope=vm.createContext({state,view,researchSortValue,Date,matchesPeriod:()=>true});
  vm.runInContext(source.slice(source.indexOf('function filteredAssets('),source.indexOf('function statusLabel(')),scope);
  const order=sort=>{view.sort=sort;return Array.from(scope.filteredAssets(),a=>a.id);};
  assert.deepEqual(order('impressions'),['million','thousand','zero','missing']);
  assert.deepEqual(order('score'),['thousand','million','zero','missing']);
  assert.deepEqual(order('popularity'),['thousand','zero','million','missing']);
  assert.deepEqual(order('running'),['thousand','zero','million','missing']);
  assert.deepEqual(order('firstSeen'),['zero','million','thousand','missing']);
});
