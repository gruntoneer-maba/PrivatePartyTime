// Copyright (c) 2026 CyberCorvus Limited. All rights reserved.
// All data lives in localStorage on this device (offline-first).
import { BUSINESS, PACKAGES, ADDONS } from './config.js';

const K = { settings: 'ppt.settings', bookings: 'ppt.bookings', mine: 'ppt.mine' };

function read(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

const defaults = () => ({
  lang: null, theme: 'auto', barDevice: false, introSeen: false, pinHash: null, pinSalt: null,
  business: {}, prices: {}, addonPrices: {},
});

export const settings = { ...defaults(), ...read(K.settings, {}) };
export function saveSettings(patch) { Object.assign(settings, patch); write(K.settings, settings); }

export function business() { return { ...BUSINESS, ...settings.business }; }
export function packages() { return PACKAGES.map((p) => ({ ...p, ...(settings.prices[p.id] || {}) })); }
export function pkg(id) { return packages().find((p) => p.id === id); }
export function addons() { return ADDONS.map((a) => ({ ...a, ...(settings.addonPrices[a.id] || {}) })); }

// Bookings held by the bar (office)
export function bookings() { return read(K.bookings, []); }
export function getBooking(id) { return bookings().find((b) => b.id === id); }
export function saveBooking(b) {
  const all = bookings();
  const i = all.findIndex((x) => x.id === b.id);
  if (i >= 0) all[i] = b; else all.push(b);
  write(K.bookings, all);
}
export function deleteBooking(id) { write(K.bookings, bookings().filter((b) => b.id !== id)); }
export function replaceBookings(list) { write(K.bookings, list); }

// Requests made by a customer on this phone
export function mine() { return read(K.mine, []); }
export function getMine(id) { return mine().find((b) => b.id === id); }
export function saveMine(b) { const all = mine().filter((x) => x.id !== b.id); all.unshift(b); write(K.mine, all); }

export function deleteEverything() {
  Object.values(K).forEach((k) => localStorage.removeItem(k));
  Object.keys(settings).forEach((k) => delete settings[k]);
  Object.assign(settings, defaults());
}

export function newId() {
  const abc = 'ACDEFGHJKMNPQRTUVWXY34679';
  const r = crypto.getRandomValues(new Uint8Array(5));
  return 'PPT-' + Array.from(r, (n) => abc[n % abc.length]).join('');
}

export function quote(b) {
  const p = pkg(b.pkg);
  if (!p) return { total: 0, deposit: 0 };
  const guests = Number(b.guests) || 0;
  const hours = Number(b.hours) || p.includedHours;
  let total = p.base + guests * p.perGuest + Math.max(0, hours - p.includedHours) * p.extraHour;
  for (const a of addons()) if ((b.addons || []).includes(a.id)) total += a.flat + a.perGuest * guests;
  const deposit = Math.round((total * business().depositPercent) / 100);
  return { total, deposit };
}
