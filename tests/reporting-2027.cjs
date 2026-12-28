'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const cadence=require('../reporting-policy.js'),core=require('../lib/report-obligations.js'),clients=require('../lib/client-weekly-reports.js');
assert.equal(cadence.weeklySchedule('2026-12-28').dueDate,'2027-01-01');
const modern=cadence.weeklySchedule('2027-01-04');assert.equal(modern.dueDate,'2027-01-07');assert.equal(modern.dueTime,'12:00');
const browser={window:{}};vm.runInNewContext(fs.readFileSync(__dirname+'/../reporting-policy.js','utf8'),browser);
assert.deepEqual(JSON.parse(JSON.stringify(browser.window.MarketizoReportingPolicy.weeklyWindow(new Date('2027-03-31T10:00:00Z')))),cadence.weeklyWindow(new Date('2027-03-31T10:00:00Z')));
const e={id:'worker',name:'Fixture Employee',leaderId:'leader',status:'Aktivan',startDate:'2026-01-01',position:'Editor',weeklyHours:38.5};
const leader={id:'leader',name:'Fixture Leader',isLeader:true,status:'Aktivan'};
const weekly={id:'weekly',employeeId:e.id,isWeeklyQuestionnaire:true,weekKey:'2027-01-04',date:'2027-01-08',dueDate:'2027-01-08'};
const p={employees:[e,leader],employeeReports:[weekly],employeeWorkLogs:[{id:'live-work',employeeId:e.id,date:'2027-01-07',minutes:100}],employeeAbsences:[],untouched:{keep:true}};
const source={live:true,syncedAt:'2027-01-04T11:00:00Z',rows:[{taskId:'assigned-client',Klijent:'Assigned Fixture Client',Editor:'Fixture Employee',clientStatus:'Aktivan'},{taskId:'foreign-client',Klijent:'Other Client',Editor:'Other Employee',clientStatus:'Aktivan'}]};
const windowInfo=clients.weeklyWindow(new Date('2027-01-04T11:00:00Z'));assert.equal(windowInfo.dueDate,'2027-01-07');assert.equal(windowInfo.dueTime,'12:00');
const created=clients.ensureReports(p,source,windowInfo,'2027-01-04T11:00:00Z');assert.equal(created.length,1);const review=created[0];assert.equal(review.recipientId,'leader');assert.deepEqual(review.clients.map(c=>c.clientId),['assigned-client']);
assert.equal(clients.ensureReports(p,source,windowInfo,'retry').length,0);
const snapshot=JSON.stringify(p);
for(const report of [weekly,review]){
assert.equal(core.policy(p,e,report,new Date('2027-01-07T10:59:59Z')).overdue,false);
assert.equal(core.policy(p,e,report,new Date('2027-01-07T11:00:00Z')).overdue,true);
assert.equal(core.policy(p,{...e,weeklyHours:20},report,new Date('2027-01-07T11:00:00Z')).dueTime,'12:00');
}
assert.equal(core.policy(p,e,{...weekly,weekKey:'2027-03-29'},new Date('2027-04-01T09:59:59Z')).overdue,false);
assert.equal(core.policy(p,e,{...weekly,weekKey:'2027-03-29'},new Date('2027-04-01T10:00:00Z')).overdue,true);
const daily={id:'legacy-daily',employeeId:e.id,isFinalDailyReport:true,isAutomaticRollup:true,date:'2027-01-06'};assert.equal(core.policy(p,e,daily,new Date('2027-01-07T11:00:00Z')),null);
assert.equal(JSON.stringify(p),snapshot);
core.ensure(p,new Date('2027-01-11T08:00:00Z'));assert.equal(p.employeeReports.find(r=>r.weekKey==='2027-01-11').dueDate,'2027-01-14');
assert.equal(p.employeeWorkLogs[0].minutes,100);assert(p.untouched.keep);
const employeeApi=fs.readFileSync(__dirname+'/../api/employee-report.js','utf8'),start=employeeApi.indexOf('function automaticWeeklyReport('),context={require:require('node:module').createRequire(__dirname+'/../api/employee-report.js'),Date,Intl};vm.createContext(context);vm.runInContext(employeeApi.slice(start,employeeApi.indexOf('\n}',start)+2),context);
assert.equal(context.automaticWeeklyReport(e,'weekly-report-worker-2027-01-04',new Date('2027-01-04T08:00:00Z')).dueDate,'2027-01-07');
console.log('PASS 2027 reporting: both weekly reports retained, assigned clients only, leader recipient, Thursday noon/DST/part-time deadlines, no daily blockers, preserved work/history, idempotent client generation and shared browser/server calendar.');

/* Holiday exceptions: current reporting cycles move forward, never make an earlier
   deadline unexpectedly, and never modify attendance/leave or stored answers. */
