/* Shared reporting cadence and report-only closures. All dates use Europe/Vienna. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.MarketizoReportingPolicy=api;})(typeof window==='undefined'?null:window,function(){
  'use strict';
  const effectiveDate='2027-01-01';
  const add=(date,days)=>new Date(Date.parse(date+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
  function localDate(now=new Date()){return typeof now==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(now)?now:new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Vienna',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
  function holidayDates(year) {
    const a = year % 19, b = Math.floor(year / 100), c = year % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = (h + l - 7 * m + 114) % 31 + 1;
    const easter = Date.UTC(year, month - 1, day);
    const dates = new Set(['01-01', '01-06', '05-01', '08-15', '10-26', '11-01', '12-08', '12-25', '12-26'].map(value => `${year}-${value}`));
    [1, 39, 50, 60].forEach(offset => dates.add(new Date(easter + offset * 86400000).toISOString().slice(0, 10)));
    return dates;
  }
  
  function isAustrianWorkingDay(date) {
    const day = new Date(`${date}T12:00:00Z`).getUTCDay();
    return day >= 1 && day <= 5 && !holidayDates(Number(date.slice(0, 4))).has(date);
  }
  // Explicit company-wide days off from the approved holiday plan. Not recurring
  // statutory holidays; do not treat these as annual leave or change hours/payroll.
  const companyReportClosures=Object.freeze(['2026-12-24','2026-12-31']);
  function isReportWorkingDay(date){return isAustrianWorkingDay(date)&&!companyReportClosures.includes(date);}
  function nextReportWorkingDay(date){while(!isReportWorkingDay(date))date=add(date,1);return date;}
  function previousReportWorkingDay(date){do{date=add(date,-1);}while(!isReportWorkingDay(date));return date;}
  function schedule(weekKey,modern){const nominalDueDate=add(weekKey,modern?3:4);return{weekKey,periodEnd:add(weekKey,6),releaseDate:weekKey,nominalDueDate,dueDate:modern?nextReportWorkingDay(nominalDueDate):nominalDueDate,dueTime:modern?'12:00':'',modern};}
  function weeklySchedule(weekKey){return schedule(weekKey,weekKey>=effectiveDate);}
  function personalWeeklySchedule(weekKey){return schedule(weekKey,weekKey>='2026-12-21');}
  function personalReminderDate(weekKey){return previousReportWorkingDay(personalWeeklySchedule(weekKey).nominalDueDate);}
  function weeklyWindow(now=new Date()){const date=localDate(now),day=new Date(date+'T12:00:00Z').getUTCDay();const weekKey=add(date,-((day+6)%7));return{...personalWeeklySchedule(weekKey),fridayDate:add(weekKey,4)};}
  return{effectiveDate,add,localDate,holidayDates,isAustrianWorkingDay,companyReportClosures,isReportWorkingDay,nextReportWorkingDay,previousReportWorkingDay,weeklySchedule,personalWeeklySchedule,personalReminderDate,weeklyWindow};
});
