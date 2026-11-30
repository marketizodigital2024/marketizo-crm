const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const database=require('../lib/database-request.js');
const base=__dirname+'/../';
const source=fs.readFileSync(base+'api/kpi.js','utf8');
const env={SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture',KPI_ADMIN_PASSWORD:'password',CLICKUP_API_TOKEN:'fixture',CLICKUP_CLIENT_LIST_ID:'fixture'};
const employees=[{id:'smm',name:'Ana',position:'Social Media Manager'},{id:'scenario',name:'Bojan',positions:['Editor','Scenario']},{id:'other',name:'Editor',position:'Editor'},{id:'inactive',name:'Inactive',position:'Scenario',active:false}];
const main={clients:[{id:'own',name:'Own client'},{id:'foreign',name:'Foreign client'}],employees};
const data={questions:[{id:'team',target:'team',type:'rating',required:true,text:'Ocena'}],assignments:[],links:[],invites:[{id:'secret-invite',clientId:'own',month:'2026-11',usedAt:'2026-11-30',createdAt:'2026-11-01',tokenHash:'SECRET',team:[],questions:[]}],responses:[{answers:{team:1},comment:'PRIVATE'}]};
let writes=0;
const reply=value=>({ok:true,json:async()=>value});
async function fetchFixture(input,opts={}){const url=new URL(input);if(url.hostname==='api.clickup.com'){if(url.pathname.endsWith('/field'))return reply({fields:[]});return reply({tasks:[{name:'Own client',custom_fields:[{name:'SMM',value:'Ana'},{name:'Scenarista',value:'Bojan'}]},{name:'Foreign client',custom_fields:[]}]});}assert.equal(url.hostname,'fixture.invalid');if(opts.method){writes++;return reply([{}]);}return reply([{updated_at:'fixture-time',payload:url.searchParams.get('id')==='eq.marketizo-main'?main:data}]);}
const ctx={module:{exports:{}},process:{env},Buffer,URL,Date,AbortController,setTimeout,clearTimeout,fetch:fetchFixture,require:name=>name==='crypto'?crypto:name==='../lib/database-request.js'?database:name==='./state.js'?{helpers:{verifyAccessToken:token=>token==='invalid'?null:{employeeId:token,role:token==='client'?'client':'employee'}}}:require(base+'api/'+name)};
vm.runInNewContext(source,ctx);
async function call(action,token,body){let status,result;const res={status(n){status=n;return this;},setHeader(){return this;},json(v){result=v;}};await ctx.module.exports({method:body?'POST':'GET',query:{action,month:'2026-11'},headers:{authorization:'Bearer '+token},body},res);return {status,result};}
(async()=>{
 for(const token of ['smm','scenario']){let r=await call('tracking',token);assert.equal(r.status,200);assert.equal(r.result.clients.length,1);assert.equal(r.result.clients[0].status,'completed');assert.deepEqual(Object.keys(r.result.clients[0]).sort(),['id','lastCreatedAt','name','status']);assert(!JSON.stringify(r.result).includes('SECRET'));assert(!JSON.stringify(r.result).includes('PRIVATE'));for(const action of ['admin','roster','questions','deleteResponse','assignment','link'])assert.equal((await call(action,token,action==='admin'||action==='roster'?null:{})).status,403);assert.equal((await call('invite',token,{clientId:'foreign',month:'2026-11'})).status,403);}
 for(const token of ['invalid','client','other','inactive'])assert([401,403].includes((await call('tracking',token)).status));
 assert.equal(writes,0);let r=await call('invite','smm',{clientId:'own',month:'2026-11'});assert.equal(r.status,200);assert.match(r.result.url,/feedback.html\?token=[a-f0-9]{64}$/);assert.equal(writes,1);assert(!('responses' in r.result));console.log('PASS: employee KPI tracking restricts roles, assigned clients and actions; hides answers and secrets; allows invite creation.');
})().catch(e=>{console.error(e);process.exitCode=1;});
