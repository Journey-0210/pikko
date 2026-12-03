import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {annotateRun,summarizeAds,WRITER,REVIEWER} from '../outlines.mjs';

const ad=(id,adText)=>({id,kind:'video',research:{advertiser:'Example',adText}});
const translated={id:1,meaning:'邀请用户下载应用。',outline:'展示记账功能，提示下载。'};
const reply=value=>({text:JSON.stringify(value),usage:{input_tokens:123,output_tokens:14}});

test('batch, final review and replay preserve baseline and avoid repeat model calls',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pikko-cache-test-'));
  try{
    const assets=['old','new'].map(id=>ad(id,'Download the app and track spending.'));
    const jobs=[{saved:assets.map(a=>({assetId:a.id}))}];
    const calls=[],notes=[];
    const options={assets,jobs,baseline:new Set(['old']),cachePath:path.join(dir,'cache.json'),
      writeNote:async(a,note)=>{notes.push(a.id);a.notes=note;return true;},
      ask:async(model,prompt,images)=>{
        calls.push(model);assert.deepEqual(images,[]);
        if(model===WRITER){assert.equal(JSON.parse(prompt.split('\n').at(-1)).length,1);return reply([translated]);}
        return reply({issues:[]});
      }};
    const first=await annotateRun(options);
    assert.deepEqual(calls,[WRITER,REVIEWER]);assert.deepEqual(notes,['new']);assert.equal(first.review.status,'抽查通过');
    assert.match(jobs[0].saved[0].chineseOutline,/中文大意：.*\n广告纲要：/);
    const again=await annotateRun(options);
    assert.equal(again.reused,2);assert.equal(again.calls.length,0);assert.deepEqual(notes,['new']);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('unavailable writer stops paid calls, including reviewer; missing or repeated answers stay pending',async()=>{
  const ads=Array.from({length:15},(_,i)=>ad(String(i),'Long enough sample advertising text '+i));
  const save=async()=>assert.fail('unexpected write');
  const failed=await summarizeAds(ads,{save,ask:async()=>{throw Error('offline');}});
  assert.equal(failed.calls.length,1);assert.equal(failed.pending.length,15);
  const duplicate=await summarizeAds(ads.slice(0,2),{save,ask:async()=>reply([translated,translated])});
  assert.equal(duplicate.pending.length,2);assert.equal(duplicate.calls.length,1);
});

test('textless video uses ordered frames and keeps asset IDs tied to answers',async()=>{
  const assets=[ad('v1',''),ad('v2','')];
  const result=await summarizeAds(assets,{review:false,preview:async a=>a.id==='v1'?['a','b','c']:['d','e','f'],
    ask:async(model,prompt,images)=>{
      assert.equal(model,WRITER);assert.deepEqual(images,['a','b','c','d','e','f']);
      assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)).map(r=>r.images),[[1,2,3],[4,5,6]]);
      return reply([translated,{id:2,meaning:'',outline:''}]);
    },save:async a=>a.id==='v1'});
  assert.equal(result.written,1);assert.equal(result.pending[0].assetId,'v2');assert.equal(result.calls.length,1);
});

test('flagged translations are withheld for every matching asset',async()=>{
  const assets=['1','2'].map(id=>ad(id,'Download this application.'));
  const result=await summarizeAds(assets,{save:async()=>assert.fail('flagged translation was saved'),
    ask:async model=>reply(model===WRITER?[translated]:{issues:[{id:1,reason:'原文未提到记账'}]})});
  assert.equal(result.review.status,'需复核');assert.equal(result.written,0);assert.equal(result.pending.length,2);
});

test('stop after previews prevents the paid call and preserves the stop code',async()=>{
  let stop=false;
  const result=await summarizeAds([ad('short','')],{
    preview:async()=>{stop=true;return ['frame.jpg'];},
    check:async()=>{if(stop)throw Object.assign(Error('stop'),{code:'COLLECTION_STOP'});},
    ask:async()=>assert.fail('paid call after stop'),save:async()=>assert.fail('no draft')});
  assert.equal(result.interruption.code,'COLLECTION_STOP');assert.equal(result.calls.length,0);
  assert.equal(result.pending[0].assetId,'short');
});
