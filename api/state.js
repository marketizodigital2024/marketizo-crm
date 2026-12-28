const { hashPassword } = require("../lib/password.js");
const dbFetch = (...args) => require("../lib/database-request.js").request(fetch, ...args);
const tableName = process.env.SUPABASE_TABLE || "agency_crm_state";
const rowId = (process.env.VERCEL_ENV === "preview" ? "marketizo-smm-preview-v1" : process.env.CRM_STATE_ID || "marketizo-main");
const BACKUP_SLOTS = 30;
const employeeAuthTable = "agency_crm_employee_auth";
const crypto = require("node:crypto");
const FULL_ADMIN_EMPLOYEE_IDS = new Set(["emp-miljan", "emp-ivana"]);

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function supabaseConfig() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return { configured: Boolean(url && key), key, url };
}

function supabaseHeaders(key) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
}

function verifyAccessToken(token, key) {
  try {
    const [encoded, signature] = String(token || "").split(".");
    if (!encoded || !signature) return null;
    const secret = require('../lib/environment.js').sessionSecret(process.env.EMPLOYEE_SESSION_SECRET || key,process.env);
    const expected = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
    const left = Buffer.from(signature);
    const right = Buffer.from(expected);
    if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return payload.exp > Date.now() && ["employee", "operational-admin", "full-admin", "client"].includes(payload.role) ? payload : null;
  } catch {
    return null;
  }
}

