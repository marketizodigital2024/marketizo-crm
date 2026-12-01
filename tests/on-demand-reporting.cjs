'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=require('../lib/report-obligations.js');
const now=new Date('2026-12-01T18:00:00Z');
const base={status:'Aktivan',startDate:'2026-11-01',position:'Snimatelj',weeklyHours:20};
const flexible={...base,id:'flex',reportingMode:'on_demand'};
const austrian={...base,id:'austria'};
const p={employees:[flexible,austrian],employeeReports:[],employeeWorkLogs:[],employeeAbsences:[]};
core.ensure(p,now);
assert(!p.employeeReports.some(r=>r.employeeId===flexible.id),'No calendar debt for on-demand worker');
assert(p.employeeReports.some(r=>r.employeeId===austrian.id),'Austrian part-time worker keeps normal reports');
const scheduledCount=core.pending(p,austrian,now).length;
const legacy=JSON.parse(JSON.stringify(p.employeeReports)).map(r=>({...r,id:'old-'+r.id,employeeId:flexible.id}));
p.employeeReports.push(...legacy);
for(let shoots=0;shoots<=2;shoots++){
  p.employeeWorkLogs=Array.from({length:shoots},(_,i)=>({id:'shoot-'+i,employeeId:flexible.id,date:'2026-11-'+(25+i),minutes:120,clientId:'client-'+i}));
  const before=JSON.stringify(p.employeeWorkLogs);
  assert.deepEqual(core.pending(p,flexible,now),[],'Zero, one or two shoots never re-enable weekly/daily blocking');
  assert.equal(core.ensure(p,now),0);
  assert.equal(JSON.stringify(p.employeeWorkLogs),before,'Reports never mutate time entries');
  assert.equal(core.pending(p,austrian,now).length,scheduledCount);
}
assert.equal(core.pending(p,{...flexible,reportingMode:'scheduled'},now).length,scheduledCount,'Switch back retains report history');
assert.equal(flexible.weeklyHours,20);
const source=fs.readFileSync(__dirname+'/../employee-portal.js','utf8');
function named(name){const start=source.indexOf('function '+name+'(');assert(start>=0);return source.slice(start,source.indexOf('\n}',start)+2);}
const ctx={activeEmployee:flexible,dailyRequirementOnline:true};vm.createContext(ctx);
vm.runInContext(['onDemandReporting','missingWorkDate','requiredWeeklyTask','overdueDailyReportDate'].map(named).join('\n'),ctx);
assert.equal(ctx.missingWorkDate(),'');assert.equal(ctx.requiredWeeklyTask(),null);assert.equal(ctx.overdueDailyReportDate(),'');
console.log('PASS explicit on-demand reports: no legacy/new blockers with 0/1/2 shoots, Austrian part-time unchanged, time records and contracted hours preserved, portal fallback unblocked');
