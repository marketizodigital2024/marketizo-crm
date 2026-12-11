(function () {
  function storageKey() {
    const path = String(window.location.pathname || "");
    const portal = /(?:^|\/)employee-login(?:\.html)?$/.test(path) ? "employee"
      : /(?:^|\/)client-login(?:\.html)?$/.test(path) ? "client" : "admin";
    let session = null;
    try { session = JSON.parse(localStorage.getItem(portal === "employee" ? "marketizoEmployeeSession" : portal === "client" ? "marketizoClientSession" : "marketizoAdminSession") || "null"); } catch {}
    return `marketizoStateV2:${portal}:${session?.role || portal}:${session?.employeeId || session?.clientId || "anonymous"}`;
  }
  let configured = false;
  let online = false;
  let lastError = "";
  let saveTimer = null;
  let saveInFlight = false;
  let pendingPayload = null;
  let pendingBasePayload = null;
  let pendingWaiters = [];
  let lastUpdatedAt = "";
  let lastServerPayload = null;
  let lastViewPayload = null;
  let pollTimer = null;
  let pollCallback = null;
  let pollInFlight = false;
  let deferredRemoteState = null;
  const stateChannel = typeof BroadcastChannel === "function" ? new BroadcastChannel("marketizo-crm-state-v1") : null;

  function clone(value) {
    if (value === undefined) return undefined;
    return JSON.parse(JSON.stringify(value));
  }

  function accessHeaders(extra = {}) {
    const path = String(window.location.pathname || "");
    const keys = /(?:^|\/)employee-login(?:\.html)?$/.test(path)
      ? ["marketizoEmployeeSession"]
      : /(?:^|\/)client-login(?:\.html)?$/.test(path)
        ? ["marketizoClientSession"]
        : ["marketizoAdminSession"];
    let session = null;
    for (const key of keys) {
      try {
        const candidate = JSON.parse(localStorage.getItem(key) || "null");
        if (candidate?.token && Number(candidate.expiresAt || 0) > Date.now()) {
          session = candidate;
          break;
        }
      } catch {}
    }
    return { ...extra, ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}) };
  }

  function isLocalFile() {
    return window.location.protocol === "file:";
  }

  // This is an optional browser snapshot, never the durable pending-work queue.
  const MAX_CACHE_CHARS = 512 * 1024;
  let cacheUnavailable = false;

  function setLocal(payload) {
    if (cacheUnavailable) return false;
    try {
      const safe = { ...(payload || {}) };
      if (Array.isArray(safe.employees)) safe.employees = safe.employees.map(({ password, ...employee }) => employee);
      if (Array.isArray(safe.clients)) safe.clients = safe.clients.map(({ loginPassword, ...client }) => client);
      const serialized = JSON.stringify(safe);
      // Large state remains in memory and on the server. Do not fill localStorage
      // or disturb legacy recovery snapshots, sessions, or pending work.
      if (serialized.length > MAX_CACHE_CHARS) return false;
      localStorage.setItem(storageKey(), serialized);
      return true;
    } catch (error) {
      // A full/disabled browser store must never block online reads or saves.
      // Avoid retrying a synchronous failing write on every poll and save.
      cacheUnavailable = true;
      return false;
    }
  }

  function userIsEditing() {
    const active = document.activeElement;
    return Boolean(active && active.matches?.("input, textarea, select, [contenteditable='true']"))
      || Boolean(document.querySelector?.("dialog[open], form[data-saving='true'], body.employee-editor-open"));
  }

  function applyRemoteState(payload, updatedAt) {
    lastUpdatedAt = updatedAt || lastUpdatedAt;
    lastServerPayload = clone(payload);
    lastViewPayload = clone(payload);
    setLocal(payload);
    pollCallback?.(clone(payload), lastUpdatedAt);
  }

  function queueOrApplyRemoteState(payload, updatedAt) {
    if (userIsEditing() || saveInFlight || pendingPayload) {
      deferredRemoteState = { payload: clone(payload), updatedAt };
      return;
    }
    deferredRemoteState = null;
    applyRemoteState(payload, updatedAt);
  }

  function sameValue(left, right) {
    return JSON.stringify(left) === JSON.stringify(right);
  }

  function mergeChanges(base, desired, latest) {
    if (sameValue(desired, base)) return clone(latest);
    if (Array.isArray(base) && Array.isArray(desired) && Array.isArray(latest)) {
      const idArrays = [...base, ...desired, ...latest].every((item) => item && typeof item === "object" && !Array.isArray(item) && item.id);
      if (!idArrays) return clone(desired);
      const baseById = new Map(base.map((item) => [item.id, item]));
      const desiredById = new Map(desired.map((item) => [item.id, item]));
      const latestById = new Map(latest.map((item) => [item.id, item]));
      baseById.forEach((item, id) => {
        if (!desiredById.has(id)) latestById.delete(id);
      });
      desiredById.forEach((item, id) => {
        const baseItem = baseById.get(id);
        if (!baseItem) latestById.set(id, clone(item));
        else if (!sameValue(item, baseItem)) latestById.set(id, mergeChanges(baseItem, item, latestById.get(id) || baseItem));
      });
      const desiredOrder = desired.map((item) => item.id);
      return [...latestById.values()].sort((left, right) => {
        const leftIndex = desiredOrder.indexOf(left.id);
        const rightIndex = desiredOrder.indexOf(right.id);
        if (leftIndex < 0 && rightIndex < 0) return 0;
        if (leftIndex < 0) return 1;
        if (rightIndex < 0) return -1;
        return leftIndex - rightIndex;
      });
    }
    if (base && desired && latest && typeof base === "object" && typeof desired === "object" && typeof latest === "object" && !Array.isArray(base) && !Array.isArray(desired) && !Array.isArray(latest)) {
      const merged = clone(latest);
      new Set([...Object.keys(base), ...Object.keys(desired)]).forEach((key) => {
        if (!Object.prototype.hasOwnProperty.call(desired, key)) {
          if (Object.prototype.hasOwnProperty.call(base, key)) delete merged[key];
          return;
        }
        merged[key] = mergeChanges(base[key], desired[key], latest[key]);
      });
      return merged;
    }
    return clone(desired);
  }

  async function load(options = {}) {
    if (isLocalFile()) {
      configured = false;
      online = false;
      return { configured, online, payload: null, localOnly: true };
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(`/api/state?compact=1&ts=${Date.now()}`, { cache: "no-store", signal: controller.signal, headers: accessHeaders() });
      const data = await response.json().catch(() => ({}));
      configured = Boolean(data.configured);
      online = configured && response.ok && !data.error;
      lastError = data.error || "";
      if (data.payload && typeof data.payload === "object") {
        lastUpdatedAt = data.updatedAt || lastUpdatedAt;
        lastServerPayload = clone(data.payload);
        if (options.writeLocal !== false) { lastViewPayload = clone(data.payload); setLocal(data.payload); }
        return { configured, online, payload: clone(data.payload), updatedAt: data.updatedAt || "" };
      }
      return { configured, empty: Boolean(data.empty), online, payload: null, error: lastError };
    } catch (error) {
      configured = false;
      online = false;
      lastError = error?.message || "Online baza nije dostupna.";
      return { configured, online, payload: null, error: lastError };
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function flush() {
    if (!pendingPayload || isLocalFile()) return { ok: true, localOnly: isLocalFile() };
    if (saveInFlight) return;
    saveInFlight = true;
    let basePayload = clone(lastServerPayload || {});
    let payload = clone(mergeChanges(pendingBasePayload || basePayload, pendingPayload, basePayload));
    const waiters = pendingWaiters;
    pendingPayload = null;
    pendingBasePayload = null;
    pendingWaiters = [];
    let result = { ok: false, error: "Online čuvanje nije uspelo." };
    try {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const response = await fetch("/api/state", {
          method: "PUT",
          headers: accessHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ compact: true, patch: window.MarketizoStatePatch.create(basePayload, payload), baseUpdatedAt: lastUpdatedAt,
            deletedIds: Object.fromEntries(["clients", "employees", "employeeWorkLogs", "employeeAbsences", "employeeActivities"].map((key) => {
              const desiredIds = new Set((payload[key] || []).map((item) => item.id));
              return [key, (basePayload[key] || []).filter((item) => !desiredIds.has(item.id)).map((item) => item.id)];
            })),
          }),
        });
        const data = await response.json().catch(() => ({}));
        configured = Boolean(data.configured);
        online = configured && response.ok && !data.error;
        lastError = data.error || "";
        if (response.status === 409 && data.conflict && attempt < 3) {
          const latest = await load({ writeLocal: false });
          if (!latest.payload) break;
          payload = clone(mergeChanges(basePayload, payload, latest.payload));
          basePayload = clone(latest.payload);
          continue;
        }
        if (response.ok && data.updatedAt) {
          lastUpdatedAt = data.updatedAt;
          payload = data.payload || payload;
          lastServerPayload = clone(payload);
          lastViewPayload = clone(payload);
          setLocal(payload);
          stateChannel?.postMessage({ type: "saved", updatedAt: lastUpdatedAt });
          result = { ok: true, error: "", updatedAt: lastUpdatedAt, payload: clone(payload) };
        } else {
          const latest = response.status === 409 ? await load({ writeLocal: false }) : { payload: null };
          if (latest.payload) window.dispatchEvent(new CustomEvent("marketizo-state-conflict", { detail: { message: lastError, payload: latest.payload } }));
          result = { ok: false, error: lastError || `Online čuvanje nije uspelo (${response.status}).` };
        }
        break;
      }
    } catch (error) {
      online = false;
      lastError = error?.message || "Online čuvanje nije uspelo.";
      result = { ok: false, error: lastError };
    } finally {
      waiters.forEach((resolve) => resolve(result));
      saveInFlight = false;
      if (pendingPayload) flush();
    }
    return result;
  }

  function save(payload, options = {}) {
    setLocal(payload);
    if (isLocalFile()) return Promise.resolve({ ok: true, localOnly: true });
    if (!pendingPayload) pendingBasePayload = clone(lastViewPayload || lastServerPayload || {});
    pendingPayload = clone(payload);
    window.clearTimeout(saveTimer);
    const result = new Promise((resolve) => pendingWaiters.push(resolve));
    saveTimer = window.setTimeout(flush, options.immediate === true ? 0 : 350);
    return result;
  }

  async function addActivity(activity) {
    try {
      const response = await fetch("/api/activity-catalog", {
        method: "POST",
        headers: accessHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ activity: { id: activity.id, name: activity.name, category: activity.category } }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) return { ok: false, error: data.error || `Upis aktivnosti nije uspeo (${response.status}).` };
      // Do not advance the whole-state revision from a catalog-only response.
      // A later full-state save must rebase against the latest coworker entries.
      return data;
    } catch (error) {
      return { ok: false, error: error?.message || "Upis aktivnosti nije uspeo." };
    }
  }

  async function postWorkLog(workLog) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/employee-activity", {
        method: "POST", headers: accessHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ workLog, updateReport: false }), signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      return { ...data, ok: response.ok && data.ok === true, error: data.error || (response.ok ? "" : "Upis sati nije potvrđen. Pokušaj ponovo; unos je zadržan.") };
    } catch (error) { return { ok: false, error: error?.name === "AbortError" ? "Čuvanje nije potvrđeno na vreme. Pokušaj ponovo; isti unos neće biti dupliran." : error?.message || "Čuvanje nije potvrđeno." }; }
    finally { window.clearTimeout(timer); }
  }

  async function exportSnapshot(options = {}) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(options.complete ? "/api/backup?inspect=1&download=1" : "/api/state", { cache: "no-store", headers: accessHeaders(), signal: controller.signal });
      const data = await response.json().catch(() => ({}));
      const exported = options.complete ? data.document : data.payload;
      if (!response.ok || !exported) return { ok: false, error: data.error || "Potpun izvoz nije dostupan." };
      // Export must not advance the revision of an unrelated pending edit.
      return { ok: true, payload: exported };
    } catch (error) { return { ok: false, error: error?.message || "Izvoz nije dostupan." }; }
    finally { window.clearTimeout(timer); }
  }

  async function downloadContract(clientId, filename = "ugovor") {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(`/api/client-contract?id=${encodeURIComponent(clientId)}`, { cache: "no-store", headers: accessHeaders(), signal: controller.signal });
      if (!response.ok) { const data = await response.json().catch(() => ({})); return { ok: false, error: data.error || "Preuzimanje ugovora nije uspelo." }; }
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");anchor.href=url;anchor.download=filename;anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { ok: true };
    } catch (error) { return { ok: false, error: error?.message || "Preuzimanje ugovora nije uspelo." }; }
    finally { window.clearTimeout(timer); }
  }

  function startPolling(onPayload, interval = 60000) {
    window.clearInterval(pollTimer);
    if (typeof onPayload !== "function" || isLocalFile()) return;
    pollCallback = onPayload;
    pollTimer = window.setInterval(async () => {
      if (pollInFlight || saveInFlight || pendingPayload || document.hidden || userIsEditing()) return;
      pollInFlight = true;
      const previousUpdatedAt = lastUpdatedAt;
      try {
        const result = await load({ writeLocal: false });
        if (result.payload && result.updatedAt && result.updatedAt !== previousUpdatedAt) {
          queueOrApplyRemoteState(result.payload, result.updatedAt);
        }
      } finally {
        pollInFlight = false;
      }
    }, Math.max(30000, Math.min(300000, Number(interval) || 60000)));
  }

  stateChannel?.addEventListener("message", (event) => {
    const message = event.data || {};
    if (message.type !== "saved" || !message.updatedAt || message.updatedAt === lastUpdatedAt || pollInFlight) return;
    // Reload using this tab's access role; another tab may have broader permissions.
    pollInFlight = true;
    load({ writeLocal: false }).then((result) => {
      if (result.payload) queueOrApplyRemoteState(result.payload, result.updatedAt);
    }).catch(() => {}).finally(() => { pollInFlight = false; });
  });

  document.addEventListener("focusout", () => {
    window.setTimeout(() => {
      if (!deferredRemoteState || userIsEditing() || saveInFlight || pendingPayload) return;
      const pending = deferredRemoteState;
      deferredRemoteState = null;
      applyRemoteState(pending.payload, pending.updatedAt);
    }, 500);
  });

  window.MarketizoRemote = {
    storageKey,
    cache: setLocal,
    adoptBaseline(payload) {
      if (!saveInFlight && !pendingPayload) { lastServerPayload = clone(payload); lastViewPayload = clone(payload); }
    },
    load,
    save,
    startPolling,
    addActivity,
    postWorkLog,
    exportSnapshot,
    downloadContract,
    status() {
      return { configured, online, error: lastError };
    },
  };
})();