function accessSession(req, current, key) {
  const token = String(req.headers?.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const session = verifyAccessToken(token, key);
  if (!session) return null;
  if (session.role === "client") {
    const client = (current?.clients || []).find((item) => item.id === session.clientId && item.status !== "Arhiviran");
    return client ? { session, client, role: "client" } : null;
  }
  const employee = (current?.employees || []).find((item) => item.id === session?.employeeId && item.status !== "Neaktivan" && item.active !== false);
  if (!employee) return null;
  if (session.role === "full-admin" && FULL_ADMIN_EMPLOYEE_IDS.has(employee.id)) return { session, employee, role: "full-admin" };
  if (session.role === "operational-admin" && employee.isOperationalAdmin === true) return { session, employee, role: "operational-admin" };
  if (session.role === "employee") return { session, employee, role: "employee" };
  return null;
}

const clientFinancialKeys = ["email", "revenue", "cpl", "package", "billingDay", "paymentStatus", "invoiceStatus", "paymentMethod", "invoices", "invoiceStartMonth", "invoiceExcludedMonths", "websitePrice", "hostingPrice", "domainPrice", "cashReceipts", "financePaymentActions", "billingFrequency", "billingProfile", "billingName", "paymentPayerNames", "billingRecipientId", "billingGroupId", "billingDescription"];

function hideOperationalFinancials(payload) {
  const copy = hidePasswords(payload);
  copy.employees = (copy.employees || []).map((employee) => ({ ...employee, salary: undefined, salaryByMonth: undefined, costWeeklyHoursByMonth: undefined }));
  copy.clients = (copy.clients || []).map((client) => {
    const safe = { ...client };
    clientFinancialKeys.forEach((key) => delete safe[key]);
    return safe;
  });
  delete copy.billingOneOffClients;
  delete copy.companyCostsByMonth;
  delete copy.packages;
  delete copy.backup;
  return copy;
}

function hideEmployeeState(payload, employee) {
  const copy = hideOperationalFinancials(payload);
  const owner = FULL_ADMIN_EMPLOYEE_IDS.has(employee.id);
  const visibleEmployeeIds = new Set([employee.id]);
  if (employee.isLeader) {
    (copy.employees || []).forEach((item) => {
      if (owner || item.leaderId === employee.id) visibleEmployeeIds.add(item.id);
    });
  }
  copy.employeeDirectory = (copy.employees || []).map(({ id, name, leaderId }) => ({ id, name, leaderId }));
  copy.employees = (copy.employees || []).filter((item) => visibleEmployeeIds.has(item.id));
  copy.teamVacationCalendar = (copy.employeeAbsences || [])
    .filter(item => !visibleEmployeeIds.has(item.employeeId) && item.status === "Odobreno" && ["Godišnji odmor", "Kolektivni odmor"].includes(item.type))
    .map(({ employeeId, startDate, endDate, status, type }) => ({ employeeId, startDate, endDate, status, type }));
  copy.employeeAbsences = (copy.employeeAbsences || []).filter((item) => visibleEmployeeIds.has(item.employeeId));
  copy.clients = (copy.clients || []).map(({ id, name, status, clickupName }) => ({ id, name, status, ...(clickupName ? {clickupName} : {}) }));
  copy.leads = [];
  copy.clientLeads = [];
  copy.teamMembers = [];
  delete copy.operationalAuditLog;
  delete copy.employeeAuditLog;
  delete copy.hourAdjustmentAudit;
  copy.employeeWorkLogs = (copy.employeeWorkLogs || []).filter((item) => visibleEmployeeIds.has(item.employeeId));
  copy.employeeLateRecords = (copy.employeeLateRecords || []).filter((item) => visibleEmployeeIds.has(item.employeeId));
  copy.employeeHourAdjustments = (copy.employeeHourAdjustments || []).filter((item) => visibleEmployeeIds.has(item.employeeId));
  copy.employeeDocuments = (copy.employeeDocuments || []).filter((item) => item.employeeId === employee.id);
  copy.employeeReports = (copy.employeeReports || []).filter((item) => visibleEmployeeIds.has(item.employeeId) || item.recipientId === employee.id);
  copy.employeeGoals = (copy.employeeGoals || []).filter((item) => visibleEmployeeIds.has(item.employeeId));
  copy.employeeRatings = (copy.employeeRatings || []).filter((item) => visibleEmployeeIds.has(item.employeeId));
  copy.employeeRecognitions = (copy.employeeRecognitions || []).filter((item) => visibleEmployeeIds.has(item.employeeId));
  copy.employeeOneOnOnes = (copy.employeeOneOnOnes || []).filter((item) => visibleEmployeeIds.has(item.employeeId) && (item.visibleToEmployee !== false || owner || (employee.isLeader && item.employeeId !== employee.id)));
  copy.notifications = (copy.notifications || []).filter((item) => item.scope === "all" || item.targetId === employee.id || (item.scope === "admin" && employee.isLeader));
  return copy;
}

/**
 * Read-only projection of saved work entries. Never changes, creates or removes
 * employeeWorkLogs or balance adjustments; callers retain the stored revision.
 */
function refreshWorkSummaries(payload) {
  if (!payload) return payload;
  const costs = require("../cost-calculation.js");
  const employees = new Map((payload.employees || []).map(employee => [employee.id, employee]));
  const days = new Map();
  for (const log of payload.employeeWorkLogs || []) {
    const key = JSON.stringify([log.employeeId, log.date]);
    if (!days.has(key)) days.set(key, { minutes: 0, activities: new Map() });
    const day = days.get(key), minutes = costs.minutes(log);
    day.minutes += minutes;
    const label = `${log.activityName || "Aktivnost"} · ${log.clientName || "Bez klijenta"}`;
    day.activities.set(label, (day.activities.get(label) || 0) + minutes);
  }
  const dayFor = (employeeId, date) => days.get(JSON.stringify([employeeId, date])) || { minutes: 0, activities: new Map() };
  const reports = (payload.employeeReports || []).map(report => {
    // Manually authored reports, questionnaire answers and feedback are not totals.
    if (report.isAutomaticRollup !== true || !employees.has(report.employeeId)) return report;
    const day = dayFor(report.employeeId, report.date);
    const minutes = Math.round(day.minutes);
    const summary = [...day.activities].sort((a, b) => b[1] - a[1])
      .map(([label, value]) => `${label}: ${Math.round(value)} min`).join("; ")
      || "Nema upisanih aktivnosti do 17:30.";
    const paidNonWorkingDay = ["2026-12-24", "2026-12-31"].includes(report.date);
    const compTimeDay = paidNonWorkingDay || (payload.employeeAbsences || []).some(absence => absence.type === "Slobodno za prekovremene sate" && absence.employeeId === report.employeeId && absence.startDate <= report.date && absence.endDate >= report.date)
      || (payload.hourAdjustmentAudit || []).some(entry => entry.source === "zeitausgleich" && entry.employeeId === report.employeeId && entry.absenceDate === report.date);
    let expected = Number(report.expectedMinutes);
    if (compTimeDay) {
      const employee = employees.get(report.employeeId);
      const absent = (payload.employeeAbsences || []).some(absence => absence.employeeId === report.employeeId && absence.status === "Odobreno" && absence.startDate <= report.date && absence.endDate >= report.date);
      expected = absent || !require("../lib/business-calendar.js").isWorkingDay(report.date) || (employee.startDate && report.date < employee.startDate) || (employee.endDate && report.date > employee.endDate)
        ? 0 : require("../comp-time.js").scheduledMinutes(costs.weeklyHours(employee, report.date.slice(0, 7)), report.date);
    }
    const missing = Number.isFinite(expected) ? Math.max(0, expected - minutes) : report.missingMinutes;
    const generatedNegative = /^Nedostaje \d+ min do dnevne kvote\.$/.test(report.negative || "");
    return {
      ...report, ...(compTimeDay ? { expectedMinutes: expected } : {}), minutes, hours: Math.round(minutes / 60 * 10000) / 10000,
      missingMinutes: missing, autoSummary: summary,
      // Preserve any note/feedback explicitly edited by a person.
      note: report.note === report.autoSummary || report.note === "Nema upisanih aktivnosti do 17:30." ? summary : report.note,
      negative: generatedNegative ? (missing > 0 ? `Nedostaje ${missing} min do dnevne kvote.` : "") : report.negative,
    };
  });
  const notifications = (payload.notifications || []).flatMap(notification => {
    const match = /^employee-hours-shortage-(.+)-(\d{4}-\d{2}-\d{2})$/.exec(notification.key || "");
    if (!match) return [notification];
    const [, employeeId, date] = match, employee = employees.get(employeeId);
    // A scoped session may not include every employee. Do not infer zero hours.
    if (!employee) return [notification];
    if (!require("../lib/business-calendar.js").isWorkingDay(date)) return [];
    if (employee.status === "Neaktivan" || employee.active === false
      || (employee.startDate && date < employee.startDate)
      || (employee.endDate && date > employee.endDate)) return [];
    if ((payload.employeeAbsences || []).some(absence => absence.employeeId === employeeId
      && absence.status === "Odobreno" && absence.startDate <= date && absence.endDate >= date)) return [];
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const weeklyHours = costs.weeklyHours(employee, date.slice(0, 7));
    // Friday attendance extends by 30 minutes from 2026-10-30; preserve earlier dates.
    const expected = weekday >= 1 && weekday <= 5
      ? weeklyHours >= 38 ? (weekday === 5 ? (date >= "2026-10-30" ? 420 : 390) : 510) : Math.round(weeklyHours * 60 / 5) : 0;
    const minutes = dayFor(employeeId, date).minutes;
    if (!Number.isFinite(expected) || expected <= 0 || minutes >= expected) return [];
    const formatted = date.split("-").reverse().join(".") + ".";
    return [{ ...notification, message: `${employee.name}: za ${formatted} upisano je ${minutes}/${expected} min. Nedostaje ${expected - minutes} min.` }];
  });
  return { ...payload, employeeReports: reports, notifications };
}

function hideClientState(payload, client) {
  const safeClient = { ...client };
  delete safeClient.loginPassword;
  delete safeClient.paymentPayerNames;
  const financialKeys = ["revenue", "cpl", "paymentStatus", "invoiceStatus", "paymentMethod", "invoices"];
  financialKeys.forEach((key) => delete safeClient[key]);
  return {
    clients: [safeClient],
    leads: (payload.leads || []).filter((item) => item.clientId ? item.clientId === client.id : item.client === client.name),
    teamMembers: (payload.teamMembers || []).filter((item) => item.clientId ? item.clientId === client.id : item.client === client.name),
  };
}

function mergeOperationalPayload(submitted, current, actor) {
  const currentClients = new Map((current.clients || []).map((client) => [client.id, client]));
  const submittedClients = Array.isArray(submitted.clients) ? submitted.clients : current.clients || [];
  const clients = submittedClients.map((client) => {
    const previous = currentClients.get(client.id) || {};
    const merged = { ...previous, ...client };
    clientFinancialKeys.forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(previous, key)) merged[key] = previous[key];
      else delete merged[key];
    });
    return merged;
  });
  const submittedIds = new Set(clients.map((client) => client.id));
  (current.clients || []).forEach((client) => { if (!submittedIds.has(client.id)) clients.push(client); });
  const mergeCollectionWithoutDelete = (key) => {
    const previous = Array.isArray(current[key]) ? current[key] : [];
    const desired = Array.isArray(submitted[key]) ? submitted[key] : previous;
    const result = desired.map((item) => ({ ...item }));
    const ids = new Set(result.map((item) => item.id));
    previous.forEach((item) => { if (!ids.has(item.id)) result.push(item); });
    return result;
  };
  return {
    ...current,
    clients,
    companyPlans: Array.isArray(submitted.companyPlans) ? submitted.companyPlans : current.companyPlans,
    clientLeads: Array.isArray(submitted.clientLeads) ? submitted.clientLeads : current.clientLeads,
    employeeActivities: mergeCollectionWithoutDelete("employeeActivities"),
    employeeWorkLogs: mergeCollectionWithoutDelete("employeeWorkLogs"),
    employeeAbsences: mergeCollectionWithoutDelete("employeeAbsences"),
    employeeLateRecords: mergeCollectionWithoutDelete("employeeLateRecords"),
    employeeHourAdjustments: submitted.employeeHourAdjustments || current.employeeHourAdjustments || [],
    hourAdjustmentAudit: submitted.hourAdjustmentAudit || current.hourAdjustmentAudit || [],
    operationalAuditLog: [{ id: crypto.randomUUID(), actorId: actor.id, actorName: actor.name, action: "operational-state-save", createdAt: new Date().toISOString() }, ...(current.operationalAuditLog || [])].slice(0, 500),
  };
}

