import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {buildArchive} from '../archive.js';
const source=fs.readFileSync(new URL('../library.js',import.meta.url),'utf8');
const submitSource=source.slice(source.indexOf("$('folder-form').addEventListener('submit'"),source.indexOf("$('folder-delete').addEventListener"));

test('monthly and competitor creation use real folder.create parent IDs, validate before writing and reuse existing archives',async()=>{
  for(const [mode,name,competitor,expected] of [
    ['month','2026-12','Tambadana',['Jomdana','Tambadana','2026-12']],
    ['competitor','New Brand',null,['Jomdana','New Brand']],
    ['month','2026-13',null,[]],
    ['month','2026-11',null,[]]
  ]){
    const state={folders:name==='2026-11'?[{id:'p',name:'Jomdana'},{id:'m',name:'2026-11',parentId:'p'}]:[],assets:[]};
    const calls=[],chosen=[];let submit;
    const nodes={'folder-form':{addEventListener(_,fn){submit=fn;}},'folder-submit':{disabled:false},'folder-name':{value:name},'folder-dialog':{close(){}},'folder-error':{hidden:true}};
    const scope=vm.createContext({state,folderMode:{mode,product:'Jomdana',competitor},$:id=>nodes[id],Set,archive:buildArchive(state.folders,[]),expandedFolders:new Set(),toast(){},chooseArchive(value){chosen.push(value);},async reloadState(){scope.archive=buildArchive(state.folders,[]);},async rpc(message){assert.equal(message.type,'folder.create');assert.equal(message.parentId??null,state.folders.at(-1)?.id??null);const folder={id:String(state.folders.length+1),name:message.name,parentId:message.parentId};state.folders.push(folder);calls.push(message);return{ok:true,folder};}});
    vm.runInContext(submitSource,scope);await submit({preventDefault(){}});
    assert.deepEqual(calls.map(c=>c.name),expected);
    assert.equal(nodes['folder-submit'].disabled,false);
    if(name==='2026-13'){assert.equal(nodes['folder-error'].hidden,false);assert.equal(chosen.length,0);}
    else{assert.equal(chosen.length,1);assert.equal(chosen[0].product,'Jomdana');}
  }
});
