// Copyright (c) 2026 CyberCorvus Limited. All rights reserved.
import '@fontsource/bodoni-moda/latin-500.css';
import '@fontsource/bodoni-moda/latin-ext-500.css';
import '@fontsource/bodoni-moda/latin-500-italic.css';
import '@fontsource/bodoni-moda/latin-ext-500-italic.css';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-ext-400.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-ext-600.css';
import './styles.css';

import { t, setLang, detectLang, getLang, LANGS } from './i18n/index.js';
import { APP, EVENT_TYPES, STATUSES, COCKTAILS, COCKTAIL_NAMES } from './config.js';
import * as S from './store.js';
import { pack, unpack, bookingToWire, wireToBooking, menuToWire, wireToMenu } from './codec.js';
import { qrSvg, qrPng } from './qr.js';
import { hashPin, newSalt, encryptBackup, decryptBackup } from './secure.js';
import { startScanner, scanImageFile } from './scanner.js';
import { $, $$, esc, money, longDate, dayParts, endTime, isoDay, toast, confirmDialog, download, downloadText, copy, icon, isNative, shareText } from './ui.js';

const app = document.getElementById('app');
let officeUnlocked = false;
let hiddenAt = 0;
let cleanup = null; // called before the next screen renders (camera etc.)

// ---------- Theme and language ----------
function applyTheme() {
  document.documentElement.dataset.theme = S.settings.theme || 'auto';
}
setLang(S.settings.lang || detectLang());
applyTheme();

document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (officeUnlocked && hiddenAt && Date.now() - hiddenAt > 2 * 60 * 1000) { officeUnlocked = false; render(); }
});

// ---------- Links ----------
const base = () => S.business().publicUrl.replace(/#.*$/, '');
const bookingLink = async (b) => `${base()}#/import/${await pack(bookingToWire(b))}`;
const menuLink = async (b) => `${base()}#/menu/${await pack(menuToWire(b))}`;

// ---------- Shell ----------
function shell(content, { title, back, tab, help } = {}) {
  const tabs = [
    ['book', '#/', icon.glass, t('nav.book')],
    ['mine', '#/mine', icon.list, t('nav.mine')],
    ...(S.settings.barDevice ? [['office', '#/office', icon.office, t('nav.office')]] : []),
    ['settings', '#/settings', icon.gear, t('nav.settings')],
  ];
  return `
  <a class="skip" href="#main">${esc(t('nav.skip'))}</a>
  <header class="top">
    ${back ? `<a class="icon-btn" href="${back}" aria-label="${esc(t('nav.back'))}">${icon.back}</a>` : '<span class="top-spacer"></span>'}
    ${title ? `<h1 class="top-title">${esc(title)}</h1>` : `<a class="wordmark" href="#/">Private Party Time</a>`}
    ${help ? `<a class="icon-btn" href="#/help?q=${encodeURIComponent(help)}" aria-label="${esc(t('nav.help'))}">${icon.help}</a>` : '<span class="top-spacer"></span>'}
  </header>
  <main id="main" tabindex="-1">${content}</main>
  <nav class="tabs" aria-label="${esc(t('nav.main'))}">
    ${tabs.map(([id, href, ic, label]) => `<a href="${href}" class="tab ${tab === id ? 'on' : ''}" ${tab === id ? 'aria-current="page"' : ''}>${ic}<span>${esc(label)}</span></a>`).join('')}
  </nav>`;
}

// ---------- Router ----------
const routes = [
  [/^\/$/, viewHome],
  [/^\/book\/(\w+)$/, (m) => viewForm(m[1], 'customer')],
  [/^\/card\/(PPT-\w+)$/, (m) => viewCard(m[1])],
  [/^\/mine$/, viewMine],
  [/^\/import\/(.+)$/, (m) => viewImport(m[1])],
  [/^\/menu\/(.+)$/, (m) => viewGuestMenu(m[1])],
  [/^\/office$/, () => office(viewOffice)],
  [/^\/office\/new$/, () => office(viewOfficeNew)],
  [/^\/office\/new\/(\w+)$/, (m) => office(() => viewForm(m[1], 'office'))],
  [/^\/office\/b\/(PPT-\w+)$/, (m) => office(() => viewBooking(m[1]))],
  [/^\/office\/b\/(PPT-\w+)\/menu-qr$/, (m) => office(() => viewMenuQr(m[1]))],
  [/^\/office\/b\/(PPT-\w+)\/qr$/, (m) => office(() => viewBookingQr(m[1]))],
  [/^\/office\/scan$/, () => office(viewScan)],
  [/^\/office\/poster$/, () => office(viewPoster)],
  [/^\/settings$/, viewSettings],
  [/^\/settings\/business$/, () => office(viewBusiness)],
  [/^\/settings\/prices$/, () => office(viewPrices)],
  [/^\/settings\/pin$/, () => office(() => viewPin('change'))],
  [/^\/settings\/backup$/, () => office(viewBackup)],
  [/^\/settings\/restore$/, () => office(viewRestore)],
  [/^\/help$/, viewHelp],
  [/^\/about$/, viewAbout],
  [/^\/licences$/, viewLicences],
  [/^\/privacy$/, () => viewText('privacy')],
  [/^\/terms$/, () => viewText('terms')],
];

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  return { path, query: new URLSearchParams(qs || '') };
}