function mergeEmployeePayload(submitted, current, actor) {
  const replaceOwned = (key) => {
    const previous = Array.isArray(current[key]) ? current[key] : [];
    const desired = Array.isArray(submitted[key]) ? submitted[key] : previous;
    return [...previous.filter((item) => item.employeeId !== actor.id), ...desired.filter((item) => item.employeeId === actor.id)];
  };
  const previousGoals = Array.isArray(current.employeeGoals) ? current.employeeGoals : [];
  const submittedGoals = new Map((submitted.employeeGoals || []).map((item) => [item.id, item]));
  const employeeGoals = previousGoals.map((goal) => {
    if (goal.employeeId !== actor.id || !submittedGoals.has(goal.id)) return goal;
    const desired = submittedGoals.get(goal.id);
    return { ...goal, progress: desired.progress, status: desired.status, note: desired.note, completedDate: desired.completedDate };
  });
  const previousLate = Array.isArray(current.employeeLateRecords) ? current.employeeLateRecords : [];
  const submittedLate = new Map((submitted.employeeLateRecords || []).map((item) => [item.id, item]));
  const employeeLateRecords = previousLate.map((record) => record.employeeId === actor.id && submittedLate.has(record.id)
    ? { ...record, acknowledgedAt: submittedLate.get(record.id).acknowledgedAt || record.acknowledgedAt }
    : record);
  const submittedNotifications = new Map((submitted.notifications || []).map(item => [item.id, item]));
  const notifications = (current.notifications || []).map(notification => {
    if (notification.scope !== "employee" || notification.targetId !== actor.id) return notification;
    const desired = submittedNotifications.get(notification.id);
    if (!desired) return notification;
    const hiddenUntil = desired.hiddenUntil;
    if (hiddenUntil !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(String(hiddenUntil || ""))) return notification;
    return { ...notification, hiddenUntil };
  });
  return {
    ...current,
    employeeAbsences: replaceOwned("employeeAbsences"),
    employeeGoals,
    employeeLateRecords,
    notifications,
  };
}

