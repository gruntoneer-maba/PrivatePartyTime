// Copyright (c) 2026 CyberCorvus Limited. All rights reserved.
import QRCode from 'qrcode';

// Long booking links use level L so the code stays easy to scan from a screen.
const opts = (dark, text = '') => ({ errorCorrectionLevel: text.length > 300 ? 'L' : 'M', margin: 1, color: { dark, light: '#FBFCFB' } });

export async function qrSvg(text, dark = '#12352E') {
  return QRCode.toString(text, { ...opts(dark, text), type: 'svg' });
}
export async function qrPng(text, width = 1024) {
  return QRCode.toDataURL(text, { ...opts('#12352E', text), width });
}
