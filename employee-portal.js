function portalWorkClientLabel(log) {
  return (state.clients || []).find(client => client.id === log.clientId)?.clickupName || log.clientName || "Bez klijenta";
}
// Keep persisted category identifiers stable for historical logs and older tabs.
function workActivityCategoryLabel(category) {
  const value = String(category || "Ostalo");
  return ["ostalo", "druge aktivnosti"].includes(value.trim().toLowerCase()) ? "Druge aktivnosti" : value;
}

const PENDING_WORK_LOGS_KEY = "marketizoPendingEmployeeWorkLogsV1";
const defaultEmployees = [
  {
    id: "emp-miljan",
    name: "Miljan Marinjes",
    email: "miljan@marketizo.local",
    position: "Founder / Strategija",
    startDate: "2023-07-01",
    salary: 0,
    weeklyHours: 38.5,
    vacationDays: 25,
    giftDays: 1,
    isLeader: true,
    leaderId: "",
    status: "Aktivan",
  },
  {
    id: "emp-ivana",
    name: "Ivana Marinjes",
    email: "ivana@marketizo.local",
    position: "Co-founder / Operativa",
    startDate: "2023-07-01",
    salary: 0,
    weeklyHours: 38.5,
    vacationDays: 25,
    giftDays: 1,
    isLeader: true,
    leaderId: "",
    status: "Aktivan",
  },
];

const currency = new Intl.NumberFormat("de-AT", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

let state = loadState();
let activeEmployee = null;
let portalMonth = currentMonthKey();
let deferredInstallPrompt = null;
let onlineHydrationPromise = null;
let employeeAuthRevision = 0;
let weeklyAcknowledgementInFlight = false;
let reportRefreshInFlight = false;
let reportInboxRevision = 0;
const employeeSessionKey = "marketizoEmployeeSession";
const employeeSessionDuration = 24 * 60 * 60 * 1000;

function createId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `fallback-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function cloneState(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

const weeklyQuestions = [
  "Koji ti je omiljeni klijent ove nedelje i zašto?",
  "Koji ti je najneomiljeniji klijent i zašto?",
  "Šta te je kočilo ove nedelje?",
  "Šta ti je išlo baš dobro, a da si to osvestio/la?",
  "Kako ti mogu pomoći da iduća nedelja bude još bolja?",
];

function localDateKey(date) {
  const value = new Date(date);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function currentWeeklyWindow(date = new Date()) {
  const value = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const mondayOffset = (value.getDay() + 6) % 7;
  const monday = new Date(value);
  monday.setDate(value.getDate() - mondayOffset);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  return { weekKey: localDateKey(monday), dueDate: localDateKey(friday), fridayDate: localDateKey(friday) };
}

function showCachedEmployeeSession(session) {
  if (!session?.token) return false;
  activeEmployee = (state.employees || []).find(
    (employee) => employee.id === session.employeeId || String(employee.email || "").toLowerCase() === session.email
  );
  if (!activeEmployee) return false;
  document.getElementById("employeeLoginScreen").hidden = true;
  document.getElementById("employeeApp").hidden = false;
  renderEmployeePortal();
  return true;
}

function getEmployeeSession() {
  try {
    const session = JSON.parse(localStorage.getItem(employeeSessionKey) || "null");
    if (!session || Number(session.expiresAt || 0) < Date.now()) {
      localStorage.removeItem(employeeSessionKey);
      return null;
    }
    return session;
  } catch {
    try { localStorage.removeItem(employeeSessionKey); } catch {}
    return null;
  }
}

function employeeAuthIsCurrent(revision, token) {
  return revision === employeeAuthRevision &&
    (token === undefined || getEmployeeSession()?.token === token);
}

function setEmployeeSession(employee, token, expiresAt) {
  try {
    localStorage.setItem(
      employeeSessionKey,
      JSON.stringify({
        employeeId: employee.id,
        email: String(employee.email || "").toLowerCase(),
        token,
        expiresAt: Number(expiresAt || (Date.now() + employeeSessionDuration)),
      })
    );
    return true;
  } catch {
    return false;
  }
}

function employeeApiHeaders() {
  return { "Content-Type": "application/json", Authorization: `Bearer ${getEmployeeSession()?.token || ""}` };
}

function syncOperationalAdminAccess() {
  const employeeSession = getEmployeeSession();
  const enabled = activeEmployee?.isOperationalAdmin === true && Boolean(employeeSession?.token);
  document.querySelectorAll("[data-operational-admin-nav]").forEach((item) => {
    item.hidden = !enabled;
  });

  try {
    const existingAdminSession = JSON.parse(localStorage.getItem("marketizoAdminSession") || "null");
    if (enabled && existingAdminSession?.role !== "full-admin") {
      localStorage.setItem("marketizoAdminSession", JSON.stringify({
        email: String(activeEmployee.email || employeeSession.email || "").toLowerCase(),
        name: activeEmployee.name || "Operativni administrator",
        role: "operational-admin",
        employeeId: activeEmployee.id,
        token: employeeSession.token,
        expiresAt: Number(employeeSession.expiresAt || 0),
      }));
    } else if (!enabled && existingAdminSession?.role === "operational-admin" && existingAdminSession.employeeId === activeEmployee?.id) {
      localStorage.removeItem("marketizoAdminSession");
    }
  } catch {
    localStorage.removeItem("marketizoAdminSession");
  }
}

async function fetchEmployeeAuth(payload, timeoutMs = 12000) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch("/api/employee-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timeout);
  }
}

async function restoreEmployeeSession() {
  const revision = employeeAuthRevision;
  const session = getEmployeeSession();
  if (!session?.token) return false;
  const validate = () => fetchEmployeeAuth({ action: "validate", token: session.token }).catch(() => null);
  let response = await validate();
  if (!employeeAuthIsCurrent(revision, session.token)) return false;
  if (!response || response.status >= 500) {
    await new Promise((resolve) => window.setTimeout(resolve, 1200));
    if (!employeeAuthIsCurrent(revision, session.token)) return false;
    response = await validate();
  }
  if (!employeeAuthIsCurrent(revision, session.token)) return false;
  if (!response || !response.ok) {
    if (response?.status === 401) {
      try { localStorage.removeItem(employeeSessionKey); } catch {}
    }
    return false;
  }
  const verified = await response.json();
  if (!employeeAuthIsCurrent(revision, session.token)) return false;
  if (!verified.ok || !verified.employee?.id || verified.employee.id !== session.employeeId) return false;
  // The authentication response is authoritative even while the optional
  // employee cache/full state is still loading or unavailable.
  activeEmployee = (state.employees || []).find(
    (employee) => employee.id === verified.employee.id
  ) || { ...verified.employee, status: "Aktivan" };
  document.getElementById("employeeLoginScreen").hidden = true;
  document.getElementById("employeeApp").hidden = false;
  renderEmployeePortal();
  setupDailyMinuteProgress();
  setupPauseActivityEntry();
  return true;
}

function loadState(sourceData = null) {
  let data = {};
  try {
    const saved = sourceData ? "" : localStorage.getItem((window.MarketizoRemote?.storageKey?.() || "marketizoEmployeeData"));
    data = sourceData ? JSON.parse(JSON.stringify(sourceData)) : saved ? JSON.parse(saved) : {};
  } catch {
    data = {};
  }
  data.employees = (data.employees || []).map((employee) => ({
    id: employee.id || createId(),
    name: "",
    email: "",
    password: "",
    position: "",
    startDate: "",
    salary: 0,
    weeklyHours: 38.5,
    openingHourBalance: 0,
    openingBalanceMonth: "",
    vacationDays: 25,
    openingVacationUsed: 0,
    giftDays: 1,
    isLeader: false,
    leaderId: "",
    status: "Aktivan",
    ...employee,
    weeklyHours: parseNumber(employee.weeklyHours ?? 38.5, 38.5),
    openingHourBalance: parseNumber(employee.openingHourBalance || 0, 0),
    openingBalanceMonth: employee.openingBalanceMonth || shiftMonth(currentMonthKey(), -1),
    vacationDays: parseNumber(employee.vacationDays ?? 25, 25),
    openingVacationUsed: parseNumber(employee.openingVacationUsed || 0, 0),
    giftDays: parseNumber(employee.giftDays ?? 1, 1),
    status: ["Aktivan", "Pauza", "Neaktivan"].includes(employee.status) ? employee.status : "Aktivan",
  }));
  data.employeeAbsences = data.employeeAbsences || [];
  // Remote refreshes must retain entries still waiting for server confirmation.
  data.employeeWorkLogs = data.employeeWorkLogs || [];
  const knownWorkLogIds = new Set(data.employeeWorkLogs.map((log) => log.id));
  const visibleEmployeeIds = new Set(data.employees.map(employee => employee.id));
  readPendingWorkLogs().filter(({ workLog }) => visibleEmployeeIds.has(workLog.employeeId)).forEach(({ workLog }) => {
    if (!knownWorkLogIds.has(workLog.id)) {
      data.employeeWorkLogs.unshift(workLog);
      knownWorkLogIds.add(workLog.id);
    }
  });
  data.employeeWorkLogs = data.employeeWorkLogs.map((log) => ({
    ...(log.production ? { production: log.production } : {}),
    id: log.id || createId(),
    employeeId: log.employeeId || "",
    date: log.date || currentDateKey(),
    hours: Number(log.hours || 0),
    minutes: window.MarketizoCosts.minutes(log),
    activityId: log.activityId || "",
    activityName: log.activityName || log.note || "Rad",
    activityCategory: log.activityCategory || "Ostalo",
    clientId: log.clientId || "",
    clientName: log.clientName || "",
    type: log.type || "Rad",
    note: log.note || "",
    positive: log.positive || "",
    negative: log.negative || "",
    locked: log.locked !== false,
    submittedAt: log.submittedAt || new Date().toISOString(),
  }));
  data.employeeActivities = (data.employeeActivities || []).map((activity) => ({
    id: activity.id || createId(),
    name: activity.name || "Aktivnost",
    category: activity.category || "Ostalo",
    active: activity.active !== false,
  }));
  data.employeeHourAdjustments = (data.employeeHourAdjustments || []).map((adjustment) => ({
    ...adjustment,
    id: adjustment.id || createId(),
    employeeId: adjustment.employeeId || "",
    date: adjustment.date || currentDateKey(),
    minutes: Math.max(1, Math.round(Number(adjustment.minutes || 0))),
    reason: adjustment.reason || "Korekcija salda",
    createdAt: adjustment.createdAt || new Date().toISOString(),
  }));
  if (!data.employeeActivities.some((activity) => String(activity.name || "").toLowerCase() === "pauza")) {
    data.employeeActivities.push({ id: "activity-pause", name: "Pauza", category: "Interno", active: true });
  }
  data.employeeDocuments = (data.employeeDocuments || []).map((documentItem) => ({
    id: documentItem.id || createId(),
    employeeId: documentItem.employeeId || "",
    month: documentItem.month || currentMonthKey(),
    type: documentItem.type || "Faktura",
    fileName: documentItem.fileName || "",
    fileData: documentItem.fileData || "",
    note: documentItem.note || "",
    uploadedBy: documentItem.uploadedBy || "Zaposleni",
    uploadedAt: documentItem.uploadedAt || new Date().toISOString(),
  }));
  data.employeeLateRecords = (data.employeeLateRecords || []).map((record) => ({
    id: record.id || createId(),
    employeeId: record.employeeId || "",
    date: record.date || currentDateKey(),
    minutes: Number(record.minutes || 0),
    penaltyMinutes: Math.max(15, Number(record.penaltyMinutes || record.minutes || 0)),
    reason: record.reason || "",
    acknowledgedAt: record.acknowledgedAt || "",
    createdAt: record.createdAt || new Date().toISOString(),
  }));
  data.employeeGoals = data.employeeGoals || [];
  data.employeeRatings = data.employeeRatings || [];
  data.employeeRecognitions = data.employeeRecognitions || [];
  data.employeeOneOnOnes = data.employeeOneOnOnes || [];
  data.employeeReports = data.employeeReports || [];
  data.companyPlans = data.companyPlans || [];
  data.notifications = (data.notifications || []).map((notification) => ({
    ...notification,
    hiddenUntil: notification.hiddenUntil || "",
  }));
  window.MarketizoRemote?.cache?.(data);
  return data;
}

function saveState(options = {}) {
  window.MarketizoRemote?.cache?.(state);
  if (options.remote === false) return Promise.resolve({ ok: true, localOnly: true });
  if (!window.MarketizoRemote?.save) {
    return Promise.resolve({ ok: false, error: "Online baza nije dostupna. Pokušaj ponovo." });
  }
  return window.MarketizoRemote.save(state);
}

window.addEventListener("marketizo-state-conflict", (event) => {
  if (event.detail?.payload) {
    const activeId = activeEmployee?.id;
    state = loadState(event.detail.payload);
    activeEmployee = (state.employees || []).find((employee) => employee.id === activeId) || activeEmployee;
    if (activeEmployee) renderEmployeePortal();
  }
  showToast("Podaci su osveženi", event.detail?.message || "Učitani su noviji podaci. Ponovi poslednju izmenu.", "warn");
});

function parseNumber(value, fallback = 0) {
  const normalized = String(value ?? "").replace(",", ".");
  const number = Number(normalized);
  return Number.isFinite(number) ? number : fallback;
}

function escapePortalText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function oneOnOneContent(note) {
  const blocks = String(note || "").split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  return `<div class="one-on-one-answers">${blocks.map((block) => {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    const question = lines[0] || "Beleška";
    const answer = lines.slice(1).join("\n") || "Bez upisanog odgovora.";
    return `<div class="one-on-one-answer"><strong>${escapePortalText(question)}</strong><p>${escapePortalText(answer).replace(/\n/g, "<br />")}</p></div>`;
  }).join("")}</div>`;
}

function normalizedActivitySearch(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("sr");
}

function renderPortalActivityOptions() {
  const activityInput = document.getElementById("portalActivitySearch");
  const activityIdInput = document.getElementById("portalActivityId");
  const activityOptions = document.getElementById("portalActivityOptions");
  if (!activityInput || !activityIdInput || !activityOptions) return;
  const selectedActivity = (state.employeeActivities || []).find((activity) => activity.id === activityIdInput.value);
  const query = normalizedActivitySearch(selectedActivity && activityInput.value === selectedActivity.name ? "" : activityInput.value);
  const activeActivities = (state.employeeActivities || []).filter((activity) => activity.active !== false);
  const activities = query
    ? activeActivities.filter((activity) => normalizedActivitySearch(`${activity.name} ${workActivityCategoryLabel(activity.category)}`).includes(query))
    : activeActivities;
  const groups = activities.reduce((result, activity) => {
    (result[workActivityCategoryLabel(activity.category)] ||= []).push(activity);
    return result;
  }, {});
  activityOptions.innerHTML = activities.length
    ? Object.entries(groups).map(([category, items]) => `<span class="activity-option-group">${escapePortalText(category)}</span>${items.map((activity) => `<button type="button" class="activity-option" role="option" data-activity-id="${escapePortalText(activity.id)}">${escapePortalText(activity.name)}</button>`).join("")}`).join("")
    : `<span class="activity-option-empty">${activeActivities.length ? "Nema rezultata za ovu pretragu" : "Admin još nije dodao aktivnosti"}</span>`;
}

function setPortalActivityOptionsOpen(open) {
  const input = document.getElementById("portalActivitySearch");
  const options = document.getElementById("portalActivityOptions");
  if (!input || !options) return;
  options.hidden = !open;
  input.setAttribute("aria-expanded", String(open));
}

function formatHours(value) {
  const number = Math.round(parseNumber(value) * 100) / 100;
  return Number.isInteger(number) ? String(number) : String(number).replace(".", ",");
}

function formatNumber(value) {
  return formatHours(value);
}

function showToast(title, message = "", type = "ok") {
  const stack = document.getElementById("employeeToastStack");
  if (!stack) return;
  const signature = `${title}|${message}`;
  if ([...stack.children].some((item) => item.dataset.signature === signature)) return;
  while (stack.children.length >= 3) stack.firstElementChild?.remove();
  const toast = document.createElement("div");
  const className = type === "danger" ? "danger" : type === "warn" ? "warn" : "ok";
  toast.className = `toast-message ${className}`;
  toast.dataset.signature = signature;
  toast.innerHTML = `<strong>${escapePortalText(title)}</strong>${message ? `<span>${escapePortalText(message)}</span>` : ""}`;
  stack.appendChild(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

let pendingWorkLogSyncRunning = false;

function readPendingWorkLogs() {
  try {
    const items = JSON.parse(localStorage.getItem(PENDING_WORK_LOGS_KEY) || "[]");
    return Array.isArray(items) ? items.filter((item) => item?.workLog?.id) : [];
  } catch (_) {
    return [];
  }
}

function writePendingWorkLogs(items) {
  try {
    localStorage.setItem(PENDING_WORK_LOGS_KEY, JSON.stringify(items));
    return true;
  } catch (_) {
    return false;
  }
}

function queuePendingWorkLog(workLog, recipientId) {
  const items = readPendingWorkLogs().filter((item) => item.workLog.id !== workLog.id);
  items.push({ workLog, recipientId, queuedAt: new Date().toISOString() });
  if (!writePendingWorkLogs(items)) throw new Error("Uređaj nije dozvolio sigurno lokalno čuvanje. Ne zatvaraj formu i pokušaj ponovo.");
}

function removePendingWorkLog(workLogId) {
  writePendingWorkLogs(readPendingWorkLogs().filter((item) => item.workLog.id !== workLogId));
}

async function postEmployeeWorkLog(workLog, recipientId) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("/api/employee-activity", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${getEmployeeSession()?.token || ""}` },
      body: JSON.stringify({ workLog, recipientId, updateReport: false }),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    return {
      ok: response.ok && data.ok,
      retryable: response.status === 401 || response.status === 403 || response.status === 409 || response.status === 429 || response.status >= 500,
      authRequired: response.status === 401 || response.status === 403,
      error: data.error || "",
    };
  } catch (error) {
    return { ok: false, retryable: true, error: error?.message || "Online čuvanje nije uspelo." };
  } finally {
    window.clearTimeout(timeout);
  }
}

async function syncPendingWorkLogs({ notify = false } = {}) {
  if (pendingWorkLogSyncRunning || !activeEmployee || !navigator.onLine) return;
  pendingWorkLogSyncRunning = true;
  let synced = 0;
  try {
    const employeeItems = readPendingWorkLogs().filter((item) => item.workLog.employeeId === activeEmployee.id);
    for (const item of employeeItems) {
      const result = await postEmployeeWorkLog(item.workLog, item.recipientId);
      if (!result.ok) {
        // Only a successful server acknowledgement can remove a local entry.
        // A validation failure remains available for correction and recovery.
        if (notify) showToast(result.authRequired ? "Prijava je potrebna" : "Unos još nije poslat",
          result.error || "Unos ostaje sačuvan na ovom uređaju. Pokušaj ponovo.", "warn");
        if (result.authRequired || result.retryable) break;
        continue;
      }
      removePendingWorkLog(item.workLog.id);
      if (!(state.employeeWorkLogs || []).some((log) => log.id === item.workLog.id)) {
        state.employeeWorkLogs ||= [];
        state.employeeWorkLogs.unshift(item.workLog);
      }
      synced += 1;
    }
    if (synced) {
      saveState({ remote: false });
      renderEmployeePortal();
      if (notify) showToast("Uspešno sačuvano", `${synced} sačuvan${synced === 1 ? " unos" : "a unosa"} je potvrđeno u bazi.`, "ok");
    }
  } finally {
    pendingWorkLogSyncRunning = false;
  }
}

