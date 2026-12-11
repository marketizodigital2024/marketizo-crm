'use strict';
(()=>{
 const $=id=>document.getElementById(id),key=new URLSearchParams(location.search).get('paket');let source,busy=false,commandId=null,goal=null;
 function message(text,error=false){$('message').textContent=text;$('message').classList.toggle('error',error);}
 async function api(body){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);try{
  const r=await fetch('/api/contract?package='+encodeURIComponent(key||''),{method:body?'POST':'GET',cache:'no-store',credentials:'same-origin',signal:controller.signal,...(body?{headers:{'Content-Type':'application/json','X-Sign-Request':'1'},body:JSON.stringify(body)}:{})});
  const data=await r.json();if(!r.ok||!data.ok)throw Error(data.error||'Ugovor trenutno nije dostupan.');return data;
 }finally{clearTimeout(timer);}}
 $('startForm').addEventListener('submit',async e=>{
  e.preventDefault();if(busy||!source||!$('startForm').reportValidity())return;
  if(goal!==$('goal').value){commandId=null;goal=$('goal').value;}commandId||=crypto.randomUUID();busy=true;$('start').disabled=true;$('goal').disabled=true;message('Pripremamo vaš obrazac…');
  try{const r=await api({action:'start',commandId,goal,templateSha256:source.templateSha256});if(!/^\/sign\?contract-details=1#[A-Za-z0-9_-]{43}$/.test(r.url))throw Error('Link nije potvrđen.');location.assign(r.url);}
  catch(e){message(e.message+' Pokušajte ponovo.',true);busy=false;$('start').disabled=false;$('goal').disabled=false;}
 });
 (async()=>{try{
  source=await api();$('title').textContent=source.title;document.title=source.title+' — Marketizo';
  for(const block of source.content.blocks){const p=document.createElement(block.type==='heading'?'h2':'p');for(const run of block.runs){const span=document.createElement(run.strike?'s':run.bold?'strong':'span');span.textContent=run.text;p.append(span);}$('content').append(p);}
  $('contract').hidden=false;$('start').disabled=false;message('');
 }catch(e){message(e.message,true);}})();
})();
