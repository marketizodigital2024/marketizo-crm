'use strict';
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const source = fs.readFileSync(process.env.EMPLOYEE_PORTAL_SOURCE || __dirname + '/../employee-portal.js', 'utf8');
const named = name => {
  const start = source.search(new RegExp('(?:async )?function ' + name + '\\('));
  return start < 0 ? '' : source.slice(start, source.indexOf('\n}', start) + 2);
};
const loginStart = source.indexOf('document.getElementById("employeeLoginForm").addEventListener');
const login = source.slice(loginStart, source.indexOf('\ndocument.querySelectorAll("[data-employee-tab]")', loginStart));
const logoutStart = source.indexOf('document.getElementById("logoutEmployee")?.addEventListener');
const logout = source.slice(logoutStart, source.indexOf('\ndocument.getElementById("weeklyTaskButton")', logoutStart));
const startupStart = source.indexOf('const initialEmployeeSession = getEmployeeSession();');
const startup = source.slice(startupStart, source.indexOf('// Keep employee navigation functional', startupStart));
const employee = {id:'fixture-employee',email:'fixture@example.invalid',name:'Fixture',isOperationalAdmin:false};
const valid = token => ({employeeId:employee.id,email:employee.email,token,expiresAt:Date.now()+3600000});
const reply = (status, body={}) => ({ok:status<300,status,json:async()=>body});
const approved = () => reply(200,{ok:true,employee});
const deferred = () => {let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const settle = async () => {for(let i=0;i<12;i++)await Promise.resolve();};
function fixture({cached=true}={}) {
  const pending = JSON.stringify([{workLog:{id:'unsent-fixture',employeeId:employee.id,minutes:20}}]);
  const storage=new Map([['session',JSON.stringify(valid('original'))],['marketizoPendingEmployeeWorkLogsV1',pending]]);
  const elements=new Map(), handlers={}, timers=[];
  function element(id){
    if(!elements.has(id))elements.set(id,{hidden:id==='employeeLoginScreen',disabled:false,textContent:'',dataset:{},
      addEventListener(type,fn){handlers[id+':'+type]=fn;},querySelector(){return element('submit');},reset(){}});
    return elements.get(id);
  }
  const context={employeeSessionKey:'session',employeeSessionDuration:3600000,employeeAuthRevision:0,
    state:{employees:cached?[{...employee,status:'Aktivan'}]:[]},activeEmployee:null,
    document:{getElementById:element,documentElement:{classList:{remove(){}}}},
    localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
    window:{setTimeout(fn,ms){timers.push({fn,ms});if(ms===1200)queueMicrotask(fn);return timers.length;},clearTimeout(){},
      location:{protocol:'https:',search:''},MarketizoRemote:{startPolling(){}}},
    FormData:class{get(key){return key==='email'?employee.email:'fixture-password';}},
    fetchEmployeeAuth:async()=>approved(),hydrateOnlineState:async()=>{},onlineHydrationPromise:null,
    showCachedEmployeeSession(){return false;},syncPendingWorkLogs(){},renderEmployeePortal(){context.renders++;},renders:0,
    setupDailyMinuteProgress(){},setupPauseActivityEntry(){},console,
  };
  vm.createContext(context);
  vm.runInContext(['getEmployeeSession','employeeAuthIsCurrent','setEmployeeSession','restoreEmployeeSession'].map(named).join('\n')+'\n'+login+'\n'+logout,context);
  return {context,storage,element,handlers,timers,pending,
    session:()=>JSON.parse(storage.get('session')||'null'),
    submit:()=>handlers['employeeLoginForm:submit']({preventDefault(){},currentTarget:element('employeeLoginForm')}),
    assertDraft(){assert.equal(storage.get('marketizoPendingEmployeeWorkLogsV1'),pending);}};
}
(async()=>{
  let f=fixture({cached:false});
  assert.equal(await f.context.restoreEmployeeSession(),true,'Valid server session survives an empty employee cache');
  assert.equal(f.session().token,'original');assert.equal(f.context.activeEmployee.id,employee.id);f.assertDraft();

  f=fixture();f.context.fetchEmployeeAuth=async()=>reply(401);
  assert.equal(await f.context.restoreEmployeeSession(),false);assert.equal(f.session(),null,'An actually invalid session is removed');f.assertDraft();
  f=fixture();let calls=0;f.context.fetchEmployeeAuth=async()=>{calls++;return reply(503);};
  assert.equal(await f.context.restoreEmployeeSession(),false);assert.equal(calls,2);assert.equal(f.session().token,'original','Temporary server failures do not erase the session');f.assertDraft();

  for(const status of [200,401,503]){
    f=fixture();const gate=deferred();f.context.fetchEmployeeAuth=()=>gate.promise;
    const restoring=f.context.restoreEmployeeSession();
    f.storage.set('session',JSON.stringify(valid('new-session')));
    gate.resolve(status===200?approved():reply(status));
    assert.equal(await restoring,false);assert.equal(f.session().token,'new-session');assert.equal(f.context.renders,0);f.assertDraft();
  }
  f=fixture();const body=deferred();f.context.fetchEmployeeAuth=async()=>({ok:true,status:200,json:()=>body.promise});
  const readingBody=f.context.restoreEmployeeSession();await settle();
  f.context.employeeAuthRevision++;f.storage.set('session',JSON.stringify(valid('new-session')));
  body.resolve({ok:true,employee});assert.equal(await readingBody,false);assert.equal(f.session().token,'new-session');assert.equal(f.context.renders,0);

  // Run the real startup and login handlers with a delayed old 401.
  f=fixture();const old=deferred();f.context.fetchEmployeeAuth=payload=>payload.action==='validate'?old.promise:Promise.resolve(reply(200,{ok:true,employee,token:'new-login',expiresAt:Date.now()+3600000}));
  const boot=vm.runInContext(startup,f.context);await settle();
  await f.submit();assert.equal(f.element('employeeApp').hidden,false);assert.equal(f.session().token,'new-login');
  old.resolve(reply(401));await boot;
  assert.equal(f.session().token,'new-login');assert.equal(f.element('employeeApp').hidden,false,'Old startup cannot hide a successful new login');assert.equal(f.element('employeeLoginScreen').hidden,true);f.assertDraft();

  // Logout must win over any successful validation still in flight.
  f=fixture();const validating=deferred();f.context.fetchEmployeeAuth=()=>validating.promise;
  const beforeLogout=f.context.restoreEmployeeSession();f.handlers['logoutEmployee:click']();validating.resolve(approved());
  assert.equal(await beforeLogout,false);assert.equal(f.session(),null);assert.equal(f.context.activeEmployee,null);assert.equal(f.element('employeeApp').hidden,true);f.assertDraft();

  // Only the most recently submitted login can become the active actor/session.
  f=fixture();const first=deferred(),second=deferred();let index=0;
  f.context.fetchEmployeeAuth=()=>[first.promise,second.promise][index++];
  const a=f.submit(),b=f.submit();
  second.resolve(reply(200,{ok:true,employee,token:'latest-login',expiresAt:Date.now()+3600000}));await b;
  first.resolve(reply(200,{ok:true,employee:{...employee,id:'previous-actor'},token:'stale-login',expiresAt:Date.now()+3600000}));await a;
  assert.equal(f.session().token,'latest-login');assert.equal(f.context.activeEmployee.id,employee.id);f.assertDraft();

  // Storage failure is explicit; it must not render a falsely authenticated portal.
  f=fixture();f.storage.delete('session');f.element('employeeLoginScreen').hidden=false;f.element('employeeApp').hidden=true;
  f.context.fetchEmployeeAuth=async()=>reply(200,{ok:true,employee,token:'cannot-save',expiresAt:Date.now()+3600000});
  f.context.localStorage.setItem=()=>{throw Error('QuotaExceededError');};
  await f.submit();assert.equal(f.session(),null);assert.equal(f.context.activeEmployee,null);assert.equal(f.context.renders,0);assert.equal(f.element('employeeApp').hidden,true);
  assert.match(f.element('employeeLoginError').textContent,/nije uspeo da sačuva prijavu/);assert.equal(f.element('submit').disabled,false);f.assertDraft();
  f.context.localStorage.getItem=()=>{throw Error('SecurityError');};f.context.localStorage.removeItem=()=>{throw Error('SecurityError');};
  assert.equal(f.context.getEmployeeSession(),null,'Blocked storage does not crash startup');

  // The actual hydration cannot cache or adopt a response requested by an old actor.
  f=fixture();const hydration=deferred(),effects=[];
  f.context.window.MarketizoRemote={load:async options=>{assert.equal(options.writeLocal,false);return hydration.promise;},adoptBaseline:()=>effects.push('baseline'),cache:()=>effects.push('cache')};
  f.context.loadState=payload=>payload;f.context.renderLoginHint=()=>{};
  vm.runInContext(named('hydrateOnlineState'),f.context);
  const staleState=f.context.hydrateOnlineState();f.context.employeeAuthRevision++;
  f.storage.set('session',JSON.stringify(valid('new-actor')));hydration.resolve({payload:{employees:[{id:'old-actor'}]}});await staleState;
  assert.deepEqual(effects,[]);assert.equal(f.context.state.employees[0].id,employee.id);f.assertDraft();
  const current=f.context.hydrateOnlineState();await current;assert.deepEqual(effects,['baseline','cache']);
  assert.equal(f.context.state.employees[0].id,'old-actor','Current-session state still hydrates normally');
  console.log('PASS employee session recovery: empty cache, delayed auth/body/startup, overlapping logins, logout, transient failures, blocked storage and stale hydration; pending work entries preserved.');
})().catch(error=>{console.error(error);process.exitCode=1;});
