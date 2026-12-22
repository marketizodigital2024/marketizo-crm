'use strict';

// A seasonal announcement only. Never writes CRM state or changes time-entry forms.
(() => {
  const version = '2026-12-2027-01-v1';
  const startsAt = Date.parse('2026-12-22T00:00:00+01:00');
  const endsAt = Date.parse('2027-01-19T00:00:00+01:00');
  const title = 'Plan odmora — Decembar / Januar';
  const schedule = [
    ['Do 23.12.', 'Svi rade normalno.'],
    ['24–25.12, 31.12, 01.01. i 06.01.', 'Neradni dani prema Ivaninom rasporedu.'],
    ['28–30.12. rade:', 'Zoran, Luka, Milica, Slađan, Vukašin, Dominik i Vukašin C. Ivana je dostupna od kuće.'],
    ['04–05.01. rade:', 'Nikola, Aleksa, Hazim, Dejan, Atila, Teodora i Luka N.'],
    ['07.01. je radni dan.', 'Oni koji slave Božić mogu raditi do 13h, uz dogovor da ostane dovoljno ljudi.'],
    ['Miljan i Ivana su odsutni:', '04–08.01. i 13–18.01.'],
  ];
  let actor = '', card = null, dialog = null;
  const acknowledged = new Set();
  const key = id => `marketizoHolidayPlan:${version}:${id}`;

  function node(tag, text, attributes = {}) {
    const element = document.createElement(tag);
    if (text !== null) element.textContent = text;
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
  }

  function session() {
    const employeeApp = document.getElementById('employeeApp');
    try {
      const value = JSON.parse(localStorage.getItem(employeeApp ? 'marketizoEmployeeSession' : 'marketizoAdminSession') || 'null');
      if (!value?.token || Number(value.expiresAt || 0) <= Date.now() || employeeApp?.hidden) return null;
      const id = value.employeeId || String(value.email || '').trim().toLowerCase();
      return id ? { id, dashboard: document.getElementById(employeeApp ? 'employeeDashboard' : 'admin') } : null;
    } catch { return null; }
  }

  function hasAcknowledged(id) {
    if (acknowledged.has(id)) return true;
    try { return Boolean(localStorage.getItem(key(id))); } catch { return false; }
  }

  function content() {
    const body = node('div', null, { class: 'holiday-plan-content' });
    const list = node('ul', null);
    for (const [date, text] of schedule) {
      const item = node('li', null);
      item.append(node('strong', date + ' '), node('span', text));
      list.append(item);
    }
    body.append(node('p', 'Decembar 2026. / Januar 2027.', { class: 'holiday-plan-period' }), list,
      node('p', 'Pripremite materijale unapred i organizujte posao za period praznika.', { class: 'holiday-plan-reminder' }));
    return body;
  }

  function clear() {
    if (dialog?.open) dialog.close();
    dialog?.remove();
    card?.remove();
    dialog = card = null;
    actor = '';
  }

  function refresh() {
    const current = session();
    if (Date.now() < startsAt || Date.now() >= endsAt || !current?.dashboard) { clear(); return; }
    if (actor !== current.id) { clear(); actor = current.id; }
    if (!card) {
      card = node('section', null, { class: 'panel holiday-plan-card', 'aria-label': title });
      card.append(node('h2', title), content());
      current.dashboard.prepend(card);
    }
    if (hasAcknowledged(actor)) {
      if (dialog?.open) dialog.close();
      return;
    }
    // Let existing report/signature dialogs finish before presenting this notice.
    if (document.hidden || document.querySelector('dialog[open]')) return;
    if (!dialog) {
      const id = actor;
      dialog = node('dialog', null, { class: 'holiday-plan-dialog', 'aria-labelledby': 'holidayPlanTitle' });
      const heading = node('h2', title, { id: 'holidayPlanTitle', tabindex: '-1' });
      const agree = node('button', 'Slažem se', { class: 'primary-button', type: 'button' });
      dialog.addEventListener('cancel', event => event.preventDefault());
      agree.addEventListener('click', () => {
        // A stale dialog must never acknowledge a different account.
        if (session()?.id !== id) { refresh(); return; }
        acknowledged.add(id);
        try { localStorage.setItem(key(id), new Date().toISOString()); } catch {}
        dialog.close();
      });
      dialog.append(heading, content(), agree);
      document.body.append(dialog);
    }
    dialog.showModal();
    dialog.querySelector('h2').focus();
  }

  const employeeApp = document.getElementById('employeeApp');
  if (employeeApp) new MutationObserver(refresh).observe(employeeApp, { attributes: true, attributeFilter: ['hidden'] });
  // Retry after other dialogs close; also remove an expired plan in an open tab.
  window.setInterval(refresh, 1500);
  window.addEventListener('storage', refresh);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
  refresh();
})();
