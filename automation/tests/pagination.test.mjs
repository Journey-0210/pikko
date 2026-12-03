import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {nextResultPage} from '../browser.mjs';
test('listing boundary opens the first detail on the following page only after its metadata settles; last page stays closed',async()=>{
 let number=1,disabled=false,dialog=true,opened=0;const calls=[];
 const next={classList:{contains:()=>disabled},getAttribute:()=>String(disabled),querySelector:()=>({get disabled(){return disabled;},click(){number++;calls.push('page');}})};
 const button={disabled:false,getAttribute:()=>null,parentElement:null,click(){opened++;calls.push('detail');dialog=true;}};
 const article={parentElement:null,getAttribute:()=>null,querySelectorAll:()=>[button]};button.parentElement=article;
 const form={innerText:'Time Malaysia Advertisers',querySelectorAll:()=>[]};
 let time=0;const document={body:{},querySelector:s=>s==='.ant-pagination-next'?next:s==='.ant-pagination-item-active'?{title:String(number)}:s==='article'?article:s==='form'?form:null,querySelectorAll:s=>s==='[role="dialog"]'?[{getClientRects:()=>dialog?[{}]:[]}]:s==='article'?[{textContent:'creative page '+number}]:[]};
 const context=vm.createContext({document,Date:{now:()=>time},getComputedStyle:()=>({pointerEvents:'auto'}),Error});
 const invoke=(fn,arg)=>vm.runInContext(`(${fn.toString()})(${JSON.stringify(arg)})`,context);
 const page={evaluate:async(fn,arg)=>invoke(fn,arg),keyboard:{press:async key=>{assert.equal(key,'Escape');dialog=false;calls.push('close');}},waitForFunction:async(fn,arg)=>{let ready=invoke(fn,arg);if(!ready){time+=1500;ready=invoke(fn,arg);}assert.equal(ready,true);calls.push('ready');}};
 assert.equal(await nextResultPage(page),true);assert.equal(number,2);assert.equal(opened,1);assert.deepEqual(calls,['close','ready','page','ready','ready','detail']);
 disabled=true;const before=[...calls];assert.equal(await nextResultPage(page),false);assert.deepEqual(calls,before);assert.equal(opened,1);
});
