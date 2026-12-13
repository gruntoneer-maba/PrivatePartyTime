// Copyright (c) 2026 CyberCorvus Limited. All rights reserved.
// PIN hashing and password-encrypted backups (PBKDF2 + AES-GCM, Web Crypto).
const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function newSalt() { return hex(crypto.getRandomValues(new Uint8Array(16))); }
export async function hashPin(pin, salt) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(salt + ':' + pin)));
}

async function key(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptBackup(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt), enc.encode(JSON.stringify(data)));
  return JSON.stringify({ app: 'privatepartytime', v: 1, kdf: 'PBKDF2-SHA256-250000', salt: b64(salt), iv: b64(iv), data: b64(ct) });
}

export async function decryptBackup(text, password) {
  const f = JSON.parse(text);
  if (f.app !== 'privatepartytime' || f.v !== 1) throw new Error('bad');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, await key(password, unb64(f.salt)), unb64(f.data));
  return JSON.parse(new TextDecoder().decode(pt));
}
