'use strict';
// New obligations only. Historical reports remain readable and never become blockers.
const START = '2026-11-25';
const cadence = require('../reporting-policy.js');
const costs = require('../cost-calculation.js');
const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
function local(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Vienna',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
  return {date:`${p.year}-${p.month}-${p.day}`, time:`${p.hour}:${p.minute}`};
}
function weeklyExempt(e) { return require('./employee-roles.js').employeeRoles(e?.positions || e?.position).some(role => /^Snimatelj(?: Leader)?$/i.test(role)); }
const PERSONAL_WEEKLY_ALL_FROM = '2026-12-21';
function personalWeeklyExempt(e,weekKey=local().date) { return weekKey<PERSONAL_WEEKLY_ALL_FROM && (onDemand(e)||weeklyExempt(e)); }
function onDemand(e) { return e?.reportingMode === 'on_demand'; }
function employed(e,d) { return e && e.status !== 'Neaktivan' && e.active !== false && (!e.startDate || e.startDate <= d) && (!e.endDate || e.endDate >= d); }
function absent(p,e,d) { return (p.employeeAbsences||[]).some(a=>a.employeeId===e.id && a.status==='Odobreno' && a.startDate<=d && d<=a.endDate); }
const minuteIndexes=new WeakMap();
function logs(p,e,d) {
  let index=minuteIndexes.get(p);
  if(!index || index.source!==p.employeeWorkLogs || index.length!==(p.employeeWorkLogs||[]).length){
    const totals=new Map();for(const l of p.employeeWorkLogs||[]){const key=l.employeeId+':'+l.date;totals.set(key,(totals.get(key)||0)+costs.minutes(l));}
    index={source:p.employeeWorkLogs,length:(p.employeeWorkLogs||[]).length,totals};minuteIndexes.set(p,index);
  }
  return index.totals.get(e.id+':'+d)||0;
}
function workdays(a,b) { const out=[]; for(let d=a;d<=b;d=add(d,1)) if(cadence.isReportWorkingDay(d)) out.push(d); return out; }
function endTime(e,d) {
  const schedule=require('./attendance-schedule.js').forEmployee(e,d);
  if(schedule) return schedule.end;
  const weekly=costs.weeklyHours(e,d.slice(0,7));
  const minutes=weekly>=38 ? (new Date(d+'T12:00:00Z').getUTCDay()===5?420:510) : Math.round(weekly*60/5);
  const end=9*60+Math.max(0,minutes);
  return `${String(Math.floor(end/60)).padStart(2,'0')}:${String(end%60).padStart(2,'0')}`;
}
function type(r) { return r.isClientWeeklyReport?'clients':r.isWeeklyQuestionnaire?'weekly':r.isFinalDailyReport?'daily':''; }
function complete(r) { return type(r)==='daily' ? r.isAutomaticRollup!==true && Boolean(r.note?.trim() && r.positive?.trim() && r.negative?.trim() && r.help?.trim()) : Boolean(r.submittedAt); }
function period(r) {
  if(type(r)==='daily') return {start:r.date,end:r.date};
  return {start:r.periodStart||r.weekKey||r.date,end:r.periodEnd||add(r.weekKey||r.date,6)};
}
function policy(p,e,r,now=new Date()) {
  const kind=type(r);if(!kind || !/^\d{4}-\d{2}-\d{2}$/.test(r.periodStart||r.weekKey||r.date||''))return null;
  const span=period(r), schedule=kind==='weekly'?cadence.personalWeeklySchedule(span.start):kind==='clients'?cadence.weeklySchedule(r.date):null;
  const reference=kind==='clients'?r.date:kind==='weekly'?schedule.nominalDueDate:r.date;
  if(schedule?.modern && local(now).date<schedule.releaseDate) return null;
  if(!kind || reference<START || !employed(e,reference) || complete(r)) return null;
  if(kind==='weekly' && personalWeeklyExempt(e,span.start)) return null;
  if(kind==='clients' && (onDemand(e)||weeklyExempt(e))) return null;
  if(kind==='daily') return null;
  if(kind==='clients' && (e.isLeader || !r.clients?.length)) return null;
  const days=workdays(span.start,span.end).filter(d=>employed(e,d));
  if(!days.length || days.every(d=>absent(p,e,d) && !logs(p,e,d))) return null;
  let due=schedule?.modern?schedule.dueDate:kind==='daily'?r.date:(r.dueDate||reference);
  // Preserve legacy Friday policy; modern Thursday/noon deadlines never move earlier.
  if(kind==='weekly'&&!schedule?.modern) while(!cadence.isReportWorkingDay(due)) due=add(due,-1);
  let guard=0;
  while((!cadence.isReportWorkingDay(due)||absent(p,e,due)) && guard++<370) due=add(due,1);
  if(guard>=370) return null;
  const clock=schedule?.dueTime||endTime(e,due), current=local(now);
  return {id:r.id,employeeId:e.id,kind,periodStart:span.start,periodEnd:span.end,dueDate:due,dueTime:clock,overdue:current.date>due || (kind!=='daily' && current.date===due && current.time>=clock),needsTime:kind==='daily' && logs(p,e,r.date)<=0};
}
function ensure(p,now=new Date()) {
  const today=local(now).date;
  if(today<START) return 0;
  p.employeeReports ||= [];
  let changed=0;
  const existingWeekly=new Set(p.employeeReports.filter(r=>r.isWeeklyQuestionnaire).map(r=>r.employeeId+':'+r.weekKey));
  for(const e of p.employees||[]) {
    if(!employed(e,today)) continue;
    let monday=add(START,-((new Date(START+'T12:00:00Z').getUTCDay()+6)%7));
    for(;monday<=today;monday=add(monday,7)) {
      if(personalWeeklyExempt(e,monday)) continue;
      const schedule=cadence.personalWeeklySchedule(monday), friday=schedule.dueDate;
      if(schedule.nominalDueDate<START || !employed(e,schedule.nominalDueDate) || (schedule.modern && today<schedule.releaseDate)) continue;
      if(!existingWeekly.has(e.id+':'+monday)) {
        p.employeeReports.push({id:`weekly-report-${e.id}-${monday}`,employeeId:e.id,recipientId:e.leaderId||'admin',date:friday,dueDate:friday,weekKey:monday,periodStart:monday,periodEnd:add(monday,6),title:'Nedeljni izveštaj zaposlenog',isWeeklyQuestionnaire:true,isReportObligation:true,status:'sent',createdAt:now.toISOString()});changed++;
      }
    }
  }
  return changed;
}
function pending(p,e,now=new Date()) { return (p.employeeReports||[]).filter(r=>r.employeeId===e.id).map(r=>policy(p,e,r,now)).filter(Boolean).sort((a,b)=>(a.dueDate+a.dueTime).localeCompare(b.dueDate+b.dueTime)||a.id.localeCompare(b.id)); }
module.exports={weeklyExempt,personalWeeklyExempt,PERSONAL_WEEKLY_ALL_FROM,onDemand,START,add,local,employed,absent,logs,endTime,type,complete,period,policy,ensure,pending};
