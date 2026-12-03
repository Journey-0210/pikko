import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {selectCaptureFolder} from '../browser.mjs';
test('capture folder activates the exact closed-shadow button without scrolling or pointer input; disabled and ambiguous targets fail safely',async()=>{
 for(const mode of ['valid','disabled','ambiguous','changed']){
  let clicks=0,released=0;const calls=[],label='Select exact folder';
  const button={tagName:'BUTTON',dataset:{folderId:'target'},disabled:mode==='disabled',getAttribute:n=>n==='aria-label'?(mode==='changed'?'different':label):n==='aria-pressed'?(clicks?'true':'false'):null,click(){clicks++;},getRootNode(){return {querySelectorAll:()=>[button]};}};
  const node={nodeName:'BUTTON',nodeId:9,attributes:['data-folder-id','target','aria-label',label]};
  let ready=false;
  const page={async waitForSelector(selector,options){assert.equal(selector,`loc=role:button[name=${JSON.stringify(label)}]`);assert.equal(options.timeout,10000);await new Promise(r=>setTimeout(r,10));ready=true;},async cdp(method,arg){assert(ready,'Folder DOM read before async picker is ready');calls.push(method);if(method==='DOM.getDocument')return {root:{nodeName:'DOCUMENT',children:[{nodeName:'DIV',shadowRoots:[{nodeName:'#shadow-root',children:mode==='ambiguous'?[node,node]:[node]}]}]}};if(method==='DOM.resolveNode')return {object:{objectId:'button'}};if(method==='Runtime.releaseObject'){released++;return {};}if(method==='Runtime.callFunctionOn'){try{return {result:{value:vm.runInNewContext('('+arg.functionDeclaration+')',{Error}).apply(button,arg.arguments.map(a=>a.value))}};}catch{return {exceptionDetails:{text:'refused'}};}}throw Error('Unexpected method');}};
  if(mode==='valid'){await selectCaptureFolder(page,'target',label);assert.equal(clicks,1);assert.equal(released,1);}
  else{await assert.rejects(selectCaptureFolder(page,'target',label));assert.equal(clicks,0);assert.equal(released,mode==='ambiguous'?0:1);}
  assert(!calls.some(x=>/Input|scroll/.test(x)));
 }
});
test('missing capture folder stops at the readiness wait without DOM activation',async()=>{
 let read=false;
 const page={async waitForSelector(){throw Error('Target folder not rendered');},async cdp(){read=true;}};
 await assert.rejects(selectCaptureFolder(page,'missing','Missing folder'),/not rendered/);
 assert.equal(read,false);
});
