import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {safePage} from '../core.js';
const source=fs.readFileSync(new URL('../library.js',import.meta.url),'utf8');
const helpers=source.slice(source.indexOf('async function downloadAsset('),source.indexOf("$('detail-save-file').addEventListener"));
const button=()=>({disabled:false,attributes:{},setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];}});

test('card download saves only the original bytes and filename, blocks repeat clicks and recovers from unreadable files',async()=>{
  let release,reads=0;const saved=[],messages=[];
  const bytes=new Blob(['original image or video bytes']);
  const context=vm.createContext({directoryHandle:{},async readAssetOriginal(){reads++;return new Promise(resolve=>{release=()=>resolve(bytes);});},downloadBlob(blob,name){saved.push({blob,name});},toast(...args){messages.push(args);},errorMessage:e=>e.message});
  vm.runInContext(helpers,context);
  const control=button(),asset={filename:'C:/Downloads/AdVault/Brand/Creative.mp4'};
  const first=context.downloadAsset(asset,control);assert(control.disabled);assert.equal(control.attributes['aria-busy'],'true');
  await context.downloadAsset(asset,control);assert.equal(reads,1);release();await first;
  assert.equal(saved.length,1);assert.equal(saved[0].blob,bytes);assert.equal(saved[0].name,'Creative.mp4');assert.equal(control.disabled,false);assert.deepEqual(control.attributes,{});
  context.readAssetOriginal=async()=>{throw Error('missing original');};
  await context.downloadAsset({relativePath:'Brand/Image.png'},control);
  assert.equal(saved.length,1);assert.deepEqual(messages.at(-1),['missing original',true]);assert.equal(control.disabled,false);
  await context.downloadAsset({relativePath:'Brand/Image.png'},control,bytes);
  assert.equal(saved.at(-1).name,'Image.png');assert.equal(saved.at(-1).blob,bytes);
});

test('copy uses the safe source URL, never the media URL, and reports missing links or clipboard failure',async()=>{
  const copied=[],messages=[];const control=button();
  const context=vm.createContext({safePage,navigator:{clipboard:{async writeText(value){copied.push(value);}}},toast(...args){messages.push(args);}});
  vm.runInContext(helpers,context);
  const url='https://app.bigspy.com/en/adspy/creative/'+'a'.repeat(32)+'?app_type=1&search_flag=2&token=private';
  await context.copyAssetSource({sourcePage:url,mediaUrl:'https://example.com/video.mp4'},control);
  assert.deepEqual(copied,[safePage(url)]);assert(!copied[0].includes('token'));assert(copied[0].includes('app_type=1'));assert.equal(control.disabled,false);
  await context.copyAssetSource({sourcePage:'javascript:alert(1)'},control);assert.equal(copied.length,1);assert.equal(messages.at(-1)[1],true);
  context.navigator.clipboard.writeText=async()=>{throw Error('denied');};
  await context.copyAssetSource({sourcePage:url},control);assert.equal(messages.at(-1)[1],true);assert.equal(control.disabled,false);
});
