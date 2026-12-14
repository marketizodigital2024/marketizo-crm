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
  if (require("../lib/report-obligations.js").onDemand(employee) || require("../lib/report-obligations.js").weeklyExempt(employee)) return null;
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
      return json(res, 200, { ok: true, reports: reports.filter((report) => visibleIds.has(report.employeeId) && (report.submittedAt || !report.isWeeklyQuestionnaire || !require('../lib/report-obligations.js').weeklyExempt((row.employees || []).find(e => e.id === report.employeeId)))), updatedAt: row.updated_at });
    }
    const body = await readBody(req);
    const actorId = String(body.leaderId || body.employeeId || "");
    if (!session || (session.role !== "full-admin" && session.employeeId !== actorId)) {
      return json(res, 401, { ok: false, error: "Prijava je obavezna." });
    }
    if (body.action === "sendWeeklyQuestionnaire") {
      const leaderId = String(body.leaderId || "");
      const weekKey = String(body.weekKey || "");
      const dueDate = String(body.dueDate || "");
      if (!leaderId || !/^\d{4}-\d{2}-\d{2}$/.test(weekKey) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
        return json(res, 400, { ok: false, error: "Nedostaje lider ili nedelja upitnika." });
      }
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const row = await readRow(url, key);
        if (!row) return json(res, 404, { ok: false, error: "Glavni zapis baze nije pronađen." });
        const payload = JSON.parse(JSON.stringify(row.payload || {}));
        const leader = (payload.employees || []).find((item) => item.id === leaderId && item.status !== "Neaktivan" && item.active !== false && item.isLeader);
        if (!leader) return json(res, 403, { ok: false, error: "Samo aktivan lider može poslati upitnik." });
        const employees = (payload.employees || []).filter((item) => item.id !== leaderId && item.status !== "Neaktivan" && item.active !== false && canLead(leader, item) && !require('../lib/report-obligations.js').weeklyExempt(item));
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
    if (body.action === "acknowledge") {
      const reportId = String(body.reportId || "");
      const leaderId = String(body.leaderId || "");
      if (!reportId || !leaderId) return json(res, 400, { ok: false, error: "Nedostaje izveštaj ili lider." });
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const row = await readRow(url, key);
        if (!row) return json(res, 404, { ok: false, error: "Glavni zapis baze nije pronađen." });
        const payload = JSON.parse(JSON.stringify(row.payload || {}));
        const leader = (payload.employees || []).find((item) => item.id === leaderId && item.status !== "Neaktivan" && item.active !== false && item.isLeader);
        const report = (payload.employeeReports || []).find((item) => item.id === reportId && item.isFinalDailyReport === true);
        const reportEmployee = (payload.employees || []).find((item) => item.id === report?.employeeId);
        const ownerLeader = leader?.id === "emp-miljan" || leader?.id === "emp-ivana";
        if (!leader || !report || (!ownerLeader && report.recipientId !== leaderId && reportEmployee?.leaderId !== leaderId)) {
          return json(res, 403, { ok: false, error: "Ovaj izveštaj nije dodeljen tom lideru." });
        }
        if (report.acknowledgedAt) return json(res, 200, { ok: true, report, updatedAt: row.updated_at, duplicate: true });
        report.acknowledgedAt = new Date().toISOString();
        report.acknowledgedBy = leaderId;
        const updatedAt = new Date().toISOString();
        const response = await dbFetch(`${url}/rest/v1/${tableName}?id=eq.${encodeURIComponent(rowId)}&updated_at=eq.${encodeURIComponent(row.updated_at)}&select=updated_at`, {
          method: "PATCH",
          headers: headers(key, "return=representation"),
          body: JSON.stringify({ payload, updated_at: updatedAt }),
        });
        if (!response.ok) throw new Error(`Potvrda izveštaja nije uspela (${response.status}).`);
        const updatedRows = await response.json();
        if (updatedRows.length) return json(res, 200, { ok: true, report, updatedAt });
      }
      return json(res, 409, { ok: false, error: "Baza je trenutno zauzeta drugim upisima. Pokušaj ponovo." });
    }
    const employeeId = String(body.employeeId || "");
    const date = String(body.date || "");
    const note = String(body.note || "").trim().slice(0, 1200);
    const positive = String(body.positive || "").trim().slice(0, 800);
    const negative = String(body.negative || "").trim().slice(0, 800);
    const help = String(body.help || "").trim().slice(0, 800);
    if (body.action === "submitDaily" && (!positive || !negative || !help)) {
      return json(res, 400, { ok: false, error: "Odgovori na sva tri pitanja dnevnog izveštaja." });
    }
    if (!employeeId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !note) {
      return json(res, 400, { ok: false, error: "Nedostaje datum ili kratak rezime dana." });
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const row = await readRow(url, key);
      if (!row) return json(res, 404, { ok: false, error: "Glavni zapis baze nije pronađen." });
      const payload = JSON.parse(JSON.stringify(row.payload || {}));
      const employee = (payload.employees || []).find((item) => item.id === employeeId && item.status !== "Neaktivan" && item.active !== false);
      if (!employee) return json(res, 400, { ok: false, error: "Zaposleni nije pronađen ili nalog nije aktivan." });
      const minutes = (payload.employeeWorkLogs || [])
        .filter((log) => log.employeeId === employeeId && log.date === date)
        .reduce((sum, log) => sum + require("../cost-calculation.js").minutes(log), 0);
      payload.employeeReports = Array.isArray(payload.employeeReports) ? payload.employeeReports : [];
      let report = payload.employeeReports.find((item) => item.employeeId === employeeId && item.date === date && item.isFinalDailyReport === true);
      const now = new Date().toISOString();
      const recipientId = employee.leaderId || "admin";
      if (report) {
        if (!report.isAutomaticRollup && report.note === note && report.positive === positive && report.negative === negative && (report.help || "") === (body.help === undefined ? (report.help || "") : help) && report.minutes === minutes && report.recipientId === recipientId) {
          return json(res, 200, { ok: true, report, updatedAt: row.updated_at, duplicate: true });
        }
        Object.assign(report, { recipientId, minutes, hours: Math.round((minutes / 60) * 10000) / 10000, note, positive, negative, ...(body.help === undefined ? {} : { help }), updatedAt: now, isAutomaticRollup: false, acknowledgedAt: null, acknowledgedBy: null, acknowledgedByViewer: {} });
      } else {
        report = {
          id: `daily-report-${employeeId}-${date}`,
          employeeId,
          recipientId,
          date,
          title: "Dnevni izveštaj za lidera",
          activityName: "Završni dnevni izveštaj",
          minutes,
          hours: Math.round((minutes / 60) * 10000) / 10000,
          note,
          positive,
          negative,
          help,
          isFinalDailyReport: true,
          createdAt: now,
        };
        payload.employeeReports.unshift(report);
      }
      const updatedAt = new Date().toISOString();
      const response = await dbFetch(`${url}/rest/v1/${tableName}?id=eq.${encodeURIComponent(rowId)}&updated_at=eq.${encodeURIComponent(row.updated_at)}&select=updated_at`, {
        method: "PATCH",
        headers: headers(key, "return=representation"),
        body: JSON.stringify({ payload, updated_at: updatedAt }),
      });
      if (!response.ok) throw new Error(`Čuvanje izveštaja nije uspelo (${response.status}).`);
      const updatedRows = await response.json();
      if (updatedRows.length) return json(res, 200, { ok: true, report, updatedAt });
    }
    return json(res, 409, { ok: false, error: "Baza je trenutno zauzeta drugim upisima. Pokušaj ponovo." });
  } catch (error) {
    return json(res, 500, { ok: false, error: error?.message || "Čuvanje izveštaja nije uspelo." });
  }
};


const originalHandler = module.exports;
module.exports = Object.assign((req, res) => require("../lib/database-request.js").withRequestBudget(() => originalHandler(req, res)), originalHandler);

module.exports.helpers = { verifySession };
