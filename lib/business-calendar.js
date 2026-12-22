// The statutory calendar is shared with browser/server reporting policy.
// Company-specific report closures intentionally do not affect attendance or leave.
const {holidayDates,isAustrianWorkingDay:isWorkingDay}=require('../reporting-policy.js');
module.exports={holidayDates,isWorkingDay};