const calendar=require('../lib/business-calendar.js');
for(const [weekKey,oldDate,newDate,at,after] of [
  ['2026-12-21','2026-12-24','2026-12-28','2026-12-24T11:00:00Z','2026-12-28T11:00:00Z'],
  ['2026-12-28','2026-12-31','2027-01-04','2026-12-31T11:00:00Z','2027-01-04T11:00:00Z'],
  ['2027-05-03','2027-05-06','2027-05-07','2027-05-06T10:00:00Z','2027-05-07T10:00:00Z'],
  ['2027-05-24','2027-05-27','2027-05-28','2027-05-27T10:00:00Z','2027-05-28T10:00:00Z']
]){
 const report={id:'holiday-weekly-'+weekKey,employeeId:e.id,weekKey,date:oldDate,dueDate:oldDate,isWeeklyQuestionnaire:true};
 const state={employees:[e],employeeReports:[report],employeeWorkLogs:[{employeeId:e.id,date:weekKey,minutes:60}],employeeAbsences:[]};
 const before=JSON.stringify(state);
 assert.equal(cadence.personalWeeklySchedule(weekKey).dueDate,newDate);
 assert.equal(browser.window.MarketizoReportingPolicy.personalWeeklySchedule(weekKey).dueDate,newDate);
 assert.equal(core.policy(state,e,report,new Date(at)).dueDate,newDate);
 assert.equal(core.policy(state,e,report,new Date(at)).overdue,false);
 assert.equal(core.policy(state,e,report,new Date(Date.parse(after)-1000)).overdue,false);
 assert.equal(core.policy(state,e,report,new Date(after)).overdue,true);
 assert.equal(JSON.stringify(state),before,'Existing report dates, logged time, and absences are untouched');
 const approved={...state,employeeAbsences:[{employeeId:e.id,status:'Odobreno',startDate:newDate,endDate:newDate}]};
 assert.equal(core.policy(approved,e,report,new Date(after)).dueDate,cadence.nextReportWorkingDay(cadence.add(newDate,1)));
 if(weekKey>='2027-01-01'){
   const release=clients.weeklyWindow(new Date(weekKey+'T11:00:00Z'));
   assert.equal(release.dueDate,newDate);
   const review={id:'holiday-client-'+weekKey,employeeId:e.id,date:weekKey,periodStart:cadence.add(weekKey,-7),periodEnd:cadence.add(weekKey,-1),dueDate:oldDate,isClientWeeklyReport:true,clients:[{clientId:'x'}]};
   assert.equal(core.policy(state,e,review,new Date(at)).dueDate,newDate);
   assert.equal(core.policy(state,e,review,new Date(at)).overdue,false);
   assert.equal(core.policy(state,e,review,new Date(after)).overdue,true);
 }
}
for(const date of ['2026-12-24','2026-12-31','2026-12-25','2027-01-01','2027-01-06','2027-05-06','2027-05-27','2027-01-09'])assert.equal(cadence.isReportWorkingDay(date),false,date);
for(const date of ['2026-12-24','2026-12-31']){assert.equal(calendar.isWorkingDay(date),false,'Approved paid KV day: '+date);assert.equal(cadence.isAustrianWorkingDay(date),true,'KV day remains separate from statutory holidays: '+date);}
for(const date of ['2027-01-07','2027-12-24','2027-12-31'])assert.equal(calendar.isWorkingDay(date),true,'Other years remain unchanged: '+date);
assert.equal(cadence.personalReminderDate('2027-01-04'),'2027-01-05');
assert.equal(core.policy(p,e,weekly,new Date('2027-01-07T10:59:59Z')).dueDate,'2027-01-07');
assert.equal(cadence.personalWeeklySchedule('2026-12-14').dueDate,'2026-12-18');
const current=core.policy({employees:[e],employeeReports:[],employeeWorkLogs:[],employeeAbsences:[{employeeId:e.id,status:'Odobreno',startDate:'2026-12-21',endDate:'2026-12-23'}]},e,{id:'full-leave',isWeeklyQuestionnaire:true,weekKey:'2026-12-21',date:'2026-12-24'},new Date('2026-12-28T11:00:00Z'));
assert.equal(current,null,'All actual working days covered by leave: no report obligation');
const gen={employees:[e],employeeReports:[],employeeWorkLogs:[],employeeAbsences:[]};
core.ensure(gen,new Date('2026-12-22T08:00:00Z'));
assert.equal(gen.employeeReports.find(r=>r.weekKey==='2026-12-21').dueDate,'2026-12-28');
assert.equal(context.automaticWeeklyReport(e,'weekly-report-worker-2026-12-21',new Date('2026-12-22T08:00:00Z')).dueDate,'2026-12-28');
console.log('PASS holiday deadlines: company closures, Austrian fixed and movable holidays, weekends, approved absence, current-week preservation, browser/server agreement, immutable hours and leave.');
