'use strict';
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const source = fs.readFileSync(__dirname + '/../employee-portal.js', 'utf8');
const start = source.indexOf('function syncLeaderReportDate(');
const code = source.slice(start, source.indexOf('\n}', start) + 2);
const context = { activeEmployee: { id: 'leader' }, currentDateKey: () => '2026-12-11',
 state: { employeeReports: [
 { employeeId: 'nikola', date: '2026-12-09', isFinalDailyReport: true },
 { employeeId: 'aleksa', date: '2026-12-03', isFinalDailyReport: true },
 { employeeId: 'outsider', date: '2026-12-11', isFinalDailyReport: true },
 { employeeId: 'nikola', date: '2026-12-11', isAutomaticRollup: true, isFinalDailyReport: true },
 { employeeId: 'nikola', date: '2026-12-12', isFinalDailyReport: true },
 ], employeeWorkLogs: [{ employeeId: 'aleksa', date: '2026-12-10' }] } };
const original = JSON.stringify(context.state);
vm.createContext(context); vm.runInContext(code, context);
const input = { value: '', dataset: {} }, team = new Set(['nikola', 'aleksa']);
const sync = employee => context.syncLeaderReportDate(input, team, employee);
sync(); assert.equal(input.value, '2026-12-09', 'Latest submitted team report wins over newer activities, outsiders, rollups and future reports');
sync('aleksa'); assert.equal(input.value, '2026-12-03', 'Automatic date follows employee filter');
input.dataset.manualDate = 'true'; input.value = '2026-12-11';
sync(); assert.equal(input.value, '2026-12-11', 'Manual empty-day selection survives refresh');
input.value = ''; sync(); assert.equal(input.value, '2026-12-09', 'Clearing the date restores automatic selection');
context.activeEmployee.id = 'other-leader'; input.value = '2026-01-01'; sync();
assert.equal(input.value, '2026-12-09', 'A different login resets the prior manual date');
assert.equal(JSON.stringify(context.state), original, 'Choosing a date never mutates reports or logs');
context.state.employeeReports.push({ employeeId: 'aleksa', date: '2026-12-11', isFinalDailyReport: true });
sync(); assert.equal(input.value, '2026-12-11', 'New reports advance automatic selection to today');
context.state.employeeReports = []; sync(); assert.equal(input.value, '2026-12-10', 'Without submitted reports show latest team activity');
context.state.employeeWorkLogs = []; sync(); assert.equal(input.value, '2026-12-11', 'No data falls back to today');
console.log('PASS latest leader reports: scope, employee filter, refresh, explicit dates, login changes, new reports and empty data');
