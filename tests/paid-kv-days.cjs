'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const calendar=require('../lib/business-calendar.js'),statutory=require('../reporting-policy.js'),costs=require('../cost-calculation.js'),comp=require('../comp-time.js'),attendance=require('../lib/attendance.js');
const paidDates=['2026-12-24','2026-12-31'];
function dates(from,to){const out=[];for(let t=Date.parse(from+'T12:00:00Z');t<=Date.parse(to+'T12:00:00Z');t+=86400000)out.push(new Date(t).toISOString().slice(0,10));return out;}
function fn(source,name){const start=source.indexOf('function '+name+'(');assert(start>=0,name);return source.slice(start,source.indexOf('\n}',start)+2);}
function view(file,state,employee,today='2026-12-28',legacy=false){
  const source=fs.readFileSync(__dirname+'/../'+file,'utf8');
  const ctx={state,activeEmployee:employee,Date,Math,Number,String,parseNumber:Number,window:{MarketizoCosts:costs},currentDateKey:()=>today,currentMonthKey:()=>today.slice(0,7),employeeById:id=>state.employees.find(e=>e.id===id),dateRangeKeys:dates,monthDayKeys:m=>dates(m+'-01',new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).toISOString().slice(0,10))};
  vm.createContext(ctx);
  const common=['parseDate','dateKey','addDays','easterSunday','austrianHolidayMap','publicHolidayName','companySpecialDayName','isWeekend','isAustrianWorkingDay','workdayKeysBetween','workdaysInMonth','employeeWeeklyHoursForMonth','scheduledMinutesForDate','employeeMonthLatePenaltyHours','employeeMonthHours','monthIndex','shiftMonth','employeeMonthHasActivity','employeeYearAbsenceDays','vacationUtcDate','vacationAnniversary','employeeVacationSnapshot'];
  const admin=['absenceWorkdays','employeeMonthHourDeductionMinutes','employeeExpectedHours','employeeExpectedHoursToDate','employeeMonthBalance','employeeCarryoverBalance','employeeHourBalance'];
  const portal=['expectedHours','elapsedWorkdaysToDate','expectedHoursToDate','monthBalance','carryoverBalance','hourBalance','expectedMinutesForDate'];
  for(const name of [...common,...(file==='app.js'?admin:portal)])vm.runInContext(fn(source,name),ctx);
  if(legacy)ctx.isAustrianWorkingDay=statutory.isAustrianWorkingDay;
  return ctx;
}
function fixture(hours){const employee={id:'worker',name:'Test',startDate:'2025-01-01',weeklyHours:hours,vacationDays:25,openingBalanceMonth:'2026-11',openingHourBalance:7};return {employees:[employee],employeeWorkLogs:dates('2026-12-01','2026-12-31').filter(calendar.isWorkingDay).map(date=>({id:'work-'+date,employeeId:employee.id,date,minutes:comp.scheduledMinutes(hours,date)})),employeeAbsences:[],employeeLateRecords:[],employeeHourAdjustments:[]};}
for(const hours of [38.5,30,20]){
  const state=fixture(hours),employee=state.employees[0],before=JSON.stringify(state),dayHours=hours===38.5?8.5:hours/5;
  for(const file of ['app.js','employee-portal.js']){
    for(const today of ['2026-12-28','2027-01-01']){
      const asOfState={...state,employeeWorkLogs:state.employeeWorkLogs.filter(r=>r.date<today)};
      const current=view(file,asOfState,employee,today),old=view(file,asOfState,employee,today,true),admin=file==='app.js';
      const balance=ctx=>(admin?ctx.employeeMonthBalance:ctx.monthBalance)(employee,'2026-12');
      const expected=ctx=>(admin?ctx.employeeExpectedHours:ctx.expectedHours)(employee,'2026-12');
      assert.equal(expected(old)-expected(current),dayHours*2,'Exactly two Thursday targets removed');
      assert.equal(Math.round((balance(current)-balance(old))*100)/100,dayHours*(today==='2026-12-28'?1:2),'Only elapsed paid days change the balance');
      assert.equal(balance(current),0,'Complete ordinary work produces no paid-day shortage');
      assert.equal((admin?current.employeeHourBalance:current.hourBalance)(employee,'2026-12'),7,'Opening balance stays intact');
      for(const date of paidDates){assert.equal(current.isAustrianWorkingDay(date),false);assert.equal(current.companySpecialDayName(date),'Plaćen neradni dan — kolektivni ugovor');if(!admin)assert.equal(current.expectedMinutesForDate(employee,date),0);}
    }
    const leave=structuredClone(state);leave.employeeAbsences=[{id:'leave',employeeId:'worker',startDate:'2026-12-24',endDate:'2026-12-31',type:'Godišnji odmor',status:'Odobreno'}];
    const ctx=view(file,leave,employee,'2026-12-28');
    assert.equal(file==='app.js'?ctx.employeeYearAbsenceDays('worker',2026,'Godišnji odmor'):ctx.employeeYearAbsenceDays('Godišnji odmor',2026),3,'Only 28–30 December consume annual leave');
    assert.equal(ctx.employeeVacationSnapshot(employee,'2026-12-28').reserved,2,'Paid 31 December does not reserve leave');
    leave.employeeAbsences[0].type='Kolektivni odmor';
    assert.equal(file==='app.js'?ctx.employeeYearAbsenceDays('worker',2026,'Godišnji odmor'):ctx.employeeYearAbsenceDays('Godišnji odmor',2026),3,'Collective leave uses the same exclusions');
  }
  const leave={id:'comp',employeeId:'worker',type:comp.TYPE,status:'Odobreno',startDate:'2026-12-24',endDate:'2026-12-31'};
  const plan=comp.plan(state,leave,calendar.isWorkingDay);assert.deepEqual(plan.map(d=>d.date),['2026-12-28','2026-12-29','2026-12-30']);
  const saved=require('../lib/comp-time.js').sync(state,{...state,employeeAbsences:[leave]},{id:'owner'},new Date('2026-12-22T10:00:00Z'));
  assert.equal(saved.employeeHourAdjustments.reduce((n,r)=>n+r.minutes,0),dayHours*60*3);
  for(const date of paidDates){assert.equal(require('../lib/attendance-schedule.js').forEmployee(employee,date),null);assert.throws(()=>comp.plan(state,{...leave,startDate:date,endDate:date},calendar.isWorkingDay),/nema planiranih/);}
  const holidayWork={...state,employeeWorkLogs:[...state.employeeWorkLogs,{employeeId:'worker',date:'2026-12-24',minutes:60}]};
  for(const file of ['app.js','employee-portal.js']){const ctx=view(file,holidayWork,employee,'2027-01-01');assert.equal((file==='app.js'?ctx.employeeMonthBalance:ctx.monthBalance)(employee,'2026-12'),1,'Actual holiday work is retained');}
  const annual={...state,employeeAbsences:[{...leave,type:'Godišnji odmor'}]};assert.equal(attendance.absenceRows(annual,[employee],'2026-12-24','2026-12-31')[0][5],3);assert.equal(attendance.vacationSummary(annual,[employee],'2026-12-31')[0][3],3);
  assert.equal(JSON.stringify(state),before,'Verification and calculation never mutate work, balances or leave');
}
const state=fixture(38.5);state.employeeReports=paidDates.map(date=>({id:date,employeeId:'worker',date,isAutomaticRollup:true,expectedMinutes:510,missingMinutes:510,negative:'Nedostaje 510 min do dnevne kvote.',note:'Human note'}));state.notifications=paidDates.map(date=>({key:'employee-hours-shortage-worker-'+date}));
const frozen=JSON.stringify(state),refreshed=require('../api/state.js').helpers.refreshWorkSummaries(state);assert.equal(refreshed.notifications.length,0);for(const r of refreshed.employeeReports){assert.equal(r.expectedMinutes,0);assert.equal(r.missingMinutes,0);assert.equal(r.negative,'');assert.equal(r.note,'Human note');}assert.equal(JSON.stringify(state),frozen);
for(const today of ['2026-12-25','2027-01-01','2026-12-30']){
  const notifications={...fixture(38.5),clients:[],leads:[],notifications:paidDates.map(date=>({key:'employee-hours-shortage-worker-'+date}))};
  notifications.employees[0].status='Aktivan';notifications.employeeWorkLogs=[];
  const ctx=view('app.js',notifications,notifications.employees[0],today);ctx.selectedMonthKey=()=>today.slice(0,7);ctx.formatDate=x=>x;ctx.notifyOnce=row=>notifications.notifications.push(row);
  vm.runInContext(fn(fs.readFileSync(__dirname+'/../app.js','utf8'),'generateSystemNotifications'),ctx);ctx.generateSystemNotifications();
  assert.equal(notifications.notifications.length,today==='2026-12-30'?1:0,'Admin removes old paid-day alerts and never generates new ones, while normal days retain shortage alerts');
}
for(const date of ['2025-12-24','2025-12-31','2027-12-24','2027-12-31'])assert.equal(calendar.isWorkingDay(date),statutory.isAustrianWorkingDay(date),'Other years unchanged');
console.log('PASS paid KV days: admin/portal balances, elapsed/future targets, full/part time, annual/collective leave, reservations/exports, comp-time planning, opening balances, actual work, shortage summaries and no data mutations');
module.exports={view};
