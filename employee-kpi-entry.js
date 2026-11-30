(()=>{
 'use strict';
 const app=document.getElementById('employeeApp'),anchor=document.getElementById('leaderReportsNav');
 if(!app||!anchor)return;
 const link=document.createElement('a');link.href='/employee-kpi?portal=employee';link.className='nav-item';link.textContent='KPI zaposleni';link.hidden=true;anchor.after(link);
 const tracking=document.createElement('button');tracking.type='button';tracking.dataset.employeeTab='employeeClientKpi';tracking.className='nav-item';tracking.textContent='KPI upitnici klijenata';tracking.hidden=true;link.after(tracking);
 const panel=document.createElement('section');panel.id='employeeClientKpi';panel.className='client-tab';app.querySelector('main').append(panel);
 const view=window.MarketizoClientKpi.mount(panel);let returnTab='employeeDashboard',routing=false;
 function permitted(){const p=typeof activeEmployee==='object'?activeEmployee:null;return !app.hidden&&p&&/(?:social media manager|smm|scenario|scenarista)/i.test([p.position,...(p.positions||[])].join('; '));}
 function select(id){const button=document.querySelector(`[data-employee-tab="${id}"]`);if(button)button.click();}
 function open(){if(!permitted())return;const previous=document.querySelector('[data-employee-tab].active');if(previous&&previous!==tracking)returnTab=previous.dataset.employeeTab;if(location.hash!=='#client-kpi')history.pushState({clientKpi:true},'',location.pathname+location.search+'#client-kpi');view.show();}
 tracking.addEventListener('click',open);
 document.addEventListener('click',event=>{const b=event.target.closest?.('[data-employee-tab]');if(!b||b===tracking)return;view.hide();if(!routing&&location.hash==='#client-kpi')history.replaceState(null,'',location.pathname+location.search);});
 window.addEventListener('popstate',()=>{routing=true;select(location.hash==='#client-kpi'&&permitted()?'employeeClientKpi':returnTab);routing=false;});
 let deepLinkHandled=false;
 function sync(){const person=typeof activeEmployee==='object'?activeEmployee:null;tracking.hidden=!permitted();link.hidden=app.hidden||!person||!(person.isLeader===true||['emp-miljan','emp-ivana'].includes(person.id));if(app.hidden){view.clear();deepLinkHandled=false;}else if(location.hash==='#client-kpi'&&permitted()&&!deepLinkHandled){deepLinkHandled=true;history.replaceState(null,'',location.pathname+location.search);select('employeeClientKpi');}}
 new MutationObserver(sync).observe(app,{attributes:true,attributeFilter:['hidden']});
 new MutationObserver(sync).observe(anchor,{attributes:true,attributeFilter:['hidden']});
 sync();
})();