window.addEventListener("online", () => syncPendingWorkLogs({ notify: true }));
window.setInterval(() => syncPendingWorkLogs({ notify: true }), 30000);

function setupPasswordToggles() {
  document.querySelectorAll("[data-toggle-password]").forEach((button) => {
    if (button.dataset.ready === "true") return;
    button.dataset.ready = "true";
    button.addEventListener("click", () => {
      const field = button.closest(".password-field");
      const input = field?.querySelector("input");
      if (!input) return;
      const visible = input.type === "text";
      input.type = visible ? "password" : "text";
      button.textContent = visible ? "Prikaži" : "Sakrij";
      button.setAttribute("aria-label", visible ? "Prikaži lozinku" : "Sakrij lozinku");
    });
  });
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function currentDateKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

function currentMonthKey() {
  return currentDateKey().slice(0, 7);
}

function parseDate(value) {
  return new Date(`${value}T00:00:00`);
}

function addDays(value, days) {
  const date = typeof value === "string" ? parseDate(value) : new Date(value);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

function monthLabel(monthKey) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("sr-Latn-RS", { month: "long", year: "numeric" });
}

function formatDate(value) {
  if (!value) return "nije unet";
  return parseDate(value).toLocaleDateString("sr-Latn-RS", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatDateTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("sr-Latn-RS", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function monthDayKeys(monthKey) {
  const [year, month] = monthKey.split("-").map(Number);
  const days = new Date(year, month, 0).getDate();
  return Array.from({ length: days }, (_, index) => `${monthKey}-${String(index + 1).padStart(2, "0")}`);
}

function dateRangeKeys(startDate, endDate) {
  if (!startDate || !endDate) return [];
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (start > end) return [];
  const days = [];
  for (let current = start; current <= end; current.setDate(current.getDate() + 1)) {
    days.push(dateKey(current));
  }
  return days;
}

function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return dateKey(new Date(year, month - 1, day));
}

function austrianHolidayMap(year) {
  const easter = easterSunday(year);
  return {
    [`${year}-01-01`]: "Neujahr",
    [`${year}-01-06`]: "Heilige Drei Könige",
    [addDays(easter, 1)]: "Ostermontag",
    [`${year}-05-01`]: "Staatsfeiertag",
    [addDays(easter, 39)]: "Christi Himmelfahrt",
    [addDays(easter, 50)]: "Pfingstmontag",
    [addDays(easter, 60)]: "Fronleichnam",
    [`${year}-08-15`]: "Mariä Himmelfahrt",
    [`${year}-10-26`]: "Nationalfeiertag",
    [`${year}-11-01`]: "Allerheiligen",
    [`${year}-12-08`]: "Mariä Empfängnis",
    [`${year}-12-25`]: "Weihnachten",
    [`${year}-12-26`]: "Stephanstag",
  };
}

function publicHolidayName(value) {
  const year = Number(value.slice(0, 4));
  return austrianHolidayMap(year)[value] || "";
}

function companySpecialDayName(value) {
  if (value.endsWith("-12-24")) return "24.12. poseban radni dan";
  if (value.endsWith("-12-31")) return "31.12. poseban radni dan";
  return "";
}

function isWeekend(value) {
  const day = parseDate(value).getDay();
  return day === 0 || day === 6;
}

function isAustrianWorkingDay(value) {
  return !isWeekend(value) && !publicHolidayName(value);
}

function workdayKeysBetween(startDate, endDate) {
  return dateRangeKeys(startDate, endDate).filter(isAustrianWorkingDay);
}

function workdaysInMonth(monthKey) {
  return monthDayKeys(monthKey).filter(isAustrianWorkingDay);
}

function employeeAbsences(type = "") {
  return (state.employeeAbsences || []).filter((absence) => absence.employeeId === activeEmployee.id && (!type || absence.type === type));
}

function employeeWorkLogs(monthKey = portalMonth) {
  return (state.employeeWorkLogs || []).filter((log) => log.employeeId === activeEmployee.id && String(log.date || "").startsWith(monthKey));
}

function employeeGoals() {
  return (state.employeeGoals || []).filter((goal) => goal.employeeId === activeEmployee.id);
}

function employeeOneOnOnes() {
  return (state.employeeOneOnOnes || []).filter((note) => note.employeeId === activeEmployee.id && note.visibleToEmployee !== false);
}

function employeeLateRecords(monthKey = portalMonth) {
  return (state.employeeLateRecords || []).filter((record) => record.employeeId === activeEmployee.id && String(record.date || "").startsWith(monthKey));
}

function employeeNotifications() {
  return (state.notifications || []).filter((notification) => notification.scope === "employee" && notification.targetId === activeEmployee.id && !isNotificationHidden(notification)).slice(0, 8);
}

function hiddenEmployeeNotifications() {
  return (state.notifications || []).filter((notification) => notification.scope === "employee" && notification.targetId === activeEmployee.id && isNotificationHidden(notification)).slice(0, 6);
}

function isNotificationHidden(notification) {
  return notification.hiddenUntil && new Date(notification.hiddenUntil).getTime() > Date.now();
}

let employeePreferenceSaveInFlight = false;
async function confirmEmployeeFieldChange(record, key, value) {
  if (employeePreferenceSaveInFlight) return false;
  employeePreferenceSaveInFlight = true;
  const previous = record[key];
  record[key] = value;
  try {
    let result;
    try { result = await saveState(); }
    catch (error) { result = { ok: false, error: error?.message }; }
    if (!result?.ok) {
      record[key] = previous;
      saveState({ remote: false });
      renderEmployeePortal();
      showToast("Nije potvrđeno", result?.error || "Pokušaj ponovo.", "danger");
      return false;
    }
    renderEmployeePortal();
    return true;
  } finally { employeePreferenceSaveInFlight = false; }
}

async function hideNotification(id) {
  const notification = (state.notifications || []).find(item => item.id === id && item.scope === "employee" && item.targetId === activeEmployee.id);
  if (!notification) return;
  if (await confirmEmployeeFieldChange(notification, "hiddenUntil", addDays(currentDateKey(), 7))) {
    showToast("Sakriveno", "Obaveštenje je sklonjeno na 7 dana.", "info");
  }
}

async function unhideNotification(id) {
  const notification = (state.notifications || []).find(item => item.id === id && item.scope === "employee" && item.targetId === activeEmployee.id);
  if (!notification) return;
  if (await confirmEmployeeFieldChange(notification, "hiddenUntil", "")) {
    showToast("Vraćeno", "Obaveštenje je ponovo aktivno.", "ok");
  }
}

function leaderTeam() {
  if (!activeEmployee?.isLeader) return [];
  return (state.employees || []).filter((employee) => employee.leaderId === activeEmployee.id);
}

function reportRecipientId() {
  return activeEmployee.leaderId || "admin";
}

function employeeYearAbsenceDays(type, year, employee = activeEmployee) {
  const openingUsed = type === "Godišnji odmor" && year === Number(currentDateKey().slice(0, 4)) ? parseNumber(employee?.openingVacationUsed ?? 0) : 0;
  const overrides = employee?.monthlyAbsenceDays || {};
  const overriddenMonths = new Set(Object.keys(overrides).filter(month => month.startsWith(`${year}-`)));
  const overriddenDays = [...overriddenMonths].reduce((sum, month) => sum + parseNumber(overrides[month]?.[type] ?? 0), 0);
  return openingUsed + overriddenDays + (state.employeeAbsences || [])
    .filter(absence => absence.employeeId === employee.id && absence.type === type && absence.status === "Odobreno")
    .reduce((sum, absence) => sum + workdayKeysBetween(absence.startDate, absence.endDate)
      .filter(day => day.startsWith(`${year}-`) && !overriddenMonths.has(day.slice(0, 7))).length, 0);
}

function vacationUtcDate(dateKey) {
  const [year, month, day] = String(dateKey || "").split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function vacationAnniversary(startDate, years) {
  const start = vacationUtcDate(startDate);
  const result = new Date(start);
  result.setUTCFullYear(result.getUTCFullYear() + years);
  return result;
}

function employeeVacationSnapshot(employee, referenceDate = currentDateKey()) {
  const annualAllowance = parseNumber(employee?.vacationDays ?? 25, 25);
  if (!employee?.startDate) return { earned: annualAllowance, used: 0, left: annualAllowance };
  const start = vacationUtcDate(employee.startDate);
  const reference = vacationUtcDate(referenceDate);
  if (reference < start) return { earned: 0, used: 0, left: 0 };
  let completedYears = 0;
  while (vacationAnniversary(employee.startDate, completedYears + 1) <= reference) completedYears += 1;
  let currentEntitlement = annualAllowance;
  if (completedYears === 0) {
    const sixMonths = new Date(start);
    sixMonths.setUTCMonth(sixMonths.getUTCMonth() + 6);
    if (reference < sixMonths) {
      const yearEnd = vacationAnniversary(employee.startDate, 1);
      const elapsedDays = Math.max((reference - start) / 86400000 + 1, 0);
      const periodDays = Math.max((yearEnd - start) / 86400000, 1);
      currentEntitlement = (annualAllowance * elapsedDays) / periodDays;
    }
  }
  const earned = Math.round((completedYears * annualAllowance + currentEntitlement) * 100) / 100;
  const firstYear = Number(String(employee.startDate).slice(0, 4));
  const lastYear = reference.getUTCFullYear();
  let used = 0;
  for (let year = firstYear; year <= lastYear; year += 1) used += employeeYearAbsenceDays("Godišnji odmor", year, employee);
  const overriddenMonths = new Set(Object.keys(employee.monthlyAbsenceDays || {}));
  const reserved = (state.employeeAbsences || [])
    .filter((absence) => absence.employeeId === employee.id && absence.type === "Godišnji odmor" && absence.status === "Odobreno")
    .reduce((sum, absence) => sum + workdayKeysBetween(absence.startDate, absence.endDate).filter((day) => day > referenceDate && day.slice(0, 4) <= String(lastYear) && !overriddenMonths.has(day.slice(0, 7))).length, 0);
  used = Math.round((used - reserved) * 100) / 100;
  return { earned, used, reserved, left: Math.round((earned - used - reserved) * 100) / 100 };
}

function formatVacationDays(value) {
  return Number(value || 0).toLocaleString("sr-RS", { maximumFractionDigits: 2 });
}

function employeeMonthAbsenceDays(employeeId, monthKey) {
  return (state.employeeAbsences || [])
    .filter((absence) => absence.employeeId === employeeId && absence.status === "Odobreno")
    .reduce((sum, absence) => {
      const days = workdayKeysBetween(absence.startDate, absence.endDate).filter((day) => day.startsWith(monthKey));
      return sum + days.length;
    }, 0);
}

function employeeWeeklyHoursForMonth(employee, monthKey, fallback = 38.5) {
  // Historical month targets must come from the saved employment schedule.
  if (employee?.endDate && monthKey > employee.endDate.slice(0, 7)) return 0;
  return window.MarketizoCosts.weeklyHours(employee, monthKey);
}

function scheduledMinutesForDate(weeklyHours, date) {
  const day = new Date(`${date}T12:00:00`).getDay();
  if (day < 1 || day > 5) return 0;
  const hours = parseNumber(weeklyHours || 0, 0);
  // Full-time attendance target includes the break: Mon-Thu 510 min; Friday 420 min from 2026-10-30 (previously 390).
  if (hours >= 38) return day === 5 ? (date >= "2026-10-30" ? 420 : 390) : 510;
  return Math.round((hours * 60) / 5);
}

function expectedHours(employee, monthKey) {
  const weeklyHours = parseNumber(employeeWeeklyHoursForMonth(employee, monthKey), 38.5);
  const eligibleWorkdays = workdaysInMonth(monthKey).filter((day) =>
    (!employee.startDate || day >= employee.startDate) &&
    (!employee.endDate || day <= employee.endDate) &&
    !(state.employeeAbsences || []).some((absence) => absence.employeeId === employee.id && absence.status === "Odobreno" && day >= absence.startDate && day <= absence.endDate)
  );
  return Math.round(eligibleWorkdays.reduce((sum, day) => sum + scheduledMinutesForDate(weeklyHours, day), 0) / 60 * 100) / 100;
}

function elapsedWorkdaysToDate(employee, monthKey) {
  const selectedMonth = monthIndex(monthKey);
  const currentMonth = monthIndex(currentMonthKey());
  if (selectedMonth < currentMonth) {
    return workdaysInMonth(monthKey).filter((day) =>
      (!employee.startDate || day >= employee.startDate) &&
      (!employee.endDate || day <= employee.endDate) &&
      !(state.employeeAbsences || []).some((absence) =>
        absence.employeeId === employee.id &&
        absence.status === "Odobreno" &&
        day >= absence.startDate &&
        day <= absence.endDate
      )
    );
  }
  if (selectedMonth > currentMonth) return [];

  const today = currentDateKey();
  return workdaysInMonth(monthKey).filter((day) =>
    day < today &&
    (!employee.startDate || day >= employee.startDate) &&
    (!employee.endDate || day <= employee.endDate) &&
    !(state.employeeAbsences || []).some((absence) =>
      absence.employeeId === employee.id &&
      absence.status === "Odobreno" &&
      day >= absence.startDate &&
      day <= absence.endDate
    )
  );
}

function expectedHoursToDate(employee, monthKey) {
  const selectedMonth = monthIndex(monthKey);
  const currentMonth = monthIndex(currentMonthKey());
  if (selectedMonth < currentMonth) return expectedHours(employee, monthKey);
  if (selectedMonth > currentMonth) return 0;

  const weeklyHours = parseNumber(employeeWeeklyHoursForMonth(employee, monthKey), 38.5);
  const elapsedWorkdays = elapsedWorkdaysToDate(employee, monthKey);
  return Math.round(elapsedWorkdays.reduce((sum, day) => sum + scheduledMinutesForDate(weeklyHours, day), 0) / 60 * 100) / 100;
}

function employeeMonthLatePenaltyHours(employeeId, monthKey) {
  return (state.employeeLateRecords || [])
    .filter((record) => record.employeeId === employeeId && String(record.date || "").startsWith(monthKey))
    .reduce((sum, record) => sum + Math.max(15, Number(record.penaltyMinutes || record.minutes || 0)) / 60, 0);
}

function employeeMonthHours(employee, monthKey) {
  const logged = (state.employeeWorkLogs || [])
    .filter((log) => log.employeeId === employee.id && String(log.date || "").startsWith(monthKey))
    .reduce((sum, log) => sum + window.MarketizoCosts.minutes(log) / 60, 0);
  const adjustmentHours = (state.employeeHourAdjustments || [])
    .filter((adjustment) => adjustment.employeeId === employee.id && String(adjustment.date || "").startsWith(monthKey))
    .reduce((sum, adjustment) => sum + Math.max(0, Number(adjustment.minutes || 0)), 0) / 60;
  return Math.round((logged - employeeMonthLatePenaltyHours(employee.id, monthKey) - adjustmentHours) * 100) / 100;
}

function shiftMonth(monthKey, offset) {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(year, month - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthIndex(monthKey) {
  const [year, month] = String(monthKey || currentMonthKey()).split("-").map(Number);
  if (!year || !month) return 0;
  return year * 12 + month;
}

function employeeMonthHasActivity(employeeId, monthKey) {
  const employee = (state.employees || []).find((item) => item.id === employeeId);
  return (
    Object.prototype.hasOwnProperty.call(employee?.monthlyBalanceOverrides || {}, monthKey) ||
    (state.employeeWorkLogs || []).some((log) => log.employeeId === employeeId && String(log.date || "").startsWith(monthKey)) ||
    (state.employeeHourAdjustments || []).some((adjustment) => adjustment.employeeId === employeeId && String(adjustment.date || "").startsWith(monthKey)) ||
    (state.employeeLateRecords || []).some((record) => record.employeeId === employeeId && String(record.date || "").startsWith(monthKey)) ||
    (state.employeeAbsences || []).some((absence) => absence.employeeId === employeeId && dateRangeKeys(absence.startDate, absence.endDate).some((day) => day.startsWith(monthKey)))
  );
}

function monthBalance(employee, monthKey) {
  if (Object.prototype.hasOwnProperty.call(employee.monthlyBalanceOverrides || {}, monthKey)) {
    return Math.round((parseNumber(employee.monthlyBalanceOverrides[monthKey]) - (state.employeeHourAdjustments || []).filter((item) => item.employeeId === employee.id && String(item.date || "").startsWith(monthKey)).reduce((sum, item) => sum + Number(item.minutes || 0) / 60, 0)) * 100) / 100;
  }
  let completedHours = employeeMonthHours(employee, monthKey);
  if (monthKey === currentMonthKey()) {
    const today = currentDateKey();
    const todayHours = state.employeeWorkLogs
      .filter((log) => log.employeeId === employee.id && String(log.date || "") === today)
      .reduce((sum, log) => sum + window.MarketizoCosts.minutes(log) / 60, 0);
    completedHours -= todayHours;
  }
  return Math.round((completedHours - expectedHoursToDate(employee, monthKey)) * 100) / 100;
}

function carryoverBalance(employee, monthKey) {
  const openingMonth = employee.openingBalanceMonth || shiftMonth(currentMonthKey(), -1);
  const openingBalance = parseNumber(employee.openingHourBalance || 0);
  let total = monthIndex(monthKey) > monthIndex(openingMonth) ? openingBalance : 0;
  const availableMonths = Object.keys(employee.monthlyBalanceOverrides || {});
  if (typeof state !== "undefined") {
    [state.employeeWorkLogs, state.employeeHourAdjustments, state.employeeLateRecords, state.employeeAbsences].forEach((items) => (items || []).forEach((item) => {
      if (item.employeeId === employee.id) availableMonths.push(String(item.date || item.startDate || "").slice(0, 7));
    }));
  }
  const earliest = availableMonths.filter((key) => /^\d{4}-\d{2}$/.test(key)).sort()[0] || openingMonth;
  const startMonth = employee.openingBalanceMonth ? shiftMonth(openingMonth, 1) : earliest;
  for (let offset = monthIndex(startMonth) - monthIndex(monthKey); offset < 0; offset += 1) {
    const key = shiftMonth(monthKey, offset);
    if (!employeeMonthHasActivity(employee.id, key)) continue;
    total += monthBalance(employee, key);
  }
  return Math.round(total * 100) / 100;
}

function hourBalance(employee, monthKey) {
  return Math.round((monthBalance(employee, monthKey) + carryoverBalance(employee, monthKey)) * 100) / 100;
}

function carryoverLabel(employee, monthKey) {
  const previousMonth = shiftMonth(monthKey, -1);
  const opening = parseNumber(employee.openingHourBalance || 0);
  const openingMonth = employee.openingBalanceMonth || previousMonth;
  const prefix = opening && monthIndex(monthKey) > monthIndex(openingMonth)
    ? `Ručno unet prenos iz ${monthLabel(openingMonth)}: ${formatHourBalance(opening)} · `
    : "";
  return `${prefix}Ukupan prenos do ${monthLabel(previousMonth)}: ${formatHourBalance(carryoverBalance(employee, monthKey))}`;
}

function employeeLateStatus(employeeId, monthKey) {
  const count = (state.employeeLateRecords || []).filter((record) => record.employeeId === employeeId && String(record.date || "").startsWith(monthKey)).length;
  if (count > 3) return { count, className: "danger", label: `${count}/3 kašnjenja · razgovor` };
  if (count === 3) return { count, className: "warn", label: `${count}/3 kašnjenja · poslednje` };
  return { count, className: "ok", label: `${count}/3 kašnjenja` };
}

function formatHourBalance(value) {
  const rounded = Math.round(Number(value || 0) * 100) / 100;
  const formatted = formatHours(rounded);
  if (rounded > 0) return `+${formatted}h`;
  return `${formatted}h`;
}

function hasWorkLogForDate(date) {
  return (state.employeeWorkLogs || []).some((log) => log.employeeId === activeEmployee.id && log.date === date);
}

function loggedMinutesForDate(date) {
  return (state.employeeWorkLogs || [])
    .filter((log) => log.employeeId === activeEmployee.id && log.date === date)
    .reduce((sum, log) => sum + window.MarketizoCosts.minutes(log), 0);
}

function expectedMinutesForDate(employee, date) {
  if (!employee || !isAustrianWorkingDay(date) || (employee.startDate && date < employee.startDate) || (employee.endDate && date > employee.endDate)) return 0;
  const monthKey = String(date || "").slice(0, 7);
  const weeklyHours = Number(employeeWeeklyHoursForMonth(employee, monthKey, 0));
  return scheduledMinutesForDate(weeklyHours, date);
}

function setupDailyMinuteProgress() {
  const minutesInput = document.querySelector('#employeeHours input[name="minutes"]');
  const form = minutesInput?.closest("form");
  const dateInput = form?.querySelector('input[name="date"]');
  if (!form || !dateInput || form.dataset.dailyProgressReady) return;
  form.dataset.dailyProgressReady = "true";
  const progress = document.createElement("section");
  progress.className = "daily-minute-progress";
  progress.innerHTML = `<div><span id="dailyMinuteTitle">Učinak za izabrani dan</span><strong id="dailyMinuteStatus">0 min</strong></div><div class="daily-minute-track"><span id="dailyMinuteBar"></span></div><p id="dailyMinuteMessage"></p><button id="dailyReportPromptButton" class="secondary-button" type="button" hidden>Pošalji dnevni izveštaj lideru</button>`;
  form.insertAdjacentElement("afterbegin", progress);
  const reportButton = progress.querySelector("#dailyReportPromptButton");
  reportButton.addEventListener("click", () => openDailyReportDialog(dateInput.value || currentDateKey()));
  const render = () => {
    if (!activeEmployee) return;
    const date = dateInput.value || currentDateKey();
    const logged = loggedMinutesForDate(date);
    const expected = expectedMinutesForDate(activeEmployee, date);
    const remaining = Math.max(0, expected - logged);
    const title = progress.querySelector("#dailyMinuteTitle");
    const status = progress.querySelector("#dailyMinuteStatus");
    const bar = progress.querySelector("#dailyMinuteBar");
    const message = progress.querySelector("#dailyMinuteMessage");
    const employedOnDate = (!activeEmployee.startDate || activeEmployee.startDate <= date) &&
      (!activeEmployee.endDate || date <= activeEmployee.endDate);
    const approvedAbsence = employeeAbsences().some(absence =>
      absence.status === "Odobreno" && absence.startDate <= date && date <= absence.endDate);
    const reportDay = logged > 0 || (isAustrianWorkingDay(date) && !approvedAbsence);
    reportButton.hidden = ["emp-miljan", "emp-ivana"].includes(activeEmployee.id) || !employedOnDate || !reportDay || date > currentDateKey() || hasFinalDailyReport(date);
    title.textContent = date === currentDateKey()
      ? `Danas · ${formatDate(date)}`
      : `Izabrani dan · ${formatDate(date)}`;
    if (onDemandReporting()) {
      status.textContent = `${logged} min upisano`;
      bar.style.width = logged ? "100%" : "0%";
      progress.classList.toggle("complete", logged > 0);
      reportButton.hidden = !employedOnDate || logged <= 0 || date > currentDateKey() || hasFinalDailyReport(date);
      message.textContent = "Posle unosa vremena možeš dobrovoljno poslati dnevni izveštaj lideru. Rad po potrebi: za svako snimanje upiši klijenta, tačan datum i trajanje. Putovanje i upload evidentiraj zasebno. Dnevni i nedeljni izveštaji nisu obavezni i ne blokiraju unos vremena.";
      return;
    }
    if (!expected) {
      status.textContent = `${logged} min upisano`;
      bar.style.width = logged ? "100%" : "0%";
      progress.classList.toggle("complete", logged > 0);
      message.textContent = String(activeEmployee?.position || "").toLowerCase().includes("snimatelj")
        ? "Fleksibilan raspored: upiši sve aktivnosti koje si radio/la tog dana."
        : absenceCoversDate(date) ? "Za ovaj datum je evidentirano odsustvo." : "Za ovaj datum nema obavezne kvote.";
      return;
    }
    const percentage = Math.min(100, Math.round(logged / expected * 100));
    status.textContent = `${logged} / ${expected} min`;
    bar.style.width = `${percentage}%`;
    progress.classList.toggle("complete", remaining === 0);
    message.textContent = remaining
      ? `Nedostaje još ${remaining} minuta za ovaj radni dan.`
      : logged > expected ? `Dnevna obaveza je ispunjena. Upisano je ${logged - expected} minuta više.` : "Dnevna obaveza je ispunjena.";
  };
  dateInput.addEventListener("change", render);
  form.addEventListener("submit", () => window.setTimeout(render, 150));
  window.refreshDailyMinuteProgress = render;
  render();
}

function setupPauseActivityEntry() {
  const activityIdInput = document.querySelector('#employeeHours input[name="activityId"]');
  const form = activityIdInput?.closest("form");
  const clientSelect = form?.querySelector('select[name="clientId"]');
  const minutesInput = form?.querySelector('input[name="minutes"]');
  if (!form || !activityIdInput || !clientSelect || !minutesInput || form.dataset.pauseReady) return;
  form.dataset.pauseReady = "true";
  const note = document.createElement("p");
  note.className = "pause-entry-note";
  note.hidden = true;
  note.textContent = "Pauza se evidentira u dnevnom prisustvu, ali se ne vezuje za klijenta niti ulazi u trošak klijenta.";
  clientSelect.closest("label")?.insertAdjacentElement("afterend", note);
  const sync = () => {
    const selected = (state.employeeActivities || []).find((activity) => activity.id === activityIdInput.value);
    const isPause = String(selected?.name || "").trim().toLowerCase() === "pauza";
    const isInternal = String(selected?.category || "").trim().toLowerCase() === "interno";
    clientSelect.required = !isInternal;
    clientSelect.disabled = isInternal;
    const noteInput = form.querySelector('[name="note"]');
    if (noteInput) {
      const required = ["ostalo", "druge aktivnosti"].includes(String(selected?.category || "Ostalo").trim().toLowerCase());
      noteInput.required = required;
      noteInput.placeholder = required ? "Obavezno: ukratko opiši šta si radio/la." : "Opciono: rezultat ili detalj aktivnosti.";
    }
    note.hidden = !isInternal;
    note.textContent = isPause
      ? "Pauza se evidentira u dnevnom prisustvu, ali se ne vezuje za klijenta niti ulazi u trošak klijenta."
      : "Interna aktivnost se ne vezuje za klijenta i ne ulazi u trošak klijenta.";
    if (isInternal) {
      clientSelect.value = "";
      if (isPause) minutesInput.value = "30";
    }
  };
  activityIdInput.addEventListener("change", sync);
  form.addEventListener("reset", () => window.setTimeout(sync, 0));
  sync();
}

function absenceCoversDate(date) {
  return employeeAbsences().some((absence) => dateRangeKeys(absence.startDate, absence.endDate).includes(date));
}

function previousWorkingDay(fromDate = currentDateKey()) {
  let day = addDays(fromDate, -1);
  while (!isAustrianWorkingDay(day)) day = addDays(day, -1);
  return day;
}

function readSmallFile(file) {
  return new Promise((resolve) => {
    if (!file || !file.name || file.size > 1500000) {
      resolve("");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });
}

function notifyOnce({ key, scope = "admin", targetId = "", type = "info", title, message }) {
  state.notifications = state.notifications || [];
  if (key && state.notifications.some((notification) => notification.key === key)) return;
  state.notifications.unshift({
    id: createId(),
    key,
    scope,
    targetId,
    type,
    title,
    message,
    read: false,
    hiddenUntil: "",
    createdAt: new Date().toISOString(),
  });
}

function renderLoginHint() {
  const hint = document.getElementById("employeeLoginHint");
  if (!hint) return;
  hint.replaceChildren();
}

async function hydrateOnlineState() {
  if (!window.MarketizoRemote || window.location.protocol === "file:") return;
  const revision = employeeAuthRevision;
  const token = getEmployeeSession()?.token || "";
  const result = await window.MarketizoRemote.load({ writeLocal: false });
  // A pre-login or previous-account response must not replace the new view/cache.
  if (!employeeAuthIsCurrent(revision) || (getEmployeeSession()?.token || "") !== token) return;
  if (result.payload) {
    window.MarketizoRemote.adoptBaseline?.(result.payload);
    window.MarketizoRemote.cache?.(result.payload);
    dailyRequirementOnline = true;
    const activeEmployeeId = activeEmployee?.id;
    const activeEmployeeEmail = activeEmployee?.email;
    state = loadState(result.payload);
    if (activeEmployeeId || activeEmployeeEmail) {
      activeEmployee =
        (state.employees || []).find((employee) => employee.id === activeEmployeeId || employee.email === activeEmployeeEmail) ||
        activeEmployee;
      if (activeEmployee) renderEmployeePortal();
    }
    renderLoginHint();
    return;
  }
  if (!result.configured && result.error) {
    const hint = document.getElementById("employeeLoginHint");
    if (hint) {
      hint.innerHTML = `<strong>Online baza nije povezana.</strong><span>Login sa drugog uređaja radi tek kada povežemo zajedničku bazu.</span>`;
    }
  }
}

async function waitForOnlineHydration() {
  if (!onlineHydrationPromise) return;
  try {
    await Promise.race([
      onlineHydrationPromise,
      new Promise((resolve) => window.setTimeout(resolve, 20000)),
    ]);
  } catch {
    // Login must never stay blocked if online sync has a temporary issue.
  }
}

function renderEmployeePortal() {
  if (!activeEmployee) return;
  window.MarketizoReportGate?.syncActor();
  window.MarketizoClientReports?.syncActor();
  state = loadState(state);
  activeEmployee = state.employees.find((employee) => employee.id === activeEmployee.id) || activeEmployee;
  syncOperationalAdminAccess();
  const year = Number(portalMonth.slice(0, 4));
  const logs = employeeWorkLogs(portalMonth);
  const hours = employeeMonthHours(activeEmployee, portalMonth);
  const workdays = elapsedWorkdaysToDate(activeEmployee, portalMonth);
  const expected = expectedHoursToDate(activeEmployee, portalMonth);
  const balance = hourBalance(activeEmployee, portalMonth);
  const currentYear = Number(currentDateKey().slice(0, 4));
  const vacation = employeeVacationSnapshot(activeEmployee, year === currentYear ? currentDateKey() : `${year}-12-31`);
  const giftUsed = employeeYearAbsenceDays("Poklon dan", year);
  const sickDays = employeeYearAbsenceDays("Bolovanje", year);
  const giftLeft = Math.max(Number(activeEmployee.giftDays ?? 1) - giftUsed, 0);

  document.getElementById("employeePortalMonth").value = portalMonth;
  setText("employeePortalName", activeEmployee.name);
  setText("employeePortalPosition", activeEmployee.position || "Pozicija");
  setText("portalWorkdays", workdays.length);
  setText("portalHours", `${formatHours(hours)}h`);
  setText("portalExpectedHours", `od ${formatHours(expected)}h · ${carryoverLabel(activeEmployee, portalMonth)}`);
  setText("portalHourBalance", formatHourBalance(balance));
  setText("portalVacation", `${formatVacationDays(vacation.used)}/${formatVacationDays(vacation.earned)}`);
  setText("portalVacationLeft", `${formatVacationDays(vacation.reserved)} rezervisano · ${formatVacationDays(vacation.left)} raspoloživo`);
  setText("portalGiftDay", `${giftUsed}/${activeEmployee.giftDays ?? 1}`);
  setText("portalGiftLeft", `${giftLeft} preostalo`);
  setText("portalSickDays", sickDays);
  setText("portalStartDate", formatDate(activeEmployee.startDate));
  setText("portalPosition", activeEmployee.position || "-");
  setText("portalSalary", currency.format(Number(activeEmployee.salary || 0)));
  setText("portalWeeklyHours", `${formatHours(activeEmployee.weeklyHours ?? 38.5)}h`);

  const hourDate = document.querySelector('#portalHoursForm input[name="date"]');
  const absenceStart = document.querySelector('#portalAbsenceForm input[name="startDate"]');
  const absenceEnd = document.querySelector('#portalAbsenceForm input[name="endDate"]');
  if (hourDate && !hourDate.value) hourDate.value = currentDateKey();
  renderPortalActivityOptions();
  const clientSelect = document.getElementById("portalClientSelect");
  if (clientSelect) {
    const selected = clientSelect.value;
    const clients = (state.clients || []).filter((client) => client.status === "Aktivan").sort((a, b) => (a.clickupName || a.name).localeCompare(b.clickupName || b.name, "sr"));
    clientSelect.innerHTML = `<option value="">Izaberi klijenta</option>${clients.map((client) => `<option value="${escapePortalText(client.id)}">${escapePortalText(client.clickupName || client.name)}</option>`).join("")}`;
    if (clients.some((client) => client.id === selected)) clientSelect.value = selected;
  }
  if (absenceStart && !absenceStart.value) absenceStart.value = currentDateKey();
  if (absenceEnd && !absenceEnd.value) absenceEnd.value = currentDateKey();

  renderMissingTimeAlert();
  renderPortalCalendar();
  renderPortalTeamTimeline();
  renderPortalHourRows(logs);
  renderPortalAbsences();
  renderPortalNotifications();
  renderPortalGoals();
  renderPortalOneOnOnes();
  renderPortalLateRecords();
  renderPortalCompanyPlan();
  renderLeaderPanel();
  renderLeaderMeetingsPage();
  renderLeaderReportsPage();
  if (!activeEmployee?.isLeader) renderWeeklyQuestionnaires();
  renderOverdueDailyReport();
  showEmployeeNotificationPopups();
  window.refreshDailyMinuteProgress?.();
}

function onDemandReporting(employee = activeEmployee) {
  return employee?.reportingMode === "on_demand";
}

function missingWorkDate() {
  if (onDemandReporting()) return "";
  if (!activeEmployee || !dailyRequirementOnline) return "";
  const date = previousWorkingDay();
  if ((activeEmployee.startDate && date < activeEmployee.startDate) ||
      (activeEmployee.endDate && date > activeEmployee.endDate) || loggedMinutesForDate(date) > 0) return "";
  const approvedAbsence = employeeAbsences().some(item => item.status === "Odobreno" && item.startDate <= date && date <= item.endDate);
  return approvedAbsence ? "" : date;
}

function renderMissingTimeAlert() {
  const alertBox = document.getElementById("employeeMissingTimeAlert");
  if (!alertBox) return;
  const date = missingWorkDate();
  alertBox.hidden = !date;
  if (date) setText("employeeMissingTimeMessage", `Za prethodni radni dan (${formatDate(date)}) nema upisanog vremena. Upiši koliko si radio/la.`);
}

document.getElementById("employeeMissingTimeOpen")?.addEventListener("click", () => {
  const date = missingWorkDate();
  if (!date) return;
  document.querySelector('[data-employee-tab="employeeHours"]')?.click();
  const input = document.getElementById("portalHoursForm")?.elements.date;
  if (input) {
    input.value = date;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.focus();
  }
});

function renderPortalCalendar() {
  const target = document.getElementById("portalEmployeeCalendar");
  if (!target) return;
  const days = monthDayKeys(portalMonth);
  const firstDay = parseDate(days[0]).getDay();
  const offset = firstDay === 0 ? 6 : firstDay - 1;
  const blanks = Array.from({ length: offset }, () => `<div class="calendar-day empty"></div>`).join("");
  const absences = [...(state.employeeAbsences || []), ...(state.teamVacationCalendar || [])].filter((absence) => absence.status === "Odobreno" && dateRangeKeys(absence.startDate, absence.endDate).some((day) => day.startsWith(portalMonth)));
  const logs = employeeWorkLogs(portalMonth);
  const plans = (state.companyPlans || []).filter((plan) => String(plan.date || "").startsWith(portalMonth));
  setText("portalCalendarSummary", `${monthLabel(portalMonth)} · ${absences.length} odsustava`);
  target.innerHTML = `
    <div class="calendar-weekdays">
      <span>Pon</span><span>Uto</span><span>Sre</span><span>Čet</span><span>Pet</span><span>Sub</span><span>Ned</span>
    </div>
    <div class="calendar-grid">
      ${blanks}
      ${days
        .map((day) => {
          const holiday = publicHolidayName(day);
          const companyDay = companySpecialDayName(day);
          const dayAbsences = absences.filter((absence) => dateRangeKeys(absence.startDate, absence.endDate).includes(day));
          const dayLogs = logs.filter((log) => log.date === day);
          const dayPlans = plans.filter((plan) => plan.date === day);
          const classes = ["calendar-day"];
          if (isWeekend(day)) classes.push("weekend");
          if (holiday) classes.push("holiday");
          if (dayAbsences.length) classes.push("has-absence");
          if (dayLogs.length) classes.push("has-hours");
          return `
          <div class="${classes.join(" ")}">
            <strong>${Number(day.slice(-2))}</strong>
            ${holiday ? `<span class="calendar-note holiday-note">${holiday}</span>` : ""}
            ${companyDay ? `<span class="calendar-note company-note">${companyDay}</span>` : ""}
            ${dayPlans.map((plan) => `<span class="calendar-note plan-note">${escapePortalText(plan.type)}: ${escapePortalText(plan.title)}</span>`).join("")}
            ${dayAbsences
              .map((absence) => {
                const employee = (state.employeeDirectory || state.employees || []).find((item) => item.id === absence.employeeId);
                const label = absence.employeeId === activeEmployee.id ? absence.type : `${employee?.name || "Zaposleni"} · ${absence.type}`;
                return `<span class="calendar-note ${absence.type === "Bolovanje" ? "sick-note" : "vacation-note"}">${escapePortalText(label)}</span>`;
              })
              .join("")}
            ${dayLogs.length ? `<span class="calendar-note hours-note">${formatHours(dayLogs.reduce((sum, log) => sum + window.MarketizoCosts.minutes(log) / 60, 0))}h</span>` : ""}
          </div>`;
        })
        .join("")}
    </div>`;
  const list = document.getElementById("portalCalendarAbsenceList");
  if (!list) return;
  const rows = absences.sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
  setText("portalCalendarListCount", `${rows.length} unosa`);
  list.innerHTML = rows.length
    ? rows
        .map((absence) => {
          const employee = (state.employeeDirectory || state.employees || []).find((item) => item.id === absence.employeeId);
          const days = workdayKeysBetween(absence.startDate, absence.endDate).length;
          return `
          <div class="setup-item alert-item ${absence.type === "Bolovanje" ? "danger" : "warn"}">
            <strong>${days}</strong>
            <span>${escapePortalText(absence.employeeId === activeEmployee.id ? "Ti" : employee?.name || "Zaposleni")} · ${escapePortalText(absence.type)}<br />${formatDate(absence.startDate)} - ${formatDate(absence.endDate)}${absence.note ? ` · ${escapePortalText(absence.note)}` : ""}</span>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema odsustava za izabrani mesec.</div>`;
}

function renderPortalTeamTimeline() {
  const target = document.getElementById("portalTeamTimelineList");
  if (!target) return;
  const plans = (state.companyPlans || [])
    .filter((plan) => String(plan.date || "").startsWith(portalMonth))
    .map((plan) => ({
      date: plan.date,
      type: plan.type,
      title: plan.title,
      note: plan.note,
      className: "ok",
    }));
  const absences = (state.employeeAbsences || [])
    .filter((absence) => absence.status === "Odobreno")
    .filter((absence) => dateRangeKeys(absence.startDate, absence.endDate).some((day) => day.startsWith(portalMonth)))
    .map((absence) => {
      const employee = (state.employees || []).find((item) => item.id === absence.employeeId);
      return {
        date: absence.startDate,
        type: absence.type,
        title: absence.employeeId === activeEmployee.id ? "Ti" : employee?.name || "Zaposleni",
        note: `${formatDate(absence.startDate)} - ${formatDate(absence.endDate)}${absence.note ? ` · ${absence.note}` : ""}`,
        className: absence.type === "Bolovanje" ? "danger" : "warn",
      };
    });
  const rows = [...plans, ...absences].sort((a, b) => new Date(a.date) - new Date(b.date));
  target.innerHTML = rows.length
    ? rows
        .map(
          (row) => `
          <div class="setup-item alert-item ${row.className}">
            <strong>${formatDate(row.date).slice(0, 5)}</strong>
            <span>${escapePortalText(row.type)} · ${escapePortalText(row.title)}<br />${escapePortalText(row.note || "")}</span>
          </div>`
        )
        .join("")
    : `<div class="empty-state">Nema datuma ni odsustava za ovaj mesec.</div>`;
}

function renderPortalHourRows(logs) {
  const selectedDate = document.getElementById("portalHoursDateFilter")?.value || "";
  const visibleLogs = selectedDate ? logs.filter((log) => log.date === selectedDate) : logs;
  const totalMinutes = visibleLogs.reduce((sum, log) => sum + window.MarketizoCosts.minutes(log), 0);
  const rows = visibleLogs
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map(
      (log) => `
      <article class="work-log-card">
        <header>
          <div>
            <strong>${formatDate(log.date)}</strong>
            <span>${window.MarketizoCosts.minutes(log)} min · ${log.locked === false ? "Otključano" : "Zaključano"}</span>
          </div>
        </header>
        <p><b>Aktivnost:</b> ${escapePortalText(workActivityCategoryLabel(log.activityCategory || "Ostalo"))} · ${escapePortalText(log.activityName || "Rad")}</p>
        <p><b>Klijent:</b> ${escapePortalText(portalWorkClientLabel(log))}</p>
        <p><b>Napomena:</b> ${escapePortalText(log.note || "-")}</p>
        <div class="work-log-feedback">
          <span><b>Pozitivno:</b> ${log.positive || "-"}</span>
          <span><b>Negativno:</b> ${log.negative || "-"}</span>
        </div>
      </article>`
    );
  setText("portalHoursCount", `${rows.length} unosa · ${formatHours(totalMinutes / 60)}h`);
  document.getElementById("portalHoursRows").innerHTML = rows.join("") || `<div class="empty-state">${selectedDate ? "Nema upisanih aktivnosti za izabrani datum." : "Još nema unetih sati za ovaj mesec."}</div>`;
}

function renderPortalAbsences() {
  const absences = employeeAbsences().sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
  setText("portalAbsenceCount", `${absences.length} unosa`);
  document.getElementById("portalAbsenceList").innerHTML = absences.length
    ? absences
        .map((absence) => {
          const days = workdayKeysBetween(absence.startDate, absence.endDate).length;
          const used = absence.type === "Slobodno za prekovremene sate" ? window.MarketizoCompTime?.total(state, absence.id) || 0 : 0;
          return `
          <div class="setup-item">
            <strong>${days}</strong>
            <span>${escapePortalText(absence.type)} · ${formatDate(absence.startDate)} - ${formatDate(absence.endDate)}<br /><b>${escapePortalText(absence.status || "Odobreno")}</b>${absence.note ? ` · ${escapePortalText(absence.note)}` : ""}${used ? `<br /><small>Skinuto iz salda: ${used} min</small>` : ""}</span>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Još nema unetih odsustava.</div>`;
}

function renderPortalNotifications() {
  const notifications = employeeNotifications();
  const hiddenNotifications = hiddenEmployeeNotifications();
  setText("portalNotificationCount", `${notifications.length} aktivno`);
  document.getElementById("portalNotificationList").innerHTML = notifications.length
    ? notifications
        .map(
          (notification) => `
          <div class="setup-item alert-item ${notification.type === "danger" ? "danger" : notification.type === "warn" ? "warn" : "ok"}">
            <strong>!</strong>
            <span>${escapePortalText(notification.title)}<br />${escapePortalText(String(notification.message || "").replace(/\s*Potvrdi u dashboardu\.?\s*$/i, ""))}</span>
            <button class="mini-action" data-hide-notification="${escapePortalText(notification.id)}" type="button">Sakrij 7 dana</button>
          </div>`
        )
        .join("") +
      (hiddenNotifications.length
        ? `<div class="notification-archive">
          <strong>Sakrivena obaveštenja</strong>
          ${hiddenNotifications
            .map(
              (notification) => `
              <div class="setup-item">
                <span>${escapePortalText(notification.title)}<br />Sakriveno do ${formatDate(notification.hiddenUntil)}</span>
                <button class="mini-action" data-unhide-notification="${escapePortalText(notification.id)}" type="button">Vrati</button>
              </div>`
            )
            .join("")}
        </div>`
        : "")
    : `<div class="empty-state">Nema obaveštenja.</div>${
        hiddenNotifications.length
          ? `<div class="notification-archive">
          <strong>Sakrivena obaveštenja</strong>
          ${hiddenNotifications
            .map(
              (notification) => `
              <div class="setup-item">
                <span>${escapePortalText(notification.title)}<br />Sakriveno do ${formatDate(notification.hiddenUntil)}</span>
                <button class="mini-action" data-unhide-notification="${escapePortalText(notification.id)}" type="button">Vrati</button>
              </div>`
            )
            .join("")}
        </div>`
          : ""
      }`;
  document.querySelectorAll("[data-hide-notification]").forEach((button) => {
    button.addEventListener("click", () => hideNotification(button.dataset.hideNotification));
  });
  document.querySelectorAll("[data-unhide-notification]").forEach((button) => {
    button.addEventListener("click", () => unhideNotification(button.dataset.unhideNotification));
  });
}

function showEmployeeNotificationPopups() {
  if (!activeEmployee) return;
  const shown = JSON.parse(sessionStorage.getItem(`shownEmployeeNotifications-${activeEmployee.id}`) || "[]");
  const nextShown = new Set(shown);
  employeeNotifications()
    .filter((notification) => !isNotificationHidden(notification) && !nextShown.has(notification.id))
    .slice(0, 3)
    .forEach((notification) => {
      showToast(notification.title, String(notification.message || "").replace(/\s*Potvrdi u dashboardu\.?\s*$/i, ""), notification.type);
      nextShown.add(notification.id);
    });
  sessionStorage.setItem(`shownEmployeeNotifications-${activeEmployee.id}`, JSON.stringify([...nextShown].slice(-50)));
}

function renderLateAcknowledgement() {
  const dialog = document.getElementById("lateAckDialog");
  const content = document.getElementById("lateAckContent");
  const button = document.getElementById("ackLateBtn");
  if (!dialog || !content || !button || !activeEmployee) return;
  const record = (state.employeeLateRecords || [])
    .filter((item) => item.employeeId === activeEmployee.id && !item.acknowledgedAt)
    .sort((a, b) => new Date(a.date) - new Date(b.date))[0];
  if (!record) {
    if (dialog.open) dialog.close();
    return;
  }
  const penalty = Math.max(15, Number(record.penaltyMinutes || record.minutes || 0));
  content.innerHTML = `
    <div class="setup-item alert-item warn">
      <strong>${record.minutes}m</strong>
      <span>${formatDate(record.date)}<br />Odbija se ${penalty} min · ${escapePortalText(record.reason || "Bez razloga")}</span>
    </div>`;
  button.dataset.lateId = record.id;
  if (!dialog.open) dialog.showModal();
}

function renderPortalGoals() {
  const goals = employeeGoals().sort((a, b) => new Date(b.endDate) - new Date(a.endDate));
  setText("portalGoalCount", `${goals.length} ciljeva`);
  document.getElementById("portalGoalList").innerHTML = goals.length
    ? goals
        .map((goal) => {
          const daysLeft = Math.ceil((new Date(`${goal.endDate}T23:59:59`) - new Date()) / 86400000);
          const isLate = goal.status !== "Završeno" && daysLeft < 0;
          const isNear = goal.status !== "Završeno" && daysLeft >= 0 && daysLeft <= 7;
          const status = isLate || goal.status === "Rizik" ? "danger" : goal.status === "Završeno" ? "ok" : "warn";
          const deadline = goal.status === "Završeno"
            ? `Završeno ${formatDate(goal.completedDate)}`
            : isLate ? `Kasni ${Math.abs(daysLeft)} dana` : isNear ? `Rok za ${daysLeft} dana` : `Rok ${formatDate(goal.endDate)}`;
          return `
          <div class="setup-item alert-item ${status} goal-progress-row" data-employee-goal-id="${escapePortalText(goal.id)}">
            <strong>${goal.progress || 0}%</strong>
            <span>${escapePortalText(goal.category || "Razvoj")} · ${escapePortalText(goal.title)}<br />${escapePortalText(goal.target || "")} · ${deadline}</span>
            <div class="employee-goal-progress"><input type="range" min="0" max="100" step="5" value="${goal.progress || 0}" aria-label="Napredak za ${escapePortalText(goal.title)}" /><output>${goal.progress || 0}%</output><button class="secondary-button" type="button">Sačuvaj napredak</button></div>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema unetih ciljeva.</div>`;
  const featured = goals
    .filter((goal) => goal.status !== "Završeno")
    .sort((a, b) => new Date(a.endDate) - new Date(b.endDate))[0];
  setText("portalFeaturedGoalTitle", featured?.title || "Nema aktivnog cilja");
  setText("portalFeaturedGoalTarget", featured?.target || "Admin ili tvoj lider mogu da dodaju razvojni cilj.");
  setText("portalFeaturedGoalDeadline", featured ? formatDate(featured.endDate) : "-");
  const featuredProgress = document.getElementById("portalFeaturedGoalProgress");
  if (featuredProgress) featuredProgress.style.width = `${Math.min(100, Math.max(0, Number(featured?.progress || 0)))}%`;
  setText("portalContributionGoals", goals.filter((goal) => goal.status === "Završeno" && String(goal.completedDate || "").startsWith(portalMonth)).length);
  renderPortalRatings();
}

function renderPortalRatings() {
  const ratings = (state.employeeRatings || []).filter((rating) => rating.employeeId === activeEmployee.id);
  const monthly = ratings.reduce((groups, rating) => {
    groups[rating.month] = groups[rating.month] || [];
    groups[rating.month].push(rating);
    return groups;
  }, {});
  const months = Object.keys(monthly).sort().slice(-6);
  const current = monthly[portalMonth] || [];
  const owner = current.filter((item) => item.source === "Vlasnik");
  const clients = current.filter((item) => item.source === "Klijent");
  const ownerAverage = owner.length ? owner.reduce((sum, item) => sum + Number(item.score || 0), 0) / owner.length : null;
  const clientAverage = clients.length ? clients.reduce((sum, item) => sum + Number(item.score || 0), 0) / clients.length : null;
  const combined = ownerAverage !== null && clientAverage !== null ? (ownerAverage + clientAverage) / 2 : ownerAverage ?? clientAverage;
  setText("portalRatingAverage", combined !== null ? `${combined.toFixed(1)}/5` : "Nema ocene");
  setText("portalMotivationRating", combined !== null ? `${combined.toFixed(1)}/5` : "Bez ocene");
  setText("portalContributionRatings", combined !== null ? `${combined.toFixed(1)}/5` : "Bez ocene");
  setText("portalContributionLate", employeeLateRecords().filter((item) => String(item.date || "").startsWith(portalMonth)).length ? "Ne" : "Da");
  const trend = document.getElementById("portalRatingTrend");
  if (trend) trend.innerHTML = months.length
    ? months.map((month) => {
        const items = monthly[month];
        const value = items.reduce((sum, item) => sum + Number(item.score || 0), 0) / items.length;
        return `<div class="rating-bar"><span style="height:${value * 20}%"></span><small>${month.slice(5)}<br />${value.toFixed(1)}</small></div>`;
      }).join("")
    : `<div class="empty-state">Ocene će se prikazivati iz meseca u mesec.</div>`;
  const list = document.getElementById("portalRatingList");
  if (list) list.innerHTML = current.length
    ? current.map((rating) => `<div class="setup-item rating-row"><strong>${rating.score}/5</strong><span>${escapePortalText(rating.source)}${rating.reviewer ? ` · ${escapePortalText(rating.reviewer)}` : ""}<br />${escapePortalText(rating.note || "Bez komentara")}</span></div>`).join("")
    : "";
  renderPortalRecognitions();
}

function renderPortalRecognitions() {
  const rows = (state.employeeRecognitions || [])
    .filter((item) => item.employeeId === activeEmployee.id && item.month === portalMonth)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  setText("portalRecognitionCount", `${rows.length} poruka`);
  const target = document.getElementById("portalRecognitionList");
  if (!target) return;
  target.innerHTML = rows.length
    ? rows.map((item) => `<div class="setup-item recognition-row ${item.type === "Pohvala" ? "ok" : "warn"}"><strong>${item.type === "Pohvala" ? "+" : "→"}</strong><span><b>${escapePortalText(item.type)}</b> · ${item.author}<br />${item.text}</span></div>`).join("")
    : `<div class="empty-state">Nema poruke za ovaj mesec.</div>`;
}

function renderPortalOneOnOnes() {
  const notes = employeeOneOnOnes().sort((a, b) => new Date(b.date) - new Date(a.date));
  document.getElementById("portalOneOnOneList").innerHTML = notes.length
    ? notes
        .map(
          (note) => `
          <details class="setup-item one-on-one-card">
            <summary><strong>${escapePortalText(note.title || "1:1")}</strong><span>${formatDate(note.date)}</span></summary>
            ${oneOnOneContent(note.note)}
          </details>`
        )
        .join("")
    : `<div class="empty-state">Nema 1:1 beleški.</div>`;
}

function renderPortalLateRecords() {
  const list = document.getElementById("portalLateList");
  if (!list) return;
  const records = employeeLateRecords().sort((a, b) => new Date(b.date) - new Date(a.date));
  const lateStatus = employeeLateStatus(activeEmployee.id, portalMonth);
  setText("portalLateCount", lateStatus.label);
  list.innerHTML = records.length
    ? records
        .map(
          (record) => {
            const penalty = Math.max(15, Number(record.penaltyMinutes || record.minutes || 0));
            return `
          <div class="setup-item alert-item warn">
            <strong>${record.minutes}m</strong>
            <span>${formatDate(record.date)}<br />Odbija se ${penalty} min · ${record.acknowledgedAt ? "potvrđeno" : "čeka potvrdu"}${record.reason ? ` · ${escapePortalText(record.reason)}` : ""}</span>
          </div>`;
          }
        )
        .join("")
    : `<div class="empty-state">Nema upisanih kašnjenja u ovom mesecu.</div>`;
}

function renderPortalCompanyPlan() {
  const plans = (state.companyPlans || [])
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .slice(0, 8);
  setText("portalCompanyPlanCount", `${plans.length} unosa`);
  document.getElementById("portalCompanyPlanList").innerHTML = plans.length
    ? plans
        .map(
          (plan) => `
          <div class="setup-item">
            <strong>${formatDate(plan.date).slice(0, 5)}</strong>
            <span>${escapePortalText(plan.type)}: ${escapePortalText(plan.title)}<br />${escapePortalText(plan.note)}</span>
          </div>`
        )
        .join("")
    : `<div class="empty-state">Nema plana firme.</div>`;
}

function renderLeaderPanel() {
  const panel = document.getElementById("leaderPanel");
  if (!panel) return;
  const team = leaderTeam();
  panel.hidden = !activeEmployee.isLeader;
  if (!activeEmployee.isLeader) return;
  setText("leaderTeamCount", `${team.length} osoba`);
  const available = team;
  document.getElementById("leaderAssignmentList").innerHTML = available.length
    ? available
        .map((employee) => {
          const assigned = employee.leaderId === activeEmployee.id;
          return `
          <div class="setup-item leader-assignment-row">
            <strong>${assigned ? "✓" : "+"}</strong>
            <span>${escapePortalText(employee.name)}<br />${escapePortalText(employee.position || "Pozicija nije uneta")}${employee.leaderId && !assigned ? " · ima drugog lidera" : ""}</span>
            <span>Tim dodeljuje administrator</span>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema drugih zaposlenih.</div>`;

  document.querySelectorAll(".leader-assign-btn").forEach((button) => {
    button.addEventListener("click", () => {
      const employee = (state.employees || []).find((item) => item.id === button.dataset.employeeId);
      if (!employee) return;
      employee.leaderId = employee.leaderId === activeEmployee.id ? "" : activeEmployee.id;
      saveState();
      renderEmployeePortal();
    });
  });

  document.getElementById("leaderTeamHoursList").innerHTML = team.length
    ? team
        .map((employee) => {
          const hours = employeeMonthHours(employee, portalMonth);
          const expected = expectedHours(employee, portalMonth);
          const balance = hourBalance(employee, portalMonth);
          const lateStatus = employeeLateStatus(employee.id, portalMonth);
          return `
          <div class="setup-item alert-item employee-hours-row ${balance < 0 || lateStatus.count > 3 ? "danger" : lateStatus.count === 3 ? "warn" : "ok"}">
            <strong>${formatHourBalance(balance)}</strong>
            <span>${escapePortalText(employee.name)}<br />${formatHours(hours)}h od ${formatHours(expected)}h · ${lateStatus.label}<br />${carryoverLabel(employee, portalMonth)}</span>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema zaposlenih ispod ovog lidera.</div>`;
  const teamIds = new Set(team.map((employee) => employee.id));
  const leaderGoalEmployee = document.getElementById("leaderGoalEmployee");
  if (leaderGoalEmployee) {
    const selectedEmployeeId = leaderGoalEmployee.value;
    leaderGoalEmployee.innerHTML = `<option value="">Izaberi zaposlenog</option>${team.map((employee) => `<option value="${escapePortalText(employee.id)}">${escapePortalText(employee.name)}</option>`).join("")}`;
    if (teamIds.has(selectedEmployeeId)) leaderGoalEmployee.value = selectedEmployeeId;
  }
  const leaderGoalForm = document.getElementById("leaderGoalForm");
  if (leaderGoalForm) {
    const startDate = leaderGoalForm.elements.startDate;
    const endDate = leaderGoalForm.elements.endDate;
    if (startDate && !startDate.value) startDate.value = currentDateKey();
    if (endDate && !endDate.value) endDate.value = currentDateKey();
  }
  const teamGoals = (state.employeeGoals || [])
    .filter((goal) => teamIds.has(goal.employeeId))
    .sort((a, b) => String(b.endDate || "").localeCompare(String(a.endDate || "")));
  setText("leaderGoalsCount", `${teamGoals.length} ciljeva`);
  document.getElementById("leaderGoalsList").innerHTML = teamGoals.length
    ? teamGoals.map((goal) => {
        const employee = (state.employees || []).find((item) => item.id === goal.employeeId);
        const progress = Math.max(0, Math.min(100, Number(goal.progress || 0)));
        return `<div class="setup-item leader-goal-card"><strong>${progress}%</strong><span><b>${escapePortalText(employee?.name || "Zaposleni")} · ${escapePortalText(goal.title || "Cilj")}</b><br />${escapePortalText(goal.target || "Bez dodatnog opisa")} · rok ${formatDate(goal.endDate)}<div class="leader-goal-progress"><div class="progress-track"><span style="width:${progress}%"></span></div><b>${escapePortalText(goal.status || "U toku")}</b></div></span></div>`;
      }).join("")
    : `<div class="empty-state">Zaposleni ispod tebe trenutno nemaju ciljeve.</div>`;
  const activityDateFilter = document.getElementById("leaderActivityDateFilter");
  if (activityDateFilter?.value && !activityDateFilter.value.startsWith(portalMonth)) activityDateFilter.value = "";
  const selectedActivityDate = activityDateFilter?.value || "";
  const monthTeamLogs = (state.employeeWorkLogs || [])
    .filter((log) => teamIds.has(log.employeeId) && String(log.date || "").startsWith(portalMonth))
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const teamLogs = selectedActivityDate
    ? monthTeamLogs.filter((log) => log.date === selectedActivityDate)
    : monthTeamLogs;
  const teamLogMinutes = teamLogs.reduce((sum, log) => sum + window.MarketizoCosts.minutes(log), 0);
  setText("leaderActivitySummary", `${teamLogs.length} aktivnosti · ${formatHours(teamLogMinutes / 60)}h`);
  document.getElementById("leaderActivityLogList").innerHTML = teamLogs.length
    ? teamLogs
        .map((log) => {
          const employee = (state.employees || []).find((item) => item.id === log.employeeId);
          const minutes = window.MarketizoCosts.minutes(log);
          return `
          <div class="setup-item activity-log-row">
            <strong>${formatNumber(minutes)} min</strong>
            <span>${escapePortalText(employee?.name || "Zaposleni")} · ${escapePortalText(log.activityName || "Aktivnost")}<br /><b>Klijent: ${escapePortalText(portalWorkClientLabel(log))}</b> · ${formatDate(log.date)}${log.note ? ` · ${escapePortalText(log.note)}` : ""}</span>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema upisanih aktivnosti za ${selectedActivityDate ? "izabrani dan" : "izabrani mesec"}.</div>`;
  const absences = (state.employeeAbsences || [])
    .filter((absence) => teamIds.has(absence.employeeId) && dateRangeKeys(absence.startDate, absence.endDate).some((day) => day.startsWith(portalMonth)))
    .sort((a, b) => new Date(a.startDate) - new Date(b.startDate))
    .slice(0, 8);
  document.getElementById("leaderTeamAbsenceList").innerHTML = absences.length
    ? absences
        .map((absence) => {
          const employee = (state.employees || []).find((item) => item.id === absence.employeeId);
          return `
          <div class="setup-item alert-item ${absence.type === "Bolovanje" ? "danger" : "warn"}">
            <strong>${formatDate(absence.startDate).slice(0, 5)}</strong>
            <span>${escapePortalText(employee?.name || "Zaposleni")} · ${escapePortalText(absence.type)}<br />${formatDate(absence.startDate)} - ${formatDate(absence.endDate)} · ${escapePortalText(absence.status || "")}</span>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">Nema odsustava u ovom mesecu.</div>`;

}

function leaderReportPeople() {
  if (!activeEmployee?.isLeader) return [];
  const isOwnerLeader = activeEmployee.id === "emp-miljan" || activeEmployee.id === "emp-ivana";
  if (isOwnerLeader) return (state.employees || []).filter((employee) => employee.id !== activeEmployee.id && employee.status !== "Neaktivan" && employee.active !== false);
  return (state.employees || []).filter((employee) => employee.leaderId === activeEmployee.id && employee.status !== "Neaktivan" && employee.active !== false);
}

function renderLeaderMeetingsPage() {
  const nav = document.getElementById("leaderMeetingsNav");
  const page = document.getElementById("employeeMeetingsTab");
  if (nav) nav.hidden = !activeEmployee?.isLeader;
  if (!page || !activeEmployee?.isLeader) {
    if (page?.classList.contains("active")) {
      page.classList.remove("active");
      document.getElementById("employeeDashboard")?.classList.add("active");
      document.querySelectorAll("[data-employee-tab]").forEach((item) => item.classList.toggle("active", item.dataset.employeeTab === "employeeDashboard"));
      setText("employeePageTitle", "Dashboard");
    }
    return;
  }

  const people = leaderReportPeople();
  const peopleIds = new Set(people.map((employee) => employee.id));
  const form = document.getElementById("leaderMeetingForm");
  if (form) {
    if (form.dataset.actorId !== activeEmployee.id) {
      form.reset();
      delete form.dataset.noteId;
      form.querySelector('[role="status"]').textContent = "";
      form.dataset.actorId = activeEmployee.id;
    }
    const select = form.elements.employeeId;
    const previous = select.value;
    select.innerHTML = `<option value="">Izaberi zaposlenog</option>${people.map(employee => `<option value="${escapePortalText(employee.id)}">${escapePortalText(employee.name)}</option>`).join("")}`;
    if (peopleIds.has(previous)) select.value = previous;
    if (!form.elements.date.value) form.elements.date.value = currentDateKey();
    form.querySelector('[type="submit"]').disabled = !people.length || form.dataset.saving === "true";
  }
  const employeeInput = document.getElementById("leaderMeetingEmployee");
  const previousEmployee = employeeInput?.value || "";
  if (employeeInput) {
    employeeInput.innerHTML = `<option value="">Svi zaposleni ispod mene</option>${people.map((employee) => `<option value="${escapePortalText(employee.id)}">${escapePortalText(employee.name)}</option>`).join("")}`;
    if (peopleIds.has(previousEmployee)) employeeInput.value = previousEmployee;
  }
  const selectedEmployee = employeeInput?.value || "";
  const selectedDate = document.getElementById("leaderMeetingDate")?.value || "";
  const meetings = (state.employeeOneOnOnes || [])
    .filter((note) => peopleIds.has(note.employeeId))
    .filter((note) => !selectedEmployee || note.employeeId === selectedEmployee)
    .filter((note) => !selectedDate || note.date === selectedDate)
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  setText("leaderMeetingSummary", `${meetings.length} ${meetings.length === 1 ? "sastanak" : "sastanaka"}`);
  setText("leaderMeetingTitle", selectedDate ? `1:1 sastanci · ${formatDate(selectedDate)}` : "Svi 1:1 sastanci");
  setText("leaderMeetingsUpdated", `osveženo ${new Intl.DateTimeFormat("sr-RS", { hour: "2-digit", minute: "2-digit" }).format(new Date())}`);
  const target = document.getElementById("leaderMeetingList");
  if (!target) return;
  target.innerHTML = meetings.length
    ? meetings.map((note) => {
        const employee = (state.employees || []).find((item) => item.id === note.employeeId);
        return `<details class="history-record leader-meeting-record">
          <summary><strong>${escapePortalText(employee?.name || "Zaposleni")} · ${escapePortalText(note.title || "1:1 sastanak")}</strong><span>${formatDate(note.date)}</span></summary>
          <p>${escapePortalText(note.note || "Bez beleške").replace(/\n/g, "<br />")}</p>
        </details>`;
      }).join("")
    : `<div class="empty-state">Nema 1:1 sastanaka za izabrane filtere.</div>`;
}

async function refreshLeaderMeetingsFromRemote() {
  if (!activeEmployee?.isLeader || !window.MarketizoRemote?.load) return;
  setText("leaderMeetingsUpdated", "osvežavanje...");
  try {
    const result = await window.MarketizoRemote.load();
    if (result?.payload) {
      const activeId = activeEmployee.id;
      state = loadState(result.payload);
      activeEmployee = (state.employees || []).find((employee) => employee.id === activeId) || activeEmployee;
    }
  } finally {
    renderLeaderMeetingsPage();
  }
}

document.getElementById("leaderMeetingForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.dataset.saving === "true" || !activeEmployee?.isLeader) return;
  const actorId = activeEmployee.id;
  const status = form.querySelector('[role="status"]');
  const button = form.querySelector('[type="submit"]');
  const { employeeId, date, title, note: extraNote } = Object.fromEntries(new FormData(form));
  const answers = [...form.querySelectorAll("#leaderMeetingQuestions details")].flatMap(question => {
    const answer = question.querySelector("textarea").value.trim();
    return answer ? [question.querySelector(".leader-meeting-question-text").textContent + "\n" + answer] : [];
  });
  const note = [...answers, ...(extraNote.trim() ? ["Dodatna beleška\n" + extraNote.trim()] : [])].join("\n\n");
  if (!note) {
    status.textContent = "Upiši bar jedan odgovor ili dodatnu belešku.";
    return;
  }
  if (note.length > 8000) {
    status.textContent = "Skrati zapis na najviše 8.000 znakova.";
    return;
  }
  const request = { id: form.dataset.noteId ||= crypto.randomUUID(), employeeId, date, title, note };
  form.dataset.saving = "true";
  form.inert = true;
  button.disabled = true;
  status.textContent = "Čuvanje…";
  try {
    const response = await fetch("/api/state", {
      method: "POST",
      headers: employeeApiHeaders(),
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({ action: "save-one-on-one", meeting: request }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok || result.meeting?.id !== `one-on-one-${request.id}`) {
      throw new Error(result.error || "Čuvanje nije potvrđeno. Pokušaj ponovo.");
    }
    if (activeEmployee?.id !== actorId) return;
    const meetings = state.employeeOneOnOnes || [];
    state.employeeOneOnOnes = [...meetings.filter(item => item.id !== result.meeting.id), result.meeting];
    form.elements.title.value = "";
    form.elements.note.value = "";
    form.querySelectorAll("#leaderMeetingQuestions textarea").forEach(input => { input.value = ""; });
    delete form.dataset.noteId;
    const filter = document.getElementById("leaderMeetingEmployee");
    if (filter) filter.value = employeeId;
    const dateFilter = document.getElementById("leaderMeetingDate");
    if (dateFilter) dateFilter.value = "";
    status.textContent = "Beleška je sačuvana.";
    renderLeaderMeetingsPage();
  } catch (error) {
    if (activeEmployee?.id === actorId) status.textContent = error.message || "Čuvanje nije potvrđeno. Pokušaj ponovo.";
  } finally {
    delete form.dataset.saving;
    form.inert = false;
    button.disabled = false;
  }
});

function weeklyReportsForLeader() {
  const peopleIds = new Set(leaderReportPeople().map((employee) => employee.id));
  return (state.employeeReports || []).filter((report) => report.isWeeklyQuestionnaire === true && peopleIds.has(report.employeeId) && (report.submittedAt || !weeklyReportingExempt((state.employees || []).find(e => e.id === report.employeeId))));
}

// Required weekly tasks are derived from confirmed state on every refresh.
function weeklyReportingExempt(employee = activeEmployee) {
  return [].concat(employee?.positions || employee?.position || []).some(role => String(role).split(/\s*[/,;|\n]\s*/).some(part => /^snimatelj(?:\s+leader)?$/i.test(part.trim())));
}
function requiredWeeklyTask() {
  if (onDemandReporting()) return null;
  if ([].concat(activeEmployee?.positions || activeEmployee?.position || []).some(role => String(role).split(/\s*[/,;|\n]\s*/).some(part => /^snimatelj(?:\s+leader)?$/i.test(part.trim())))) return null;
  if (typeof window !== "undefined" && window.MarketizoReportGate) return null;
  if (!activeEmployee) return null;
  const today = currentDateKey();
  const weekday = new Date(`${today}T12:00:00`).getDay();
  if (weekday === 0 || weekday === 6) return null;
  const pending = (state.employeeReports || []).filter((report) => report.isWeeklyQuestionnaire === true && report.employeeId === activeEmployee.id && !report.submittedAt)
    .sort((a, b) => String(a.weekKey || "").localeCompare(String(b.weekKey || "")))[0];
  if (pending) return { report: pending };
  const windowInfo = currentWeeklyWindow(new Date(`${today}T12:00:00`));
  const dueDate = today < windowInfo.dueDate ? addDays(windowInfo.dueDate, -7) : windowInfo.dueDate;
  const weekKey = addDays(dueDate, -4);
  if (dueDate < "2026-11-13" || (activeEmployee.startDate && dueDate < activeEmployee.startDate) ||
    (activeEmployee.endDate && dueDate > activeEmployee.endDate)) return null;
  if (!(state.employeeReports || []).some(report => report.isWeeklyQuestionnaire === true &&
    report.employeeId === activeEmployee.id && report.weekKey === weekKey)) {
    return { report: { id: `weekly-report-${activeEmployee.id}-${weekKey}`, weekKey, dueDate } };
  }
  return null;
}

function weeklyDraftKey(reportId) {
  return `marketizoWeeklyDraft:${activeEmployee?.id}:${reportId}`;
}

function saveWeeklyDraft(form) {
  if (!activeEmployee?.id || !form?.dataset.reportId) return;
  try {
    const values = [1, 2, 3, 4, 5].map((index) => String(form.elements[`answer${index}`]?.value || ""));
    localStorage.setItem(weeklyDraftKey(form.dataset.reportId), JSON.stringify(values));
  } catch { /* Keep the in-memory form intact when browser storage is full. */ }
}

function renderRequiredWeeklyTask() {
  const task = requiredWeeklyTask();
  const button = document.getElementById("weeklyTaskButton");
  if (!button) return;
  button.hidden = !task;
  button.textContent = "Popuni nedeljni izveštaj";
}

function openRequiredWeeklyTask() {
  const task = requiredWeeklyTask();
  if (!task || document.querySelector("dialog[open], form[data-work-saving='true'], form[data-saving='true']")) return;
  const form = document.getElementById("weeklyQuestionnaireForm");
  if (!form) return;
  if (form.dataset.reportId !== task.report.id) {
    saveWeeklyDraft(form);
    form.reset();
    form.dataset.reportId = task.report.id;
    try {
      const draft = JSON.parse(localStorage.getItem(weeklyDraftKey(task.report.id)) || "null");
      if (Array.isArray(draft)) [1, 2, 3, 4, 5].forEach((index) => { form.elements[`answer${index}`].value = String(draft[index - 1] || ""); });
    } catch { /* An unavailable draft must not prevent answering. */ }
  }
  setText("weeklyQuestionnaireDeadline", `Obavezno popuni svih pet odgovora do kraja svog radnog vremena ${formatDate(task.report.dueDate || task.report.date)}. Ako je rok prošao, popuni sada.`);
  document.getElementById("weeklyQuestionnaireDialog")?.showModal();
}

function renderWeeklyQuestionnaires() {
  const windowInfo = currentWeeklyWindow(parseDate(currentDateKey()));
  const allReports = weeklyReportsForLeader();
  const period = document.getElementById("employeeWeeklyReportPeriod");
  const periods = [...new Set([windowInfo.weekKey, ...allReports.map(report => report.weekKey).filter(Boolean)])].sort().reverse();
  const selectedPeriod = periods.includes(period?.value) ? period.value : windowInfo.weekKey;
  if (period) {
    const options = periods.map(key => `<option value="${escapePortalText(key)}">${formatDate(key)}</option>`).join("");
    if (period.dataset.options !== options) {
      period.innerHTML = options;
      period.dataset.options = options;
    }
    period.value = selectedPeriod;
  }
  const employeeId = document.getElementById("leaderLiveReportEmployee")?.value;
  const search = (document.getElementById("reportSearch")?.value || "").trim().toLocaleLowerCase("sr-Latn");
  const visibleReports = allReports.filter(report => {
    if (report.weekKey !== selectedPeriod || (employeeId && report.employeeId !== employeeId)) return false;
    const employee = (state.employees || []).find(item => item.id === report.employeeId);
    return !search || [employee?.name, ...(report.answers || [])].some(value =>
      String(value || "").toLocaleLowerCase("sr-Latn").includes(search));
  });
  setText("weeklyReportWeekLabel", selectedPeriod === windowInfo.weekKey ? `${formatDate(windowInfo.weekKey)}–${formatDate(windowInfo.fridayDate)}` : formatDate(selectedPeriod));
  setText("weeklyReportStatus", visibleReports.length ? `${visibleReports.filter(report => report.submittedAt).length}/${visibleReports.length} popunjeno` : "Nema izveštaja");
  const list = document.getElementById("leaderWeeklyReportList");
  if (list) {
    const markup = visibleReports.length ? visibleReports.map((report) => {
      const employee = (state.employees || []).find((item) => item.id === report.employeeId);
      const status = report.acknowledgedAt ? "Pročitano" : report.submittedAt ? "Popunjeno · čeka čitanje" : "Čeka odgovor";
      const answers = report.submittedAt ? `<details class="weekly-answer-details"><summary>Prikaži odgovore</summary>${weeklyQuestions.map((question, index) => `<p><strong>${index + 1}. ${escapePortalText(question)}</strong><br />${escapePortalText(report.answers?.[index] || "")}</p>`).join("")}</details>` : "";
      return `<div class="setup-item weekly-report-row"><strong>${escapePortalText(employee?.name || "Zaposleni")}</strong><span><b>${status}</b>${report.submittedAt ? ` · ${new Intl.DateTimeFormat("sr-RS", { hour: "2-digit", minute: "2-digit" }).format(new Date(report.submittedAt))}` : ""}${answers}${report.submittedAt && !report.acknowledgedAt ? `<button type="button" class="primary-button weekly-report-ack" data-report-id="${escapePortalText(report.id)}">Pročitao/la sam izveštaj</button>` : ""}</span></div>`;
    }).join("") : `<div class="empty-state">Nema izveštaja za izabrane filtere.</div>`;
    if (list.dataset?.markup !== markup) {
      list.innerHTML = markup;
      if (list.dataset) list.dataset.markup = markup;
    }
  }

  renderRequiredWeeklyTask();
}

async function acknowledgeWeeklyQuestionnaire(reportId, button) {
  const actorId = activeEmployee?.id;
  if (!reportId || !actorId || weeklyAcknowledgementInFlight) return;
  weeklyAcknowledgementInFlight = true;
  if (button) { button.disabled = true; button.textContent = "Čuvanje potvrde…"; }
  try {
    const result = await postEmployeeReport({ action: "acknowledgeWeeklyQuestionnaire", reportId, leaderId: actorId });
    if (!result.ok || result.report?.id !== reportId || !result.report?.acknowledgedAt) throw new Error(result.error || "Potvrda nije sačuvana.");
    if (activeEmployee?.id !== actorId) return;
    const report = (state.employeeReports || []).find((item) => item.id === reportId);
    if (report) Object.assign(report, result.report);
    saveState({ remote: false });
    renderLeaderReportStatus();
  } catch (error) {
    showToast("Nije potvrđeno", error?.message || "Pokušaj ponovo.", "danger");
  } finally {
    weeklyAcknowledgementInFlight = false;
    if (button) { button.disabled = false; button.textContent = "Pročitao/la sam izveštaj"; }
  }
}

function syncLeaderReportDate(dateInput, peopleIds, selectedEmployee = "") {
  if (!dateInput) return;
  const actorId = activeEmployee.id;
  if (dateInput.dataset.reportActor !== actorId) {
    dateInput.dataset.reportActor = actorId;
    delete dateInput.dataset.manualDate;
  }
  if (dateInput.dataset.manualDate === "true" && dateInput.value) return;
  const today = currentDateKey();
  const belongs = item => peopleIds.has(item.employeeId) && (!selectedEmployee || item.employeeId === selectedEmployee);
  const latest = items => items.reduce((date, item) =>
    belongs(item) && /^\d{4}-\d{2}-\d{2}$/.test(item.date || "") && item.date <= today && item.date > date ? item.date : date, "");
  const reports = (state.employeeReports || []).filter(report => report.isFinalDailyReport === true && !report.isAutomaticRollup);
  dateInput.value = latest(reports) || latest(state.employeeWorkLogs || []) || today;
}

function renderLeaderReportsPage() {
  const nav = document.getElementById("leaderReportsNav");
  const page = document.getElementById("employeeReportsTab");
  if (nav) nav.hidden = !activeEmployee?.isLeader;
  if (!page || !activeEmployee?.isLeader) {
    if (page?.classList.contains("active")) {
      page.classList.remove("active");
      document.getElementById("employeeDashboard")?.classList.add("active");
      document.querySelectorAll("[data-employee-tab]").forEach((item) => item.classList.toggle("active", item.dataset.employeeTab === "employeeDashboard"));
      setText("employeePageTitle", "Dashboard");
    }
    return;
  }

  const people = leaderReportPeople();
  const peopleIds = new Set(people.map((employee) => employee.id));
  const dateInput = document.getElementById("leaderLiveReportDate");
  const employeeInput = document.getElementById("leaderLiveReportEmployee");
  const previousEmployee = employeeInput?.value || "";
  if (employeeInput) {
    employeeInput.innerHTML = `<option value="">Svi zaposleni ispod mene</option>${people.map((employee) => `<option value="${escapePortalText(employee.id)}">${escapePortalText(employee.name)}</option>`).join("")}`;
    if (peopleIds.has(previousEmployee)) employeeInput.value = previousEmployee;
  }
  const selectedEmployee = employeeInput?.value || "";
  syncLeaderReportDate(dateInput, peopleIds, selectedEmployee);
  const selectedDate = dateInput?.value || currentDateKey();
  const dateNotice = document.getElementById("leaderReportDateNotice");
  if (dateNotice) {
    dateNotice.hidden = dateInput?.dataset.manualDate === "true" || selectedDate === currentDateKey();
    dateNotice.textContent = `Poslednji dostupan pregled: ${formatDate(selectedDate)}`;
  }
  const visiblePeople = selectedEmployee ? people.filter((employee) => employee.id === selectedEmployee) : people;
  const visibleIds = new Set(visiblePeople.map((employee) => employee.id));
  const search = (document.getElementById("reportSearch")?.value || "").trim().toLocaleLowerCase("sr-Latn");
  const logs = (state.employeeWorkLogs || [])
    .filter((log) => visibleIds.has(log.employeeId) && log.date === selectedDate)
    .filter((log) => !search || [
      people.find(employee => employee.id === log.employeeId)?.name,
      log.activityName, portalWorkClientLabel(log), log.note
    ].some(value => String(value || "").toLocaleLowerCase("sr-Latn").includes(search)))
    .sort((a, b) => String(a.createdAt || a.id || "").localeCompare(String(b.createdAt || b.id || "")));
  const totalMinutes = logs.reduce((sum, log) => sum + window.MarketizoCosts.minutes(log), 0);
  setText("leaderLiveReportSummary", `${logs.length} ${logs.length === 1 ? "aktivnost" : "aktivnosti"}`);
  setText("leaderLiveReportMinutes", `${formatNumber(totalMinutes)} min`);
  setText("leaderLiveReportTitle", `${formatDate(selectedDate)} · ${selectedEmployee ? visiblePeople[0]?.name || "Zaposleni" : "ceo tim"}`);
  setText("leaderLiveReportUpdated", `osveženo ${new Intl.DateTimeFormat("sr-RS", { hour: "2-digit", minute: "2-digit" }).format(new Date())}`);

  const target = document.getElementById("leaderLiveReportList");
  if (target) {
    const expanded = new Set([...target.querySelectorAll("details[open]")].map(card => card.dataset.employeeId));
    const markup = logs.length
      ? visiblePeople.map((employee) => {
          const employeeLogs = logs.filter((log) => log.employeeId === employee.id);
          if (!employeeLogs.length) return "";
          const minutes = employeeLogs.reduce((sum, log) => sum + window.MarketizoCosts.minutes(log), 0);
          const expected = expectedMinutesForDate(employee, selectedDate);
          const missing = Math.max(0, expected - minutes);
          return `<details class="leader-report-day" data-employee-id="${escapePortalText(employee.id)}">
            <summary><strong>${escapePortalText(employee.name || "Zaposleni")}</strong> · ${employeeLogs.length} aktivnosti · ${formatHours(minutes / 60)}h</summary>
            <p class="muted">Upisano ${formatNumber(minutes)} od ${formatNumber(expected)} min${missing ? ` · nedostaje ${formatNumber(missing)} min` : " · dnevni fond ispunjen"}</p>
            ${employeeLogs.map((log) => {
              const logMinutes = window.MarketizoCosts.minutes(log);
              return `<div class="setup-item activity-log-row"><strong>${formatNumber(logMinutes)} min</strong><span><b>${escapePortalText(log.activityName || "Aktivnost")}</b><br />Klijent: ${escapePortalText(portalWorkClientLabel(log))}${log.note ? `<br />${escapePortalText(log.note)}` : ""}</span></div>`;
            }).join("")}
          </details>`;
        }).join("")
      : `<div class="empty-state">Za izabrani datum zaposleni još nema sačuvane aktivnosti.</div>`;
    if (target.dataset.markup !== markup) {
      target.innerHTML = markup;
      target.dataset.markup = markup;
      for (const card of target.querySelectorAll("details")) card.open = expanded.has(card.dataset.employeeId) || Boolean(selectedEmployee);
    }
  }

  renderLeaderReportStatus();
}

let clientReviewNotice = { actorId: "", count: 0 };

function reportReadByViewer(report, actorId) {
  return Boolean(report.acknowledgedByViewer?.[actorId] || (report.acknowledgedBy === actorId && report.acknowledgedAt));
}

function unreadDailyReports() {
  const actorId = activeEmployee?.id;
  const peopleIds = new Set(leaderReportPeople().map(employee => employee.id));
  return (state.employeeReports || []).filter(report => peopleIds.has(report.employeeId) &&
    report.isFinalDailyReport === true && !report.isAutomaticRollup && !reportReadByViewer(report, actorId)
  ).sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function updateReportArrival(notice = clientReviewNotice) {
  clientReviewNotice = notice;
  const panel = document.getElementById("reportArrival");
  if (!panel) return;
  const daily = activeEmployee?.isLeader ? unreadDailyReports().length : 0;
  const clients = activeEmployee?.isLeader && notice.actorId === activeEmployee.id ? notice.count : 0;
  const label = document.getElementById("reportArrivalText");
  const message = [daily ? `Dnevni izveštaji: ${daily}` : "", clients ? `Izveštaji o klijentima: ${clients}` : ""].filter(Boolean).join(" · ");
  if (label.textContent !== message) label.textContent = message;
  panel.hidden = !message;
  document.getElementById("openUnreadDailyReports").hidden = !daily;
  document.getElementById("openUnreadClientReports").hidden = !clients;
}

function renderLeaderReportStatus() {
  const nav = document.getElementById("leaderReportsNav");
  const dailyButton = document.getElementById("openLeaderDailyReports");
  const dailyReports = filteredDailyReports();
  const dailyList = document.getElementById("leaderDailyReportList");
  if (dailyList) renderLeaderReportInbox(dailyReports, dailyList);
  if (dailyButton) {
    dailyButton.hidden = !dailyReports.length;
    dailyButton.textContent = `Otvori dnevne izveštaje (${dailyReports.length})`;
  }
  const unreadWeeklyCount = weeklyReportsForLeader().filter((report) => report.submittedAt && !report.acknowledgedAt).length;
  if (nav) nav.textContent = `Izveštaji${unreadWeeklyCount ? ` (${unreadWeeklyCount})` : ""}`;
  renderWeeklyQuestionnaires();
  updateReportArrival();
}

// Report-only reads never replace work entries, balances or an employee's draft.
async function refreshReportInbox(force = false) {
  if (!activeEmployee || reportRefreshInFlight || document.hidden) return;
  if (document.activeElement?.matches?.("input, textarea, select, [contenteditable='true']")) return;
  if (document.querySelector("form[data-saving='true']")) return;
  const openDialog = document.querySelector("dialog[open]");
  if (openDialog && openDialog.id !== "leaderReportsDialog") return;
  const actorId = activeEmployee.id;
  const revision = reportInboxRevision;
  reportRefreshInFlight = true;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch("/api/employee-report", { cache: "no-store", headers: employeeApiHeaders(), signal: controller.signal });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok || !Array.isArray(result.reports)) throw new Error(result.error || "Izveštaji nisu osveženi.");
    // A read started before a confirmation must not undo that confirmation.
    if (activeEmployee?.id !== actorId || revision !== reportInboxRevision) return;
    const changed = JSON.stringify(state.employeeReports) !== JSON.stringify(result.reports);
    if (document.activeElement?.matches?.("input, textarea, select, [contenteditable='true']") || document.querySelector("form[data-saving='true']")) return;
    const currentDialog = document.querySelector("dialog[open]");
    if (currentDialog && currentDialog.id !== "leaderReportsDialog") return;
    if (changed) state.employeeReports = result.reports;
    renderLeaderReportsPage();
  } catch (error) {
    if (force) showToast("Izveštaji nisu osveženi", error?.message || "Pokušaj ponovo.", "warn");
  } finally {
    window.clearTimeout(timer);
    reportRefreshInFlight = false;
  }
}

async function refreshLeaderReportsFromRemote() {
  if (!activeEmployee?.isLeader || document.querySelector("form[data-saving='true']")) return;
  const actorId = activeEmployee.id;
  const revision = reportInboxRevision;
  try {
    const result = await window.MarketizoRemote?.load?.();
    if (result?.payload && activeEmployee?.id === actorId && revision === reportInboxRevision) {
      state = loadState(result.payload);
      activeEmployee = (state.employees || []).find((employee) => employee.id === actorId) || activeEmployee;
      renderLeaderReportsPage();
    }
  } finally {
    await refreshReportInbox(true);
  }
}

window.setInterval(() => { renderMissingTimeAlert(); renderOverdueDailyReport(); renderRequiredWeeklyTask(); refreshReportInbox(); }, 10000);
window.addEventListener("focus", () => { renderMissingTimeAlert(); renderOverdueDailyReport(); renderRequiredWeeklyTask(); refreshReportInbox(); });

async function postEmployeeReport(body) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20000);
  reportInboxRevision += 1;
  try {
    const response = await fetch("/api/employee-report", { method: "POST", headers: employeeApiHeaders(), body: JSON.stringify(body), signal: controller.signal });
    const result = await response.json().catch(() => ({}));
    return { ...result, ok: response.ok && result.ok === true, error: result.error || (response.ok ? "" : `Slanje nije potvrđeno (${response.status}). Odgovori su zadržani; pokušaj ponovo.`) };
  } catch (error) {
    return { ok: false, error: error?.name === "AbortError" ? "Slanje nije potvrđeno na vreme. Odgovori su zadržani; pokušaj ponovo." : "Veza je prekinuta. Odgovori su zadržani; pokušaj ponovo." };
  } finally {
    reportInboxRevision += 1;
    window.clearTimeout(timer);
  }
}

function filteredDailyReports() {
  if (!activeEmployee?.isLeader) return [];
  const peopleIds = new Set(leaderReportPeople().map(employee => employee.id));
  const date = document.getElementById("leaderLiveReportDate")?.value;
  const employeeId = document.getElementById("leaderLiveReportEmployee")?.value;
  const search = (document.getElementById("reportSearch")?.value || "").trim().toLocaleLowerCase("sr-Latn");
  return (state.employeeReports || []).filter(report => {
    if (report.isFinalDailyReport !== true || report.isAutomaticRollup || !peopleIds.has(report.employeeId)) return false;
    if ((date && report.date !== date) || (employeeId && report.employeeId !== employeeId)) return false;
    if (!search) return true;
    const employee = (state.employees || []).find(item => item.id === report.employeeId);
    const workLogs = (state.employeeWorkLogs || []).filter(log => log.employeeId === report.employeeId && log.date === report.date);
    return [employee?.name, report.note, report.positive, report.negative, report.help, ...workLogs.map(portalWorkClientLabel)]
      .some(value => String(value || "").toLocaleLowerCase("sr-Latn").includes(search));
  }).sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function renderLeaderReportInbox(reports, list = document.getElementById("leaderUnreadReportList")) {
  if (!list) return;
  const markup = reports.length ? reports.map((report) => {
    const employee = (state.employees || []).find((item) => item.id === report.employeeId);
    const minutes = Number(report.minutes || Number(report.hours || 0) * 60);
    return `<details class="leader-report-card"${reports.length === 1 ? " open" : ""}><summary><strong>${formatDate(report.date)} · ${escapePortalText(employee?.name || "Zaposleni")}</strong> · ${formatNumber(minutes)} min</summary><div>${escapePortalText(report.note || report.autoSummary || "Bez rezimea")}${report.positive ? `<br /><b>Dobro:</b> ${escapePortalText(report.positive)}` : ""}${report.negative ? `<br /><b>Problemi:</b> ${escapePortalText(report.negative)}` : ""}${report.help ? `<br /><b>Pomoć:</b> ${escapePortalText(report.help)}` : ""}<br />${reportReadByViewer(report, activeEmployee?.id) ? "Pročitano" : `<button class="primary-button leader-report-ack" data-report-id="${escapePortalText(report.id)}" type="button">Pročitao/la sam izveštaj</button>`}</div></details>`;
  }).join("") : '<div class="empty-state">Nema dnevnih izveštaja za izabrane filtere.</div>';
  if (list.dataset?.markup === markup) return;
  list.innerHTML = markup;
  if (list.dataset) list.dataset.markup = markup;
}

async function acknowledgeLeaderReport(reportId, button) {
  if (!reportId || !activeEmployee?.id) return;
  button.disabled = true;
  button.textContent = "Čuvanje...";
  let result = { ok: false, error: "Potvrda nije sačuvana." };
  try {
    result = await postEmployeeReport({ action: "acknowledge", reportId, leaderId: activeEmployee.id });
  } catch (error) {
    result = { ok: false, error: error?.message || "Potvrda nije sačuvana." };
  }
  if (!result.ok) {
    button.disabled = false;
    button.textContent = "Pročitao/la sam izveštaj";
    showToast("Nije potvrđeno", result.error || "Pokušaj ponovo.", "danger");
    return;
  }
  const report = (state.employeeReports || []).find((item) => item.id === reportId);
  if (report) Object.assign(report, result.report || {});
  saveState({ remote: false });
  renderLeaderReportsPage();
  const dialog = document.getElementById("leaderReportsDialog");
  const remaining = dialog?.dataset.unread === "true" ? unreadDailyReports().slice(0, 25) : filteredDailyReports();
  if (dialog?.open && remaining.length) renderLeaderReportInbox(remaining);
  else dialog?.close();
  showToast("Potvrđeno", "Sačuvano je da si pročitao/la izveštaj.", "ok");
}

document.getElementById("employeeLoginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const revision = ++employeeAuthRevision;
  const form = event.currentTarget;
  const formData = new FormData(form);
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "").trim();
  const submitButton = form.querySelector('button[type="submit"]');
  const errorMessage = document.getElementById("employeeLoginError");
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Prijavljivanje...";
  }
  const unlockLoginButton = () => {
    if (!submitButton || !employeeAuthIsCurrent(revision)) return;
    submitButton.disabled = false;
    submitButton.textContent = "Uloguj se";
  };
  // This watchdog is independent from every network/hydration promise below.
  // Even an unexpected stalled promise must never leave the login form locked.
  const loginWatchdog = window.setTimeout(unlockLoginButton, 12500);
  if (errorMessage) errorMessage.hidden = true;
  let response;
  let result = {};
  let authenticatedEmployee = null;
  try {
    response = await fetchEmployeeAuth({ action: "login", email, password });
    result = await response.json().catch(() => ({}));
    if (!employeeAuthIsCurrent(revision)) return;
    if (response.ok && result.employee) {
      authenticatedEmployee = state.employees.find((employee) =>
        employee.id === result.employee.id
      );
      if (!authenticatedEmployee) {
        // Authentication already succeeded. Do not make the employee wait for
        // the multi-megabyte shared state; hydration continues in background.
        authenticatedEmployee = { ...result.employee, status: "Aktivan" };
      }
    }
  } catch (error) {
    result = {
      error: error?.name === "AbortError"
        ? "Prijava traje predugo. Pokušaj ponovo za nekoliko sekundi."
        : "Veza sa bazom trenutno nije dostupna. Proveri internet i pokušaj ponovo.",
    };
  } finally {
    window.clearTimeout(loginWatchdog);
    unlockLoginButton();
  }
  if (!employeeAuthIsCurrent(revision)) return;
  if (!authenticatedEmployee || !result.token) {
    if (errorMessage) {
      errorMessage.textContent = result.error || "Login podaci nisu tačni. Pokušaj ponovo.";
      errorMessage.hidden = false;
    }
    return;
  }
  if (!setEmployeeSession(authenticatedEmployee, result.token, result.expiresAt)) {
    if (errorMessage) {
      errorMessage.textContent = "Pregledač nije uspeo da sačuva prijavu. Ne briši podatke niti nacrte unosa; obrati se administratoru.";
      errorMessage.hidden = false;
    }
    return;
  }
  activeEmployee = authenticatedEmployee;
  if (errorMessage) errorMessage.hidden = true;
  await hydrateOnlineState();
  if (!employeeAuthIsCurrent(revision, result.token)) return;
  activeEmployee = (state.employees || []).find((employee) => employee.id === result.employee.id) || activeEmployee;
  if (window.location.search) window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
  document.getElementById("employeeLoginScreen").hidden = true;
  document.getElementById("employeeApp").hidden = false;
  renderEmployeePortal();
  setupDailyMinuteProgress();
  setupPauseActivityEntry();
  syncPendingWorkLogs({ notify: true });
});

document.querySelectorAll("[data-employee-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-employee-tab]").forEach((item) => item.classList.remove("active"));
    document.querySelectorAll(".client-tab").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    document.getElementById(button.dataset.employeeTab).classList.add("active");
    setText("employeePageTitle", button.textContent);
  });
});

["input", "change"].forEach((type) => {
  document.getElementById("employeePortalMonth")?.addEventListener(type, (event) => {
    const month = event.target.value || currentMonthKey();
    if (month === portalMonth) return;
    portalMonth = month;
    const dateFilter = document.getElementById("portalHoursDateFilter");
    if (dateFilter?.value && !dateFilter.value.startsWith(portalMonth)) dateFilter.value = "";
    renderEmployeePortal();
  });
});

function selectPortalActivityDate(inputId) {
  const date = document.getElementById(inputId)?.value || "";
  const selectedMonth = date.slice(0, 7);
  if (/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date) && selectedMonth !== portalMonth) {
    portalMonth = selectedMonth;
    ["portalHoursDateFilter", "leaderActivityDateFilter"].forEach((id) => {
      const filter = document.getElementById(id);
      if (filter?.value && !filter.value.startsWith(portalMonth)) filter.value = "";
    });
    const monthInput = document.getElementById("employeePortalMonth");
    if (monthInput) monthInput.value = portalMonth;
    renderEmployeePortal();
  } else if (inputId === "leaderActivityDateFilter") renderLeaderPanel();
  else renderPortalHourRows(employeeWorkLogs(portalMonth));
}

["portalHoursDateFilter", "leaderActivityDateFilter"].forEach((id) => {
  ["input", "change"].forEach((type) => document.getElementById(id)?.addEventListener(type, () => selectPortalActivityDate(id)));
});

document.getElementById("portalHoursDateReset")?.addEventListener("click", () => {
  const dateFilter = document.getElementById("portalHoursDateFilter");
  if (dateFilter) dateFilter.value = "";
  renderPortalHourRows(employeeWorkLogs(portalMonth));
});

document.getElementById("leaderActivityDateReset")?.addEventListener("click", () => {
  const dateFilter = document.getElementById("leaderActivityDateFilter");
  if (dateFilter) dateFilter.value = "";
  renderLeaderPanel();
});

document.getElementById("leaderGoalForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const employeeId = String(formData.get("employeeId") || "");
  if (!leaderTeam().some((employee) => employee.id === employeeId)) {
    showToast("Cilj nije dodat", "Možeš dodati cilj samo zaposlenom koji je dodeljen tebi.", "danger");
    return;
  }
  const startDate = String(formData.get("startDate") || "");
  const endDate = String(formData.get("endDate") || "");
  if (startDate > endDate) {
    showToast("Proveri datume", "Početni datum ne može biti posle krajnjeg datuma.", "warn");
    return;
  }
  const submitButton = form.querySelector('button[type="submit"]');
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Čuvanje...";
  }
  let result = { ok: false, error: "Online čuvanje nije uspelo." };
  try {
    const response = await fetch("/api/leader-goal", {
      method: "POST",
      headers: employeeApiHeaders(),
      body: JSON.stringify({
        sessionToken: getEmployeeSession()?.token || "",
        leaderId: activeEmployee.id,
        employeeId,
        category: String(formData.get("category") || "Razvoj"),
        title: String(formData.get("title") || "").trim(),
        target: String(formData.get("target") || "").trim(),
        startDate,
        endDate,
      }),
    });
    result = await response.json().catch(() => ({}));
    result.ok = response.ok && result.ok;
  } catch (error) {
    result = { ok: false, error: error?.message || "Online čuvanje nije uspelo." };
  }
  if (submitButton) {
    submitButton.disabled = false;
    submitButton.textContent = "Dodaj cilj zaposlenom";
  }
  if (!result.ok) {
    showToast("Cilj nije dodat", result.error || "Pokušaj ponovo.", "danger");
    return;
  }
  state.employeeGoals = (state.employeeGoals || []).filter((goal) => goal.id !== result.goal.id);
  state.employeeGoals.unshift(result.goal);
  if (result.notification) {
    state.notifications = (state.notifications || []).filter((notification) => notification.id !== result.notification.id);
    state.notifications.unshift(result.notification);
  }
  saveState({ remote: false });
  form.reset();
  renderEmployeePortal();
  showToast("Cilj dodat", "Zaposleni ga sada vidi i može da ažurira procenat.", "ok");
});

document.getElementById("portalActivitySearch")?.addEventListener("focus", () => {
  renderPortalActivityOptions();
  setPortalActivityOptionsOpen(true);
});

document.getElementById("portalActivitySearch")?.addEventListener("input", () => {
  const activityInput = document.getElementById("portalActivitySearch");
  const activityIdInput = document.getElementById("portalActivityId");
  if (activityIdInput) activityIdInput.value = "";
  const exactActivity = (state.employeeActivities || []).find((activity) =>
    activity.active !== false && normalizedActivitySearch(activity.name) === normalizedActivitySearch(activityInput?.value)
  );
  if (activityIdInput && exactActivity) {
    activityIdInput.value = exactActivity.id;
    activityIdInput.dispatchEvent(new Event("change", { bubbles: true }));
  }
  renderPortalActivityOptions();
  setPortalActivityOptionsOpen(true);
});

document.getElementById("portalActivityOptions")?.addEventListener("click", (event) => {
  const option = event.target.closest("[data-activity-id]");
  if (!option) return;
  const activity = (state.employeeActivities || []).find((item) => item.id === option.dataset.activityId);
  if (!activity) return;
  const activityInput = document.getElementById("portalActivitySearch");
  const activityIdInput = document.getElementById("portalActivityId");
  activityInput.value = activity.name;
  activityIdInput.value = activity.id;
  activityIdInput.dispatchEvent(new Event("change", { bubbles: true }));
  setPortalActivityOptionsOpen(false);
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".activity-combobox")) setPortalActivityOptionsOpen(false);
});

function clearPortalHoursForm(form) {
  const selectedDate = form.elements.date?.value || currentDateKey();
  form.reset();
  ["minutes", "note", "positive", "negative", "clientId", "productionQuantity"].forEach((fieldName) => {
    const field = form.elements[fieldName];
    if (field) field.value = "";
  });
  if (form.elements.date) form.elements.date.value = selectedDate;
  const activitySearch = document.getElementById("portalActivitySearch");
  if (activitySearch) activitySearch.value = "";
  const activityIdInput = document.getElementById("portalActivityId");
  if (activityIdInput) {
    activityIdInput.value = "";
    activityIdInput.dispatchEvent(new Event("change", { bubbles: true }));
  }
  setPortalActivityOptionsOpen(false);
}

function hasFinalDailyReport(date) {
  return (state.employeeReports || []).some((report) => report.employeeId === activeEmployee.id && report.date === date && report.isFinalDailyReport === true && !report.isAutomaticRollup);
}

let dailyRequirementOnline = false;
let dailyRequirementRetryDate = "";

function overdueDailyReportDate() {
  if (["emp-miljan", "emp-ivana"].includes(activeEmployee?.id)) return "";
  if (onDemandReporting()) return "";
  if (typeof window !== "undefined" && window.MarketizoReportGate) return "";
  if (!dailyRequirementOnline || !activeEmployee || document.getElementById("employeeApp")?.hidden) return "";
  const date = previousWorkingDay();
  if (date < "2026-11-11" || (activeEmployee.startDate && date < activeEmployee.startDate) ||
    (activeEmployee.endDate && date > activeEmployee.endDate) || hasFinalDailyReport(date)) return "";
  const absent = employeeAbsences().some(item => item.status === "Odobreno" && item.startDate <= date && date <= item.endDate);
  return absent && !loggedMinutesForDate(date) ? "" : date;
}

function renderOverdueDailyReport() {
  const info = document.getElementById("dailyReportInfoCard");
  if (info) info.hidden = ["emp-miljan", "emp-ivana"].includes(activeEmployee?.id);
  const date = overdueDailyReportDate();
  const button = document.getElementById("overdueDailyReportButton");
  if (button) {
    button.hidden = !date;
    if (date) button.textContent = `Obavezno: dnevni izveštaj za ${formatDate(date)}`;
  }
  if (!date || missingWorkDate() || dailyRequirementRetryDate === date || document.activeElement?.matches?.("input, textarea, select, [contenteditable='true']")) return;
  openDailyReportDialog(date);
}

function openDailyReportDialog(date) {
  if (["emp-miljan", "emp-ivana"].includes(activeEmployee?.id)) return;
  const dialog = document.getElementById("dailyReportDialog");
  const form = document.getElementById("dailyReportForm");
  if (!dialog || !form || !date || hasFinalDailyReport(date) || document.querySelector("dialog[open], form[data-work-saving='true'], form[data-saving='true']")) return;
  if (form.dataset.reportDate !== date || form.dataset.actorId !== activeEmployee.id) form.reset();
  form.dataset.reportDate = date;
  form.dataset.actorId = activeEmployee.id;
  try { const draft = JSON.parse(localStorage.getItem("marketizoDailyDraft:"+activeEmployee.id+":"+date)||"null"); if(draft) for(const key of ["summary","positive","negative","help"]) if(!form.elements[key].value) form.elements[key].value=draft[key]||""; } catch {}
  const required = !missingWorkDate() && date === overdueDailyReportDate() && dailyRequirementRetryDate !== date;
  dialog.dataset.required = String(required);
  document.getElementById("closeDailyReportDialog").hidden = required;
  document.getElementById("dailyReportLater").hidden = required;
  setText("dailyReportDateLabel", `${required ? "Obavezno za prethodni radni dan: " : "Izveštaj za "}${formatDate(date)} · ${formatNumber(loggedMinutesForDate(date))} min evidentiranog rada.`);
  if (!dialog.open) dialog.showModal();
}

function restorePortalHoursForm(form, values) {
  ["date", "minutes", "note", "positive", "negative", "clientId"].forEach((fieldName) => {
    const field = form.elements[fieldName];
    if (field) field.value = values[fieldName] || "";
  });
  const activitySearch = document.getElementById("portalActivitySearch");
  if (activitySearch) activitySearch.value = values.activityName || "";
  const activityIdInput = document.getElementById("portalActivityId");
  if (activityIdInput) {
    activityIdInput.value = values.activityId || "";
    activityIdInput.dispatchEvent(new Event("change", { bubbles: true }));
  }
  window.MarketizoProduction?.restore(form, values.production);
}

function workLogIntentFingerprint(log) {
  return JSON.stringify([log.employeeId, String(log.date || ""), Number(log.minutes), log.activityId, String(log.clientId || ""), String(log.note || ""), log.production || null]);
}

function portalWorkLogRetryId(form, intent) {
  const fingerprint = workLogIntentFingerprint(intent);
  if (form.dataset.retryWorkFingerprint !== fingerprint) {
    const pending = readPendingWorkLogs().find(item => item.workLog.employeeId === intent.employeeId && workLogIntentFingerprint(item.workLog) === fingerprint);
    form.dataset.retryWorkId = pending?.workLog.id || createId();
    form.dataset.retryWorkFingerprint = fingerprint;
  }
  return form.dataset.retryWorkId;
}

function clearPortalWorkRetryId(form) {
  delete form.dataset.retryWorkId;
  delete form.dataset.retryWorkFingerprint;
}

document.getElementById("portalHoursForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.dataset.workSaving === "true") return;
  const formData = new FormData(form);
  const date = String(formData.get("date") || "");
  const typedActivityName = normalizedActivitySearch(document.getElementById("portalActivitySearch")?.value);
  const activity = (state.employeeActivities || []).find((item) => item.id === formData.get("activityId"))
    || (state.employeeActivities || []).find((item) => item.active !== false && normalizedActivitySearch(item.name) === typedActivityName);
  const client = (state.clients || []).find((item) => item.id === formData.get("clientId"));
  const minutes = Math.max(1, parseNumber(formData.get("minutes"), 0));
  if (!activity) {
    alert("Izaberi aktivnost. Admin mora prvo da doda ponuđene aktivnosti.");
    return;
  }
  const isPause = String(activity.name || "").trim().toLowerCase() === "pauza";
  const isInternal = String(activity.category || "").trim().toLowerCase() === "interno";
  if (!isInternal && !client) {
    alert("Izaberi klijenta za kog si radio/la ovu aktivnost.");
    return;
  }
  if (["ostalo", "druge aktivnosti"].includes(String(activity.category || "Ostalo").trim().toLowerCase()) && !String(formData.get("note") || "").trim()) {
    alert("Za Druge aktivnosti obavezno ukratko opiši šta si radio/la.");
    return;
  }
  let production;
  try { production = window.MarketizoProduction?.read(form); } catch (error) { alert(error.message); return; }
  const submittedFormValues = {
    date,
    production,
    activityId: activity.id,
    activityName: activity.name,
    clientId: client?.id || "",
    minutes: String(formData.get("minutes") || ""),
    note: String(formData.get("note") || ""),
    positive: "",
    negative: "",
  };
  const employeeId = activeEmployee.id;
  const submitButton = form.querySelector('button[type="submit"]');
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Čuvanje...";
  }
  const workLog = {
    ...(production ? {production} : {}),
    id: portalWorkLogRetryId(form, { employeeId: activeEmployee.id, date, minutes, activityId: activity.id, clientId: isInternal ? "" : (client?.id || ""), note: formData.get("note"), production }),
    employeeId: activeEmployee.id,
    date,
    hours: Math.round((minutes / 60) * 10000) / 10000,
    minutes,
    activityId: activity.id,
    activityName: activity.name,
    activityCategory: activity.category || "Ostalo",
    clientId: isInternal ? "" : (client?.id || ""),
    clientName: isInternal ? "" : (client?.name || ""),
    type: "Rad",
    note: formData.get("note"),
    positive: "",
    negative: "",
    locked: true,
    submittedAt: new Date().toISOString(),
  };
  const recipientId = reportRecipientId();
  form.dataset.workSaving = "true";
  let locallyQueued = false;
  try {
    queuePendingWorkLog(workLog, recipientId);
    locallyQueued = true;
  } catch (_) {
    // Local storage may be full or blocked. Keep the form and retry ID intact
    // and still attempt the atomic server append; no full-state write is needed.
  }

  // Send the intent immediately. Rendering/caching the complete portal
  // must not delay the request or re-populate the form before acknowledgement.
  form.inert = true;
  let saveResult;
  try { saveResult = await postEmployeeWorkLog(workLog, recipientId); }
  catch (error) { saveResult = { ok: false, retryable: true, error: error?.message }; }
  finally {
    form.inert = false;
    delete form.dataset.workSaving;
    if (submitButton) { submitButton.disabled = false; submitButton.textContent = "Sačuvaj sate"; }
  }
  if (activeEmployee?.id !== employeeId) {
    if (saveResult.ok) removePendingWorkLog(workLog.id);
    return;
  }
  if (!saveResult.ok) {
    if (saveResult.retryable) {
      if (!locallyQueued) {
        restorePortalHoursForm(form, submittedFormValues);
        showToast("Čuvanje nije potvrđeno", "Potvrda sa servera nije stigla, a rezervna kopija na uređaju nije sačuvana. Ne zatvaraj niti osvežavaj formu. Pokušaj ponovo sa istim unosom.", "danger");
        return;
      }
      state.employeeWorkLogs = (state.employeeWorkLogs || []).filter((log) => log.id !== workLog.id);
      state.employeeWorkLogs.unshift(workLog);
      saveState({ remote: false });
      renderEmployeePortal();
      restorePortalHoursForm(form, submittedFormValues);
      showToast(
        saveResult.authRequired ? "Unos čeka novu prijavu" : "Unos čeka slanje",
        saveResult.authRequired
          ? "Sati nisu obrisani. Osveži portal ili se prijavi ponovo i unos će se automatski poslati."
          : "Sati nisu obrisani i biće poslati čim veza sa aplikacijom ponovo bude dostupna.",
        "warn"
      );
      return;
    }
    removePendingWorkLog(workLog.id);
    state.employeeWorkLogs = (state.employeeWorkLogs || []).filter((log) => log.id !== workLog.id);
    saveState({ remote: false });
    renderEmployeePortal();
    restorePortalHoursForm(form, submittedFormValues);
    showToast("Unos nije prihvaćen", saveResult.error || "Osveži stranicu i pokušaj ponovo.", "danger");
    return;
  }
  removePendingWorkLog(workLog.id);
  clearPortalWorkRetryId(form);
  clearPortalHoursForm(form);
  window.MarketizoProduction?.saved(form);
  state.employeeWorkLogs = (state.employeeWorkLogs || []).filter((log) => log.id !== workLog.id);
  state.employeeWorkLogs.unshift(workLog);
  saveState({ remote: false });
  renderEmployeePortal();
  showToast("Uspešno sačuvano", "Sati su uspešno sačuvani u aplikaciji.", "ok");
  if (typeof window !== "undefined") window.MarketizoReportGate?.refresh(true);
  // The obligation coordinator opens only overdue tasks, after confirmed saving.
});

document.getElementById("overdueDailyReportButton")?.addEventListener("click", () => openDailyReportDialog(overdueDailyReportDate()));
document.getElementById("dailyReportDialog")?.addEventListener("cancel", event => {
  if (event.currentTarget.dataset.required === "true" || document.getElementById("dailyReportForm")?.dataset.saving === "true") event.preventDefault();
});

document.getElementById("closeDailyReportDialog")?.addEventListener("click", () => {
  document.getElementById("dailyReportDialog")?.close();
});

document.getElementById("dailyReportLater")?.addEventListener("click", () => {
  document.getElementById("dailyReportDialog")?.close();
  showToast("Izveštaj nije poslat", "Dugme za izveštaj ostaje u delu Vreme za taj datum.", "warn");
});

document.getElementById("dailyReportForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.dataset.saving === "true") return;
  const actorId = activeEmployee?.id;
  const date = form.dataset.reportDate || "";
  const formData = new FormData(form);
  form.dataset.saving = "true";
  form.inert = true;
  const submitButton = form.querySelector('button[type="submit"]');
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Slanje...";
  }
  let result = { ok: false, error: "Online čuvanje nije uspelo." };
  try {
    result = await postEmployeeReport({
      employeeId: activeEmployee.id,
      date,
      action: "submitDaily",
      help: String(formData.get("help") || "").trim(),
      note: String(formData.get("summary") || "").trim(),
      positive: String(formData.get("positive") || "").trim(),
      negative: String(formData.get("negative") || "").trim(),
    });
  } catch (error) {
    result = { ok: false, error: error?.message || "Online čuvanje nije uspelo." };
  }
  delete form.dataset.saving;
  form.inert = false;
  if (submitButton) {
    submitButton.disabled = false;
    submitButton.textContent = "Pošalji lideru";
    renderRequiredWeeklyTask();
  }
  if (activeEmployee?.id !== actorId) return;
  if (!result.ok) {
    const dialog = document.getElementById("dailyReportDialog");
    if (dialog?.dataset.required === "true" && (typeof window === "undefined" || !window.MarketizoReportGate)) {
      dailyRequirementRetryDate = date;
      dialog.dataset.required = "false";
      document.getElementById("closeDailyReportDialog").hidden = false;
      document.getElementById("dailyReportLater").hidden = false;
    }
    showToast("Izveštaj nije poslat", result.error || "Pokušaj ponovo.", "danger");
    return;
  }
  state.employeeReports = (state.employeeReports || []).filter((report) => !(report.employeeId === activeEmployee.id && report.date === date && report.isFinalDailyReport === true));
  state.employeeReports.unshift(result.report);
  try { localStorage.removeItem("marketizoDailyDraft:"+activeEmployee.id+":"+date); } catch {}
  form.reset();
  saveState({ remote: false });
  document.getElementById("dailyReportDialog")?.close();
  renderEmployeePortal();
  if (typeof window !== "undefined") window.MarketizoReportGate?.refresh(true);
  showToast("Izveštaj poslat", "Dnevni izveštaj je sada vidljiv lideru.", "ok");
});

document.getElementById("portalAbsenceForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.dataset.saving === "true") return;
  const formData = new FormData(form);
  const fingerprint = JSON.stringify([activeEmployee.id, ...formData.entries()]);
  if (form.dataset.retryFingerprint !== fingerprint) {
    form.dataset.retryFingerprint = fingerprint;
    form.dataset.retryId = createId();
  }
  const startDate = String(formData.get("startDate") || "");
  const endDate = String(formData.get("endDate") || startDate);
  const existing = state.employeeAbsences.find(item => item.id === form.dataset.retryId);
  const absence = existing || {
    id: form.dataset.retryId,
    employeeId: activeEmployee.id,
    type: formData.get("type"),
    startDate: startDate <= endDate ? startDate : endDate,
    endDate: endDate >= startDate ? endDate : startDate,
    note: formData.get("note"),
    status: "Zatraženo",
    requestedAt: new Date().toISOString(),
  };
  if (!existing) state.employeeAbsences.unshift(absence);
  const button = form.querySelector('button[type="submit"]');
  form.dataset.saving = "true";
  if (button) button.disabled = true;
  try {
    let result;
    try { result = await saveState(); }
    catch (error) { result = { ok: false, error: error?.message }; }
    if (!result?.ok) {
      if (!existing) state.employeeAbsences = state.employeeAbsences.filter(item => item !== absence);
      saveState({ remote: false });
      return showToast("Zahtev nije potvrđen", result?.error || "Forma je zadržana. Pokušaj ponovo.", "danger");
    }
    delete form.dataset.retryId;
    delete form.dataset.retryFingerprint;
    form.reset();
    renderEmployeePortal();
    showToast("Zahtev poslat", "Admin će videti zahtev za odsustvo.", "warn");
  } finally {
    delete form.dataset.saving;
    if (button) button.disabled = false;
  }
});

document.getElementById("ackLateBtn")?.addEventListener("click", async () => {
  const record = (state.employeeLateRecords || []).find(item => item.id === document.getElementById("ackLateBtn").dataset.lateId && item.employeeId === activeEmployee.id);
  if (!record) return;
  if (!(await confirmEmployeeFieldChange(record, "acknowledgedAt", record.acknowledgedAt || new Date().toISOString()))) return;
  document.getElementById("lateAckDialog")?.close();
  showToast("Potvrđeno", "Kašnjenje je potvrđeno.", "ok");
});

document.getElementById("logoutEmployee")?.addEventListener("click", () => {
  employeeAuthRevision++;
  localStorage.removeItem(employeeSessionKey);
  try {
    const adminSession = JSON.parse(localStorage.getItem("marketizoAdminSession") || "null");
    if (adminSession?.role === "operational-admin") localStorage.removeItem("marketizoAdminSession");
  } catch {
    localStorage.removeItem("marketizoAdminSession");
  }
  document.documentElement.classList.remove("employee-session-cached");
  activeEmployee = null;
  document.getElementById("employeeApp").hidden = true;
  document.getElementById("employeeLoginScreen").hidden = false;
  document.getElementById("employeeLoginForm").reset();
});

function openLeaderDailyReports(unread = false) {
  const reports = unread ? unreadDailyReports().slice(0, 25) : filteredDailyReports();
  if (!reports.length || document.querySelector("dialog[open], form[data-work-saving='true']")) return;
  const dialog = document.getElementById("leaderReportsDialog");
  if (!dialog) return;
  dialog.dataset.unread = String(unread);
  renderLeaderReportInbox(reports);
  dialog.showModal();
}
document.getElementById("openLeaderDailyReports")?.addEventListener("click", () => openLeaderDailyReports());
document.getElementById("openUnreadDailyReports")?.addEventListener("click", () => openLeaderDailyReports(true));
for (const id of ["leaderUnreadReportList", "leaderDailyReportList"]) document.getElementById(id)?.addEventListener("click", (event) => {
  const button = event.target.closest?.(".leader-report-ack");
  if (button) acknowledgeLeaderReport(button.dataset.reportId, button);
});
document.getElementById("closeLeaderReportsDialog")?.addEventListener("click", () => {
  document.getElementById("leaderReportsDialog")?.close();
});

document.getElementById("weeklyTaskButton")?.addEventListener("click", openRequiredWeeklyTask);
document.getElementById("weeklyQuestionnaireLater")?.addEventListener("click", () => { if ((typeof window === "undefined" || !window.MarketizoReportGate?.required(document.getElementById("weeklyQuestionnaireForm")?.dataset.reportId))) document.getElementById("weeklyQuestionnaireDialog")?.close(); });
document.getElementById("weeklyQuestionnaireDialog")?.addEventListener("cancel", (event) => {
  if (document.getElementById("weeklyQuestionnaireForm")?.dataset.saving === "true" || (typeof window !== "undefined" && window.MarketizoReportGate?.required(document.getElementById("weeklyQuestionnaireForm")?.dataset.reportId))) event.preventDefault();
});
document.getElementById("weeklyQuestionnaireForm")?.addEventListener("input", (event) => saveWeeklyDraft(event.currentTarget));
document.getElementById("leaderWeeklyReportList")?.addEventListener("click", (event) => {
  const button = event.target.closest?.(".weekly-report-ack");
  if (button) acknowledgeWeeklyQuestionnaire(button.dataset.reportId, button);
});
document.getElementById("weeklyQuestionnaireForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.dataset.saving === "true") return;
  const actorId = activeEmployee?.id;
  const submitButton = form.querySelector('button[type="submit"]');
  const answers = [1, 2, 3, 4, 5].map((index) => String(new FormData(form).get(`answer${index}`) || "").trim());
  if (answers.some((answer) => !answer)) return showToast("Popuni sva pitanja", "Svih pet odgovora su obavezna.", "warn");
  form.dataset.saving = "true";
  form.inert = true;
  submitButton.disabled = true;
  submitButton.textContent = "Slanje...";
  try {
    const result = await postEmployeeReport({ action: "submitWeeklyQuestionnaire", employeeId: activeEmployee.id, reportId: form.dataset.reportId, answers });
    if (!result.ok) throw new Error(result.error || "Izveštaj nije poslat.");
    if (activeEmployee?.id !== actorId) return;
    const report = (state.employeeReports || []).find((item) => item.id === result.report.id);
    if (report) Object.assign(report, result.report);
    else state.employeeReports.unshift(result.report);
    saveState({ remote: false });
    try { localStorage.removeItem(weeklyDraftKey(form.dataset.reportId)); } catch {}
    form.reset();
    document.getElementById("weeklyQuestionnaireDialog")?.close();
    if (typeof window !== "undefined") window.MarketizoReportGate?.refresh(true);
    showToast("Nedeljni izveštaj je poslat", "Lider je obavešten da je upitnik popunjen.", "ok");
  } catch (error) {
    showToast("Izveštaj nije poslat", error?.message || "Pokušaj ponovo.", "danger");
  } finally {
    delete form.dataset.saving;
    form.inert = false;
    submitButton.disabled = false;
    submitButton.textContent = "Pošalji lideru";
    renderRequiredWeeklyTask();
    if (typeof window !== "undefined") window.MarketizoReportGate?.refresh(true);
  }
});

document.getElementById("leaderLiveReportEmployee")?.addEventListener("change", renderLeaderReportsPage);
document.querySelectorAll("[data-report-view]").forEach(button => button.addEventListener("click", () => {
  const selected = button.dataset.reportView;
  const clientSearch = selected === "clients";
  setText("reportSearchLabel", clientSearch ? "Pretraži klijenta" : "Pretraži izveštaje");
  document.getElementById("reportSearch").placeholder = clientSearch ? "Naziv klijenta" : "Zaposleni ili tekst izveštaja";
  document.querySelectorAll("[data-report-view]").forEach(item => {
    const active = item === button;
    item.setAttribute("aria-pressed", String(active));
    item.classList.toggle("primary-button", active);
    item.classList.toggle("secondary-button", !active);
  });
  document.querySelectorAll("[data-report-panel]").forEach(panel => { panel.hidden = panel.dataset.reportPanel !== selected; });
  for (const id of ["dailyReportDateFilter", "leaderLiveReportToday", "leaderLiveReportPreviousWorkday", "leaderLiveReportSummary"]) {
    document.getElementById(id).hidden = selected !== "daily";
  }
  document.getElementById("clientReportWeekFilter").hidden = selected !== "clients";
  document.getElementById("employeeReportWeekFilter").hidden = selected !== "weekly";
}));
document.getElementById("employeeWeeklyReportPeriod")?.addEventListener("change", renderWeeklyQuestionnaires);

document.getElementById("reportSearch")?.addEventListener("input", renderLeaderReportsPage);
document.getElementById("leaderLiveReportDate")?.addEventListener("change", (event) => {
  event.target.dataset.manualDate = event.target.value ? "true" : "";
  renderLeaderReportsPage();
});
document.getElementById("leaderReportsNav")?.addEventListener("click", refreshLeaderReportsFromRemote);
document.getElementById("leaderMeetingEmployee")?.addEventListener("change", renderLeaderMeetingsPage);
document.getElementById("leaderMeetingDate")?.addEventListener("change", renderLeaderMeetingsPage);
document.getElementById("leaderMeetingReset")?.addEventListener("click", () => {
  const employeeInput = document.getElementById("leaderMeetingEmployee");
  const dateInput = document.getElementById("leaderMeetingDate");
  if (employeeInput) employeeInput.value = "";
  if (dateInput) dateInput.value = "";
  renderLeaderMeetingsPage();
});
document.getElementById("leaderMeetingsNav")?.addEventListener("click", refreshLeaderMeetingsFromRemote);
document.getElementById("leaderLiveReportToday")?.addEventListener("click", () => {
  const dateInput = document.getElementById("leaderLiveReportDate");
  if (dateInput) {
    dateInput.value = currentDateKey();
    dateInput.dataset.manualDate = "true";
  }
  renderLeaderReportsPage();
});

document.getElementById("leaderLiveReportPreviousWorkday")?.addEventListener("click", () => {
  const dateInput = document.getElementById("leaderLiveReportDate");
  if (!dateInput) return;
  dateInput.value = previousWorkingDay();
  dateInput.dataset.manualDate = "true";
  const history = document.getElementById("leaderReportWorkHistory");
  if (history) history.open = true;
  renderLeaderReportsPage();
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
});

function syncEmployeeInstallButton() {
  const button = document.getElementById("installEmployeeAppBtn");
  if (!button) return;
  const installed = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  button.hidden = installed;
}

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  syncEmployeeInstallButton();
});

