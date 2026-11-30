(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 let epoch=0,busy=false;
 const labels={completed:'Popunjeno',pending:'Čeka popunjavanje',unsent:'Nije poslato'};
 function session(){try{const s=JSON.parse(localStorage.getItem('marketizoEmployeeSession')||'null');return s?.token&&s.expiresAt>Date.now()?s:null;}catch{return null;}}
 function clear(){epoch++;$('clients').replaceChildren();$('result').hidden=true;$('inviteUrl').value='';}
 async function request(action,body){const s=session();if(!s)throw Error('Prijavi se svojim nalogom u portalu zaposlenih.');const response=await fetch('/api/kpi?action='+action,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+s.token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});const data=await response.json();if(!response.ok)throw Error(data.error||'Zahtev nije uspeo.');return data;}
 async function load(){clear();const seq=epoch;$('message').textContent='Učitavam…';try{const data=await request('tracking&month='+encodeURIComponent($('month').value));if(seq!==epoch)return;for(const client of data.clients){const row=document.createElement('p'),name=document.createElement('strong'),status=document.createElement('span'),button=document.createElement('button');name.textContent=client.name;status.textContent=' · '+labels[client.status]+' ';button.type='button';button.textContent='Kreiraj link';button.disabled=client.status==='completed';button.addEventListener('click',async()=>{if(busy)return;busy=true;button.disabled=true;$('result').hidden=true;$('inviteUrl').value='';try{const result=await request('invite',{clientId:client.id,month:$('month').value});if(seq!==epoch)return;$('inviteUrl').value=result.url;$('result').hidden=false;$('message').textContent='Link je kreiran. Prosledi ga klijentu.';status.textContent=' · Čeka popunjavanje ';}catch(error){if(seq===epoch)$('message').textContent=error.message;}finally{busy=false;if(seq===epoch)button.disabled=false;}});row.append(name,status,button);$('clients').append(row);}$('message').textContent=data.clients.length?'':'Nema dodeljenih klijenata.';}catch(error){if(seq===epoch)$('message').textContent=error.message;}}
 $('month').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Vienna',year:'numeric',month:'2-digit'}).format(new Date());
 $('month').addEventListener('change',load);$('refresh').addEventListener('click',load);
 $('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('inviteUrl').value);$('message').textContent='Link je kopiran.';}catch{$('inviteUrl').select();$('message').textContent='Označeni link kopiraj ručno.';}});
 window.addEventListener('storage',e=>{if(e.key===null||e.key==='marketizoEmployeeSession')load();});load();
})();
