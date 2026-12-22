const dbFetch = (...args) => require("../lib/database-request.js").request(fetch, ...args);
const crypto = require("node:crypto");
const tableName = process.env.SUPABASE_TABLE || "agency_crm_state";
const rowId = process.env.CRM_STATE_ID || "marketizo-main";

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function headers(key, prefer = "") {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...(prefer ? { Prefer: prefer } : {}),
  };
}

function isOwnerLeader(employee) {
  return employee?.id === "emp-miljan" || employee?.id === "emp-ivana";
}

function canLead(leader, employee) {
  return Boolean(leader?.isLeader && employee && (isOwnerLeader(leader) || employee.leaderId === leader.id));
}

function automaticWeeklyReport(employee, reportId, now = new Date()) {
  if (require("../lib/report-obligations.js").personalWeeklyExempt(employee, String(reportId).slice(-10))) return null;
  const cadence = require("../reporting-policy.js");
  const modernWindow = cadence.weeklyWindow(now);
  if (modernWindow.modern) {
    const current = cadence.localDate(now) >= modernWindow.releaseDate ? modernWindow : cadence.personalWeeklySchedule(cadence.add(modernWindow.weekKey, -7));
    if (reportId !== `weekly-report-${employee.id}-${current.weekKey}` || (employee.startDate && current.nominalDueDate < employee.startDate) || (employee.endDate && current.nominalDueDate > employee.endDate)) return null;
    return { id: reportId, employeeId: employee.id, recipientId: employee.leaderId || "admin", weekKey: current.weekKey, date: current.dueDate, dueDate: current.dueDate, title: "Nedeljni izveštaj zaposlenih", isWeeklyQuestionnaire: true, createdAt: now.toISOString() };
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const friday = new Date(`${today}T12:00:00Z`);
  friday.setUTCDate(friday.getUTCDate() - (friday.getUTCDay() + 2) % 7);
  const dueDate = friday.toISOString().slice(0, 10);
  if (dueDate < "2026-11-13" || (employee.startDate && dueDate < employee.startDate) ||
    (employee.endDate && dueDate > employee.endDate)) return null;
  friday.setUTCDate(friday.getUTCDate() - 4);
  const weekKey = friday.toISOString().slice(0, 10);
  if (reportId !== `weekly-report-${employee.id}-${weekKey}`) return null;
  return {
    id: reportId, employeeId: employee.id, recipientId: employee.leaderId || "admin",
    weekKey, date: dueDate, dueDate, title: "Nedeljni izveštaj zaposlenih",
    isWeeklyQuestionnaire: true, createdAt: now.toISOString(),
  };
}

function cleanAnswer(value) {
  return String(value || "").trim().slice(0, 1600);
}

function verifySession(req, secret) {
  try {
    const token = String(req.headers?.authorization || "").replace(/^Bearer\s+/i, "");
    const [encoded, signature] = token.split(".");
    if (!encoded || !signature) return null;
    const expected = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
    const left = Buffer.from(signature);
    const right = Buffer.from(expected);
    if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return payload.exp > Date.now() && ["employee", "operational-admin", "full-admin"].includes(payload.role) ? payload : null;
  } catch {
    return null;
  }
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

async function readRow(url, key) {
  const response = await dbFetch(`${url}/rest/v1/${tableName}?id=eq.${encodeURIComponent(rowId)}&select=payload,updated_at`, {
    headers: headers(key),
  });
  if (!response.ok) throw new Error(`Čitanje baze nije uspelo (${response.status}).`);
  return (await response.json())[0] || null;
}

module.exports = async function handler(req, res) {
  if (require('../lib/environment.js').blockProductionFeatureInPreview(res, typeof process === 'undefined' ? {} : process.env)) return;
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  if (req.method === "OPTIONS") return json(res, 200, { ok: true });
  if (!["GET", "POST"].includes(req.method)) return json(res, 405, { ok: false, error: "Metod nije podržan." });

  const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !key) return json(res, 503, { ok: false, error: "Online baza nije povezana." });

  try {
    const session = verifySession(req, process.env.EMPLOYEE_SESSION_SECRET || key);
    if (!session) return json(res, 401, { ok: false, error: "Prijava je obavezna." });
    if (req.method === "GET") {
      // Read only the report inbox and assignment data, never the complete CRM.
      const response = await dbFetch(`${url}/rest/v1/${tableName}?id=eq.${encodeURIComponent(rowId)}&select=employees:payload->employees,reports:payload->employeeReports,workLogs:payload->employeeWorkLogs,updated_at`, { headers: headers(key) });
      if (!response.ok) throw new Error(`Čitanje izveštaja nije uspelo (${response.status}).`);
      const row = (await response.json())[0];
      if (!row) return json(res, 404, { ok: false, error: "Izveštaji nisu dostupni." });
      const actor = (row.employees || []).find((employee) => employee.id === session.employeeId && employee.status !== "Neaktivan" && employee.active !== false);
      if (!actor) return json(res, 403, { ok: false, error: "Nalog nije aktivan." });
      const visibleIds = new Set((row.employees || []).filter((employee) => employee.id === actor.id || (employee.status !== "Neaktivan" && employee.active !== false && canLead(actor, employee))).map((employee) => employee.id));
      const reports = require("./state.js").helpers.refreshWorkSummaries({ employees: row.employees || [], employeeReports: row.reports || [], employeeWorkLogs: row.workLogs || [] }).employeeReports;
      return json(res, 200, { ok: true, reports: reports.filter((report) => visibleIds.has(report.employeeId) && (report.submittedAt || !report.isWeeklyQuestionnaire || !require('../lib/report-obligations.js').personalWeeklyExempt((row.employees || []).find(e => e.id === report.employeeId), report.weekKey || report.date))), updatedAt: row.updated_at });
    }
    const body = await readBody(req);
    const actorId = String(body.leaderId || body.employeeId || "");
    if (!session || (session.role !== "full-admin" && session.employeeId !== actorId)) {
      return json(res, 401, { ok: false, error: "Prijava je obavezna." });
    }
    if (body.action === "sendWeeklyQuestionnaire") {
      const leaderId = String(body.leaderId || "");
      const weekKey = String(body.weekKey || "");
      const requestedDueDate = String(body.dueDate || "");
      const schedule = /^\d{4}-\d{2}-\d{2}$/.test(weekKey) ? require("../reporting-policy.js").personalWeeklySchedule(weekKey) : null;
      const dueDate = schedule?.modern ? schedule.dueDate : requestedDueDate;
      if (!leaderId || !/^\d{4}-\d{2}-\d{2}$/.test(weekKey) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
        return json(res, 400, { ok: false, error: "Nedostaje lider ili nedelja upitnika." });
      }
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const row = await readRow(url, key);
        if (!row) return json(res, 404, { ok: false, error: "Glavni zapis baze nije pronađen." });
        const payload = JSON.parse(JSON.stringify(row.payload || {}));
        const leader = (payload.employees || []).find((item) => item.id === leaderId && item.status !== "Neaktivan" && item.active !== false && item.isLeader);
        if (!leader) return json(res, 403, { ok: false, error: "Samo aktivan lider može poslati upitnik." });
        const employees = (payload.employees || []).filter((item) => item.id !== leaderId && item.status !== "Neaktivan" && item.active !== false && canLead(leader, item) && !require('../lib/report-obligations.js').personalWeeklyExempt(item, weekKey));
        payload.employeeReports = Array.isArray(payload.employeeReports) ? payload.employeeReports : [];
        const now = new Date().toISOString();
        const invitations = employees.map((employee) => {
          let report = payload.employeeReports.find((item) => item.isWeeklyQuestionnaire === true && item.employeeId === employee.id && item.weekKey === weekKey);
          if (!report) {
            report = {
              id: `weekly-report-${employee.id}-${weekKey}`,
              employeeId: employee.id,
              recipientId: leaderId,
              weekKey,
              date: dueDate,
              dueDate,
              title: "Nedeljni izveštaj za lidera",
              isWeeklyQuestionnaire: true,
              status: "sent",
              sentAt: now,
              createdAt: now,
            };
            payload.employeeReports.unshift(report);
          } else if (!report.submittedAt) {
            Object.assign(report, { recipientId: leaderId, dueDate, date: dueDate, status: "sent", sentAt: now });
          }
          return report;
        });
        const updatedAt = new Date().toISOString();
        const response = await dbFetch(`${url}/rest/v1/${tableName}?id=eq.${encodeURIComponent(rowId)}&updated_at=eq.${encodeURIComponent(row.updated_at)}&select=updated_at`, {
          method: "PATCH", headers: headers(key, "return=representation"), body: JSON.stringify({ payload, updated_at: updatedAt }),
        });
        if (!response.ok) throw new Error(`Slanje upitnika nije uspelo (${response.status}).`);
        const updatedRows = await response.json();
        if (updatedRows.length) return json(res, 200, { ok: true, invitations, updatedAt });
      }
      return json(res, 409, { ok: false, error: "Baza je trenutno zauzeta drugim upisima. Pokušaj ponovo." });
    }
    if (body.action === "submitWeeklyQuestionnaire") {
      const employeeId = String(body.employeeId || "");
      const reportId = String(body.reportId || "");
      const answers = Array.isArray(body.answers) ? body.answers.map(cleanAnswer).slice(0, 5) : [];
      if (!employeeId || !reportId || answers.length !== 5 || answers.some((answer) => !answer)) {
        return json(res, 400, { ok: false, error: "Odgovori na svih pet pitanja su obavezni." });
      }
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const row = await readRow(url, key);
        if (!row) return json(res, 404, { ok: false, error: "Glavni zapis baze nije pronađen." });
        const payload = JSON.parse(JSON.stringify(row.payload || {}));
        const employee = (payload.employees || []).find((item) => item.id === employeeId && item.status !== "Neaktivan" && item.active !== false);
        payload.employeeReports ||= [];
        let report = payload.employeeReports.find((item) => item.id === reportId && item.employeeId === employeeId && item.isWeeklyQuestionnaire === true);
        if (!report && employee) {
          const automatic = automaticWeeklyReport(employee, reportId);
          if (automatic && !payload.employeeReports.some(item => item.isWeeklyQuestionnaire === true &&
            item.employeeId === employeeId && item.weekKey === automatic.weekKey)) {
            report = automatic;
            payload.employeeReports.unshift(report);
          }
        }
        if (!employee || !report) return json(res, 403, { ok: false, error: "Upitnik nije pronađen za ovog zaposlenog." });
        if (report.submittedAt && JSON.stringify(report.answers) === JSON.stringify(answers)) {
          return json(res, 200, { ok: true, report, updatedAt: row.updated_at, duplicate: true });
        }
        Object.assign(report, { answers, status: "completed", submittedAt: new Date().toISOString(), acknowledgedAt: null, acknowledgedBy: null });
        const updatedAt = new Date().toISOString();
        const response = await dbFetch(`${url}/rest/v1/${tableName}?id=eq.${encodeURIComponent(rowId)}&updated_at=eq.${encodeURIComponent(row.updated_at)}&select=updated_at`, {
          method: "PATCH", headers: headers(key, "return=representation"), body: JSON.stringify({ payload, updated_at: updatedAt }),
        });
        if (!response.ok) throw new Error(`Čuvanje nedeljnog izveštaja nije uspelo (${response.status}).`);
        const updatedRows = await response.json();
        if (updatedRows.length) return json(res, 200, { ok: true, report, updatedAt });
      }
      return json(res, 409, { ok: false, error: "Baza je trenutno zauzeta drugim upisima. Pokušaj ponovo." });
    }
    if (body.action === "acknowledgeWeeklyQuestionnaire") {
      const leaderId = String(body.leaderId || "");
      const reportId = String(body.reportId || "");
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const row = await readRow(url, key);
        if (!row) return json(res, 404, { ok: false, error: "Glavni zapis baze nije pronađen." });
        const payload = JSON.parse(JSON.stringify(row.payload || {}));
        const leader = (payload.employees || []).find((item) => item.id === leaderId && item.status !== "Neaktivan" && item.active !== false && item.isLeader);
        const report = (payload.employeeReports || []).find((item) => item.id === reportId && item.isWeeklyQuestionnaire === true && item.submittedAt);
        const employee = (payload.employees || []).find((item) => item.id === report?.employeeId);
        if (!leader || !report || !canLead(leader, employee)) return json(res, 403, { ok: false, error: "Ovaj izveštaj nije dodeljen tom lideru." });
        if (report.acknowledgedByViewer?.[leaderId] || (report.acknowledgedBy === leaderId && report.acknowledgedAt)) {
          return json(res, 200, { ok: true, report, updatedAt: row.updated_at, duplicate: true });
        }
        const readAt = new Date().toISOString();
        report.acknowledgedByViewer = { ...report.acknowledgedByViewer, [leaderId]: readAt };
        report.acknowledgedAt ||= readAt;
        report.acknowledgedBy ||= leaderId;
        const updatedAt = new Date().toISOString();
        const response = await dbFetch(`${url}/rest/v1/${tableName}?id=eq.${encodeURIComponent(rowId)}&updated_at=eq.${encodeURIComponent(row.updated_at)}&select=updated_at`, {
          method: "PATCH", headers: headers(key, "return=representation"), body: JSON.stringify({ payload, updated_at: updatedAt }),
        });
        if (!response.ok) throw new Error(`Potvrda nedeljnog izveštaja nije uspela (${response.status}).`);
        const updatedRows = await response.json();
        if (updatedRows.length) return json(res, 200, { ok: true, report, updatedAt });
      }
      return json(res, 409, { ok: false, error: "Baza je trenutno zauzeta drugim upisima. Pokušaj ponovo." });
    }
    return json(res, 410, { ok: false, error: "Dnevni izveštaji su ukinuti. Osveži portal." });
  } catch (error) {
    return json(res, 500, { ok: false, error: error?.message || "Čuvanje izveštaja nije uspelo." });
  }
};


const originalHandler = module.exports;
module.exports = Object.assign((req, res) => require("../lib/database-request.js").withRequestBudget(() => originalHandler(req, res)), originalHandler);

module.exports.helpers = { verifySession };