syncEmployeeInstallButton();

document.getElementById("installEmployeeAppBtn")?.addEventListener("click", async () => {
  if (!deferredInstallPrompt) {
    const dialog = document.getElementById("employeeInstallDialog");
    const title = document.getElementById("employeeInstallDialogTitle");
    const steps = document.getElementById("employeeInstallDialogSteps");
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!dialog || !title || !steps) return;
    title.textContent = isIOS ? "Dodaj na početni ekran" : "Instaliraj Marketizo app";
    steps.innerHTML = isIOS
      ? `<div><strong>1</strong><span>Otvori ovu stranicu u <b>Safariju</b>.</span></div>
         <div><strong>2</strong><span>Pritisni dugme <b>Deli</b> pri dnu ekrana.</span></div>
         <div><strong>3</strong><span>Izaberi <b>Dodaj na početni ekran</b>, pa potvrdi sa <b>Dodaj</b>.</span></div>`
      : `<div><strong>1</strong><span>Otvori meni browsera <b>⋮</b>.</span></div>
         <div><strong>2</strong><span>Izaberi <b>Instaliraj aplikaciju</b> ili <b>Dodaj na početni ekran</b>.</span></div>
         <div><strong>3</strong><span>Potvrdi instalaciju. Marketizo će se pojaviti među aplikacijama.</span></div>`;
    dialog.showModal();
    return;
  }
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  syncEmployeeInstallButton();
});