function mergeClientPayload(submitted, current, actor) {
  const submittedClient = submitted.clients?.find(item => item.id === actor.id);
  const clients = (current.clients || []).map((client) => client.id === actor.id
    ? { ...client, crmSettings: submittedClient?.crmSettings || client.crmSettings, whatsapp: submittedClient?.whatsapp ?? client.whatsapp, leads: submittedClient?.leads ?? client.leads }
    : client);
  const replaceClientRows = (key) => {
    const previous = Array.isArray(current[key]) ? current[key] : [];
    const desired = Array.isArray(submitted[key]) ? submitted[key] : [];
    const belongs = (item) => item.clientId ? item.clientId === actor.id : item.client === actor.name;
    return [...previous.filter((item) => !belongs(item)), ...desired.filter(belongs)];
  };
  return { ...current, clients, leads: replaceClientRows("leads"), teamMembers: replaceClientRows("teamMembers") };
}

function viennaDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

async function preserveDailyPrewriteBackup(config, current) {
  if (process.env.VERCEL_ENV === "preview") return;
  if (!current?.payload || !current.updatedAt) return;
  const now = new Date();
  const backupDate = viennaDateKey(now);
  const dayNumber = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86400000);
  const backupId = `backup-prewrite-${dayNumber % BACKUP_SLOTS}`;
  const existingResponse = await dbFetch(`${config.url}/rest/v1/${tableName}?id=eq.${encodeURIComponent(backupId)}&select=backupDate:payload->>backupDate`, {
    headers: supabaseHeaders(config.key),
  });
  if (!existingResponse.ok) throw new Error(`Provera dnevnog backupa nije uspela (${existingResponse.status}).`);
  const existingRows = await existingResponse.json();
  if (existingRows[0]?.backupDate === backupDate) return;
  const backupResponse = await dbFetch(`${config.url}/rest/v1/${tableName}?on_conflict=id`, {
    method: "POST",
    headers: {
      ...supabaseHeaders(config.key),
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({
      id: backupId,
      payload: { backupDate, sourceUpdatedAt: current.updatedAt, state: current.payload },
      updated_at: now.toISOString(),
    }),
  });
  if (!backupResponse.ok) throw new Error(`Dnevni backup pre upisa nije uspeo (${backupResponse.status}).`);
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function compactContracts(payload) {
  if (!payload) return payload;
  return { ...payload, clients: (payload.clients || []).map((client) => {
    const { contractFileData, ...copy } = client;
    return { ...copy, contractFileAvailable: Boolean(contractFileData || client.contractFileAvailable) };
  }) };
}

function hidePasswords(payload) {
  if (!payload) return payload;
  const copy = JSON.parse(JSON.stringify(payload));
  if (Array.isArray(copy.employees)) copy.employees.forEach((employee) => delete employee.password);
  if (Array.isArray(copy.clients)) copy.clients.forEach((client) => delete client.loginPassword);
  return copy;
}

function getLeaderMeeting(current, leader, input = {}) {
  const { id, employeeId, date } = input || {};
  const employee = (current.employees || []).find(item => item.id === employeeId && item.status !== "Neaktivan" && item.active !== false);
  if (!leader?.isLeader || !employee || employee.id === leader.id ||
      (!FULL_ADMIN_EMPLOYEE_IDS.has(leader.id) && employee.leaderId !== leader.id)) {
    return { status: 403, error: "Belešku možeš da upišeš samo za zaposlenog iz svog tima." };
  }
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (typeof id !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) ||
      typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date + "T12:00:00Z")) || new Date(date + "T12:00:00Z").toISOString().slice(0, 10) !== date ||
      !note || note.length > 8000 || title.length > 160) {
    return { status: 400, error: "Proveri datum, temu i sadržaj beleške." };
  }
  const meeting = {
    id: `one-on-one-${id}`, employeeId, date, title: title || "1:1 sastanak", note,
    visibleToEmployee: false, createdBy: leader.id, createdAt: new Date().toISOString(),
  };
  const existing = (current.employeeOneOnOnes || []).find(item => item.id === meeting.id);
  if (existing && ["employeeId", "date", "title", "note", "createdBy"].some(key => existing[key] !== meeting[key])) {
    return { status: 409, error: "Zapis sa ovim identifikatorom već postoji. Osveži stranicu pre novog unosa." };
  }
  return { meeting, existing };
}

