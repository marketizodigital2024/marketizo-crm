/* Weekly client review: isolated report API, scoped drafts, no work-log writes. */
(() => {
  let revision = 0;
  let editingReport = null;
  let reports = [], busy = false, saving = false, lastEnsure = 0, lastRead = 0, loadedActor = '', sourceError = '', assignmentPreview = [], assignmentSyncedAt = '';
  const el = id => document.getElementById(id);
  const escape = value => escapePortalText(String(value || ''));
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase();
  const draftKey = report => `marketizoClientWeekly:${activeEmployee?.id}:${report.id}`;
  const weeklyReportingExempt = employee => [].concat(employee?.positions || employee?.position || []).some(role => String(role).split(/\s*[/,;|\n]\s*/).some(part => /^snimatelj(?:\s+leader)?$/i.test(part.trim())));
  const ownPending = () => reports.filter(r => !activeEmployee?.isLeader && activeEmployee?.reportingMode !== 'on_demand' && !weeklyReportingExempt(activeEmployee) && r.employeeId === activeEmployee?.id && !r.submittedAt && r.clients?.length).sort((a, b) => a.date.localeCompare(b.date))[0];
  const canReadTeamReport = report => activeEmployee?.isLeader && report.employeeId !== activeEmployee.id &&
    (report.recipientId === activeEmployee.id || ['emp-miljan', 'emp-ivana'].includes(activeEmployee.id));
  const hasRead = report => Boolean(report.acknowledgedByViewer?.[activeEmployee?.id] ||
    (report.acknowledgedAt && report.acknowledgedBy === activeEmployee?.id));
  const receivedUnread = () => reports.filter(report => canReadTeamReport(report) && report.submittedAt && !hasRead(report))
    .sort((a, b) => a.date.localeCompare(b.date));
  function openReportList() {
    if (!activeEmployee?.isLeader || loadedActor !== activeEmployee.id || document.querySelector('dialog[open]')) return;
    const people = new Map();
    const submitted = reports.filter(report => canReadTeamReport(report) && report.submittedAt)
      .sort((a, b) => b.date.localeCompare(a.date));
    for (const report of submitted) {
      if (!people.has(report.employeeId)) people.set(report.employeeId, []);
      people.get(report.employeeId).push(report);
    }
    const groups = [...people.values()].sort((a, b) => a[0].employeeName.localeCompare(b[0].employeeName, 'sr'));
    el('clientWeeklyInboxList').innerHTML = groups.map(group => `<details class="client-weekly-card"><summary><strong>${escape(group[0].employeeName)}</strong> · ${group.length}</summary>${group.map(report =>
      `<button type="button" class="secondary-button" data-report-id="${escape(report.id)}">${escape(formatDate(report.periodStart))}–${escape(formatDate(report.periodEnd))}${hasRead(report) ? '' : ' · Novo'}</button>`).join('')}</details>`).join('') ||
      '<div class="empty-state">Još nema predatih izveštaja.</div>';
    el('clientWeeklyInboxDialog').showModal();
  }
  async function request(body) {
    const controller = new AbortController(), timer = window.setTimeout(() => controller.abort(), 28000);
    try {
      const response = await fetch('/api/client-weekly-report', { method: body ? 'POST' : 'GET', headers: { ...employeeApiHeaders(), ...(body ? { 'Content-Type': 'application/json' } : {}) }, cache: 'no-store', signal: controller.signal, ...(body ? { body: JSON.stringify(body) } : {}) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {const error=new Error(result.error || 'Izveštaji nisu dostupni.');error.assignmentChanged=result.assignmentChanged===true;throw error;}
      return result;
    } finally { window.clearTimeout(timer); }
  }
  function collect(form, report) {
    return report.clients.map((client, index) => ({ clientId: client.clientId, ...Object.fromEntries(['positive', 'negative', 'help'].map(field => [field, form.elements[`${field}-${index}`]?.value || ''])) }));
  }
  function saveDraft() {
    const form = el('clientWeeklyForm'), report = editingReport?.employeeId===activeEmployee?.id ? editingReport : null;
    if (!report) return;
    try { localStorage.setItem(draftKey(report), JSON.stringify([...new Map([...(JSON.parse(localStorage.getItem(draftKey(report))||'[]')),...collect(form,report)].map(a=>[a.clientId,a])).values()])); } catch { el('clientWeeklyFormStatus').textContent = 'Nacrt nije sačuvan na uređaju. Ostavi ovaj prozor otvoren do slanja.'; }
  }
  function answerHtml(report) {
    return report.clients.map(client => {
      const answer = (report.clientAnswers || []).find(a => a.clientId === client.clientId) || {};
      return `<section class="client-weekly-card"><h3>${escape(client.clientName)}</h3><p><strong>Šta je pozitivno?</strong><br>${escape(answer.positive)}</p><p><strong>Šta je negativno?</strong><br>${escape(answer.negative)}</p><p><strong>Da li treba pomoć?</strong><br>${escape(answer.help)}</p></section>`;
    }).join('');
  }
  function renderHistory() {
    const panel = el('clientWeeklyLeaderPanel'); if (!panel) return;
    panel.hidden = !activeEmployee?.isLeader;
    if (!activeEmployee?.isLeader) return;
    const team = reports.filter(canReadTeamReport);
    const select = el('clientWeeklyPeriod'), previous = select.value;
    const periods = [...new Set(team.map(r => r.periodStart))].sort().reverse();
    select.innerHTML = periods.map(period => `<option value="${escape(period)}">${escape(formatDate(period))}–${escape(formatDate(team.find(r => r.periodStart === period).periodEnd))}</option>`).join('');
    if (periods.includes(previous)) select.value = previous;
    const employeeId = el('leaderLiveReportEmployee')?.value;
    const visible = team.filter(r => r.periodStart === select.value && (!employeeId || r.employeeId === employeeId));
    const submitted = visible.filter(r => r.submittedAt).length;
    el('clientWeeklyTeamStatus').textContent = team.length ? `${submitted}/${visible.length} izveštaja popunjeno · ${visible.filter(r => !r.submittedAt).length} čeka odgovor` : 'Prvi izveštaji stižu od ponedeljka u 12h. Izvor: ClickUp raspodela klijenata.';
    el('clientWeeklyAssignmentStatus').textContent = assignmentSyncedAt ? `ClickUp raspodela proverena: ${new Date(assignmentSyncedAt).toLocaleString('sr-RS')}. Merodavna su osnovna polja (Scenarista, Editor, SMM…).` : 'Proveravamo ClickUp raspodelu…';
    el('clientWeeklyAssignmentList').innerHTML = assignmentPreview.filter(e => e.clients.length).map(e => `<details class="client-weekly-card"><summary>${escape(e.employeeName)} · ${e.clients.length} klijenata</summary><p>${e.clients.map(c => escape(c.clientName)+' ('+escape(c.roles.join(', '))+')').join(' · ')}</p></details>`).join('');
    const search = normalize(el('clientWeeklySearch') ? el('clientWeeklySearch').value : el('reportSearch')?.value || '').trim();
    const selectedClient = el('clientWeeklyClientFilter')?.value || '';
    const selectedRole = el('clientWeeklyRoleFilter')?.value || '';
    const clientSelect = el('clientWeeklyClientFilter');
    if (clientSelect) {
      const clients = new Map([...visible.flatMap(r=>r.clients||[]), ...assignmentPreview.flatMap(e=>e.clients||[])].map(c=>[c.clientId,c.clientName]));
      const options='<option value="">Svi klijenti</option>'+[...clients].sort((a,b)=>a[1].localeCompare(b[1],'sr')).map(([id,name])=>'<option value="'+escape(id)+'">'+escape(name)+'</option>').join('');
      if(clientSelect.dataset.options!==options){clientSelect.innerHTML=options;clientSelect.dataset.options=options;if(clients.has(selectedClient))clientSelect.value=selectedClient;}
    }
    const grouped = new Map();
    for (const report of visible) for (const client of report.clients) {
      const answer = (report.clientAnswers || []).find(a => a.clientId === client.clientId);
      if ((search && !normalize(client.clientName).includes(search)) || (selectedClient && client.clientId!==selectedClient) || (selectedRole && !client.roles.includes(selectedRole))) continue;
      if (!grouped.has(client.clientId)) grouped.set(client.clientId, { name: client.clientName, rows: [] });
      grouped.get(client.clientId).rows.push(`<section class="client-weekly-person"><h4>${escape(report.employeeName)} · ${escape(client.roles.join(', '))}</h4>${answer ? `<p><strong>Pozitivno:</strong> ${escape(answer.positive)}</p><p><strong>Negativno:</strong> ${escape(answer.negative)}</p><p><strong>Pomoć:</strong> ${escape(answer.help)}</p><p class="muted">${hasRead(report) ? 'Pročitano' : 'Popunjeno · čeka čitanje'}</p>` : '<p class="muted">Čeka odgovor zaposlenog.</p>'}</section>`);
    }
    // Leaders are assigned people too; they do not owe a client questionnaire.
    for (const member of assignmentPreview.filter(e=>e.isLeader && (!employeeId||e.employeeId===employeeId))) for (const client of member.clients) {
      if ((search&&!normalize(client.clientName).includes(search))||(selectedClient&&client.clientId!==selectedClient)||(selectedRole&&!client.roles.includes(selectedRole)))continue;
      if(!grouped.has(client.clientId))grouped.set(client.clientId,{name:client.clientName,rows:[]});
      grouped.get(client.clientId).rows.push('<section class="client-weekly-person"><h4>'+escape(member.employeeName)+' · '+escape(client.roles.join(', '))+'</h4><p class="muted">Aktuelna ClickUp dodela · lider ne popunjava pregled klijenata.</p></section>');
    }
    const list = el('clientWeeklyTeamList');
    const openClients = new Set([...list.querySelectorAll('details[open]')].map(card => card.dataset.clientId));
    const markup = grouped.size ? [...grouped.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name, 'sr'))
      .map(([id, group]) => `<details class="client-weekly-card" data-client-id="${escape(id)}"><summary><strong>${escape(group.name)}</strong></summary>${group.rows.join('')}</details>`).join('') : '<div class="empty-state">Nema pregleda za izabrane filtere.</div>';
    if (list.dataset.markup !== markup) {
      list.innerHTML = markup;
      list.dataset.markup = markup;
      for (const card of list.querySelectorAll('details')) card.open = openClients.has(card.dataset.clientId);
    }
  }
  function render(openReport = false, selectedId = '') {
    if (loadedActor !== activeEmployee?.id) {
      for (const id of ['clientWeeklyDialog', 'clientWeeklyReadDialog', 'clientWeeklyInboxDialog']) if (el(id)?.open) el(id).close();
      el('clientWeeklyNotice').hidden = true;
      el('clientWeeklyOpen').hidden = true;
      if (typeof updateReportArrival === 'function') updateReportArrival({ actorId: activeEmployee?.id, count: 0 });
      el('clientWeeklyLeaderPanel').hidden = true;
      return;
    }
    renderHistory();
    const notice = el('clientWeeklyNotice');
    const pending = selectedId ? reports.find(r => r.id === selectedId && r.employeeId === activeEmployee?.id && !r.submittedAt) : ownPending();
    if (!saving && el('clientWeeklyDialog').open && (!pending || JSON.stringify(pending.clients)!==JSON.stringify(editingReport?.clients))) {
      if(document.activeElement?.matches?.('input,textarea,select,[contenteditable="true"]'))return;
      saveDraft();el('clientWeeklyDialog').close();
    }
    notice.hidden = !pending && !sourceError;
    const schedule=pending&&window.MarketizoReportingPolicy?.weeklySchedule(pending.date);
    const obligation=pending&&window.MarketizoReportGate?.pending?.().find(task=>task.id===pending.id);
    const deadline=pending&&(obligation?.dueDate||(schedule?.modern?schedule.dueDate:pending.dueDate||pending.date));
    notice.textContent = sourceError ? `Pregled klijenata: ${sourceError} Pokušaćemo ponovo; spisak nije označen kao prazan.` : pending ? `Obavezno: pregled klijenata za ${formatDate(pending.periodStart)}–${formatDate(pending.periodEnd)}. Rok je ${formatDate(deadline)} ${obligation?.dueTime ? 'u '+obligation.dueTime : schedule?.modern ? 'u 12:00' : 'do kraja radnog vremena'}.` : '';
    const unreadReports = receivedUnread();
    if (typeof updateReportArrival === 'function') updateReportArrival({ actorId: activeEmployee?.id, count: unreadReports.length });
    const openButton = el('clientWeeklyOpen');
    openButton.hidden = !pending;
    openButton.textContent = pending ? 'Popuni pregled klijenata' : 'Pročitaj pregled klijenata';
    if (!openReport || saving || document.querySelector('dialog[open], form[data-saving="true"], form[data-work-saving="true"]')) return;
    if (pending) {
      const form = el('clientWeeklyForm');
      if (form.dataset.reportId !== pending.id || form.dataset.actorId !== activeEmployee.id || form.dataset.clients !== JSON.stringify(pending.clients)) {
        form.dataset.reportId = pending.id; form.dataset.actorId = activeEmployee.id;form.dataset.clients=JSON.stringify(pending.clients);editingReport=JSON.parse(JSON.stringify(pending));
        el('clientWeeklyPeriodLabel').textContent = `${formatDate(pending.periodStart)}–${formatDate(pending.periodEnd)} · stanje raspodele: ${new Date(pending.assignmentSyncedAt).toLocaleString('sr-RS')}`;
        el('clientWeeklyFields').innerHTML = pending.clients.map((client, index) => `<section class="client-weekly-card"><h3>${escape(client.clientName)}</h3>${[['positive', 'Šta je pozitivno?'], ['negative', 'Šta je negativno?'], ['help', 'Da li ti treba pomoć sa nečim?']].map(([field,label]) => `<label>${label}<textarea name="${field}-${index}" rows="2" maxlength="1600" required placeholder="Kratak odgovor je dovoljan."></textarea></label>`).join('')}</section>`).join('');
        try {
          const draft = JSON.parse(localStorage.getItem(draftKey(pending)) || '[]');
          pending.clients.forEach((client, index) => { const answer = draft.find(a => a.clientId === client.clientId); for (const field of ['positive','negative','help']) form.elements[`${field}-${index}`].value = answer?.[field] || ''; });
        } catch { /* Keep the blank form usable if local draft storage is unavailable. */ }
        el('clientWeeklyFormStatus').textContent = '';
      }
      el('clientWeeklyLater').hidden = Boolean(window.MarketizoReportGate?.required(pending.id));
      el('clientWeeklyDialog').showModal();
    }
  }

  async function refresh(force = false) {
    if (!activeEmployee?.id || busy || saving || document.hidden) return;
    const actor = activeEmployee.id;
    if (loadedActor !== actor) { reports = []; assignmentPreview = []; assignmentSyncedAt = ''; loadedActor = actor; lastEnsure = lastRead = 0; sourceError = ''; }
    if (!force && Date.now() - lastRead < 30000) return render();
    if (document.activeElement?.matches?.('input,textarea,select,[contenteditable="true"]')) return;
    busy = true;
    const readRevision = revision;
    try {
      const result = await request();
      if (activeEmployee?.id !== actor || saving || revision !== readRevision) return;
      reports = result.reports; lastRead = Date.now();
      if (Date.now() - lastEnsure > 60000) {
        try {
          const ensured = await request({ action: 'ensure' });
          if (activeEmployee?.id !== actor || saving || revision !== readRevision) return;
          reports = ensured.reports; assignmentPreview = ensured.assignmentPreview || []; assignmentSyncedAt = ensured.syncedAt || ''; lastEnsure = Date.now(); sourceError = '';
        } catch (error) { sourceError = error.message; }
      }
      render();
    } catch (error) { sourceError = error.name === 'AbortError' ? 'Veza nije odgovorila na vreme.' : error.message; render(); }
    finally { busy = false; }
  }
  window.MarketizoClientReports = { syncActor: () => { if(loadedActor!==activeEmployee?.id)render(); }, open: async id => { await refresh(true); render(true, id); } };
  el('clientWeeklyOpen').addEventListener('click', () => render(true));
  el('openUnreadClientReports')?.addEventListener('click', openReportList);
  el('openClientReportList').addEventListener('click', openReportList);
  el('clientWeeklyInboxClose').addEventListener('click', () => el('clientWeeklyInboxDialog').close());
  el('clientWeeklyInboxList').addEventListener('click', event => {
    const id = event.target.closest('[data-report-id]')?.dataset.reportId;
    const report = reports.find(item => item.id === id && item.submittedAt && canReadTeamReport(item));
    if (!report) return;
    const dialog = el('clientWeeklyReadDialog');
    dialog.dataset.reportId = report.id;
    el('clientWeeklyReadTitle').textContent = `${report.employeeName} · Izveštaj o klijentima`;
    el('clientWeeklyReadPeriod').textContent = `${formatDate(report.periodStart)}–${formatDate(report.periodEnd)}`;
    el('clientWeeklyReadContent').innerHTML = answerHtml(report);
    el('clientWeeklyReadAck').hidden = hasRead(report);
    el('clientWeeklyInboxDialog').close();
    dialog.showModal();
  });
  el('clientWeeklyReadDialog').addEventListener('close', openReportList);
  el('clientWeeklyLater').addEventListener('click', () => { if (!saving && !window.MarketizoReportGate?.required(editingReport?.id)) el('clientWeeklyDialog').close(); });
  el('clientWeeklyReadLater').addEventListener('click', () => { if (!saving) el('clientWeeklyReadDialog').close(); });
  el('clientWeeklyForm').addEventListener('input', saveDraft);
  el('clientWeeklyForm').addEventListener('submit', async event => {
    event.preventDefault(); if (saving) return;
    const form = event.currentTarget, actor = activeEmployee?.id;
    const report = editingReport?.id===form.dataset.reportId && editingReport.employeeId===actor ? editingReport : null;
    if (!report || !form.reportValidity()) return;
    saveDraft(); revision += 1; saving = true; form.dataset.saving = 'true'; form.inert = true;
    const button = el('clientWeeklySubmit'); button.disabled = true; button.textContent = 'Slanje…';
    try {
      const result = await request({ action: 'submit', reportId: report.id, clients: report.clients, answers: collect(form, report) });
      if (activeEmployee?.id !== actor) return;
      if (!result.report?.submittedAt || result.report.id !== report.id) throw new Error('Slanje nije potvrđeno. Pokušaj ponovo.');
      reports = result.reports;
      try { localStorage.removeItem(draftKey(report)); } catch {}
      el('clientWeeklyDialog').close(); form.dataset.reportId = ''; form.reset();
    } catch (error) { el('clientWeeklyFormStatus').textContent = `Nije poslato. Odgovori su zadržani. ${error.message}`;if(error.assignmentChanged){try{const refreshed=await request({action:'ensure'});if(activeEmployee?.id===actor){reports=refreshed.reports;lastEnsure=Date.now();}}catch{ /* Keep the existing draft and form if refresh fails. */ }} }
    finally { revision += 1; saving = false; delete form.dataset.saving; form.inert = false; button.disabled = false; button.textContent = 'Pošalji lideru'; render(); window.MarketizoReportGate?.refresh(true); }
  });
  el('clientWeeklyReadAck').addEventListener('click', async () => {
    if (saving) return;
    const dialog = el('clientWeeklyReadDialog'), id = dialog.dataset.reportId, actor = activeEmployee?.id, button = el('clientWeeklyReadAck');
    revision += 1; saving = true; button.disabled = true; button.textContent = 'Čuvanje potvrde…';
    try {
      const result = await request({ action: 'acknowledge', reportId: id });
      if (activeEmployee?.id !== actor) return;
      if (result.report?.id !== id || !result.report.acknowledgedAt) throw new Error('Potvrda nije sačuvana.');
      reports = result.reports; dialog.close();
    } catch (error) { showToast('Nije potvrđeno', error.message, 'danger'); }
    finally { revision += 1; saving = false; button.disabled = false; button.textContent = 'Pročitao/la sam izveštaj'; render(); }
  });
  for (const id of ['clientWeeklyDialog', 'clientWeeklyReadDialog']) {
    el(id).addEventListener('cancel', event => { if (saving || (id === 'clientWeeklyDialog' && window.MarketizoReportGate?.required(editingReport?.id))) event.preventDefault(); });
    el(id).addEventListener('close', () => window.setTimeout(render, 0));
  }
  el('reportSearch')?.addEventListener('input', renderHistory);
  el('clientWeeklySearch')?.addEventListener('input', renderHistory);
  el('clientWeeklyClientFilter')?.addEventListener('change', renderHistory);
  el('clientWeeklyRoleFilter')?.addEventListener('change', renderHistory);
  el('leaderLiveReportEmployee')?.addEventListener('change', renderHistory);
  el('clientWeeklyPeriod').addEventListener('change', renderHistory);
  window.setInterval(() => { if (!activeEmployee) return; render(); refresh(); }, 10000);
  window.addEventListener('focus', () => refresh(true));
  refresh();
})();
