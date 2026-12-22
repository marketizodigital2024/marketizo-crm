/* Shared reporting cadence. Personal reflections use Thursday noon from their universal rollout. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.MarketizoReportingPolicy=api;})(typeof window==='undefined'?null:window,function(){
  'use strict';
  const effectiveDate='2027-01-01';
  const add=(date,days)=>new Date(Date.parse(date+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
  function localDate(now=new Date()){return typeof now==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(now)?now:new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Vienna',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
  function weeklySchedule(weekKey){const modern=weekKey>=effectiveDate;return{weekKey,periodEnd:add(weekKey,6),releaseDate:weekKey,dueDate:add(weekKey,modern?3:4),dueTime:modern?'12:00':'',modern};}
  function personalWeeklySchedule(weekKey){const schedule=weeklySchedule(weekKey);return weekKey>='2026-12-21'?{...schedule,dueDate:add(weekKey,3),dueTime:'12:00',modern:true}:schedule;}
  function weeklyWindow(now=new Date()){const date=localDate(now),day=new Date(date+'T12:00:00Z').getUTCDay();const weekKey=add(date,-((day+6)%7));return{...personalWeeklySchedule(weekKey),fridayDate:add(weekKey,4)};}
  return{effectiveDate,add,localDate,weeklySchedule,personalWeeklySchedule,weeklyWindow};
});
