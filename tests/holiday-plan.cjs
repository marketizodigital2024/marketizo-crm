'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/../holiday-plan.js', 'utf8');

function fixture({ admin = false, date = '2026-12-22T09:00:00Z', storage = new Map(), blocked = false } = {}) {
  let now = Date.parse(date), tick, observer;
  const events = {}, elements = [];
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.events = {}; this.hidden = false; this.open = false; elements.push(this); }
    setAttribute(key, value) { this[key] = value; }
    append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } }
    prepend(n) { n.parent = this; this.children.unshift(n); }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(n => n !== this); this.parent = null; }
    addEventListener(type, fn) { this.events[type] = fn; }
    showModal() { this.open = true; }
    close() { this.open = false; }
    focus() { this.focused = true; }
    querySelector(tag) { return this.children.find(n => n.tag === tag); }
  }
  const app = new Element('app'), dashboard = new Element('dashboard'), body = new Element('body');
  const sessionKey = admin ? 'marketizoAdminSession' : 'marketizoEmployeeSession';
  const login = id => storage.set(sessionKey, JSON.stringify({ employeeId: id, email: `${id}@example.invalid`, token: `token-${id}`, expiresAt: Date.parse('2027-02-01') }));
  const document = { body, hidden: false,
    createElement: tag => new Element(tag),
    getElementById: id => id === 'employeeApp' ? (admin ? null : app) : ['admin', 'employeeDashboard'].includes(id) ? dashboard : null,
    querySelector: () => elements.find(n => n.tag === 'dialog' && n.open) || null,
    addEventListener(type, fn) { events[type] = fn; },
  };
  login('a');
  vm.runInNewContext(source, {
    document,
    localStorage: { getItem: key => storage.get(key) || null, setItem(key, value) { if (blocked) throw Error('Storage full'); storage.set(key, value); } },
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } },
    MutationObserver: class { constructor(fn) { observer = fn; } observe() {} },
    window: { setInterval(fn) { tick = fn; }, addEventListener(type, fn) { events[type] = fn; } },
  });
  return { app, dashboard, body, storage, login, events, document, refresh: () => tick(), observe: () => observer(),
    setDate: date => { now = Date.parse(date); },
    dialog: () => body.children.find(n => n.tag === 'dialog'),
    agree() { const d = this.dialog(); d.children.find(n => n.tag === 'button').events.click(); },
    text: element => [element.textContent || '', ...element.children.map(n => [n.textContent || '', ...n.children.map(c => c.textContent || '')].join(' '))].join(' '),
  };
}

for (const admin of [false, true]) {
  const f = fixture({ admin });
  assert.equal(f.dashboard.children.length, 1);
  assert.equal(f.dialog().open, true);
  assert.equal(f.dialog().querySelector('h2').focused, true);
  let prevented = false; f.dialog().events.cancel({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true, 'Escape does not bypass acknowledgement');
  f.agree(); assert.equal(f.dialog().open, false);
  f.refresh(); assert.equal(f.dialog().open, false);
  assert.equal(f.dashboard.children.length, 1, 'Dashboard retains the full plan after agreement');
  const reload = fixture({ admin, storage: f.storage });
  assert.equal(reload.dialog(), undefined, 'Acknowledgement survives reload for that account');
  assert.equal(reload.dashboard.children.length, 1);
  f.login('b'); f.refresh(); assert.equal(f.dialog().open, true, 'Another account must acknowledge separately');
  f.setDate('2027-01-18T22:59:59Z'); f.refresh(); assert.equal(f.dashboard.children.length, 1);
  f.setDate('2027-01-18T23:00:00Z'); f.refresh();
  assert.equal(f.dashboard.children.length, 0, 'Plan disappears at midnight 19 January in Vienna');
  assert.equal(f.dialog(), undefined);
}

let f = fixture({ date: '2026-12-21T22:59:59Z' });
assert.equal(f.dashboard.children.length, 0);
f.setDate('2026-12-21T23:00:00Z'); f.refresh(); assert.equal(f.dialog().open, true);
f.app.hidden = true; f.observe(); assert.equal(f.dialog(), undefined, 'Logout removes notice');
f.app.hidden = false; f.observe(); assert.equal(f.dialog().open, true);
f = fixture({ blocked: true }); f.agree(); f.refresh(); assert.equal(f.dialog().open, false, 'Storage failure retains in-tab acknowledgement');
f = fixture(); f.dialog().close();
const original = f.document.querySelector;
f.document.querySelector = () => ({ open: true }); f.refresh(); assert.equal(f.dialog().open, false, 'Wait for existing report dialogs');
f.document.querySelector = original; f.refresh(); assert.equal(f.dialog().open, true);
f.login('b'); f.agree(); assert.equal(f.dialog().open, true, 'Stale account dialog cannot acknowledge the new account');
assert.equal([...f.storage.keys()].filter(k => k.startsWith('marketizoHolidayPlan:')).length, 0);

for (const page of ['employee-login.html', 'index.html']) {
  const html = fs.readFileSync(__dirname + '/../' + page, 'utf8');
  assert.match(html, /holiday-plan\.js\?v=20261222-1/);
  assert.match(html, /holiday-plan\.css\?v=20261222-1/);
}
assert.doesNotMatch(source, /fetch\(|saveState\(|innerHTML/);
console.log('PASS holiday plan: employee/admin login, agreement, account isolation, persistent dashboard, dialog queue, logout, storage failures and Vienna expiry boundaries');
