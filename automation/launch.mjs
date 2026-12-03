import {spawn,execFileSync} from 'node:child_process';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {ROOT,CONFIG_PATH,FFMPEG} from './runtime.mjs';
// The URI has no shell metacharacters or literal double quotes, even in a relocated folder.
const url=pathToFileURL(`${ROOT}/automation/run.mjs`).href.replaceAll("'",'%27');
const windows=process.platform==='win32';
function executable(name){
  if(path.isAbsolute(name))return name;
  try{return execFileSync(windows?'where.exe':'which',[name],{windowsHide:true,encoding:'utf8',stdio:['ignore','pipe','pipe']})
    .trim().split(/\r?\n/).find(file=>!windows||/\.(exe|cmd)$/i.test(file));}
  catch{return undefined;}
}
// Ego runs the module in its own Node process. Pass only these resolved inputs.
const inputs={PIKKO_CONFIG_PATH:CONFIG_PATH,PIKKO_FFMPEG:executable(FFMPEG)||FFMPEG,PIKKO_CODEX_BIN:executable('codex')};
const encoded=Buffer.from(JSON.stringify(inputs)).toString('base64url');
const expression=`Object.assign(process.env,JSON.parse(Buffer.from('${encoded}','base64url').toString()));await import('${url}')`;
const child=windows?spawn('cmd.exe',['/d','/s','/c','ego-browser nodejs -e "%PIKKO_ENTRY%"'],{cwd:ROOT,env:{...process.env,PIKKO_ENTRY:expression},stdio:'inherit',windowsHide:true,windowsVerbatimArguments:true}):spawn('ego-browser',['nodejs','-e',expression],{cwd:ROOT,stdio:'inherit'});
child.on('error',error=>{console.error(error.message);process.exitCode=1;});
child.on('exit',(code,signal)=>{process.exitCode=code??1;if(signal)console.error('Collector ended with signal '+signal);});
