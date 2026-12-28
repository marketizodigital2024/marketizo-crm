// Statutory holidays stay separate from the two approved paid KV days in 2026.
const {holidayDates,isAustrianWorkingDay}=require('../reporting-policy.js');
const paidNonWorkingDates=Object.freeze(['2026-12-24','2026-12-31']);
const isWorkingDay=date=>isAustrianWorkingDay(date)&&!paidNonWorkingDates.includes(date);
module.exports={holidayDates,isWorkingDay};
