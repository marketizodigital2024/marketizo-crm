import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';
const db=new PGlite();await db.waitReady;
await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create table public.agency_crm_state(id text primary key,payload jsonb,updated_at timestamptz);grant select,insert,update on public.agency_crm_state to service_role;');
await db.query("insert into agency_crm_state values('marketizo-main',$1,now())",[JSON.stringify({employees:[{id:'emp-miljan',name:'Miljan'},{id:'lead',name:'Leader',isLeader:true},{id:'worker',name:'Worker',leaderId:'lead'}]})]);
const file=name=>fs.readFileSync(new URL('../database/'+name,import.meta.url),'utf8');await db.exec(file('employee-kpi.sql'));
const old={id:'old-entry',activity:'Nema izvestaj nakon snimanja',history:[{note:'Keep this'}]};
await db.query("insert into agency_crm_state values('marketizo-employee-kpi-v1',$1,now())",[JSON.stringify({format:'marketizo-employee-kpi-v1',entries:[old],activities:[{id:'legacy-id',name:'Nema izvestaj nakon snimanja',revision:1,polarity:'negative'}]})]);
await db.exec(file('employee-kpi-categories.sql'));
const read=async()=>(await db.query("select payload from agency_crm_state where id='marketizo-employee-kpi-v1'")).rows[0].payload;
let doc=await read();assert.equal(doc.activities.length,22);assert.equal(doc.activities.filter(a=>a.polarity==='positive').length,4);assert.deepEqual(doc.entries,[old]);assert.equal(doc.activities.find(a=>a.code==='N5').id,'legacy-id');
await db.exec(file('employee-kpi-categories.sql'));assert.deepEqual(await read(),doc,'Seed is idempotent');
let serial=1;const save=async entry=>(await db.query("select marketizo_employee_kpi_save('lead','create',$1,$2) r",['00000000-0000-4000-8000-'+String(serial++).padStart(12,'0'),JSON.stringify(entry)])).rows[0].r;
const entry={employeeId:'worker',kind:'incident',activity:doc.activities.find(a=>a.code==='N1').name,category:'content',date:'2020-01-01',actual:'Details and agreed deadline',severity:2,status:'confirmed',cause:'Propust zaposlenog'};
let r=await save(entry);assert.equal(r.ok,true);assert.equal(r.entry.category,'content');assert.equal(r.entry.status,'pending');
assert.equal((await save({...entry,category:'editing'})).status,400);assert.equal((await save({...entry,category:'all'})).status,400);assert.equal((await save({...entry,activity:'Unknown'})).status,400);
for(const category of ['content','communication','media_buyer','filming','editing']){const {severity,cause,...positive}=entry;r=await save({...positive,kind:'positive',category,activity:doc.activities.find(a=>a.code==='P2').name,status:'active'});assert.equal(r.ok,true);assert.equal(r.entry.category,category);assert.equal(r.entry.status,'pending');}
const response=(await db.query("select marketizo_employee_kpi_read('lead') r")).rows[0].r;assert.equal(response.activities.length,22);assert.ok(response.activities.every(a=>a.category&&a.guidance));
await db.exec('set role anon');await assert.rejects(db.query("select marketizo_employee_kpi_read('lead')"),/permission denied/);await db.exec('reset role');await db.close();console.log('PASS categories: 22 catalog definitions, alias reuse, immutable history, idempotent seed, scoped category validation, five positive snapshots, pending review and private access.');
