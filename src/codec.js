// Copyright (c) 2026 CyberCorvus Limited. All rights reserved.
// Packs a booking (or a guest menu) into a short, URL-safe string for QR codes
// and links. Everything decoded here is untrusted input and gets validated.
import { STATUSES, EVENT_TYPES, ADDONS, PACKAGES, COCKTAILS } from './config.js';

const toB64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function pipe(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function pack(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  if ('CompressionStream' in window) return 'z' + toB64(await pipe(bytes, new CompressionStream('deflate-raw')));
  return 'j' + toB64(bytes);
}

export async function unpack(s) {
  if (!s || s.length > 4000) throw new Error('bad');
  const kind = s[0];
  let bytes = fromB64(s.slice(1));
  if (kind === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
  else if (kind !== 'j') throw new Error('bad');
  return JSON.parse(new TextDecoder().decode(bytes));
}

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };

// Short keys keep the QR code small.
export function bookingToWire(b) {
  return { v: 1, i: b.id, p: b.pkg, e: b.eventType, d: b.date, s: b.start, h: b.hours, g: b.guests, w: b.venue,
    o: b.setting, a: b.addons, n: b.name, m: b.email, t: b.phone, x: b.notes, c: b.createdAt };
}

export function wireToBooking(w) {
  if (!w || w.v !== 1) throw new Error('bad');
  const id = str(w.i, 12);
  if (!/^PPT-[A-Z0-9]{5}$/.test(id)) throw new Error('bad');
  const pkgIds = PACKAGES.map((p) => p.id);
  const addonIds = ADDONS.map((a) => a.id);
  return {
    id,
    pkg: pkgIds.includes(w.p) ? w.p : pkgIds[0],
    eventType: EVENT_TYPES.includes(w.e) ? w.e : 'other',
    date: /^\d{4}-\d{2}-\d{2}$/.test(w.d) ? w.d : '',
    start: /^\d{2}:\d{2}$/.test(w.s) ? w.s : '19:00',
    hours: num(w.h, 1, 12),
    guests: num(w.g, 1, 1000),
    venue: str(w.w, 300),
    setting: ['in', 'out', 'unsure'].includes(w.o) ? w.o : 'unsure',
    addons: Array.isArray(w.a) ? w.a.filter((a) => addonIds.includes(a)) : [],
    name: str(w.n, 120), email: str(w.m, 160), phone: str(w.t, 40), notes: str(w.x, 1000),
    createdAt: num(w.c, 0, 9e15) || Date.now(),
    status: STATUSES[0], deposit: false, menu: [], barNotes: '',
  };
}

export function menuToWire(b) {
  return { v: 1, n: (b.name || '').split(' ')[0], d: b.date, k: b.menu };
}
export function wireToMenu(w) {
  if (!w || w.v !== 1) throw new Error('bad');
  return {
    name: str(w.n, 60),
    date: /^\d{4}-\d{2}-\d{2}$/.test(w.d) ? w.d : '',
    menu: Array.isArray(w.k) ? w.k.filter((k) => COCKTAILS.includes(k)).slice(0, 14) : [],
  };
}