async function readStoredState(config) {
  const response = await dbFetch(`${config.url}/rest/v1/${tableName}?id=eq.${encodeURIComponent(rowId)}&select=payload,updated_at`, {
    headers: supabaseHeaders(config.key),
  });
  if (!response.ok) throw new Error(`Čitanje postojećih naloga nije uspelo (${response.status}).`);
  const rows = await response.json();
  return { payload: rows[0]?.payload || {}, updatedAt: rows[0]?.updated_at || "" };
}

async function readSessionState(config, session, compact = false) {
  if (process.env.VERCEL_ENV === "preview") return readStoredState(config);
  const rpc = compact ? "marketizo_read_session_state_compact" : "marketizo_read_session_state";
  const response = await dbFetch(`${config.url}/rest/v1/rpc/${rpc}`, {
    method: "POST", headers: { ...supabaseHeaders(config.key), "Content-Type": "application/json" },
    body: JSON.stringify({ p_role: session.role, p_employee_id: session.employeeId || null, p_client_id: session.clientId || null }),
  });
  if (response.status === 404) return readStoredState(config);
  if (!response.ok) throw new Error(`Čitanje podataka sesije nije uspelo (${response.status}).`);
  const row = await response.json();
  return { payload: row?.payload || {}, updatedAt: row?.updated_at || "" };
}

function preserveCredentials(payload, current) {
  const previous = Array.isArray(current?.employees) ? current.employees : [];
  const previousClients = Array.isArray(current?.clients) ? current.clients : [];
  return {
    ...payload,
    employees: Array.isArray(payload?.employees) ? payload.employees.map((employee) => {
      if (String(employee.password || "").trim()) return { ...employee, password: hashPassword(employee.password) };
      const match = previous.find((item) => item.id === employee.id) || previous.find((item) =>
        String(item.email || "").trim().toLowerCase() === String(employee.email || "").trim().toLowerCase()
      );
      return match?.password ? { ...employee, password: hashPassword(match.password) } : employee;
    }) : payload.employees,
    clients: Array.isArray(payload?.clients) ? payload.clients.map((client) => {
      if (String(client.loginPassword || "").trim()) return { ...client, loginPassword: hashPassword(client.loginPassword) };
      const match = previousClients.find((item) => item.id === client.id) || previousClients.find((item) =>
        String(item.loginEmail || "").trim().toLowerCase() === String(client.loginEmail || "").trim().toLowerCase()
      );
      return match?.loginPassword ? { ...client, loginPassword: hashPassword(match.loginPassword) } : client;
    }) : payload.clients,
  };
}

const protectedCollections = [
  "clients",
  "employees",
  "employeeWorkLogs",
  "employeeAbsences",
  "employeeActivities",
];