function closeEmployeeInstallGuide() {
  document.getElementById("employeeInstallDialog")?.close();
}

document.getElementById("closeEmployeeInstallDialog")?.addEventListener("click", closeEmployeeInstallGuide);
document.getElementById("confirmEmployeeInstallGuide")?.addEventListener("click", closeEmployeeInstallGuide);
document.getElementById("employeeInstallDialog")?.addEventListener("click", (event) => {
  if (event.target === event.currentTarget) closeEmployeeInstallGuide();
});

document.querySelectorAll("[data-dashboard-section-button]").forEach((button) => {
  button.addEventListener("click", () => {
    const dashboard = document.getElementById("employeeDashboard");
    if (!dashboard) return;
    dashboard.dataset.dashboardSection = button.dataset.dashboardSectionButton;
    document.querySelectorAll("[data-dashboard-section-button]").forEach((item) => {
      item.classList.toggle("active", item === button);
    });
    dashboard.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

document.getElementById("portalGoalList")?.addEventListener("input", (event) => {
  const row = event.target.closest("[data-employee-goal-id]");
  if (!row || event.target.type !== "range") return;
  row.querySelector("output").textContent = `${event.target.value}%`;
});

document.getElementById("portalGoalList")?.addEventListener("click", async (event) => {
  const row = event.target.closest("[data-employee-goal-id]");
  if (!row || event.target.tagName !== "BUTTON") return;
  const goal = (state.employeeGoals || []).find((item) => item.id === row.dataset.employeeGoalId && item.employeeId === activeEmployee.id);
  if (!goal) return;
  const previous = { progress: goal.progress, status: goal.status, completedDate: goal.completedDate };
  goal.progress = Number(row.querySelector('input[type="range"]').value);
  goal.status = goal.progress >= 100 ? "Završeno" : "U toku";
  goal.completedDate = goal.progress >= 100 ? (goal.completedDate || currentDateKey()) : "";
  const result = await saveState();
  if (!result?.ok) {
    Object.assign(goal, previous);
    renderEmployeePortal();
    return showToast("Nije sačuvano", result?.error || "Napredak nije sačuvan. Pokušaj ponovo.", "danger");
  }
  renderEmployeePortal();
  showToast("Napredak sačuvan", `${goal.title}: ${goal.progress}%`, "ok");
});

window.addEventListener("storage", (event) => {
  if (event.key !== (window.MarketizoRemote?.storageKey?.() || "marketizoEmployeeData") || !activeEmployee) return;
  state = loadState();
  renderEmployeePortal();
});

document.querySelectorAll('input[type="date"], input[type="month"]').forEach((input) => {
  input.addEventListener("click", () => input.showPicker?.());
});

setupPasswordToggles();
if (window.location.search) window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
renderLoginHint();
const initialEmployeeSession = getEmployeeSession();
const initialEmployeeAuthRevision = employeeAuthRevision;
showCachedEmployeeSession(initialEmployeeSession);
onlineHydrationPromise = hydrateOnlineState();
(async () => {
  let restored = false;
  if (initialEmployeeSession?.token) {
    await Promise.race([
      onlineHydrationPromise,
      new Promise((resolve) => window.setTimeout(resolve, 500)),
    ]).catch(() => null);
    restored = await restoreEmployeeSession();
    if (restored && employeeAuthIsCurrent(initialEmployeeAuthRevision)) syncPendingWorkLogs({ notify: true });
  }
  if (!restored && employeeAuthIsCurrent(initialEmployeeAuthRevision)) {
    document.documentElement.classList.remove("employee-session-cached");
    document.getElementById("employeeApp").hidden = true;
    document.getElementById("employeeLoginScreen").hidden = false;
  }
  await onlineHydrationPromise.catch(() => null);
  window.MarketizoRemote?.startPolling((payload) => {
    dailyRequirementOnline = true;
    const activeId = activeEmployee?.id;
    state = loadState(payload);
    activeEmployee = (state.employees || []).find((employee) => employee.id === activeId) || activeEmployee;
    if (activeEmployee) renderEmployeePortal();
  });
})().catch(() => {
  if (!employeeAuthIsCurrent(initialEmployeeAuthRevision)) return;
  document.documentElement.classList.remove("employee-session-cached");
  document.getElementById("employeeApp").hidden = true;
  document.getElementById("employeeLoginScreen").hidden = false;
});

// Keep employee navigation functional after portal content is rendered or refreshed.
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-employee-tab]");
  if (!button) return;
  const target = document.getElementById(button.dataset.employeeTab);
  if (!target) return;
  document.querySelectorAll("[data-employee-tab]").forEach((item) => item.classList.toggle("active", item === button));
  document.querySelectorAll(".client-tab").forEach((item) => item.classList.toggle("active", item === target));
  setText("employeePageTitle", button.dataset.employeeTab === "employeeReportsTab" ? "Izveštaji" : button.textContent.trim());
});

window.MarketizoProduction?.attach(document.getElementById("portalHoursForm"), () => ({ employeeId: activeEmployee?.id || "", activityId: document.getElementById("portalActivityId")?.value || "", clientId: document.getElementById("portalClientSelect")?.value || "" }));

document.getElementById('dailyReportForm')?.addEventListener('input', event => {
  const form=event.currentTarget;try{localStorage.setItem('marketizoDailyDraft:'+activeEmployee?.id+':'+form.dataset.reportDate,JSON.stringify(Object.fromEntries(new FormData(form))));}catch{}
});
