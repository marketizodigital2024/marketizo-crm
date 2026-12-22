/* Dismissible reminder on the working day before the nominal weekly deadline. */
(() => {
  'use strict';
  const el=id=>document.getElementById(id), dialog=el('weeklyReflectionReminderDialog');
  if(!dialog)return;
  const seen=new Set();let shownActor='',shownId='';
  const date=()=>window.MarketizoReportingPolicy.localDate(new Date());
  const key=(actor,id,day)=>`marketizoWeeklyReflectionReminder:${actor}:${id}:${day}`;
  function pending(){return window.MarketizoReportGate?.pending?.()||[];}
  function close(){if(dialog.open)dialog.close();shownActor='';shownId='';}
  function check(){
    const actor=typeof activeEmployee==='undefined'?'':activeEmployee?.id;
    if(dialog.open && (actor!==shownActor || !pending().some(t=>t.id===shownId&&!t.overdue))){close();return;}
    if(!actor||document.hidden||dialog.open||!window.MarketizoReportingPolicy)return;
    const day=date(),calendar=window.MarketizoReportingPolicy;
    if(!calendar.isReportWorkingDay(day))return;
    const task=pending().find(t=>t.kind==='weekly'&&t.employeeId===actor&&!t.overdue&&t.periodStart<=day&&t.periodEnd>=day&&calendar.personalReminderDate(t.periodStart)===day);
    if(!task)return;
    const token=key(actor,task.id,day);if(seen.has(token))return;
    try{if(localStorage.getItem(token))return;}catch{/* In-tab memory remains available. */}
    if(document.querySelector('dialog[open], form[data-saving="true"], form[data-work-saving="true"]')||document.activeElement?.matches?.('input,textarea,select,[contenteditable="true"]'))return;
    const fmt=value=>typeof formatDate==='function'?formatDate(value):value;
    el('weeklyReflectionReminderText').textContent=`Osvrt je za tekuću nedelju: ${fmt(task.periodStart)} – ${fmt(task.periodEnd)}. Rok je ${fmt(task.dueDate)} u ${task.dueTime}. Možeš ga popuniti sada ili kasnije, pre isteka roka.`;
    shownActor=actor;shownId=task.id;dialog.showModal();seen.add(token);
    try{localStorage.setItem(token,'1');}catch{/* Do not interrupt work when browser storage is unavailable. */}
  }
  el('weeklyReflectionReminderLater').addEventListener('click',close);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  el('weeklyReflectionReminderOpen').addEventListener('click',()=>{
    const id=shownId,actor=shownActor,valid=typeof activeEmployee!=='undefined'&&activeEmployee?.id===actor&&pending().some(t=>t.id===id);
    close();if(valid)window.MarketizoReportGate.openTask(id);
  });
  window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
  window.setInterval(check,5000);check();
})();
