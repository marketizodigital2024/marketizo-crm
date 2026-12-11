'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/../remote-state.js','utf8');
async function run(mode){
 const stored=new Map([['agencyCrmData','recovery'],['marketizoPendingEmployeeWorkLogsV1','unsent'],['marketizoAdminSession',JSON.stringify({role:'full-admin',employeeId:'owner',token:'fixture',expiresAt:Date.now()+10000})]]);
 const original=new Map(stored);let writes=0,puts=0,timer;
 const payload={employees:[{id:'owner'}],large:mode==='large'?'x'.repeat(600*1024):'small'};
 const context={window:{location:{pathname:'/',protocol:'https:'},setTimeout(fn){timer=fn;return 1},clearTimeout(){},setInterval(){},clearInterval(){}},localStorage:{getItem:k=>stored.get(k)||null,setItem(k,v){writes++;if(mode==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});stored.set(k,v)}},document:{addEventListener(){}},console,AbortController,fetch:async(url,opts={})=>{if(opts.method==='PUT')puts++;return {ok:true,status:200,json:async()=>({ok:true,configured:true,payload,updatedAt:'v1'})}}};
 vm.createContext(context);vm.runInContext(fs.readFileSync(__dirname+'/../lib/state-patch.js','utf8'),context);vm.runInContext(source,context);const api=context.window.MarketizoRemote;
 assert.equal((await api.load()).online,true);
 assert.equal(api.cache(payload),false);assert.equal(api.cache(payload),false);
 const pending=api.save(payload,{immediate:true});await timer();assert.equal((await pending).ok,true);assert.equal(puts,1);
 assert.equal(writes,mode==='quota'?1:0);
 for(const [key,value] of original)assert.equal(stored.get(key),value);
 assert.equal(api.status().online,true);
}
(async()=>{await run('large');await run('quota');console.log('PASS oversized/full cache: bounded writes, online load and save, sessions and unsent recovery preserved');})().catch(e=>{console.error(e);process.exitCode=1});