async function render() {
  if (cleanup) { cleanup(); cleanup = null; }
  $('#toast')?.classList.remove('show');
  const { path } = parseHash();
  for (const [re, fn] of routes) {
    const m = path.match(re);
    if (m) {
      await fn(m);
      if (!S.settings.introSeen && !/^\/(menu|import)\//.test(path)) showIntro();
      return;
    }
  }
  location.hash = '#/';
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

// ---------- Customer: home ----------
function viewHome() {
  const items = S.packages().map((p) => {
    const hrs = p.includedHours === 1 ? t('home.hoursOne', { n: 1 }) : t('home.hours', { n: p.includedHours });
    return `
    <li><a class="menu-item" href="#/book/${p.id}" aria-label="${esc(t('home.choose', { name: t(`pkg.${p.id}.name`) }))}">
      <span class="mi-head"><span class="mi-name">${esc(t(`pkg.${p.id}.name`))}</span><span class="leader" aria-hidden="true"></span>
      <span class="mi-price">${esc(t('home.from', { price: money(p.base + p.minGuests * p.perGuest) }))}</span></span>
      <span class="mi-desc">${esc(t(`pkg.${p.id}.desc`))}</span>
      <span class="mi-meta">${esc(hrs)}, ${esc(t('home.guests', { min: p.minGuests, max: p.maxGuests }))}</span>
    </a></li>`;
  }).join('');

  app.innerHTML = shell(`
    <section class="hero">
      <h2 class="display">${esc(t('home.title'))}</h2>
      <p class="lead">${esc(t('home.lead'))}</p>
    </section>
    <section class="menu-board" aria-labelledby="menu-h">
      <h2 id="menu-h" class="board-title">${esc(t('home.menuTitle'))}</h2>
      <ul class="menu-list">${items}</ul>
    </section>
    <section class="how">
      <h2 class="section-title">${esc(t('home.how'))}</h2>
      <ol class="steps">
        <li>${esc(t('home.step1'))}</li>
        <li>${esc(t('home.step2'))}</li>
        <li>${esc(t('home.step3', { pct: S.business().depositPercent }))}</li>
      </ol>
    </section>`, { tab: 'book' });
}

// ---------- Booking form (customer and office) ----------
function viewForm(pkgId, mode) {
  const p = S.pkg(pkgId);
  if (!p) { location.hash = mode === 'office' ? '#/office/new' : '#/'; return; }
  const d = {
    pkg: p.id, eventType: 'birthday', date: '', start: '19:00', hours: p.includedHours,
    guests: Math.max(p.minGuests, Math.min(40, p.maxGuests)), venue: '', setting: 'unsure', addons: [],
    name: '', email: '', phone: '', notes: '',
  };
  const name = t(`pkg.${p.id}.name`);
  const field = (id, label, input, hint = '') => `
    <div class="field" data-field="${id}"><label for="f-${id}">${esc(label)}</label>${input}
    ${hint ? `<p class="hint" id="h-${id}">${esc(hint)}</p>` : ''}<p class="error" id="e-${id}" aria-live="polite"></p></div>`;
  const stepper = (id, label, value, text) => `
    <div class="field"><span class="label" id="l-${id}">${esc(label)}</span>
      <div class="stepper" role="group" aria-labelledby="l-${id}">
        <button type="button" class="step" data-step="${id}" data-dir="-1" aria-label="${esc(t('form.less'))}">−</button>
        <output id="o-${id}" aria-live="polite">${esc(text(value))}</output>
        <button type="button" class="step" data-step="${id}" data-dir="1" aria-label="${esc(t('form.more'))}">+</button>
      </div><p class="error" id="e-${id}" aria-live="polite"></p></div>`;

  app.innerHTML = shell(`
  <form class="form" novalidate>
    <p class="form-pkg">${esc(t(`pkg.${p.id}.desc`))}</p>
    <fieldset><legend>${esc(t('form.event'))}</legend>
      ${field('eventType', t('form.eventType'), `<select id="f-eventType" name="eventType">${EVENT_TYPES.map((e) => `<option value="${e}">${esc(t(`event.${e}`))}</option>`).join('')}</select>`)}
      <div class="row2">
        ${field('date', t('form.date'), `<input id="f-date" name="date" type="date" min="${isoDay(1)}" required>`)}
        ${field('start', t('form.start'), `<input id="f-start" name="start" type="time" value="19:00" step="900" required>`)}
      </div>
      ${stepper('hours', t('form.hours'), d.hours, (n) => t('form.hoursValue', { n }))}
      ${stepper('guests', t('form.guests'), d.guests, (n) => String(n))}
    </fieldset>
    <fieldset><legend>${esc(t('form.where'))}</legend>
      ${field('venue', t('form.venue'), `<textarea id="f-venue" name="venue" rows="2" required aria-describedby="h-venue" autocomplete="street-address"></textarea>`, t('form.venueHint'))}
      <div class="field"><span class="label" id="l-setting">${esc(t('form.indoor'))}</span>
        <div class="segmented" role="radiogroup" aria-labelledby="l-setting">
          ${[['in', 'form.indoorIn'], ['out', 'form.indoorOut'], ['unsure', 'form.indoorUnsure']].map(([v, k]) => `
          <label><input type="radio" name="setting" value="${v}" ${v === d.setting ? 'checked' : ''}><span>${esc(t(k))}</span></label>`).join('')}
        </div></div>
    </fieldset>
    <fieldset><legend>${esc(t('form.extras'))}</legend>
      <div class="extras">${S.addons().map((a) => `
        <label class="extra"><input type="checkbox" name="addons" value="${a.id}">
          <span class="extra-body"><span class="extra-name">${esc(t(`addon.${a.id}.name`))}</span>
          <span class="extra-desc">${esc(t(`addon.${a.id}.desc`))}</span></span>
          <span class="extra-price">${a.perGuest ? `${money(a.perGuest)} / ${esc(t('prices.perGuest').toLowerCase())}` : money(a.flat)}</span>
        </label>`).join('')}</div>
    </fieldset>
    <fieldset><legend>${esc(t('form.you'))}</legend>
      ${field('name', t('form.name'), `<input id="f-name" name="name" autocomplete="name" required maxlength="120">`)}
      ${field('email', t('form.email'), `<input id="f-email" name="email" type="email" autocomplete="email" inputmode="email" required maxlength="160">`)}
      ${field('phone', t('form.phone'), `<input id="f-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" required maxlength="40">`)}
      ${field('notes', t('form.notes'), `<textarea id="f-notes" name="notes" rows="3" maxlength="1000" placeholder="${esc(t('form.notesHint'))}"></textarea>`)}
      ${mode === 'customer' ? `<p class="hint">${esc(t('form.consent'))}</p>` : ''}
      <p class="hint">${esc(t('form.priceNote'))}</p>
    </fieldset>
    <div class="estimate-bar">
      <div class="estimate"><span class="estimate-label">${esc(t('form.estimate'))}</span>
        <span class="estimate-total" id="est-total" aria-live="polite"></span>
        <span class="estimate-note" id="est-note"></span></div>
      <button class="btn primary" type="submit">${esc(mode === 'office' ? t('form.save') : t('form.submit'))}</button>
    </div>
  </form>`, { title: t('form.title', { name }), back: mode === 'office' ? '#/office/new' : '#/', tab: mode === 'office' ? 'office' : 'book', help: 'Booking' });

  const form = $('form');
  const update = () => {
    const q = S.quote(d);
    $('#est-total').textContent = money(q.total);
    $('#est-note').textContent = t('form.estimateNote', { deposit: money(q.deposit) });
    $('#o-hours').textContent = t('form.hoursValue', { n: d.hours });
    $('#o-guests').textContent = String(d.guests);
  };
  const limits = { hours: [1, 12], guests: [1, p.maxGuests] };
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-step]');
    if (!b) return;
    const k = b.dataset.step;
    const stepSize = k === 'guests' ? (d.guests >= 50 ? 5 : 1) : 1;
    d[k] = Math.min(limits[k][1], Math.max(limits[k][0], d[k] + Number(b.dataset.dir) * stepSize));
    $(`#e-${k}`).textContent = '';
    update();
  });
  form.addEventListener('input', (e) => {
    const k = e.target !== form && typeof e.target.name === 'string' ? e.target.name : null;
    if (k && $(`#e-${k}`)) { $(`#e-${k}`).textContent = ''; e.target.removeAttribute('aria-invalid'); }
    const fd = new FormData(form);
    ['eventType', 'date', 'start', 'venue', 'setting', 'name', 'email', 'phone', 'notes'].forEach((k) => { d[k] = (fd.get(k) || '').toString().trim(); });
    d.addons = fd.getAll('addons');
    update();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    form.dispatchEvent(new Event('input'));
    const errs = {};
    if (!d.date || d.date < isoDay(1)) errs.date = t('err.date');
    if (!d.start) errs.start = t('err.required');
    if (!d.venue) errs.venue = t('err.required');
    if (!d.name) errs.name = t('err.required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errs.email = t('err.email');
    if (d.phone.replace(/\D/g, '').length < 7) errs.phone = t('err.phone');
    if (d.guests < p.minGuests || d.guests > p.maxGuests) errs.guests = t('err.guests', { min: p.minGuests, max: p.maxGuests });
    $$('.error', form).forEach((el) => { el.textContent = ''; });
    $$('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));
    const keys = Object.keys(errs);
    if (keys.length) {
      keys.forEach((k) => { $(`#e-${k}`).textContent = errs[k]; $(`#f-${k}`)?.setAttribute('aria-invalid', 'true'); });
      toast(t('err.fix'));
      ($(`#f-${keys[0]}`) || $(`#e-${keys[0]}`)).scrollIntoView({ block: 'center', behavior: 'smooth' });
      $(`#f-${keys[0]}`)?.focus({ preventScroll: true });
      return;
    }
    const q = S.quote(d);
    const b = { ...d, id: S.newId(), createdAt: Date.now(), total: q.total, depositAmount: q.deposit };
    if (mode === 'office') {
      S.saveBooking({ ...b, status: 'confirmed', deposit: false, menu: [], barNotes: '' });
      location.hash = `#/office/b/${b.id}`;
    } else {
      S.saveMine(b);
      location.hash = `#/card/${b.id}`;
    }
  });
  update();
}

// ---------- Booking card with QR ----------
function cardRows(b) {
  const rows = [
    [t('tab.package'), t(`pkg.${b.pkg}.name`)],
    [t('tab.date'), longDate(b.date)],
    [t('tab.time'), t('tab.timeValue', { start: b.start, end: endTime(b.start, b.hours) })],
    [t('tab.guests'), String(b.guests)],
    [t('tab.venue'), b.venue],
  ];
  return rows.map(([k, v]) => `<div class="tab-row"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
}

async function viewCard(id) {
  const b = S.getMine(id);
  if (!b) { location.hash = '#/mine'; return; }
  const link = await bookingLink(b);
  const svg = await qrSvg(link);
  const biz = S.business();
  const msg = t('tab.msg', {
    business: biz.name, ref: b.id, pkg: t(`pkg.${b.pkg}.name`), date: longDate(b.date), start: b.start,
    guests: b.guests, venue: b.venue.replace(/\s+/g, ' '), total: money(b.total), link,
  });
  const wa = `https://wa.me/${biz.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
  const mail = `mailto:${biz.email}?subject=${encodeURIComponent(`${t('import.title')} ${b.id}`)}&body=${encodeURIComponent(msg)}`;

  app.innerHTML = shell(`
    <p class="card-intro">${esc(t('tab.next'))}</p>
    <article class="bar-tab" aria-label="${esc(t('tab.title'))}">
      <header class="tab-head">
        <span class="tab-house">${esc(biz.name)}</span>
        <span class="tab-ref-label">${esc(t('tab.ref'))}</span>
        <span class="tab-ref">${esc(b.id)}</span>
      </header>
      <figure class="tab-qr">${svg}<figcaption>${esc(t('tab.scan'))}</figcaption></figure>
      <dl class="tab-rows">${cardRows(b)}</dl>
      <div class="tab-total"><span>${esc(t('tab.estimate'))}</span><span class="tab-total-num">${esc(money(b.total))}</span></div>
      <div class="tab-deposit"><span>${esc(t('tab.deposit'))}</span><span>${esc(money(b.depositAmount))}</span></div>
    </article>
    <div class="actions">
      <a class="btn primary" href="${esc(wa)}" target="_blank" rel="noopener">${icon.chat}${esc(t('tab.whatsapp'))}</a>
      <a class="btn" href="${esc(mail)}">${icon.mail}${esc(t('tab.email'))}</a>
      <div class="actions-row">
        <button class="btn ghost" id="save-qr">${icon.download}${esc(t('tab.saveImage'))}</button>
        <button class="btn ghost" id="share">${icon.share}${esc(t('tab.share'))}</button>
      </div>
    </div>`, { title: t('tab.title'), back: '#/mine', tab: 'mine', help: 'QR' });

  $('#save-qr').onclick = async () => download(`${b.id}.png`, await qrPng(link));
  $('#share').onclick = async () => {
    try { if (!(await shareText(`${biz.name} ${b.id}`, msg))) copy(link); } catch { /* cancelled */ }
  };
}

function viewMine() {
  const list = S.mine();
  app.innerHTML = shell(list.length ? `<ul class="booking-list">${list.map((b) => listItem(b, `#/card/${b.id}`, false)).join('')}</ul>` : `
    <div class="empty"><p>${esc(t('mine.empty'))}</p><a class="btn primary" href="#/">${esc(t('mine.start'))}</a></div>`,
  { title: t('mine.title'), tab: 'mine' });
}

function listItem(b, href, withStatus = true) {
  const dp = dayParts(b.date);
  return `<li><a class="booking-item ${b.status === 'cancelled' ? 'is-cancelled' : ''}" href="${href}">
    <span class="date-block"><span class="db-day">${dp.day}</span><span class="db-month">${esc(dp.month)}</span></span>
    <span class="bi-body"><span class="bi-name">${esc(b.name || b.id)}</span>
      <span class="bi-meta">${esc(t(`pkg.${b.pkg}.name`))}, ${esc(t('office.guests', { n: b.guests }))}</span>
      <span class="bi-meta">${esc(b.start)} ${esc(b.venue.split('\n')[0].slice(0, 40))}</span></span>
    ${withStatus ? `<span class="chip s-${b.status}">${esc(t(`status.${b.status}`))}${b.deposit ? ' ✓' : ''}</span>` : `<span class="bi-ref">${esc(b.id)}</span>`}
  </a></li>`;
}

// ---------- Import from QR / link ----------
async function viewImport(data) {
  let b;
  try { b = wireToBooking(await unpack(data)); } catch {
    app.innerHTML = shell(`<div class="empty"><p>${esc(t('import.bad'))}</p></div>`, { title: t('import.title'), back: '#/' });
    return;
  }
  b.total = S.quote(b).total;
  b.depositAmount = S.quote(b).deposit;
  if (!S.settings.barDevice) {
    app.innerHTML = shell(`<p class="card-intro">${esc(t('import.customer'))}</p>
      <article class="bar-tab"><header class="tab-head"><span class="tab-ref-label">${esc(t('tab.ref'))}</span><span class="tab-ref">${esc(b.id)}</span></header>
      <dl class="tab-rows">${cardRows(b)}</dl></article>`, { title: t('tab.title'), back: '#/' });
    return;
  }
  if (!officeUnlocked) { viewPin(S.settings.pinHash ? 'unlock' : 'create'); return; }
  const exists = S.getBooking(b.id);
  app.innerHTML = shell(`
    <article class="bar-tab">
      <header class="tab-head"><span class="tab-ref-label">${esc(t('tab.ref'))}</span><span class="tab-ref">${esc(b.id)}</span></header>
      <dl class="tab-rows">
        <div class="tab-row"><dt>${esc(t('form.name'))}</dt><dd>${esc(b.name)}</dd></div>
        ${cardRows(b)}
      </dl>
      <div class="tab-total"><span>${esc(t('tab.estimate'))}</span><span class="tab-total-num">${esc(money(b.total))}</span></div>
    </article>
    <div class="actions">
      ${exists ? `<p class="hint center">${esc(t('import.exists'))}</p><a class="btn primary" href="#/office/b/${b.id}">${esc(t('import.open'))}</a>`
    : `<button class="btn primary" id="add">${icon.plus}${esc(t('import.add'))}</button>`}
    </div>`, { title: t('import.title'), back: '#/office', tab: 'office' });
  $('#add')?.addEventListener('click', () => {
    S.saveBooking(b);
    toast(t('import.added'));
    location.hash = `#/office/b/${b.id}`;
  });
}

// ---------- Guest menu (public, opened from QR) ----------
async function viewGuestMenu(data) {
  let m;
  try { m = wireToMenu(await unpack(data)); } catch {
    app.innerHTML = `<main class="guest-menu"><p>${esc(t('import.bad'))}</p></main>`;
    return;
  }
  const biz = S.business();
  app.innerHTML = `
  <main class="guest-menu" id="main">
    <header class="gm-head">
      <p class="gm-house">${esc(biz.name)}</p>
      <h1 class="gm-title">${esc(t('menu.title'))}</h1>
      ${m.name ? `<p class="gm-for">${esc(t('menu.for', { name: m.name }))}${m.date ? `, ${esc(longDate(m.date))}` : ''}</p>` : ''}
    </header>
    <ul class="gm-list">${m.menu.map((k) => `
      <li><h2>${esc(COCKTAIL_NAMES[k])}</h2><p>${esc(t(`cocktail.${k}`))}</p></li>`).join('')}</ul>
    <p class="gm-foot">${esc(t('menu.ask'))}</p>
    <div class="gm-lang">${Object.keys(LANGS).map((l) => `<button data-lang="${l}" ${l === getLang() ? 'aria-pressed="true"' : ''}>${esc(LANGS[l]['lang.name'])}</button>`).join('')}</div>
  </main>`;
  $$('[data-lang]').forEach((btn) => { btn.onclick = () => { setLang(btn.dataset.lang); render(); }; });
}

// ---------- Office: PIN gate ----------
function office(fn) {
  if (!S.settings.barDevice) { location.hash = '#/settings'; return; }
  if (!officeUnlocked) { viewPin(S.settings.pinHash ? 'unlock' : 'create'); return; }
  return fn();
}

function viewPin(mode) {
  let entered = '';
  let first = null;
  let stage = mode === 'unlock' ? 'unlock' : 'new';
  const heading = () => ({ unlock: t('office.pinTitle'), new: t('office.pinNew'), confirm: t('office.pinConfirm') })[stage];
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

  app.innerHTML = shell(`
    <section class="pin">
      <span class="pin-icon">${icon.lock}</span>
      <h2 class="pin-title" id="pin-title">${esc(heading())}</h2>
      <div class="pin-dots" aria-hidden="true">${'<span></span>'.repeat(4)}</div>
      <p class="error center" id="pin-err" aria-live="assertive"></p>
      <div class="keypad">${keys.map((k) => (k ? `<button type="button" data-k="${k}" aria-label="${k === '⌫' ? esc(t('common.delete')) : k}">${k}</button>` : '<span></span>')).join('')}</div>
    </section>`, { title: t('office.title'), tab: 'office' });

  const dots = $$('.pin-dots span');
  const paint = () => dots.forEach((s, i) => s.classList.toggle('on', i < entered.length));
  const press = async (k) => {
    $('#pin-err').textContent = '';
    if (k === '⌫') entered = entered.slice(0, -1);
    else if (entered.length < 4) entered += k;
    paint();
    if (entered.length < 4) return;
    const pin = entered;
    entered = '';
    if (stage === 'unlock') {
      if ((await hashPin(pin, S.settings.pinSalt)) === S.settings.pinHash) { officeUnlocked = true; render(); }
      else { $('#pin-err').textContent = t('office.pinWrong'); paint(); }
    } else if (stage === 'new') {
      first = pin; stage = 'confirm'; $('#pin-title').textContent = heading(); paint();
    } else if (pin === first) {
      const salt = newSalt();
      S.saveSettings({ pinSalt: salt, pinHash: await hashPin(pin, salt) });
      officeUnlocked = true;
      toast(t('detail.saved'));
      if (mode === 'change') location.hash = '#/settings'; else render();
    } else {
      stage = 'new'; first = null; $('#pin-title').textContent = heading();
      $('#pin-err').textContent = t('office.pinMismatch'); paint();
    }
  };
  $('.keypad').addEventListener('click', (e) => { const k = e.target.closest('[data-k]')?.dataset.k; if (k) press(k); });
  const onKey = (e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫'); };
  document.addEventListener('keydown', onKey);
  cleanup = () => document.removeEventListener('keydown', onKey);
}

// ---------- Office: dashboard ----------
function viewOffice() {
  const { query } = parseHash();
  const f = query.get('f') || 'upcoming';
  const today = isoDay(0);
  const all = S.bookings().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const filters = {
    upcoming: (b) => b.date >= today && ['enquiry', 'confirmed'].includes(b.status),
    enquiries: (b) => b.status === 'enquiry',
    past: (b) => b.date < today || b.status === 'completed',
    all: () => true,
  };
  let list = all.filter(filters[f] || filters.upcoming);
  if (f === 'past') list = list.reverse();
  const month = today.slice(0, 7);
  const confirmedMonth = all.filter((b) => b.status === 'confirmed' && b.date.startsWith(month)).length;
  const value = all.filter((b) => b.status === 'confirmed' && b.date >= today).reduce((s, b) => s + (Number(b.total) || 0), 0);
  const waiting = all.filter((b) => b.status === 'enquiry').length;

  app.innerHTML = shell(`
    <div class="office-actions">
      <a class="tool" href="#/office/scan">${icon.scan}<span>${esc(t('office.scan'))}</span></a>
      <a class="tool" href="#/office/new">${icon.plus}<span>${esc(t('office.new'))}</span></a>
      <a class="tool" href="#/office/poster">${icon.qr}<span>${esc(t('office.poster'))}</span></a>
    </div>
    <dl class="stats">
      <div><dt>${esc(t('office.statRequests'))}</dt><dd>${waiting}</dd></div>
      <div><dt>${esc(t('office.statConfirmed'))}</dt><dd>${confirmedMonth}</dd></div>
      <div><dt>${esc(t('office.statValue'))}</dt><dd>${esc(money(value))}</dd></div>
    </dl>
    <div class="filter" role="tablist">
      ${['upcoming', 'enquiries', 'past', 'all'].map((k) => `<a role="tab" href="#/office?f=${k}" aria-selected="${k === f}">${esc(t(`office.${k}`))}</a>`).join('')}
    </div>
    ${list.length ? `<ul class="booking-list">${list.map((b) => listItem(b, `#/office/b/${b.id}`)).join('')}</ul>` : `<div class="empty"><p>${esc(t('office.empty'))}</p></div>`}
    <button class="btn ghost lock-btn" id="lock">${icon.lock}${esc(t('office.lock'))}</button>
  `, { title: t('office.title'), tab: 'office', help: 'Bar office' });
  $('#lock').onclick = () => { officeUnlocked = false; location.hash = '#/'; };
}

function viewOfficeNew() {
  app.innerHTML = shell(`<ul class="menu-list">${S.packages().map((p) => `
    <li><a class="menu-item" href="#/office/new/${p.id}"><span class="mi-head"><span class="mi-name">${esc(t(`pkg.${p.id}.name`))}</span>
    <span class="leader" aria-hidden="true"></span><span class="mi-price">${icon.chevron}</span></span>
    <span class="mi-meta">${esc(t('home.guests', { min: p.minGuests, max: p.maxGuests }))}</span></a></li>`).join('')}</ul>`,
  { title: t('office.new'), back: '#/office', tab: 'office' });
}

// ---------- Office: booking detail ----------
function viewBooking(id) {
  const b = S.getBooking(id);
  if (!b) { location.hash = '#/office'; return; }
  const save = (msg = true) => { S.saveBooking(b); if (msg) toast(t('detail.saved')); };
  const phoneDigits = (b.phone || '').replace(/[^\d+]/g, '');
  const waNum = phoneDigits.replace(/^\+/, '').replace(/^0/, '353');

  app.innerHTML = shell(`
    <section class="detail-head">
      <p class="detail-ref">${esc(b.id)}</p>
      <h2 class="detail-name">${esc(b.name)}</h2>
      <p class="detail-when">${esc(longDate(b.date))}, ${esc(t('tab.timeValue', { start: b.start, end: endTime(b.start, b.hours) }))}</p>
    </section>

    <section class="panel">
      <h3 class="panel-title">${esc(t('detail.status'))}</h3>
      <div class="segmented four" role="radiogroup" aria-label="${esc(t('detail.status'))}">
        ${STATUSES.map((s) => `<label><input type="radio" name="status" value="${s}" ${b.status === s ? 'checked' : ''}><span>${esc(t(`status.${s}`))}</span></label>`).join('')}
      </div>
      <label class="switch-row"><span>${esc(t('detail.deposit'))} <small>${esc(money(Math.round((Number(b.total) || 0) * S.business().depositPercent / 100)))}</small></span>
        <input type="checkbox" role="switch" id="deposit" ${b.deposit ? 'checked' : ''}></label>
      <label class="field inline"><span class="label">${esc(t('tab.estimate'))}</span>
        <input id="total" type="number" inputmode="numeric" min="0" step="10" value="${Number(b.total) || 0}"></label>
    </section>

    <section class="panel">
      <dl class="tab-rows">
        ${cardRows(b)}
        <div class="tab-row"><dt>${esc(t('detail.where'))}</dt><dd>${esc(t({ in: 'form.indoorIn', out: 'form.indoorOut', unsure: 'form.indoorUnsure' }[b.setting] || 'form.indoorUnsure'))}</dd></div>
        <div class="tab-row"><dt>${esc(t('detail.addons'))}</dt><dd>${esc(b.addons.length ? b.addons.map((a) => t(`addon.${a}.name`)).join(', ') : t('detail.none'))}</dd></div>
        <div class="tab-row"><dt>${esc(t('form.eventType'))}</dt><dd>${esc(t(`event.${b.eventType}`))}</dd></div>
      </dl>
      ${b.notes ? `<h4 class="sub">${esc(t('detail.customerNotes'))}</h4><p class="quote">${esc(b.notes)}</p>` : ''}
    </section>

    <section class="panel">
      <h3 class="panel-title">${esc(t('detail.contact'))}</h3>
      <div class="contact-row">
        <a class="btn" href="tel:${esc(phoneDigits)}">${icon.phone}${esc(t('detail.call'))}</a>
        <a class="btn" href="mailto:${esc(b.email)}?subject=${encodeURIComponent(b.id)}">${icon.mail}${esc(t('form.email'))}</a>
        <a class="btn" href="https://wa.me/${esc(waNum)}" target="_blank" rel="noopener">${icon.chat}WhatsApp</a>
      </div>
      <p class="hint">${esc(b.email)}, ${esc(b.phone)}</p>
    </section>

    <section class="panel">
      <h3 class="panel-title">${esc(t('detail.menu'))}</h3>
      <p class="hint">${esc(t('detail.menuHint'))}</p>
      <div class="chips">${COCKTAILS.map((k) => `
        <label class="pick"><input type="checkbox" name="menu" value="${k}" ${b.menu.includes(k) ? 'checked' : ''}><span>${esc(COCKTAIL_NAMES[k])}</span></label>`).join('')}</div>
      <a class="btn primary" href="#/office/b/${b.id}/menu-qr">${icon.qr}${esc(t('detail.menuShow'))}</a>
    </section>

    <section class="panel">
      <label class="field"><span class="label">${esc(t('detail.notes'))}</span>
        <textarea id="barNotes" rows="3" maxlength="2000" aria-describedby="bn-h">${esc(b.barNotes)}</textarea>
        <p class="hint" id="bn-h">${esc(t('detail.notesHint'))}</p></label>
    </section>

    <div class="actions">
      <a class="btn ghost" href="#/office/b/${b.id}/qr">${icon.qr}${esc(t('detail.bookingQr'))}</a>
      <button class="btn danger-ghost" id="del">${esc(t('detail.delete'))}</button>
    </div>
  `, { title: b.id, back: '#/office', tab: 'office', help: 'Confirming' });

  $$('[name=status]').forEach((r) => { r.onchange = () => { b.status = r.value; save(); }; });
  $('#deposit').onchange = (e) => { b.deposit = e.target.checked; save(); };
  $('#total').onchange = (e) => { b.total = Math.max(0, Number(e.target.value) || 0); save(); viewBooking(id); };
  $$('[name=menu]').forEach((c) => { c.onchange = () => { b.menu = $$('[name=menu]:checked').map((x) => x.value); save(false); }; });
  let timer;
  $('#barNotes').oninput = (e) => { clearTimeout(timer); timer = setTimeout(() => { b.barNotes = e.target.value; save(false); }, 400); };
  $('#del').onclick = async () => {
    if (await confirmDialog(t('detail.deleteConfirm', { ref: b.id }), t('common.delete'))) {
      S.deleteBooking(b.id); toast(t('detail.deleted')); location.hash = '#/office';
    }
  };
}

async function qrScreen({ title, heading, sub, link, back, file }) {
  const svg = await qrSvg(link);
  app.innerHTML = shell(`
    <section class="qr-screen print-area">
      <p class="qs-house">${esc(S.business().name)}</p>
      <h2 class="qs-title">${esc(heading)}</h2>
      ${sub ? `<p class="qs-sub">${esc(sub)}</p>` : ''}
      <div class="qs-code">${svg}</div>
    </section>
    <div class="actions no-print">
      ${isNative ? '' : `<button class="btn primary" id="print">${icon.print}${esc(t('poster.print'))}</button>`}
      <div class="actions-row">
        <button class="btn ghost" id="png">${icon.download}${esc(t('tab.saveImage'))}</button>
        <button class="btn ghost" id="copy">${icon.link}${esc(t('common.copyLink'))}</button>
      </div>
    </div>`, { title, back, tab: 'office' });
  if ($('#print')) $('#print').onclick = () => window.print();
  $('#png').onclick = async () => download(file, await qrPng(link));
  $('#copy').onclick = () => copy(link);
}

async function viewMenuQr(id) {
  const b = S.getBooking(id);
  if (!b) { location.hash = '#/office'; return; }
  if (!b.menu.length) { toast(t('menu.empty')); location.hash = `#/office/b/${id}`; return; }
  await qrScreen({ title: t('detail.menu'), heading: t('menu.qrTitle'), sub: b.menu.map((k) => COCKTAIL_NAMES[k]).join(', '), link: await menuLink(b), back: `#/office/b/${id}`, file: `${id}-menu.png` });
}
async function viewBookingQr(id) {
  const b = S.getBooking(id);
  if (!b) { location.hash = '#/office'; return; }
  await qrScreen({ title: b.id, heading: b.name, sub: `${longDate(b.date)}, ${t(`pkg.${b.pkg}.name`)}`, link: await bookingLink(b), back: `#/office/b/${id}`, file: `${id}.png` });
}
async function viewPoster() {
  await qrScreen({ title: t('office.poster'), heading: t('poster.title'), sub: t('poster.lead'), link: base(), back: '#/office', file: 'booking-qr.png' });
}

// ---------- Office: scanner ----------
async function handleScanned(text) {
  const m = /#\/import\/([A-Za-z0-9_-]+)/.exec(text);
  if (m) { location.hash = `#/import/${m[1]}`; return true; }
  const ref = /PPT-[A-Z0-9]{5}/.exec(text.toUpperCase());
  if (ref && S.getBooking(ref[0])) { location.hash = `#/office/b/${ref[0]}`; return true; }
  toast(ref ? t('scan.notFound') : t('scan.unknown'));
  return false;
}

async function viewScan() {
  app.innerHTML = shell(`
    <section class="scanner">
      <div class="viewfinder"><video id="cam" muted playsinline aria-label="${esc(t('scan.title'))}"></video><span class="vf-frame" aria-hidden="true"></span></div>
      <p class="hint center" id="scan-msg">${esc(t('scan.hint'))}</p>
      <label class="btn ghost file-btn">${icon.download}${esc(t('scan.photo'))}<input type="file" accept="image/*" id="photo"></label>
    </section>
    <form class="manual" id="manual">
      <label for="ref" class="label">${esc(t('scan.manual'))}</label>
      <div class="manual-row"><input id="ref" autocapitalize="characters" placeholder="PPT-XXXXX" maxlength="9">
      <button class="btn primary" type="submit">${esc(t('scan.find'))}</button></div>
    </form>`, { title: t('scan.title'), back: '#/office', tab: 'office', help: 'Adding' });

  let stop = null;
  const begin = async () => {
    try {
      stop = await startScanner($('#cam'), async (text) => { stop = null; if (!(await handleScanned(text))) begin(); });
    } catch { $('#scan-msg').textContent = t('scan.noCamera'); $('.viewfinder').classList.add('off'); }
  };
  cleanup = () => { if (stop) stop(); };
  begin();
  $('#photo').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const text = await scanImageFile(file).catch(() => null);
    if (text) handleScanned(text); else toast(t('scan.noQr'));
  };
  $('#manual').onsubmit = (e) => { e.preventDefault(); handleScanned($('#ref').value); };
}

// ---------- Settings ----------
function viewSettings() {
  const s = S.settings;
  const row = (href, label, extra = '') => `<a class="list-row" href="${href}"><span>${esc(label)}</span>${extra}${icon.chevron}</a>`;
  const officeRows = s.barDevice ? `
    <h2 class="section-title">${esc(t('nav.office'))}</h2>
    <div class="list">
      ${row('#/settings/business', t('settings.business'))}
      ${row('#/settings/prices', t('settings.prices'))}
      ${row('#/settings/pin', t('settings.pin'))}
      ${row('#/settings/backup', t('settings.backup'))}
      ${row('#/settings/restore', t('settings.restore'))}
      <button class="list-row" id="csv"><span>${esc(t('settings.exportCsv'))}</span>${icon.download}</button>
    </div>` : '';

  app.innerHTML = shell(`
    <h2 class="section-title">${esc(t('settings.appearance'))}</h2>
    <div class="list">
      <label class="list-row"><span>${esc(t('settings.language'))}</span>
        <select id="lang">${Object.keys(LANGS).map((l) => `<option value="${l}" ${l === getLang() ? 'selected' : ''}>${esc(LANGS[l]['lang.name'])}</option>`).join('')}</select></label>
      <div class="list-row stack"><span id="theme-l">${esc(t('settings.theme'))}</span>
        <div class="segmented" role="radiogroup" aria-labelledby="theme-l">
          ${['auto', 'light', 'dark'].map((th) => `<label><input type="radio" name="theme" value="${th}" ${s.theme === th ? 'checked' : ''}><span>${esc(t(`settings.theme${th[0].toUpperCase()}${th.slice(1)}`))}</span></label>`).join('')}
        </div></div>
      <label class="list-row switch-row"><span>${esc(t('settings.barDevice'))}<small>${esc(t('settings.barDeviceHint'))}</small></span>
        <input type="checkbox" role="switch" id="bar" ${s.barDevice ? 'checked' : ''}></label>
    </div>
    ${officeRows}
    <h2 class="section-title">${esc(t('settings.data'))}</h2>
    <div class="list">
      ${row('#/help', t('settings.help'))}
      <button class="list-row" id="intro"><span>${esc(t('settings.intro'))}</span>${icon.chevron}</button>
      ${row('#/privacy', t('settings.privacy'))}
      ${row('#/about', t('settings.about'))}
      <button class="list-row danger-text" id="wipe"><span>${esc(t('settings.deleteAll'))}</span></button>
    </div>`, { title: t('settings.title'), tab: 'settings' });

  $('#lang').onchange = (e) => { S.saveSettings({ lang: e.target.value }); setLang(e.target.value); render(); };
  $$('[name=theme]').forEach((r) => { r.onchange = () => { S.saveSettings({ theme: r.value }); applyTheme(); }; });
  $('#bar').onchange = (e) => { S.saveSettings({ barDevice: e.target.checked }); if (!e.target.checked) officeUnlocked = false; render(); };
  $('#intro').onclick = () => showIntro(true);
  $('#csv')?.addEventListener('click', exportCsv);
  $('#wipe').onclick = async () => {
    if (await confirmDialog(t('settings.deleteAllConfirm'), t('common.delete'))) {
      S.deleteEverything(); officeUnlocked = false; setLang(detectLang()); applyTheme(); toast(t('settings.deletedAll')); location.hash = '#/'; render();
    }
  };
}

function exportCsv() {
  const cols = ['id', 'status', 'date', 'start', 'hours', 'pkg', 'eventType', 'guests', 'name', 'email', 'phone', 'venue', 'addons', 'total', 'deposit', 'notes', 'barNotes'];
  const cell = (v) => {
    let s = Array.isArray(v) ? v.join('; ') : String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [cols.join(','), ...S.bookings().map((b) => cols.map((c) => cell(b[c])).join(','))].join('\r\n');
  downloadText(`bookings-${isoDay(0)}.csv`, '﻿' + csv, 'text/csv');
}

function viewBusiness() {
  const b = S.business();
  const f = (id, label, type = 'text', hint = '', extra = '') => `
    <div class="field"><label for="b-${id}">${esc(label)}</label><input id="b-${id}" name="${id}" type="${type}" value="${esc(b[id])}" ${extra}>
    ${hint ? `<p class="hint">${esc(hint)}</p>` : ''}</div>`;
  app.innerHTML = shell(`
    <form class="form" id="biz">
      <p class="hint">${esc(t('business.note'))}</p>
      ${f('name', t('business.name'))}
      ${f('email', t('business.email'), 'email')}
      ${f('phone', t('business.phone'), 'tel')}
      ${f('whatsapp', t('business.whatsapp'), 'tel', t('business.whatsappHint'), 'inputmode="numeric"')}
      ${f('publicUrl', t('business.url'), 'url', t('business.urlHint'))}
      <div class="row2">
        <div class="field"><label for="b-currency">${esc(t('business.currency'))}</label>
          <select id="b-currency" name="currency">${['EUR', 'GBP', 'RON', 'USD'].map((c) => `<option ${c === b.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        ${f('depositPercent', t('business.deposit'), 'number', '', 'min="0" max="100"')}
      </div>
      <button class="btn primary" type="submit">${esc(t('business.save'))}</button>
    </form>`, { title: t('settings.business'), back: '#/settings', tab: 'settings' });
  $('#biz').onsubmit = (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    data.depositPercent = Math.min(100, Math.max(0, Number(data.depositPercent) || 0));
    if (!/^https?:\/\//.test(data.publicUrl)) data.publicUrl = b.publicUrl;
    S.saveSettings({ business: data });
    toast(t('detail.saved'));
    location.hash = '#/settings';
  };
}

function viewPrices() {
  const num = (name, label, v) => `<label class="field"><span class="label">${esc(label)}</span><input type="number" inputmode="numeric" min="0" name="${name}" value="${v}"></label>`;
  app.innerHTML = shell(`
    <form class="form" id="prices">
      ${S.packages().map((p) => `<fieldset><legend>${esc(t(`pkg.${p.id}.name`))}</legend>
        <div class="row2">${num(`${p.id}.base`, t('prices.base'), p.base)}${num(`${p.id}.perGuest`, t('prices.perGuest'), p.perGuest)}</div>
        <div class="row2">${num(`${p.id}.includedHours`, t('prices.hours'), p.includedHours)}${num(`${p.id}.extraHour`, t('prices.extraHour'), p.extraHour)}</div>
      </fieldset>`).join('')}
      <fieldset><legend>${esc(t('prices.addons'))}</legend>
        ${S.addons().map((a) => num(`addon.${a.id}.${a.perGuest ? 'perGuest' : 'flat'}`, `${t(`addon.${a.id}.name`)} (${a.perGuest ? t('prices.perGuest') : t('prices.flat')})`, a.perGuest || a.flat)).join('')}
      </fieldset>
      <button class="btn primary" type="submit">${esc(t('prices.save'))}</button>
    </form>`, { title: t('settings.prices'), back: '#/settings', tab: 'settings', help: 'Prices' });
  $('#prices').onsubmit = (e) => {
    e.preventDefault();
    const prices = {};
    const addonPrices = {};
    for (const [k, v] of new FormData(e.target)) {
      const parts = k.split('.');
      const n = Math.max(0, Number(v) || 0);
      if (parts[0] === 'addon') (addonPrices[parts[1]] ||= {})[parts[2]] = n;
      else (prices[parts[0]] ||= {})[parts[1]] = parts[1] === 'includedHours' ? Math.max(1, n) : n;
    }
    S.saveSettings({ prices, addonPrices });
    toast(t('detail.saved'));
    location.hash = '#/settings';
  };
}

function viewBackup() {
  app.innerHTML = shell(`
    <form class="form" id="bk">
      <h2 class="section-title">${esc(t('backup.passTitle'))}</h2>
      <p class="hint">${esc(t('backup.passHint'))}</p>
      <div class="field"><label for="pw">${esc(t('backup.pass'))}</label><input id="pw" type="password" autocomplete="new-password" minlength="8" required>
      <p class="error" id="pw-e" aria-live="polite"></p></div>
      <button class="btn primary" type="submit">${icon.download}${esc(t('backup.create'))}</button>
    </form>`, { title: t('settings.backup'), back: '#/settings', tab: 'settings', help: 'Backups' });
  $('#bk').onsubmit = async (e) => {
    e.preventDefault();
    const pw = $('#pw').value;
    if (pw.length < 8) { $('#pw-e').textContent = t('backup.passShort'); return; }
    const { pinHash, pinSalt, ...rest } = S.settings;
    const file = await encryptBackup({ bookings: S.bookings(), settings: { business: rest.business, prices: rest.prices, addonPrices: rest.addonPrices } }, pw);
    downloadText(`privatepartytime-${isoDay(0)}.pptbackup`, file, 'application/json');
    toast(t('backup.done'));
  };
}

function viewRestore() {
  app.innerHTML = shell(`
    <form class="form" id="rs">
      <div class="field"><label for="file">${esc(t('settings.restore'))}</label><input id="file" type="file" accept=".pptbackup,application/json" required></div>
      <div class="field"><label for="pw">${esc(t('backup.restorePass'))}</label><input id="pw" type="password" autocomplete="current-password" required></div>
      <p class="error" id="rs-e" aria-live="polite"></p>
      <button class="btn primary" type="submit">${esc(t('backup.restore'))}</button>
    </form>`, { title: t('settings.restore'), back: '#/settings', tab: 'settings', help: 'Backups' });
  $('#rs').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const file = $('#file').files[0];
      const data = await decryptBackup(await file.text(), $('#pw').value);
      const valid = (Array.isArray(data.bookings) ? data.bookings : []).filter((b) => b && /^PPT-[A-Z0-9]{5}$/.test(b.id));
      const merged = new Map(S.bookings().map((b) => [b.id, b]));
      valid.forEach((b) => merged.set(b.id, { menu: [], addons: [], barNotes: '', ...b }));
      S.replaceBookings([...merged.values()]);
      if (data.settings) S.saveSettings({ business: data.settings.business || {}, prices: data.settings.prices || {}, addonPrices: data.settings.addonPrices || {} });
      toast(t('backup.restored', { n: valid.length }));
      location.hash = '#/office';
    } catch { $('#rs-e').textContent = t('backup.bad'); }
  };
}

// ---------- Help, about, legal ----------
function viewHelp() {
  const { query } = parseHash();
  const q = (query.get('q') || '').trim();
  app.innerHTML = shell(`
    <div class="field"><label for="hs" class="sr-only">${esc(t('help.search'))}</label>
      <input id="hs" type="search" placeholder="${esc(t('help.search'))}" value="${esc(q)}"></div>
    <div id="help-list" class="help-list"></div>`, { title: t('help.title'), back: '#/settings', tab: 'settings' });
  const draw = (term) => {
    const all = t('help.sections');
    // Match the search against both the current language and English titles,
    // so in-app help links (which use English keywords) work in every language.
    const en = LANGS.en['help.sections'];
    const s = term.toLowerCase();
    const hits = all.filter(([h, body], i) => !s || `${h} ${body} ${en[i]?.[0] || ''}`.toLowerCase().includes(s));
    $('#help-list').innerHTML = hits.length
      ? hits.map(([h, body]) => `<details ${s ? 'open' : ''}><summary>${esc(h)}</summary><p>${esc(body)}</p></details>`).join('')
      : `<p class="empty">${esc(t('help.noResults', { q: term }))}</p>`;
  };
  $('#hs').oninput = (e) => draw(e.target.value);
  draw(q);
}

function viewAbout() {
  const biz = S.business();
  app.innerHTML = shell(`
    <section class="about">
      <span class="about-icon" aria-hidden="true">${icon.glass}</span>
      <h2 class="about-name">Private Party Time</h2>
      <p>${esc(t('about.desc'))}</p>
      <p class="hint">${esc(t('about.version', { v: APP.version, b: APP.build }))}</p>
      <p>${esc(t('about.createdBy'))}</p>
      <p class="hint">${esc(t('about.copyright', { year: new Date().getFullYear() }))}</p>
    </section>
    <div class="list">
      <a class="list-row" href="#/privacy"><span>${esc(t('settings.privacy'))}</span>${icon.chevron}</a>
      <a class="list-row" href="#/terms"><span>${esc(t('about.terms'))}</span>${icon.chevron}</a>
      <a class="list-row" href="mailto:${esc(APP.supportEmail)}"><span>${esc(t('about.support'))}</span><small>${esc(APP.supportEmail)}</small></a>
      <a class="list-row" href="mailto:${esc(biz.email)}"><span>${esc(biz.name)}</span><small>${esc(biz.email)}</small></a>
      <a class="list-row" href="#/licences"><span>${esc(t('about.licences'))}</span>${icon.chevron}</a>
    </div>`, { title: t('settings.about'), back: '#/settings', tab: 'settings' });
}

function viewLicences() {
  const libs = [
    ['qrcode (node-qrcode)', 'MIT', 'Ryan Day'],
    ['jsQR', 'Apache-2.0', 'Cosmo Wolfe'],
    ['Bodoni Moda (font)', 'SIL Open Font License 1.1', 'Owen Earl (indestructible type*)'],
    ['Manrope (font)', 'SIL Open Font License 1.1', 'Mikhail Sharanda'],
    ['Fontsource', 'MIT', 'Fontsource contributors'],
  ];
  app.innerHTML = shell(`<p class="lead small">${esc(t('licences.lead'))}</p>
    <ul class="lic">${libs.map(([n, l, a]) => `<li><strong>${esc(n)}</strong><span>${esc(l)}</span><small>${esc(a)}</small></li>`).join('')}</ul>`,
  { title: t('licences.title'), back: '#/about', tab: 'settings' });
}

function viewText(kind) {
  app.innerHTML = shell(`<article class="prose">${t(`${kind}.body`).map((p) => `<p>${esc(p)}</p>`).join('')}</article>`,
    { title: t(`${kind}.title`), back: '#/about', tab: 'settings' });
}

// ---------- First-run introduction ----------
function showIntro(force = false) {
  if ($('.intro')) return;
  if (!force && S.settings.introSeen) return;
  let i = 1;
  const dlg = document.createElement('dialog');
  dlg.className = 'intro';
  const draw = () => {
    dlg.innerHTML = `
      <div class="intro-art" aria-hidden="true">${[icon.glass, icon.qr, icon.lock][i - 1]}</div>
      <h2>${esc(t(`intro.${i}.title`))}</h2>
      <p>${esc(t(`intro.${i}.body`))}</p>
      <div class="intro-dots" aria-hidden="true">${[1, 2, 3].map((n) => `<span class="${n === i ? 'on' : ''}"></span>`).join('')}</div>
      <div class="dialog-actions">
        <button class="btn ghost" data-a="skip">${esc(t('intro.skip'))}</button>
        <button class="btn primary" data-a="next">${esc(i < 3 ? t('intro.next') : t('intro.done'))}</button>
      </div>`;
  };
  const finish = () => { S.saveSettings({ introSeen: true }); dlg.close(); dlg.remove(); };
  dlg.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'skip') finish();
    if (a === 'next') { if (i < 3) { i += 1; draw(); dlg.querySelector('[data-a=next]').focus(); } else finish(); }
  });
  dlg.addEventListener('cancel', () => S.saveSettings({ introSeen: true }));
  draw();
  document.body.append(dlg);
  dlg.showModal();
}

render();
