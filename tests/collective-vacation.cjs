'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),calendar=require('../lib/business-calendar.js'),attendance=require('../lib/attendance.js');
function fn(s,n){const a=s.indexOf('function '+n+'(');assert(a>=0,n);return s.slice(a,s.indexOf('\n}',a)+2);}
function days(a,b){const out=[];for(let t=Date.parse(a);t<=Date.parse(b);t+=86400000){const d=new Date(t).toISOString().slice(0,10);if(calendar.isWorkingDay(d))out.push(d);}return out;}
const employee={id:'worker',startDate:'2025-01-01',vacationDays:25,openingVacationUsed:2,monthlyAbsenceDays:{'2026-09':{'Godišnji odmor':3,'Kolektivni odmor':2}}};
const absence=(id,type,startDate,endDate,status='Odobreno',employeeId='worker')=>({id,type,startDate,endDate,status,employeeId});
const state={employees:[employee,{id:'coworker'}],employeeAbsences:[
absence('overridden','Kolektivni odmor','2026-09-07','2026-09-11'),
absence('annual','Godišnji odmor','2026-10-12','2026-10-12'),
absence('collective','Kolektivni odmor','2026-10-13','2026-10-14'),
absence('future','Kolektivni odmor','2026-10-15','2026-10-18'),
absence('holiday','Kolektivni odmor','2026-10-26','2026-10-26'),
absence('pending','Kolektivni odmor','2026-10-19','2026-10-20','Zatraženo'),
absence('rejected','Kolektivni odmor','2026-10-21','2026-10-22','Odbijeno'),
absence('gift','Poklon dan','2026-10-23','2026-10-23'),
absence('coworker','Kolektivni odmor','2026-10-13','2026-10-14','Odobreno','coworker')
]};
const original=JSON.stringify(state),snapshots=[];
for(const [file,admin] of [['app.js',true],['employee-portal.js',false]]){
const source=fs.readFileSync(__dirname+'/../'+file,'utf8'),ctx={state,activeEmployee:employee,employeeById:()=>employee,currentDateKey:()=> '2026-10-14',parseNumber:Number,Date,workdayKeysBetween:days,absenceWorkdays:a=>days(a.startDate,a.endDate)};
vm.createContext(ctx);for(const n of ['employeeYearAbsenceDays','vacationUtcDate','vacationAnniversary','employeeVacationSnapshot'])vm.runInContext(fn(source,n),ctx);
const snapshot=ctx.employeeVacationSnapshot(employee,'2026-10-14');assert.equal(snapshot.used,10);assert.equal(snapshot.reserved,2);assert.equal(snapshot.left,38);snapshots.push(JSON.parse(JSON.stringify(snapshot)));
assert.equal(admin?ctx.employeeYearAbsenceDays('worker',2026,'Bolovanje'):ctx.employeeYearAbsenceDays('Bolovanje',2026),0);
}
assert.deepEqual(...snapshots);
const exported=attendance.vacationSummary(state,[employee],'2026-10-14')[0];assert.deepEqual(exported.slice(2,6),[50,10,2,38]);
const projection={hideOperationalFinancials:x=>structuredClone(x),FULL_ADMIN_EMPLOYEE_IDS:new Set()};vm.createContext(projection);vm.runInContext(fn(fs.readFileSync(__dirname+'/../api/state.js','utf8'),'hideEmployeeState'),projection);
const visible=projection.hideEmployeeState(state,employee);assert.equal(visible.teamVacationCalendar.length,1);assert.equal(visible.teamVacationCalendar[0].type,'Kolektivni odmor');assert(!('note' in visible.teamVacationCalendar[0]));
for(const file of fs.readdirSync(__dirname+'/..').filter(f=>f.endsWith('.html'))){const html=fs.readFileSync(__dirname+'/../'+file,'utf8');if(html.includes('<option>Godišnji odmor</option>'))assert(html.includes('<option>Kolektivni odmor</option>'),file);}
assert.equal(JSON.stringify(state),original);
// Exercise the real submission handler's save acknowledgement and retry behavior for the new type.
const submission=fs.readFileSync(__dirname+'/employee-absence-confirmation.cjs','utf8').replaceAll('Slobodno za prekovremene sate','Kolektivni odmor');
vm.runInNewContext(submission,{require,__dirname,console,structuredClone,process});
console.log('PASS collective vacation: approved usage/reservations, weekend/holiday exclusion, pending/rejected exclusion, monthly overrides, portal/admin/export parity, shared calendar privacy and all request forms.');
