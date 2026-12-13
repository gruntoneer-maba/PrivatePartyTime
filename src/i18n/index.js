// Copyright (c) 2026 CyberCorvus Limited. All rights reserved.
import en from './en.js';
import ro from './ro.js';

export const LANGS = { en, ro };
let current = 'en';

export function detectLang() {
  const nav = (navigator.languages || [navigator.language || 'en']).map((l) => l.slice(0, 2).toLowerCase());
  return nav.find((l) => LANGS[l]) || 'en';
}
export function setLang(code) {
  current = LANGS[code] ? code : 'en';
  document.documentElement.lang = current;
}
export function getLang() { return current; }
export function locale() { return current === 'ro' ? 'ro-RO' : 'en-IE'; }

export function t(key, vars) {
  let s = LANGS[current][key];
  if (s === undefined) s = en[key];
  if (s === undefined) return key;
  if (typeof s !== 'string' || !vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
}
