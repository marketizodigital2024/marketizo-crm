'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {PGlite}=require('@electric-sql/pglite');
const {source,selectGoal,applyGuarantee}=require('../lib/public-contracts');
const {createHandler}=require('../api/contract');
const {hash}=require('../lib/sign-workflow');
const {personalizeDocument}=require('../lib/sign-personalization');
process.env.SIGN_INTERNAL_SECRET='nonbinding-fixture-secret-'.repeat(3);
process.env.SIGN_LEGAL_ENTITY='Fixture Company';process.env.SIGN_LEGAL_ADDRESS='Fixture Address';process.env.SIGN_PRIVACY_URL='https://fixture.invalid/privacy';
(async()=>{
 const db=new PGlite();await db.waitReady;
 try{
  await db.exec('create role anon;create role authenticated;create role service_role;create table agency_crm_state(id text primary key,payload jsonb);grant select on agency_crm_state to service_role;');
  await db.query('insert into agency_crm_state values($1,$2)',['marketizo-main',JSON.stringify({employees:[{id:'owner-fixture',active:true}]})]);
  for(const name of ['marketizo-sign.sql','marketizo-sign-flow.sql','marketizo-sign-direct.sql','marketizo-sign-completion.sql','marketizo-sign-onboarding-email.sql','marketizo-sign-onboarding-details.sql','marketizo-sign-read-first.sql','marketizo-sign-public-onboarding.sql','marketizo-sign-readable-documents.sql','marketizo-sign-public-contracts.sql'])await db.exec(fs.readFileSync(__dirname+'/../database/'+name,'utf8'));
  assert.equal((await db.query("select has_function_privilege('anon','marketizo_sign_flow(text,text,jsonb)','EXECUTE') allowed")).rows[0].allowed,false);
  assert.equal((await db.query("select has_function_privilege('authenticated','marketizo_sign_flow(text,text,jsonb)','EXECUTE') allowed")).rows[0].allowed,false);
  await db.exec('set role service_role');
  const rpc=async(action,data={},org='marketizo-main')=>(await db.query('select marketizo_sign_flow($1,$2,$3::jsonb) r',[org,action,JSON.stringify(data)])).rows[0].r;
  const bytes=Buffer.from('%PDF-nonbinding-contract-fixture'),calls=[];
  const handler=createHandler({origin:'https://fixture.invalid',config:{configured:true},readiness:()=>({sendingEnabled:true}),createWorkflow:()=>({rpc:async(action,data)=>{calls.push({action,data});const r=await rpc(action,data);if(!r.ok){const {SignError}=require('../lib/sign-content');throw new SignError(r.status,r.error);}return r;},helper:async()=>({base64:bytes.toString('base64'),sha256:hash(bytes),renderer:'fixture'})})});
  async function request(key,body,origin='https://fixture.invalid'){
   let raw;const headers={},res={setHeader:(k,v)=>headers[k]=v,end:value=>raw=value};
   await handler({method:body?'POST':'GET',url:'/api/contract?package='+encodeURIComponent(key),headers:{origin,'x-sign-request':'1','content-type':'application/json'},body,socket:{remoteAddress:'127.0.0.1'}},res);return{status:res.statusCode,body:JSON.parse(raw),headers};
  }
  assert.equal((await request('__proto__')).status,404);assert.equal((await request('business-3')).status,404);
  const ids=[];
  for(const key of ['starter-3','starter-6','enterprise-3','enterprise-6']){
   const s=source(key),text=s.document.content.blocks.flatMap(b=>b.runs.map(r=>r.text)).join('\n');
   assert.ok(text.includes(key.startsWith('starter')?'1.297 €':'1.997 €'));assert.ok(text.includes('minimalni period od '+key.at(-1)+' mesec'));
   assert.ok(text.includes('pokretanja prve plaćene kampanje'));assert.ok(text.includes('13.3 Korišćenje veštačke inteligencije'));assert.ok(s.document.content.blocks.some(b=>b.runs.some(r=>r.strike && r.text.trim()===(key.startsWith('starter')?'1.497 €':'2.197 €'))));assert.ok(text.includes('Poštanski broj:'));assert.ok(text.includes('Zemlja:'));assert.equal(s.document.contractDetails.startDate,'');assert.equal(s.document.contractDetails.place,'');assert.equal(s.document.recipients[0].email,'');
   const before=(await db.query('select count(*) n from marketizo_sign_documents')).rows[0].n,read=await request(key);
   assert.equal(read.status,200);assert.equal(read.headers['Cache-Control'],'private, no-store');assert.equal((await db.query('select count(*) n from marketizo_sign_documents')).rows[0].n,before,'Opening shared link creates no client record');
   assert.equal(JSON.stringify(read.body).includes('templateId'),false);
   const base={action:'start',commandId:crypto.randomUUID(),templateSha256:read.body.templateSha256,goal:'leads'};
   assert.equal((await request(key,base,'https://evil.invalid')).status,403);
   assert.equal((await request(key,{...base,document:{title:'Changed'}})).status,400);
   assert.equal((await request(key,{...base,goal:'anything'})).status,400);
   assert.equal((await request(key,{...base,templateSha256:'0'.repeat(64)})).status,409);
   for(const goal of ['leads','reach']){
    const body={...base,goal,commandId:crypto.randomUUID()},first=await request(key,body),retry=await request(key,body);
    assert.equal(first.status,200,JSON.stringify(first));assert.equal(first.body.url,retry.body.url);assert.match(first.body.url,/^\/sign\?contract-details=1#[A-Za-z0-9_-]{43}$/);
    const token=first.body.url.split('#')[1],sessionDigest=hash(crypto.randomUUID());
    assert.equal((await rpc('link_exchange',{invitationDigest:hash(token),sessionDigest,context:{}})).ok,true);
    const view=await rpc('link_view',{sessionDigest});assert.equal(view.publicContract,true);assert.equal(view.clientReceiptEmail,true);assert.ok(view.completion.required.includes('address'));assert.ok(view.completion.required.includes('taxId'));
    assert.equal((await rpc('link_accept',{sessionDigest})).ok,false);
    assert.equal((await rpc('completion_submit',{sessionDigest,fields:{name:'Fixture Client'}})).status,400);
    const fields={name:'Fixture Client '+ids.length,company:'Fixture Company '+ids.length,address:'Fixture Address',postalCode:'1010',country:'AT',taxId:'TEST-ONLY'};
    assert.equal((await rpc('completion_submit',{sessionDigest,fields})).ok,true);
    const data=await rpc('completion_render_data',{sessionDigest}),filled=personalizeDocument(data.document),filledText=filled.content.blocks.flatMap(b=>b.runs.map(r=>r.text)).join('\n');
    assert.equal(data.document.contractDetails.guarantee.goal,goal);assert.ok(filledText.includes('[X] '+(goal==='leads'?'LEADS':'REACH')));assert.ok(filledText.includes(fields.name));assert.ok(filledText.includes('Fixture Address'));assert.ok(filledText.includes(key.startsWith('starter')?'1.297 €':'1.997 €'));assert.ok(!filledText.includes('2026-11-12'));
    const pdf=Buffer.from('%PDF-personalized-fixture-'+key+goal),pdfSha256=hash(pdf);
    assert.equal((await rpc('completion_pdf_store',{sessionDigest,inputSha256:data.inputSha256,document:filled,pdfBase64:pdf.toString('base64'),pdfSha256,renderer:'fixture'})).ok,true);
    await rpc('pdf',{sessionDigest});
    assert.equal((await rpc('link_accept',{sessionDigest,commandId:crypto.randomUUID(),payloadSha256:hash('wrong'),pdfSha256:hash('wrong'),signature:{name:fields.name,strokes:[]},accepted:true,authority:true,consentText:'Nonbinding fixture consent for exact test document only.',receiptEmail:'fixture@example.com'})).ok,false);
    const accepted=await rpc('link_accept',{sessionDigest,commandId:crypto.randomUUID(),payloadSha256:hash('fixture-'+key+goal),pdfSha256,signature:{name:fields.name,strokes:[]},accepted:true,authority:true,consentText:'Nonbinding fixture consent for exact test document only.',receiptEmail:'fixture@example.com'});assert.equal(accepted.ok,true,JSON.stringify(accepted));
    const record=calls.filter(c=>c.action==='public_contract_start').at(-1).data;
    const made=await rpc('public_contract_start',record);ids.push(made.documentId);
    const evidence=await rpc('finalize_data',{requestId:made.requestId});assert.equal(evidence.signers[0].receiptEmail,'fixture@example.com');assert.equal(evidence.originalSha256,pdfSha256);
    const final=Buffer.concat([pdf,Buffer.from('fixture-signature')]);
    assert.equal((await rpc('finalize',{requestId:made.requestId,pdfBase64:final.toString('base64'),pdfSha256:hash(final),manifest:{originalSha256:pdfSha256},manifestSha256:hash('fixture-manifest'),seal:'fixture-only'})).ok,true);
    assert.equal((await rpc('link_view',{sessionDigest})).status,'signed');
    const row=(await db.query('select recipient_names,recipient_emails from marketizo_sign_documents where id=$1',[made.documentId])).rows[0];assert.equal(row.recipient_names,fields.name);assert.equal(row.recipient_emails,'fixture@example.com');
    assert.equal((await rpc('link_view',{sessionDigest},'other-tenant')).ok,false);
   }
  }
  assert.equal(new Set(ids).size,8);assert.equal((await db.query('select count(*) n from marketizo_sign_documents')).rows[0].n,8);assert.equal((await db.query("select count(*) n from marketizo_sign_outbox where kind='invitation'")).rows[0].n,0);
  const record=calls.filter(c=>c.action==='public_contract_start').at(-1).data;assert.equal((await rpc('public_contract_start',{...record,commandId:crypto.randomUUID()},'other-tenant')).status,403);
  const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';assert.equal((await request('starter-3')).status,409);if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;
 }finally{await db.close();}
 console.log('PASS public contracts: 4 packages × 2 goals, independent records, retries, exact PDF, required client data, signatures, receipt contacts, tenant isolation, private grants and preview block');
})().catch(e=>{console.error(e);process.exitCode=1;});