function unsafeCollectionShrink(payload, current, declaredDeletions = {}) {
  for (const key of protectedCollections) {
    const previous = Array.isArray(current?.[key]) ? current[key] : [];
    const next = Array.isArray(payload?.[key]) ? payload[key] : [];
    const nextIds = new Set(next.map((item) => item.id));
    const declaredIds = new Set(Array.isArray(declaredDeletions?.[key]) ? declaredDeletions[key] : []);
    const undeclared = previous.filter((item) => item.id && !nextIds.has(item.id) && !declaredIds.has(item.id));
    if (undeclared.length) return { key, previous: previous.length, next: next.length, undeclaredCount: undeclared.length };
    if (previous.length < 10) continue;
    const allowedDrop = Math.max(1, Math.floor(previous.length * 0.05));
    if (next.length < previous.length - allowedDrop) {
      return { key, previous: previous.length, next: next.length, allowedDrop };
    }
  }
  return null;
}

async function syncEmployeeAuth(config, employees = []) {
  const rows = employees
    .filter((employee) => employee?.id && String(employee.email || "").trim())
    .map((employee) => ({
      id: employee.id,
      email: String(employee.email).trim().toLowerCase(),
      password: String(employee.password || ""),
      employee_data: employee,
      updated_at: new Date().toISOString(),
    }));
  if (!rows.length) return;
  const response = await dbFetch(`${config.url}/rest/v1/${employeeAuthTable}?on_conflict=id`, {
    method: "POST",
    headers: {
      ...supabaseHeaders(config.key),
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(rows),
  });
  if (!response.ok) throw new Error(`Sinhronizacija prijava nije uspela (${response.status}).`);
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,PUT,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");

  if (req.method === "OPTIONS") return json(res, 200, { ok: true });

  const config = supabaseConfig();
  if (!config.configured) {
    return json(res, req.method === "GET" ? 200 : 503, {
      configured: false,
      error: "Supabase nije povezan. Dodaj SUPABASE_URL i SUPABASE_SERVICE_ROLE_KEY u Vercel.",
      payload: null,
    });
  }

  try {
    const token = String(req.headers?.authorization || "").replace(/^Bearer\s+/i, "");
    const session = verifyAccessToken(token, config.key);
    if (!session) return json(res, 401, { configured: true, error: "Prijava je obavezna.", payload: null });
    if (req.method === "GET") {
      const compact = req.query?.compact === "1";
      const row = await readSessionState(config, session, compact);
      const access = accessSession(req, row.payload, config.key);
      if (!access) return json(res, 401, { configured: true, error: "Prijava je obavezna.", payload: null });
      row.payload = refreshWorkSummaries(row.payload);
      const visiblePayload = access.role === "full-admin" ? hidePasswords(row.payload || null)
        : access.role === "operational-admin" ? hideOperationalFinancials(row.payload)
          : access.role === "employee" ? hideEmployeeState(row.payload, access.employee)
            : hideClientState(row.payload, access.client);
      return json(res, 200, {
        configured: true,
        empty: !row.payload,
        payload: compact ? compactContracts(visiblePayload) : visiblePayload,
        updatedAt: row.updatedAt || "",
        accessRole: access.role,
      });
    }

    if (req.method === "PUT" || req.method === "POST") {
      const body = await readBody(req);
      const meetingAction = body.action === "save-one-on-one";
      let payload = body.payload;
      if (!meetingAction && !Object.prototype.hasOwnProperty.call(body, "patch") && (!payload || typeof payload !== "object" || Array.isArray(payload))) {
        return json(res, 400, { configured: true, error: "Nedostaje payload objekat." });
      }
      const current = await readStoredState(config);
      const access = accessSession(req, current.payload, config.key);
      if (!access) return json(res, 401, { configured: true, error: "Prijava je obavezna." });
      let meeting;
      if (meetingAction) {
        const result = getLeaderMeeting(current.payload, access.employee, body.meeting);
        if (result.error) return json(res, result.status, { ok: false, error: result.error });
        if (result.existing) return json(res, 200, { ok: true, meeting: result.existing });
        meeting = result.meeting;
        payload = { ...current.payload, employeeOneOnOnes: [...(current.payload.employeeOneOnOnes || []), meeting] };
      }
      const baseUpdatedAt = String(body.baseUpdatedAt || "");
      if (!meetingAction && current.updatedAt && baseUpdatedAt !== current.updatedAt) {
        return json(res, 409, {
          configured: true,
          conflict: true,
          error: "Podaci su u međuvremenu promenjeni. Učitana je najnovija verzija; ponovi izmenu.",
          updatedAt: current.updatedAt,
        });
      }
      if (!meetingAction && Object.prototype.hasOwnProperty.call(body, "patch")) {
        const visible = access.role === "full-admin" ? hidePasswords(current.payload)
          : access.role === "operational-admin" ? hideOperationalFinancials(current.payload)
            : access.role === "employee" ? hideEmployeeState(current.payload, access.employee)
              : hideClientState(current.payload, access.client);
        try { payload = require("../lib/state-patch.js").apply(visible, body.patch); }
        catch { return json(res, 400, { configured: true, error: "Neispravna izmena podataka." }); }
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) return json(res, 400, { configured: true, error: "Neispravno stanje nakon izmene." });
      }
      if (!meetingAction && ["full-admin", "operational-admin"].includes(access.role)) {
        const adjustments = (payload.employeeHourAdjustments || current.payload.employeeHourAdjustments || []).filter(item => !require("../comp-time.js").isAutomatic(item));
        if (Array.isArray(adjustments) && new Set(adjustments.map((item) => item.id)).size !== adjustments.length) return json(res, 400, { configured: true, error: "Duplirana korekcija salda." });
        if (!Array.isArray(adjustments) || adjustments.some((item) => !item.id || !current.payload.employees.some((employee) => employee.id === item.employeeId) || !Number.isInteger(Number(item.minutes)) || Number(item.minutes) < 1 || Number(item.minutes) > 10000 || !/^\d{4}-\d{2}-\d{2}$/.test(String(item.date || "")) || !Number.isFinite(Date.parse(item.date + "T12:00:00Z")) || new Date(item.date + "T12:00:00Z").toISOString().slice(0, 10) !== item.date || !String(item.reason || "").trim())) {
          return json(res, 400, { configured: true, error: "Neispravna korekcija salda." });
        }
        const previous = new Map((current.payload.employeeHourAdjustments || []).filter(item => !require("../comp-time.js").isAutomatic(item)).map((item) => [item.id, item]));
        const desired = new Map(adjustments.map((item) => [item.id, item]));
        payload.employeeHourAdjustments = adjustments.map((item) => previous.get(item.id) || { ...item, minutes: Number(item.minutes), actorId: access.employee.id, createdAt: new Date().toISOString() });
        payload.hourAdjustmentAudit = [...(current.payload.hourAdjustmentAudit || []),
          ...adjustments.filter((item) => !previous.has(item.id)).map((item) => ({ ...item, action: "deduct", actorId: access.employee.id, recordedAt: new Date().toISOString() })),
          ...[...previous.values()].filter((item) => !desired.has(item.id)).map((item) => ({ ...item, action: "void", actorId: access.employee.id, recordedAt: new Date().toISOString() }))];
      }
      if (!meetingAction && access.role === "employee") {
        const existing = new Map((current.payload.employeeAbsences || []).map((item) => [item.id, item]));
        const desired = payload.employeeAbsences || current.payload.employeeAbsences || [];
        const protectedChange = desired.some((item) => item.employeeId === access.employee.id && (existing.has(item.id)
          ? JSON.stringify(item) !== JSON.stringify(existing.get(item.id)) && existing.get(item.id).status === "Odobreno"
            || item.status !== existing.get(item.id).status
          : !["Zatraženo", "Na čekanju", "Na cekanju", "Pending"].includes(item.status)));
        const removedApproved = [...existing.values()].some((item) => item.employeeId === access.employee.id && item.status === "Odobreno" && !desired.some((next) => next.id === item.id));
        if (protectedChange || removedApproved) return json(res, 403, { configured: true, error: "Odobrenje odsustva može da menja samo administrator." });
      }
      if (!meetingAction && access.role === "operational-admin") payload = mergeOperationalPayload(payload, current.payload, access.employee);
      if (!meetingAction && access.role === "employee") payload = mergeEmployeePayload(payload, current.payload, access.employee);
      if (!meetingAction && access.role === "client") payload = mergeClientPayload(payload, current.payload, access.client);
      if (!meetingAction && access.role === "full-admin") {
        if (!Object.hasOwn(payload, "companyCostsByMonth") && current.payload.companyCostsByMonth) payload.companyCostsByMonth = current.payload.companyCostsByMonth;
        if (!require("../company-overhead.js").validate(payload.companyCostsByMonth)) return json(res, 400, { configured: true, error: "Neispravni mesečni troškovi ili fond sati." });
      }
      if (!meetingAction && ["full-admin", "operational-admin"].includes(access.role)) {
        try { const synced = require("../lib/comp-time.js").sync(current.payload, payload, access.employee); payload = synced === payload ? payload : refreshWorkSummaries(synced); }
        catch (error) { return json(res, 400, { configured: true, error: error.message }); }
      }
      // Finance-only parties are managed by their owner-only invoice endpoint.
      if (current.payload.billingOneOffClients) payload.billingOneOffClients = current.payload.billingOneOffClients;
      else delete payload.billingOneOffClients;
      const unsafeShrink = unsafeCollectionShrink(payload, current.payload, body.deletedIds);
      if (unsafeShrink) {
        return json(res, 409, {
          configured: true,
          conflict: true,
          unsafeShrink: true,
          error: `Zaustavljen je neuobičajen gubitak podataka u ${unsafeShrink.key} (${unsafeShrink.previous} → ${unsafeShrink.next}). Osveži stranicu i pokušaj ponovo.`,
          updatedAt: current.updatedAt,
        });
      }
      const metadataLoss = require("../lib/work-log-integrity.js").metadataLoss(current.payload, payload);
      if (metadataLoss.length) {
        console.warn("work-log-metadata-loss-blocked", JSON.stringify({ actorId: access.employee?.id, role: access.role, count: metadataLoss.length }));
        return json(res, 409, {
          configured: true, conflict: true, unsafeWorkLogMetadata: true,
          error: "Čuvanje je zaustavljeno jer bi obrisalo aktivnost ili klijenta postojećeg radnog unosa. Osveži stranicu i ponovi izmenu.",
          affectedCount: new Set(metadataLoss.map(item => item.id)).size,
          updatedAt: current.updatedAt,
        });
      }
      const missingAssociations = require("../lib/work-log-integrity.js").missingWorkLogAssociations(current.payload, payload);
      if (missingAssociations.length) {
        return json(res, 400, {
          configured: true, missingWorkLogAssociations: true,
          error: missingAssociations.some(item => item.field === "note") ? "Za Druge aktivnosti obavezno ukratko opiši šta si radio/la." : "Za svaki novi radni unos izaberi ponuđenu aktivnost i klijenta. Za rad za firmu izaberi Marketizo Digital. Pauza i aktivnosti iz kategorije Interno ne zahtevaju klijenta.",
          affectedCount: new Set(missingAssociations.map(item => item.id)).size,
        });
      }
      await preserveDailyPrewriteBackup(config, current);
      payload = preserveCredentials(payload, current.payload);
      if (Array.isArray(payload.clients)) payload.clients = payload.clients.map((client) => {
        const copy = { ...client };
        const stored = current.payload.clients?.find(item => item.id === client.id);
        if (!Object.prototype.hasOwnProperty.call(stored || {}, "contractFileAvailable")) delete copy.contractFileAvailable;
        return copy;
      });
      const updatedAt = new Date().toISOString();
      const writeUrl = current.updatedAt
        ? `${config.url}/rest/v1/${tableName}?id=eq.${encodeURIComponent(rowId)}&updated_at=eq.${encodeURIComponent(current.updatedAt)}&select=updated_at`
        : `${config.url}/rest/v1/${tableName}?select=updated_at`;
      const response = await dbFetch(writeUrl, {
        method: current.updatedAt ? "PATCH" : "POST",
        headers: {
          ...supabaseHeaders(config.key),
          Prefer: "return=representation",
          "X-Marketizo-Actor-Id": access.employee?.id || access.client?.id || "",
          "X-Marketizo-Write-Source": "state-api",
        },
        body: JSON.stringify({
          id: rowId,
          payload,
          updated_at: updatedAt,
        }),
      });
      if (!response.ok) {
        return json(res, response.status, {
          configured: true,
          error: await response.text(),
        });
      }
      const writtenRows = await response.json();
      if (!Array.isArray(writtenRows) || writtenRows.length !== 1) {
        const latest = await readStoredState(config);
        return json(res, 409, { configured: true, conflict: true,
          error: "Podaci su u međuvremenu promenjeni. Ponovi izmenu.",
          updatedAt: latest.updatedAt });
      }
      // Login remains fast after an employee/email/password change. The main
      // state write is already committed, so a temporary auth-sync issue must
      // not roll it back or make the user repeat the business-data save.
      // Employee authentication is synchronized by the database trigger in this transaction.
      if (meetingAction) return json(res, 200, { ok: true, meeting });
      const canonical = access.role === "full-admin" ? hidePasswords(payload) : access.role === "operational-admin" ? hideOperationalFinancials(payload) : access.role === "employee" ? hideEmployeeState(payload, access.employee) : hideClientState(payload, access.client);
      return json(res, 200, { configured: true, ok: true, updatedAt, payload: body.compact === true ? compactContracts(canonical) : canonical });
    }

    return json(res, 405, { configured: true, error: "Metod nije podržan." });
  } catch (error) {
    return json(res, 500, {
      configured: true,
      error: error?.message || "Greška online baze.",
    });
  }
};


module.exports.helpers = { refreshWorkSummaries, accessSession, verifyAccessToken, readStoredState, supabaseConfig, supabaseHeaders, preserveDailyPrewriteBackup };

const originalHandler = module.exports;
module.exports = Object.assign((req, res) => require("../lib/database-request.js").withRequestBudget(() => originalHandler(req, res)), originalHandler);
