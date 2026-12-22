import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const config = JSON.parse(await readFile(path.join(HERE, 'config.json'), 'utf8'));
const CYCLE = config.cycleSeconds ?? 12;

/* ------------------------------------------------------------------ */
/* data                                                                */
/* ------------------------------------------------------------------ */

let fetched = null;
try {
  fetched = JSON.parse(await readFile(path.join(HERE, 'data', 'github.json'), 'utf8'));
} catch {
  fetched = null;
}
const usingSample = !fetched;
const data = fetched || sampleData();

/* ------------------------------------------------------------------ */
/* themes                                                              */
/* ------------------------------------------------------------------ */

const PALETTE_CYCLE = config.paletteCycleSeconds ?? 240;

const PALETTES = {
  pink: {
    light: {
      card: '#FFF7FB',
      border: '#F3D1E2',
      text: '#2B0B1D',
      muted: '#8B5A75',
      accent: '#E6007E',
      accentDeep: '#A8005B',
      accentText: '#E6007E',
      sheen: '#FF9ACB',
      empty: '#F9E3EF',
      tile: '#FDF0F7',
      tileBorder: '#F3D1E2',
      tag: '#FCECF5',
      tagBorder: '#F0C9DE',
      shades: ['#F9E3EF', '#FBC6E1', '#F77FBF', '#E61E8C', '#A8005B'],
      face: ['#8E0B4E', '#B30F63', '#D9147B', '#F02A92', '#F76BB4', '#FBB3D6', '#FDE4F1'],
    },
    dark: {
      card: '#140912',
      border: '#3A1F33',
      text: '#FFF1F8',
      muted: '#C39DB4',
      accent: '#FF4DA6',
      accentDeep: '#D81B7F',
      accentText: '#FF4DA6',
      sheen: '#FF9ACB',
      empty: '#281323',
      tile: '#1C0E19',
      tileBorder: '#40203A',
      tag: '#231120',
      tagBorder: '#40203A',
      shades: ['#281323', '#50133D', '#81175A', '#C51E84', '#FF4DA6'],
      face: ['#3E0B2C', '#5F0F42', '#8A135A', '#B81A77', '#E62A96', '#FF5CAE', '#FF9ACB'],
    },
  },
  gold: {
    light: {
      card: '#FEFAF0',
      border: '#EAD8B2',
      text: '#251A05',
      muted: '#8A7446',
      accent: '#C99700',
      accentDeep: '#9A6E00',
      accentText: '#A97C00',
      sheen: '#FFD54A',
      empty: '#F5EACF',
      tile: '#FCF4E0',
      tileBorder: '#EAD8B2',
      tag: '#FAF1DA',
      tagBorder: '#E7D4A6',
      shades: ['#F5EACF', '#F0DC9F', '#E5BC50', '#D4A017', '#9A6E00'],
      face: ['#6E4C05', '#956A09', '#BE8D0D', '#DDAE1E', '#EFC54F', '#F7DE9E', '#FDF1D5'],
    },
    dark: {
      card: '#110E08',
      border: '#3B3119',
      text: '#FFF6E2',
      muted: '#B9A67D',
      accent: '#FFC62E',
      accentDeep: '#D19A00',
      accentText: '#FFC62E',
      sheen: '#FFE08A',
      empty: '#26200F',
      tile: '#1A160A',
      tileBorder: '#40351B',
      tag: '#1F1A0C',
      tagBorder: '#40351B',
      shades: ['#26200F', '#4D3C0E', '#7D5F0B', '#C7940A', '#FFC62E'],
      face: ['#3E3109', '#5F4A0B', '#876B0C', '#B88F0D', '#E6B714', '#FFCC3D', '#FFE39A'],
    },
  },
  green: {
    light: {
      card: '#F3FBF5',
      border: '#CBE7D2',
      text: '#0B2213',
      muted: '#5C7D66',
      accent: '#0E9F4A',
      accentDeep: '#076B31',
      accentText: '#0B803B',
      sheen: '#7DE8A8',
      empty: '#E2F3E7',
      tile: '#F0FAF3',
      tileBorder: '#CBE7D2',
      tag: '#EAF7EE',
      tagBorder: '#C5E5CE',
      shades: ['#E2F3E7', '#BCE6C8', '#6BCB8C', '#1FA95C', '#076B31'],
      face: ['#0A5A2C', '#0C7639', '#0F9448', '#14B258', '#3CCB78', '#8CE6AE', '#D7F5E0'],
    },
    dark: {
      card: '#07120B',
      border: '#1B3524',
      text: '#EAFBEE',
      muted: '#9DC4AB',
      accent: '#4ADE80',
      accentDeep: '#1FA65A',
      accentText: '#4ADE80',
      sheen: '#8CF0B0',
      empty: '#0F2115',
      tile: '#0B1A10',
      tileBorder: '#22402C',
      tag: '#0E2013',
      tagBorder: '#22402C',
      shades: ['#0F2115', '#123A22', '#175C34', '#1E854A', '#4ADE80'],
      face: ['#0A2E18', '#0D4223', '#115A30', '#16733D', '#1E9651', '#3FBF75', '#8CF0B0'],
    },
  },
};

const START_PALETTE = PALETTES[process.env.PALETTE] ? process.env.PALETTE : 'pink';
const PALETTE_ORDER = [START_PALETTE, ...Object.keys(PALETTES).filter((k) => k !== START_PALETTE)];

function flattenPalette(p) {
  const flat = {};
  for (const k of ['card', 'border', 'text', 'muted', 'accent', 'accentDeep', 'accentText', 'sheen', 'empty', 'tile', 'tileBorder', 'tag', 'tagBorder']) {
    flat[k] = p[k];
  }
  p.shades.forEach((c, i) => {
    flat[`shade${i}`] = c;
  });
  p.face.forEach((c, i) => {
    flat[`face${i}`] = c;
  });
  return flat;
}
const VAR_NAMES = {
  card: '--bg',
  border: '--bd',
  text: '--tx',
  muted: '--mu',
  accent: '--ac',
  accentDeep: '--ad',
  accentText: '--at',
  sheen: '--sh',
  empty: '--em',
  tile: '--tl',
  tileBorder: '--tb',
  tag: '--tg',
  tagBorder: '--gb',
};
const cssVarName = (key) =>
  VAR_NAMES[key] || (key.startsWith('shade') ? `--s${key.slice(5)}` : key.startsWith('face') ? `--f${key.slice(4)}` : `--${key}`);
function paletteVars(p) {
  const vars = {};
  for (const key of Object.keys(flattenPalette(p))) vars[key] = `var(${cssVarName(key)})`;
  vars.shades = p.shades.map((_, i) => vars[`shade${i}`]);
  vars.face = p.face.map((_, i) => vars[`face${i}`]);
  return vars;
}

const THEMES = {
  light: { dark: false, ...paletteVars(PALETTES[START_PALETTE].light) },
  dark: { dark: true, ...paletteVars(PALETTES[START_PALETTE].dark) },
};

const LANG_COLORS = {
  Python: '#3776AB',
  HTML: '#E34C26',
  CSS: '#663399',
  JavaScript: '#F7DF1E',
  TypeScript: '#3178C6',
  Shell: '#4EAA25',
  C: '#A8B9CC',
  'C++': '#00599C',
  'C#': '#512BD4',
  Java: '#ED8B00',
  Go: '#00ADD8',
  Rust: '#DEA584',
  PHP: '#777BB4',
  Ruby: '#CC342D',
  'Jupyter Notebook': '#F37626',
  Dockerfile: '#2496ED',
  Vue: '#41B883',
  Svelte: '#FF3E00',
  Kotlin: '#7F52FF',
  Swift: '#F05138',
  SCSS: '#C6538C',
  Makefile: '#427819',
  PowerShell: '#5391FE',
  Batchfile: '#C1F12E',
  Assembly: '#6E4C13',
};

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const N = (v) => {
  const n = Math.round(Number(v) * 100) / 100;
  return Object.is(n, -0) ? '0' : String(n);
};
const tw = (s, size) => String(s).length * size * 0.6;
const dc = (ms) => `d${Math.max(0, Math.round(ms / 40))}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* colour helpers */
function hexToRgb(hex) {
  let h = String(hex || '').replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(rgb) {
  return (
    '#' +
    rgb
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}
function luminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0.5;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function mix(hexA, hexB, amount) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  if (!a || !b) return hexA;
  return rgbToHex(a.map((v, i) => v * (1 - amount) + b[i] * amount));
}
function readable(hex, t) {
  const rgb = hexToRgb(hex);
  if (!rgb) return t.accent;
  const value = '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
  const L = luminance(value);
  if (t.dark && L < 0.3) return mix(value, '#FFFFFF', 0.42);
  if (!t.dark && L > 0.55) return mix(value, '#140A0B', 0.42);
  return value;
}

function T(x, y, str, size, fill, opts = {}) {
  const weight = opts.weight ?? 400;
  const anchor = opts.anchor ? ` text-anchor="${opts.anchor}"` : '';
  const cls = opts.cls ? ` class="${opts.cls}"` : '';
  const opacity = opts.opacity != null ? ` opacity="${opts.opacity}"` : '';
  return `<text x="${N(x)}" y="${N(y)}" font-size="${N(size)}" font-weight="${weight}" fill="${fill}"${anchor}${cls}${opacity}>${esc(str)}</text>`;
}

function frame(w, h, t) {
  return `<rect x="1" y="1" width="${N(w - 2)}" height="${N(h - 2)}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>`;
}

function sectionHead(t, title, sub, x = 40, y = 42) {
  let out = `<rect x="${N(x)}" y="${N(y - 11)}" width="12" height="12" rx="2.5" fill="${t.accent}"/>`;
  out += T(x + 23, y, title, 20, t.text, { weight: 700 });
  if (sub) out += T(x + 23 + tw(title, 20) + 16, y, sub, 17, t.muted);
  return out;
}

function sampleBadge(t, w, margin = 34) {
  const label = 'sample data';
  const bw = Math.round(tw(label, 13.5) + 24);
  const x = w - margin - bw;
  const y = 24;
  return (
    `<rect x="${x}" y="${y}" width="${bw}" height="26" rx="13" fill="none" stroke="${t.border}" stroke-width="1.6"/>` +
    T(x + bw / 2, y + 18, label, 13.5, t.muted, { anchor: 'middle' })
  );
}

function fmtNum(v) {
  return Number(v || 0).toLocaleString('en-US');
}

function fmtDate(iso) {
  if (!iso) return '';
  const [, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

function fmtRange(start, end) {
  if (!start || !end) return 'no activity yet';
  if (start === end) return fmtDate(start);
  return `${fmtDate(start)} \u2013 ${fmtDate(end)}`;
}

function wrapText(str, maxWidth, size, maxLines = 2) {
  const maxChars = Math.max(4, Math.floor(maxWidth / (size * 0.6)));
  const words = String(str).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (!line.length) {
      line = word;
    } else if ((line + ' ' + word).length <= maxChars) {
      line += ' ' + word;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    if (last.length + 3 > maxChars) last = last.slice(0, maxChars - 3);
    kept[maxLines - 1] = last.replace(/[\s,.;:-]+$/, '') + '...';
    return kept;
  }
  return lines;
}

function median(values) {
  const arr = values.slice().sort((a, b) => a - b);
  if (!arr.length) return 0;
  const mid = Math.floor(arr.length / 2);
  return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* sample data                                                         */
/* ------------------------------------------------------------------ */

function sampleData() {
  const rnd = mulberry32(0x5eed1234);
  const now = new Date();
  const todayUTC = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dow = new Date(todayUTC).getUTCDay();
  const lastSunday = todayUTC - dow * 86400000;
  const firstSunday = lastSunday - 52 * 7 * 86400000;
  const totalDays = 53 * 7;
  const counts = new Array(totalDays).fill(0);
  const longEnd = totalDays - 50;
  const longLen = 23;
  const longStart = longEnd - longLen + 1;
  const curLen = 7;
  const curStart = totalDays - curLen;
  for (let i = 0; i < totalDays; i++) {
    if (i >= longStart && i <= longEnd) {
      counts[i] = 2 + Math.floor(rnd() * 5);
    } else if (i >= curStart) {
      counts[i] = 1 + Math.floor(rnd() * 4);
    } else {
      const r = rnd();
      counts[i] =
        r < 0.45 ? 0 : r < 0.75 ? 1 + Math.floor(rnd() * 3) : r < 0.92 ? 4 + Math.floor(rnd() * 4) : 8 + Math.floor(rnd() * 5);
    }
  }
  counts[longEnd + 1] = 0;
  counts[curStart - 1] = 0;
  const weeks = [];
  for (let w = 0; w < 53; w++) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const i = w * 7 + d;
      const date = new Date(firstSunday + i * 86400000).toISOString().slice(0, 10);
      week.push({ date, count: counts[i], week: w });
    }
    weeks.push(week);
  }
  return {
    fetchedAt: null,
    login: config.github.username,
    stats: { commits: 106, prs: 0, issues: 0, stars: 7, repos: 37, followers: 13 },
    calendar: { total: counts.reduce((a, b) => a + b, 0), weeks },
    languages: [
      { name: 'Python', color: '#3776AB', size: 42 },
      { name: 'HTML', color: '#E34C26', size: 24 },
      { name: 'TypeScript', color: '#3178C6', size: 15 },
      { name: 'JavaScript', color: '#F7DF1E', size: 12 },
      { name: 'Shell', color: '#4EAA25', size: 7 },
    ],
  };
}

function computeLanguageShares(list) {
  const clean = (list || []).filter((l) => l && l.size > 0);
  if (!clean.length) return [{ name: 'code', color: null, size: 1, count: 100, percent: 100 }];
  const total = clean.reduce((a, b) => a + b.size, 0);
  const sorted = clean.slice().sort((a, b) => b.size - a.size);
  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5);
  const groups = top.map((l) => ({ name: l.name, color: l.color || LANG_COLORS[l.name] || null, size: l.size }));
  const restSize = rest.reduce((a, b) => a + b.size, 0);
  if (restSize > 0) groups.push({ name: 'other', color: null, size: restSize });
  const exact = groups.map((g) => (g.size / total) * 100);
  const counts = exact.map(Math.floor);
  const remaining = 100 - counts.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => ({ i, frac: e - Math.floor(e) })).sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < remaining; k++) counts[order[k % order.length].i]++;
  return groups.map((g, i) => ({ ...g, count: counts[i], percent: counts[i] }));
}

function computeStreaks(weeks) {
  const days = weeks.flat().slice().sort((a, b) => a.date.localeCompare(b.date));
  let longest = { len: 0, start: null, end: null };
  let run = null;
  for (const d of days) {
    if (d.count > 0) {
      if (!run) run = { len: 0, start: d.date, end: d.date };
      run.len++;
      run.end = d.date;
      if (run.len > longest.len) longest = { ...run };
    } else {
      run = null;
    }
  }
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  const current = { len: 0, start: null, end: null };
  let endSet = false;
  for (; i >= 0 && days[i].count > 0; i--) {
    if (!endSet) {
      current.end = days[i].date;
      endSet = true;
    }
    current.start = days[i].date;
    current.len++;
  }
  return { longest, current };
}

/* ------------------------------------------------------------------ */
/* icons                                                               */
/* ------------------------------------------------------------------ */

const SI = new Map();
for (const key of Object.keys(simpleIcons)) {
  if (!key.startsWith('si')) continue;
  const icon = simpleIcons[key];
  if (!icon) continue;
  if (icon.slug) SI.set(String(icon.slug).toLowerCase(), icon);
  SI.set(key.slice(2).toLowerCase(), icon);
  if (icon.title) SI.set(String(icon.title).toLowerCase().replace(/\s+/g, ''), icon);
}

const LINE_ICONS = {
  ghidra:
    '<path d="M4.5 15.5c.8-4.6 4.4-8.5 9.7-9.9l2.5-.7-1.6 3.9 4.9 1.1-2.9 3.2 1.9 5-4.7-1.9-3.1 3-1.6-3.2-2.2.4z"/><circle cx="12.6" cy="10.6" r=".9" fill="currentColor" stroke="none"/>',
  jadx:
    '<path d="M5 9h11v5.5A4.5 4.5 0 0 1 11.5 19h-2A4.5 4.5 0 0 1 5 14.5V9z"/><path d="M16 10h1.8a2.7 2.7 0 0 1 0 5.4H16"/><path d="M8 3.5c0 1.6 1.5 1.6 1.5 3.2M12 3.5c0 1.6 1.5 1.6 1.5 3.2"/><path d="M4 21h14"/>',
  nmap:
    '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l5.5-5.5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
  sqlmap:
    '<ellipse cx="9.5" cy="5.5" rx="6" ry="2.5"/><path d="M3.5 5.5v11c0 1.4 2.7 2.5 6 2.5 1 0 1.9-.08 2.7-.23"/><path d="M3.5 11c0 1.4 2.7 2.5 6 2.5 1 0 1.9-.08 2.7-.23"/><path d="M15.5 16h5.5M18.5 13.5L21 16l-2.5 2.5"/>',
  ffuf: '<path d="M3.5 5h17l-6.5 7.5V19l-4-2v-4.5L3.5 5z"/>',
  hydra:
    '<path d="M12 4v17"/><path d="M12 21l-3-3M12 21l3-3"/><path d="M4 4v5a4 4 0 0 0 4 4h1M20 4v5a4 4 0 0 1-4 4h-1M12 4v8"/>',
  email:
    '<rect x="3.2" y="5.8" width="17.6" height="12.4" rx="2.2"/><path d="M4 7.5l8 5.5 8-5.5"/>',
  linkedin:
    '<rect x="3" y="3" width="18" height="18" rx="3.2"/><circle cx="8" cy="8.2" r="1.15" fill="currentColor" stroke="none"/><path d="M8 11.2V17"/><path d="M12.3 17v-5.8"/><path d="M12.3 13.6c.5-1.5 1.6-2.4 3-2.4 1.6 0 2.9 1.1 2.9 3.2V17"/>',
  powershell: '<path d="M4.5 6.5 11 12l-6.5 5.5"/><path d="M12.5 17.5h7"/>',
  windows: '<rect x="4" y="4" width="7.2" height="7.2" rx=".6"/><rect x="12.8" y="4" width="7.2" height="7.2" rx=".6"/><rect x="4" y="12.8" width="7.2" height="7.2" rx=".6"/><rect x="12.8" y="12.8" width="7.2" height="7.2" rx=".6"/>',
  server: '<rect x="3.5" y="4" width="17" height="6.5" rx="1.5"/><rect x="3.5" y="13.5" width="17" height="6.5" rx="1.5"/><path d="M7 7.2h.01M7 16.7h.01"/>',
  api: '<path d="M8.5 4H5.5v16h3M15.5 4h3v16h-3"/><circle cx="12" cy="12" r="2.4"/>',
  wifi: '<path d="M3.5 10a12.5 12.5 0 0 1 17 0"/><path d="M6.5 13.4a8 8 0 0 1 11 0"/><path d="M9.5 16.7a3.8 3.8 0 0 1 5 0"/><circle cx="12" cy="19.6" r="1" fill="currentColor" stroke="none"/>',
  scan: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.4 15.4 4.6 4.6"/><path d="M7.5 10.5h1.6l1-2.2 1.6 4.4 1.1-2.2h1.7"/>',
  network: '<circle cx="12" cy="4.8" r="2.1"/><circle cx="4.8" cy="18.2" r="2.1"/><circle cx="19.2" cy="18.2" r="2.1"/><path d="M12 6.9v4.4M10.4 12.3 6.3 16.2M13.6 12.3l4.1 3.9"/>',
  directory: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M8.5 9.5v10"/>',
  paw: '<ellipse cx="8.2" cy="9.2" rx="1.6" ry="2"/><ellipse cx="12" cy="7.2" rx="1.6" ry="2"/><ellipse cx="15.8" cy="9.2" rx="1.6" ry="2"/><path d="M12 11.5c-2.8 0-4.8 2-4.8 4 0 1.7 1.5 2.8 3.2 2.8.7 0 1.1-.2 1.6-.2s.9.2 1.6.2c1.7 0 3.2-1.1 3.2-2.8 0-2-2-4-4.8-4Z"/>',
  ldap: '<rect x="9" y="3" width="6" height="4.2" rx="1"/><rect x="3" y="16.8" width="6" height="4.2" rx="1"/><rect x="15" y="16.8" width="6" height="4.2" rx="1"/><path d="M12 7.2v4.6M6 16.8v-2.5h12v2.5"/>',
  share: '<path d="M4 7.5a2 2 0 0 1 2-2h3.8l2 2H18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-10Z"/><path d="M12 11v5.5M9.4 13.6 12 11l2.6 2.6"/>',
  rpc: '<path d="M3.5 8.5h14"/><path d="m14.5 5.5 3 3-3 3"/><path d="M20.5 15.5h-14"/><path d="m9.5 12.5-3 3 3 3"/>',
  policy: '<path d="M6 3.5h8.5L18.5 7.5v13H6v-17Z"/><path d="M14 3.5v4.5h4.5"/><path d="M12.2 11.6 9.7 12.6v2.8c0 1.9 1.2 3.1 2.5 3.6 1.3-.5 2.5-1.7 2.5-3.6v-2.8l-2.5-1Z"/>',
  enumerate: '<path d="M4 6.5h10M4 12h7.5M4 17.5h9"/><circle cx="16.8" cy="14.8" r="3.6"/><path d="m19.4 17.4 2.8 2.8"/>',
  hook: '<path d="M12 3.5v9.7a4 4 0 1 0 4 4"/><path d="M9 3.5h6"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M10.6 18.6h2.8"/>',
  android: '<path d="M7 10.5a5 5 0 0 1 10 0V17H7v-6.5Z"/><path d="M7 12H4.5M17 12h2.5M8.8 5.4 7.6 3.8M15.2 5.4l1.2-1.6"/><circle cx="9.8" cy="9" r=".9" fill="currentColor" stroke="none"/><circle cx="14.2" cy="9" r=".9" fill="currentColor" stroke="none"/>',
  eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  alert: '<path d="M12 3.5 2.8 19.5h18.4L12 3.5Z"/><path d="M12 9.5v4.6"/><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none"/>',
  onion: '<path d="M12 21c-4.6-2.6-7-6.2-7-10.2a7 7 0 0 1 14 0c0 4-2.4 7.6-7 10.2Z"/><path d="M12 17.6c-2.7-1.7-4-3.9-4-6.8a4 4 0 0 1 8 0c0 2.9-1.3 5.1-4 6.8Z"/><path d="M12 4V1.8"/>',

};

const GLYPHS = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function buildHeader(t, themeName, photoA, photoB) {
  const photo = photoA;
  const W = 1280;
  const H = 420;
  const parts = [frame(W, H, t)];

  // photo (full image, no palette/color remap)
  const px0 = 36;
  const py0 = 30;
  const pSize = 360;
  const pFiles = (config.photo && Array.isArray(config.photo.files) && config.photo.files.length)
    ? config.photo.files
    : [(config.photo && config.photo.file) || 'profile/avatar.jpg'];
  const pImgs = pFiles.map((f) => LOGO_CACHE.get(f)).filter(Boolean);
  if (pImgs.length) {
    parts.push(`<defs><clipPath id="avatarClip"><rect x="${px0}" y="${py0}" width="${pSize}" height="${pSize}" rx="18"/></clipPath><linearGradient id="glassG" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.18"/><stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.05"/><stop offset="100%" stop-color="var(--ac)" stop-opacity="0.05"/></linearGradient><linearGradient id="glassEdge" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.50"/><stop offset="100%" stop-color="var(--ac)" stop-opacity="0.22"/></linearGradient></defs>`);
    pImgs.forEach((img, i) => {
      const cls = i === 0 ? 'photoA' : `photoB photoB${i}`;
      const op = i === 0 ? '' : ' opacity="0"';
      parts.push(`<image class="${cls}"${op} x="${px0}" y="${py0}" width="${pSize}" height="${pSize}" preserveAspectRatio="xMidYMid slice" href="${img.uri}" clip-path="url(#avatarClip)"/>`);
    });
    parts.push(`<rect x="${px0}" y="${py0}" width="${pSize}" height="${pSize}" rx="18" fill="url(#glassG)" clip-path="url(#avatarClip)"/>`);
    parts.push(`<rect x="${px0+1}" y="${py0+1}" width="${pSize-2}" height="${pSize-2}" rx="17" fill="none" stroke="url(#glassEdge)" stroke-width="1.2" clip-path="url(#avatarClip)"/>`);
    parts.push(`<ellipse cx="${px0 + pSize*0.28}" cy="${py0 + 34}" rx="${pSize*0.22}" ry="22" fill="#FFFFFF" opacity="0.10" clip-path="url(#avatarClip)"/>`);
    parts.push(`<rect x="${px0}" y="${py0}" width="${pSize}" height="${pSize}" rx="18" fill="none" stroke="${t.border}" stroke-width="2"/>`);
  } else {
    const pPitch = 9;
    const pCell = 8;
    const altCells = [];
    for (let r = 0; r < 40; r++) {
      for (let c = 0; c < 40; c++) {
        const i = r * 40 + c;
        const a = photoA[i];
        const b = (photoB || photoA)[i];
        const fa = a < 0 ? t.empty : t.face[a];
        const fb = b < 0 ? t.empty : t.face[b];
        const x = px0 + c * pPitch;
        const y = py0 + r * pPitch;
        parts.push(`<rect x="${x}" y="${y}" width="${pCell}" height="${pCell}" rx="1.6" fill="${fa}" class="p ${dc((c + r) * 5)}"/>`);
        if (a !== b) altCells.push(`<rect x="${x}" y="${y}" width="${pCell}" height="${pCell}" rx="1.6" fill="${fb}"/>`);
      }
    }
    if (altCells.length) parts.push(`<g class="photoalt">${altCells.join('')}</g>`);
  }

  // name in a 5x7 pixel font: first word 2s, then the second word, on a 4s loop
  const nameWords = String(config.header.name || 'ME')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((l) => l.slice(0, 9));
  const name = nameWords.join(' ');
  const rows = 7;
  const padRows = 1;
  const totalRows = rows + padRows * 2;
  const nPitch = 20;
  const nCell = 17;
  const nx = 432;
  const ny = 74;
  const cols = Math.max(...nameWords.map((w) => w.length)) * 6 - 1;
  const nameW = cols * nPitch - (nPitch - nCell);
  const seed = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = mulberry32(seed);

  // uniform contribution-graph backdrop
  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < cols; c++) {
      parts.push(
        `<rect x="${N(nx + c * nPitch)}" y="${N(ny + r * nPitch)}" width="${nCell}" height="${nCell}" rx="3" fill="${t.empty}" class="p ${dc(60 + c * 9 + r * 4)}"/>`
      );
    }
  }
  // name squares light up left to right, alternating between the words
  nameWords.forEach((word, wi) => {
    const cells = [];
    [...word].forEach((ch, ci) => {
      const glyph = GLYPHS[ch];
      if (!glyph) return;
      glyph.forEach((rowStr, r) => {
        [...rowStr].forEach((bit, gx) => {
          if (bit !== '1') return;
          const col = ci * 6 + gx;
          cells.push(
            `<rect x="${N(nx + col * nPitch)}" y="${N(ny + (padRows + r) * nPitch)}" width="${nCell}" height="${nCell}" rx="3" fill="${t.accent}" class="p ${dc(650 + col * 22 + r * 5)}"/>`
          );
        });
      });
    });
    parts.push(`<g class="${wi === 0 ? 'nameA' : 'nameB'}"${wi === 0 ? '' : ' opacity="0"'}>${cells.join('')}</g>`);
  });
  const blockH = totalRows * nPitch;

  // soft light sweep across the name
  parts.push(
    `<rect x="${N(nx - 160)}" y="${N(ny - 6)}" width="160" height="${N(blockH + 12)}" fill="url(#swG)" class="sweep"/>`
  );

  // twinkling sparkles floating around the name
  const star = 'M0 -7C.65 -2.3 2.3 -.65 7 0C2.3 .65 .65 2.3 0 7C-.65 2.3 -2.3 .65 -7 0C-2.3 -.65 -.65 -2.3 0 -7Z';
  const sparks = [
    [413, 52, 4.6, 0],
    [1262, 88, 5.2, 320],
    [409, 172, 5.6, 680],
    [1265, 178, 4.2, 1020],
    [414, 262, 4.2, 1360],
    [1258, 246, 5.4, 1700],
  ];
  for (const [sx, sy, ss, sd] of sparks) {
    parts.push(
      `<g transform="translate(${sx},${sy}) scale(${N(ss / 7)})"><path d="${star}" fill="${t.accent}" class="tw ${dc(sd)}"/></g>`
    );
  }

  // role and location
  const roleY = 298;
  parts.push(T(nx + 1, roleY, config.header.role, 20, t.text, { weight: 700, cls: `f ${dc(1000)}` }));
  parts.push(`<rect x="${nx}" y="${roleY + 13}" width="12" height="12" rx="2.5" fill="${t.accent}" class="p ${dc(1080)}"/>`);
  parts.push(T(nx + 23, roleY + 25.5, config.header.location, 16.5, t.muted, { cls: `f ${dc(1100)}` }));

  const defs =
    '<linearGradient id="swG" x1="0" y1="0" x2="1" y2="0">' +
    `<stop offset="0" stop-color="${t.sheen}" stop-opacity="0"/>` +
    `<stop offset="0.5" stop-color="${t.sheen}" stop-opacity="0.55"/>` +
    `<stop offset="1" stop-color="${t.sheen}" stop-opacity="0"/>` +
    '</linearGradient>';
  const photoCount = ((config.photo && Array.isArray(config.photo.files) && config.photo.files.length) ? config.photo.files : [(config.photo && config.photo.file) || 'profile/avatar.jpg']).length;
  const stepPct = 100 / photoCount;
  const fade = Math.min(6, stepPct * 0.18);
  let photoCss = '';
  for (let i = 0; i < photoCount; i++) {
    const start = i * stepPct;
    const end = (i + 1) * stepPct;
    const a = start === 0 ? `0%,${(end - fade).toFixed(3)}%{opacity:1}` : `${(start).toFixed(3)}%{opacity:1}${(end - fade).toFixed(3)}%{opacity:1}`;
    const b = `${(end).toFixed(3)}%,100%{opacity:0}`;
    const name = i === 0 ? 'photoA' : `photoB${i}`;
    const sel = i === 0 ? '.photoA' : `.photoB${i}`;
    photoCss += `@keyframes ${name}{${start===0?`0%,${(end-fade).toFixed(3)}%{opacity:1}${(end).toFixed(3)}%,${(100-fade).toFixed(3)}%{opacity:0}100%{opacity:1}`:`0%,${(start-fade).toFixed(3)}%{opacity:0}${(start).toFixed(3)}%,${(end-fade).toFixed(3)}%{opacity:1}${(end).toFixed(3)}%,100%{opacity:0}`}}${sel}{animation:${name} ${photoCount * 3}s ease-in-out infinite both}`;
  }
  const extraCss = `@keyframes nsA{0%{opacity:1}50%,100%{opacity:0}}@keyframes nsB{0%{opacity:0}50%,100%{opacity:1}}.nameA{animation:nsA 8s steps(1,end) infinite both}.nameB{animation:nsB 8s steps(1,end) infinite both}` + `@keyframes sweep{0%,19%{transform:translateX(0);opacity:0}24%{opacity:.8}40%{transform:translateX(${N(nameW + 180)}px);opacity:0}100%{transform:translateX(${N(nameW + 180)}px);opacity:0}}.sweep{animation:sweep ${CYCLE}s linear infinite both}` + photoCss;
  return { w: W, h: H, body: parts.join(''), defs, extraCss };
}

function buildAbout(t) {
  const W = 1280;
  const commits = config.about || [];
  const n = commits.length;
  const firstY = 102;
  const step = 46;
  const H = firstY + Math.max(0, n - 1) * step + 46;
  const parts = [frame(W, H, t), sectionHead(t, 'about', 'git log --graph · learning journey')];
  const lineX = 56;
  const y1 = firstY - 6.5;
  const y2 = firstY + Math.max(0, n - 1) * step - 6.5;
  parts.push(
    `<line x1="${lineX}" y1="${N(y1)}" x2="${lineX}" y2="${N(y2)}" stroke="${t.accentDeep}" stroke-width="2.5" stroke-linecap="butt" pathLength="1" stroke-dasharray="1" stroke-dashoffset="0" class="g"/>`
  );
  commits.forEach((c, i) => {
    const y = firstY + i * step;
    const delay = 380 + i * 380;
    if (i === 0) {
      parts.push(
        `<rect x="${N(lineX - 7.5)}" y="${N(y - 14)}" width="15" height="15" rx="3.5" fill="${t.card}" stroke="${t.accent}" stroke-width="2.5" class="p ${dc(delay)}"/>`
      );
    } else {
      parts.push(
        `<rect x="${N(lineX - 7.5)}" y="${N(y - 14)}" width="15" height="15" rx="3.5" fill="${t.accent}" class="p ${dc(delay)}"/>`
      );
    }
    const hash = crypto.createHash('sha1').update(String(c.text)).digest('hex').slice(0, 7);
    let tx = 84;
    let row = T(tx, y, hash, 17.5, t.muted);
    tx += tw(hash, 17.5) + 12;
    if (i === 0) {
      const head = '(HEAD -> main)';
      row += T(tx, y, head, 17.5, t.accentText, { weight: 700 });
      tx += tw(head, 17.5) + 12;
    }
    row += T(tx, y, c.text, 17.5, t.text);
    const endX = tx + tw(String(c.text), 17.5);
    const dateStart = 1252 - tw(String(c.date), 15.5) - 18;
    if (endX > dateStart) console.warn(`about line ${i} is too wide and may collide with its date`);
    parts.push(`<g class="f ${dc(delay + 70)}">${row}</g>`);
    parts.push(T(1252, y, c.date, 15.5, t.muted, { anchor: 'end', cls: `o ${dc(delay + 170)}` }));
  });
  return { w: W, h: H, body: parts.join('') };
}

function wrapLabel(name, maxW, maxLines = 2, base = 15, min = 9) {
  const words = String(name).split(/\s+/).filter(Boolean);
  for (let size = base; size >= min; size -= 1) {
    const per = maxW / (size * 0.6);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? cur + ' ' + w : w;
      if (next.length <= per || !cur) cur = next;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length <= maxLines && lines.every((l) => l.length <= per)) return { size, lines };
  }
  const size = min;
  const per = maxW / (size * 0.6);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (next.length <= per || !cur) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  const trimmed = lines.slice(0, maxLines);
  const last = trimmed[trimmed.length - 1];
  if (last.length > per) trimmed[trimmed.length - 1] = last.slice(0, Math.max(1, Math.floor(per) - 1)) + '\u2026';
  return { size, lines: trimmed };
}

function buildStack(t, group = 'stack', items = null) {
  const W = 1280;
  const sc = config.stack;
  const tools = items || (Array.isArray(sc) ? sc : (sc && sc[group]) || []);
  const perRow = 8;
  const rows = Math.max(1, Math.ceil(tools.length / perRow));
  const tileW = 141;
  const tileH = 126;
  const gap = 12;
  const rowGap = 14;
  const x0 = 34;
  const y0 = 80;
  const gBottom = y0 + rows * tileH + Math.max(0, rows - 1) * rowGap;
  const H = gBottom + 22;
  let defs =
    `<linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" class="ga" stop-opacity=".28"/><stop offset=".45" class="ga" stop-opacity=".07"/><stop offset="1" class="ga" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="disc" cx=".5" cy=".35" r=".72">` +
    `<stop offset="0" class="ga" stop-opacity=".38"/><stop offset="1" class="ga" stop-opacity=".07"/></radialGradient>` +
    `<linearGradient id="glint" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
  const parts = [frame(W, H, t), sectionHead(t, group, `ls ~/${group} | wc -l \u2192 ${tools.length}`)];
  tools.forEach((tool, i) => {
    const r = Math.floor(i / perRow);
    const c = i % perRow;
    const x = x0 + c * (tileW + gap);
    const y = y0 + r * (tileH + rowGap);
    const cx = x + tileW / 2;
    const iy = y + 50;
    const d = dc(150 + i * 90);
    defs += `<clipPath id="tc${i}"><rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="16"/></clipPath>`;
    let inner = `<rect x="${N(x + 3)}" y="${N(y + 5)}" width="${N(tileW - 6)}" height="${N(tileH - 2)}" rx="16" fill="var(--ac)" opacity=".09"/>`;
    inner += `<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="16" fill="var(--tl)"/>`;
    inner += `<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="16" fill="url(#glass)" stroke="var(--tb)" stroke-width="1.5"/>`;
    inner += `<rect x="${N(x + 0.8)}" y="${N(y + 0.8)}" width="${N(tileW - 1.6)}" height="${N(tileH - 1.6)}" rx="15.2" fill="none" stroke="var(--ac)" stroke-opacity=".30" stroke-width="1.6"/>`;
    inner +=
      `<g class="glow ${d}" style="transform-origin:${N(cx)}px ${N(iy)}px">` +
      `<circle cx="${N(cx)}" cy="${N(iy)}" r="27" fill="url(#disc)" stroke="var(--ac)" stroke-opacity=".38" stroke-width="1.4"/></g>`;
    inner += `<g class="ico ${d}" style="transform-origin:${N(cx)}px ${N(iy)}px">${iconMarkup(tool, cx, iy, 40, t)}</g>`;
    const label = wrapLabel(tool.name, tileW - 16);
    const lh = label.size + 2;
    const startY = y + 98 - ((label.lines.length - 1) * lh) / 2;
    label.lines.forEach((ln, k) => {
      inner += T(cx, startY + k * lh, ln, label.size, t.text, { anchor: 'middle' });
    });
    inner += `<g clip-path="url(#tc${i})"><g transform="translate(${N(cx)},${N(y + tileH / 2)}) skewX(-20)"><rect class="shine ${d}" x="-13" y="${N(-tileH / 2 - 10)}" width="26" height="${tileH + 20}" fill="url(#glint)"/></g></g>`;
    parts.push(`<g class="flip ${d}">${inner}</g>`);
  });

  const extraCss = `.ga{stop-color:var(--ac)}`;
  return { w: W, h: H, body: parts.join(''), defs, extraCss };
}

function buildStats(t) {
  const W = 630;
  const H = 360;
  const parts = [frame(W, H, t), sectionHead(t, 'stats', 'github in numbers', 30, 42)];
  if (usingSample) parts.push(sampleBadge(t, W));
  const s = data.stats || {};
  const items = [
    { label: 'commits', value: s.commits ?? 0 },
    { label: 'prs', value: s.prs ?? 0 },
    { label: 'issues', value: s.issues ?? 0 },
    { label: 'stars', value: s.stars ?? 0 },
    { label: 'repos', value: s.repos ?? 0 },
  ];
  const baseline = 296;
  const maxV = Math.max(1, ...items.map((it) => it.value));
  const maxBlocks = 12;
  const pitch = 14;
  const blockH = 12;
  const blockW = 50;
  const colW = (W - 60) / 5;
  items.forEach((it, i) => {
    const cx = 30 + colW * (i + 0.5);
    const count = it.value > 0 ? Math.max(1, Math.round((Math.log1p(it.value) / Math.log1p(maxV)) * maxBlocks)) : 0;
    const baseDelay = 220 + i * 150;
    for (let j = 0; j < count; j++) {
      const y = baseline - (j + 1) * pitch + 2;
      const fill = j >= count - Math.ceil(count / 2) ? t.accent : t.accentDeep;
      parts.push(
        `<rect x="${N(cx - blockW / 2)}" y="${N(y)}" width="${blockW}" height="${blockH}" rx="3.5" fill="${fill}" class="drop ${dc(baseDelay + j * 45)}"/>`
      );
    }
    const topY = count > 0 ? baseline - count * pitch + 2 : baseline - 10;
    parts.push(
      T(cx, topY - 10, fmtNum(it.value), 26, t.text, {
        weight: 700,
        anchor: 'middle',
        cls: `p ${dc(baseDelay + count * 45 + 140)}`,
      })
    );
    parts.push(T(cx, 334, it.label, 15, t.muted, { anchor: 'middle' }));
  });
  return { w: W, h: H, body: parts.join('') };
}

function buildLanguages(t) {
  const W = 630;
  const H = 360;
  const parts = [frame(W, H, t), sectionHead(t, 'languages', 'code by bytes', 30, 42)];
  if (usingSample) parts.push(sampleBadge(t, W));
  const langs = computeLanguageShares(data.languages);
  const gx = 30;
  const gy = 86;
  const pitch = 25;
  const cell = 21;
  for (let i = 0; i < 100; i++) {
    const x = gx + (i % 10) * pitch;
    const y = gy + Math.floor(i / 10) * pitch;
    parts.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="5" fill="${t.empty}"/>`);
  }
  let idx = 0;
  for (const lang of langs) {
    const col = lang.color || LANG_COLORS[lang.name] || (lang.name === 'other' ? '#8B949E' : t.muted);
    for (let k = 0; k < lang.count; k++) {
      const x = gx + (idx % 10) * pitch;
      const y = gy + Math.floor(idx / 10) * pitch;
      parts.push(
        `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="5" fill="${col}" class="p ${dc(100 + idx * 14)}"/>`
      );
      idx++;
    }
  }
  const lx = 306;
  langs.forEach((lang, i) => {
    const y = 112 + i * 40;
    const col = lang.color || LANG_COLORS[lang.name] || (lang.name === 'other' ? '#8B949E' : t.muted);
    const display = lang.name === 'other' ? 'other' : lang.name;
    const nameSize = 17;
    const nameMax = 602 - (lx + 26) - 54;
    let name = display;
    while (tw(name, nameSize) > nameMax && name.length > 4) name = name.slice(0, -2);
    if (name !== display) name = name.trimEnd() + '..';
    parts.push(
      `<g class="f ${dc(340 + i * 100)}">` +
        `<rect x="${lx}" y="${N(y - 15)}" width="16" height="16" rx="3.5" fill="${col}"/>` +
        T(lx + 26, y, name, nameSize, t.text, { weight: 700 }) +
        T(602, y, `${lang.percent}%`, 15.5, t.muted, { anchor: 'end' }) +
        `</g>`
    );
  });
  return { w: W, h: H, body: parts.join('') };
}

function buildStreak(t) {
  const W = 1280;
  const H = 360;
  const parts = [frame(W, H, t), sectionHead(t, 'streak', 'contribution calendar')];
  if (usingSample) parts.push(sampleBadge(t, W));
  const weeks = data.calendar?.weeks || [];
  const gx = 80;
  const gy = 124;
  const pitch = 15.5;
  const cell = 12.5;
  const positions = new Map();
  const levelFor = (count) => (count <= 0 ? 0 : count <= 2 ? 1 : count <= 4 ? 2 : count <= 8 ? 3 : 4);
  weeks.forEach((week, wi) => {
    for (const day of week) {
      const dow =
        day.week != null && week.length === 7
          ? week.findIndex((d) => d.date === day.date)
          : new Date(day.date + 'T00:00:00Z').getUTCDay();
      const x = gx + wi * pitch;
      const y = gy + dow * pitch;
      positions.set(day.date, { x, y });
      parts.push(
        `<rect x="${N(x)}" y="${N(y)}" width="${cell}" height="${cell}" rx="3" fill="${t.shades[levelFor(day.count)]}" class="p ${dc(100 + wi * 20 + dow * 5)}"/>`
      );
    }
  });
  let lastMonth = -1;
  let lastLabelX = -100;
  weeks.forEach((week, wi) => {
    if (!week.length) return;
    const first = week.slice().sort((a, b) => a.date.localeCompare(b.date))[0];
    const [, m] = first.date.split('-').map(Number);
    if (m !== lastMonth) {
      const x = gx + wi * pitch;
      if (x - lastLabelX >= 34) {
        parts.push(T(x, gy - 12, MONTHS[m - 1], 13, t.muted));
        lastLabelX = x;
      }
      lastMonth = m;
    }
  });
  parts.push(T(gx - 12, N(gy + 1 * pitch + 11.5), 'Mon', 12.5, t.muted, { anchor: 'end' }));
  parts.push(T(gx - 12, N(gy + 3 * pitch + 11.5), 'Wed', 12.5, t.muted, { anchor: 'end' }));
  parts.push(T(gx - 12, N(gy + 5 * pitch + 11.5), 'Fri', 12.5, t.muted, { anchor: 'end' }));

  const { longest, current } = computeStreaks(weeks);
  if (longest.len > 0 && longest.start && longest.end) {
    const inRange = weeks
      .flat()
      .filter((d) => d.count > 0 && d.date >= longest.start && d.date <= longest.end)
      .sort((a, b) => a.date.localeCompare(b.date));
    inRange.forEach((day, k) => {
      const pos = positions.get(day.date);
      if (!pos) return;
      parts.push(
        `<rect x="${N(pos.x)}" y="${N(pos.y)}" width="${cell}" height="${cell}" rx="3" fill="${t.accent}" stroke="${t.text}" stroke-opacity="0.35" stroke-width="1" class="p ${dc(1750 + k * 70)}"/>`
      );
    });
  }

  // ping ring around the most recent day
  const allDays = weeks.flat().filter((d) => d && d.date);
  if (allDays.length) {
    const latest = allDays.reduce((a, b) => (a.date > b.date ? a : b));
    const pos = positions.get(latest.date);
    if (pos) {
      parts.push(
        `<rect x="${N(pos.x - 2.5)}" y="${N(pos.y - 2.5)}" width="${N(cell + 5)}" height="${N(cell + 5)}" rx="4.5" fill="none" stroke="${t.accent}" stroke-width="1.8" class="ping ${dc(1450)}"/>`
      );
    }
  }

  // legend
  const ly = 288;
  parts.push(T(gx, ly, 'less', 13, t.muted));
  const lx0 = gx + tw('less', 13) + 16;
  for (let i = 0; i < 5; i++) {
    parts.push(
      `<rect x="${N(lx0 + i * 19)}" y="${ly - 12}" width="14" height="14" rx="3" fill="${t.shades[i]}"/>`
    );
  }
  const moreX = lx0 + 5 * 19 + 4;
  parts.push(T(moreX, ly, 'more', 13, t.muted));
  const streakX = moreX + tw('more', 13) + 34;
  parts.push(`<rect x="${N(streakX)}" y="${ly - 12}" width="14" height="14" rx="3" fill="${t.accent}"/>`);
  parts.push(T(streakX + 22, ly, 'longest streak', 13, t.muted));

  // right-side numbers
  const total = data.calendar?.total ?? weeks.flat().reduce((a, b) => a + (b.count || 0), 0);
  const blocks = [
    { label: 'total contributions', value: fmtNum(total), sub: 'last 12 months' },
    { label: 'current streak', value: `${current.len} day${current.len === 1 ? '' : 's'}`, sub: fmtRange(current.start, current.end) },
    { label: 'longest streak', value: `${longest.len} day${longest.len === 1 ? '' : 's'}`, sub: fmtRange(longest.start, longest.end) },
  ];
  const rx = 936;
  [98, 184, 270].forEach((y, i) => {
    const b = blocks[i];
    parts.push(
      `<g class="f ${dc(700 + i * 180)}">` +
        T(rx, y, b.label, 15, t.muted) +
        T(rx, y + 40, b.value, 33, t.text, { weight: 700 }) +
        T(rx, y + 62, b.sub, 14.5, t.muted) +
        `</g>`
    );
  });
  return { w: W, h: H, body: parts.join('') };
}

function buildProjectsHeading(t) {
  const W = 1280;
  const H = 92;
  const parts = [frame(W, H, t), sectionHead(t, 'projects', '', 40, 52)];
  return { w: W, h: H, body: parts.join('') };
}

function buildConnectHeading(t) {
  const W = 1280;
  const paras = [
    "I'm always open to collaborating on meaningful cybersecurity projects, CTF development, research, technical experimentation, and security tool development.",
  ];
  const lines = [];
  paras.forEach((p, i) => {
    if (i) lines.push('');
    for (const l of wrapText(p, W - 80, 16, 99)) lines.push(l);
  });
  const lineH = 23;
  const top = 92;
  const H = top + (lines.length - 1) * lineH + 18;
  const parts = [frame(W, H, t), sectionHead(t, "let's connect", 'find me around the web', 40, 52)];
  lines.forEach((l, i) => {
    if (!l) return;
    parts.push(T(40, top + i * lineH, l, 16, t.muted, { cls: `f ${dc(100 + i * 60)}` }));
  });
  return { w: W, h: H, body: parts.join('') };
}

function terminalCard(t, lines) {
  const W = 1280;
  const x0 = 34;
  const y0 = 30;
  const ww = W - 68;
  const fs = 17;
  const lh = 26;
  const pad = 24;
  const titleH = 36;
  const firstY = y0 + titleH + 26;
  const lastY = firstY + (lines.length - 1) * lh;
  const wh = lastY + 22 - y0;
  const H = lastY + 22 + 30;
  const parts = [frame(W, H, t)];
  parts.push(`<rect x="${x0}" y="${y0}" width="${ww}" height="${N(wh)}" rx="14" fill="#0B0F14" stroke="#243041" stroke-width="1.5"/>`);
  parts.push(`<line x1="${x0}" y1="${y0 + titleH}" x2="${x0 + ww}" y2="${y0 + titleH}" stroke="#243041" stroke-width="1.5"/>`);
  ['#FF5F56', '#FFBD2E', '#27C93F'].forEach((c, i) => {
    parts.push(`<circle cx="${x0 + 24 + i * 20}" cy="${y0 + titleH / 2}" r="5.5" fill="${c}"/>`);
  });
  parts.push(T(x0 + ww / 2, y0 + 23, 'Matrix@Abhinav: ~', 14, '#8B949E', { anchor: 'middle' }));
  lines.forEach((segs, i) => {
    if (!segs) return;
    const y = firstY + i * lh;
    let x = x0 + pad;
    for (const [txt, fill, weight] of segs) {
      parts.push(T(x, y, txt, fs, fill, { weight, cls: `f ${dc(80 + i * 45)}` }));
      x += tw(txt, fs);
    }
    if (i === lines.length - 1) {
      parts.push(`<rect x="${N(x + 8)}" y="${N(y - 15)}" width="10" height="19" rx="1.5" fill="#3FB950" class="blink"/>`);
    }
  });
  return { w: W, h: H, body: parts.join('') };
}

function buildExpertise(t) {
  const W = 1280;
  const groups = (config.expertise || []);
  if (!groups.length) return { w: W, h: 120, body: frame(W, 120, t) };
  const lineX = 56;
  const firstY = 102;
  const lineH = 30;
  const blockGap = 24;
  const maxChars = 78; // approx for 20px text width in this card
  const wrap = (items) => {
    const out = [];
    let cur = '';
    for (const it of items) {
      const piece = cur ? `  ·  ${it}` : it;
      if (cur && (cur.length + piece.length) > maxChars) { out.push(cur); cur = it; }
      else cur += piece;
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  };
  const wrapped = groups.map(g => wrap(g.items || []));
  const heights = wrapped.map(lines => 30 + lines.length * lineH);
  const totalH = heights.reduce((a,b)=>a+b,0) + Math.max(0, groups.length-1) * blockGap;
  const H = firstY + totalH + 26;
  const parts = [frame(W, H, t), sectionHead(t, 'expertise', 'git log --graph \u00b7 expertise sessions')];
  // compute y positions
  const ys = [];
  let yy = firstY;
  for (let i=0;i<groups.length;i++){ ys.push(yy); yy += heights[i] + blockGap; }
  const y1 = ys[0] - 6.5;
  const y2 = ys[ys.length-1] - 6.5;
  parts.push(
    `<line x1="${lineX}" y1="${N(y1)}" x2="${lineX}" y2="${N(y2)}" stroke="${t.accentDeep}" stroke-width="2.5" stroke-linecap="butt" opacity=".35"/>`
  );
  parts.push(
    `<line x1="${lineX}" y1="${N(y1)}" x2="${lineX}" y2="${N(y2)}" stroke="${t.accent}" stroke-width="3.5" stroke-linecap="round" pathLength="1" stroke-dasharray="0.18 0.82" stroke-dashoffset="1" class="grun"/>`
  );
  groups.forEach((g, i) => {
    const y = ys[i];
    const delay = 380 + i * 380;
    const c = g.color || t.accent;
    if (i === 0) {
      parts.push(`<rect x="${N(lineX - 7.5)}" y="${N(y - 14)}" width="15" height="15" rx="3.5" fill="${t.card}" stroke="${c}" stroke-width="2.5" class="p ${dc(delay)}"/>`);
    } else {
      parts.push(`<rect x="${N(lineX - 7.5)}" y="${N(y - 14)}" width="15" height="15" rx="3.5" fill="${c}" class="p ${dc(delay)}"/>`);
    }
    parts.push(T(84, y, `${g.id}`, 18, c, { mono: true, weight: 700, cls: `f ${dc(delay + 80)}` }));
    const label = `session: ${g.label.toLowerCase()}`;
    parts.push(T(130, y, label, 22, t.text, { weight: 700, cls: `f ${dc(delay + 120)}` }));
    const status = 'active';
    const statusX = 130 + tw(label, 22) + 18;
    parts.push(T(statusX, y, `[${status}]`, 16, c, { mono: true, cls: `f ${dc(delay + 160)}`, opacity: '.85' }));
    const lines = wrapped[i];
    lines.forEach((ln, li) => {
      parts.push(T(130, y + 32 + li * lineH, ln, 20, t.muted, { cls: `f ${dc(delay + 200 + li * 40)}` }));
    });
  });
  return { w: W, h: H, body: parts.join('') };
}

function buildCertifications(t) {
  const W = 1280;
  const H = 186;
  const parts = [frame(W, H, t), sectionHead(t, 'certifications', '$ cat certifications.md', 40, 52)];
  const defs =
    `<linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" class="ga" stop-opacity=".28"/><stop offset=".45" class="ga" stop-opacity=".07"/><stop offset="1" class="ga" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="disc" cx=".5" cy=".35" r=".72">` +
    `<stop offset="0" class="ga" stop-opacity=".38"/><stop offset="1" class="ga" stop-opacity=".07"/></radialGradient>`;
  const tileW = 380;
  const tileH = 92;
  const x = (W - tileW) / 2;
  const y = 80;
  const cx = x + 48;
  const cy = y + tileH / 2;
  let tile = `<rect x="${N(x + 3)}" y="${N(y + 5)}" width="${N(tileW - 6)}" height="${N(tileH - 2)}" rx="16" fill="var(--ac)" opacity=".09"/>`;
  tile += `<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="16" fill="var(--tl)"/>`;
  tile += `<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="16" fill="url(#glass)" stroke="var(--tb)" stroke-width="1.5"/>`;
  tile += `<rect x="${N(x + 0.8)}" y="${N(y + 0.8)}" width="${N(tileW - 1.6)}" height="${N(tileH - 1.6)}" rx="15.2" fill="none" stroke="var(--ac)" stroke-opacity=".30" stroke-width="1.6"/>`;
  tile += `<circle cx="${N(cx)}" cy="${N(cy)}" r="26" fill="url(#disc)" stroke="var(--ac)" stroke-opacity=".38" stroke-width="1.4"/>`;
  tile += iconMarkup({ name: 'CompTIA PenTest+', logo: 'profile/logos/comptia-pentest.png' }, cx, cy, 40, t);
  tile += T(x + 92, cy - 4, 'CompTIA PenTest+', 21, t.text, { weight: 700 });
  tile += T(x + 92, cy + 20, 'currently preparing', 14.5, t.muted);
  parts.push(`<g class="f ${dc(150)}">${tile}</g>`);
  const extraCss = `.ga{stop-color:var(--ac)}`;
  return { w: W, h: H, body: parts.join(''), defs, extraCss };
}

function buildEducationTerminal(t) {
  const G = '#3FB950';
  const B = '#58A6FF';
  const Wt = '#E6EDF3';
  const Mu = '#8B949E';
  const Dim = '#6E7681';
  const lines = [];
  const badge = (b) => `[${b}]`.padEnd(7);
  lines.push([['Matrix@Abhinav', G, 700], [':~$ ', Mu, 400], ['cat education.txt', Wt, 400]]);
  lines.push(null);
  const deg = (b, title, school, meta, metaFill) => {
    lines.push([[badge(b), B, 700], [title, Wt, 700]]);
    if (school) lines.push([['       ', Mu, 400], [school, Mu, 400]]);
    lines.push([['       ', Mu, 400], [meta, metaFill || Dim, 400]]);
  };
  deg('BCA', 'Bachelor of Computer Applications', 'Vidya Vikas First Grade College, Mysore', '2021 - 2024');
  lines.push(null);
  deg('ADIS', 'Advanced Diploma in Information Security', 'Offenso Hackers Academy, Calicut', 'Completed', G);
  lines.push(null);
  deg('DCA', 'Diploma in Computer Applications', '', '2020 - 2021');
  lines.push(null);
  lines.push([['Matrix@Abhinav', G, 700], [':~$', Mu, 400]]);
  return terminalCard(t, lines);
}

function buildExperienceTerminal(t) {
  const G = '#3FB950';
  const B = '#58A6FF';
  const Wt = '#E6EDF3';
  const Mu = '#8B949E';
  const Dim = '#6E7681';
  const lines = [];
  lines.push([['Matrix@Abhinav', G, 700], [':~$ ', Mu, 400], ['cat experience.txt', Wt, 400]]);
  lines.push(null);
  lines.push([['Offenso Hackers Academy', Wt, 700]]);
  const role = (title, dates, bullets) => {
    lines.push([['> ', G, 700], [title, B, 700]]);
    lines.push([['  ', Mu, 400], [dates, Dim, 400]]);
    for (const b of bullets) lines.push([['  - ', Mu, 400], [b, Mu, 400]]);
  };
  role('Research & Development (R&D) Team Member', 'November 2025 - July 2026', [
    'Participated in cybersecurity research and development activities.',
    'Worked on security labs and vulnerable environments.',
    'Developed and tested CTF challenges.',
    'Explored reverse engineering, OSINT, and malware analysis.',
    'Contributed to technical projects and research initiatives.',
    'Supported cybersecurity events and student innovation activities.',
    'Collaborated on security research and experimental projects.',
  ]);
  lines.push(null);
  role('Cybersecurity Researcher / Trainer', 'July 2026 - October 2026', [
    'Conducted practical cybersecurity training sessions.',
    'Mentored students in networking, penetration testing, and security concepts.',
    'Delivered technical sessions on API security and Active Directory.',
    'Guided students through practical security labs and assignments.',
    'Supported hands-on learning and technical problem-solving.',
    'Assisted students with technical troubleshooting and lab environments.',
  ]);
  lines.push(null);
  lines.push([['Matrix@Abhinav', G, 700], [':~$', Mu, 400]]);
  return terminalCard(t, lines);
}

function buildMotto(t) {
  const W = 1280;
  const H = 64;
  const parts = [frame(W, H, t)];
  const phrases = ['Always learning', 'Always building', 'Always investigating'];
  const line = phrases.join(' | ');
  const size = 26;
  const x0 = (W - tw(line, size)) / 2;
  const y = 42;
  parts.push(T(x0, y, line, size, t.muted, { cls: `f ${dc(80)}` }));
  let x = x0;
  phrases.forEach((p, i) => {
    parts.push(T(x, y, p, size, t.accent, { weight: 700, cls: `msg ${dc(i * 4000)}` }));
    x += tw(p + (i < phrases.length - 1 ? ' | ' : ''), size);
  });
  const extraCss = `@keyframes msg{0%,4%{opacity:0}8%,28%{opacity:1}34%,100%{opacity:0}}.msg{animation:msg ${CYCLE}s ease-in-out infinite both}`;
  return { w: W, h: H, body: parts.join(''), extraCss };
}

function buildProject(t, project, index) {
  const W = 630;
  const H = 192;
  const parts = [frame(W, H, t)];
  const bg = project.bg && LOGO_CACHE.get(project.bg);
  if (bg) {
    const uid = `pb${index}`;
    parts.push(
      `<defs><clipPath id="${uid}c"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18"/></clipPath>` +
        `<linearGradient id="${uid}g" x1="0" y1="0" x2="1" y2="0">` +
        `<stop offset="0" stop-color="${t.card}" stop-opacity=".97"/><stop offset=".5" stop-color="${t.card}" stop-opacity=".8"/><stop offset="1" stop-color="${t.card}" stop-opacity=".25"/></linearGradient></defs>`
    );
    parts.push(
      `<image x="1" y="1" width="${W - 2}" height="${H - 2}" preserveAspectRatio="xMidYMid slice" href="${bg.uri}" opacity="${t.dark ? 0.72 : 0.66}" clip-path="url(#${uid}c)"/>`
    );
    parts.push(`<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18" fill="url(#${uid}g)"/>`);
  }
  parts.push(T(30, 48, project.name, 23, t.text, { weight: 700, cls: `f ${dc(80)}` }));
  if (project.url) {
    parts.push(
      `<path d="M596 44 L614 26 M600 26 H614 V40" fill="none" stroke="${t.muted}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="o ${dc(140)}"/>`
    );
  }
  const lines = wrapText(project.description || '', 570, 16.5, 2);
  lines.forEach((line, i) => {
    parts.push(T(30, 82 + i * 24, line, 16.5, t.muted, { cls: `f ${dc(140 + i * 60)}` }));
  });
  const metaLabel = project.meta || project.language || 'code';
  const langColor = project.metaColor || LANG_COLORS[project.language] || t.accent;
  parts.push(
    `<g class="f ${dc(300)}"><rect x="30" y="154" width="12" height="12" rx="3" fill="${langColor}"/>` +
      T(50, 165.5, metaLabel, 15, t.muted) +
      `</g>`
  );
  const tags = project.tags || [];
  const chipH = 27;
  const gap = 8;
  const widths = tags.map((tag) => Math.round(tw(tag, 13.5) + 22));
  const totalW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, widths.length - 1);
  let cx = 602 - totalW;
  if (tags.length && cx < 180) console.warn(`project ${project.name}: tags may collide with the language label`);
  tags.forEach((tag, i) => {
    const w = widths[i];
    parts.push(
      `<g class="p ${dc(300 + i * 70)}"><rect x="${cx}" y="140" width="${w}" height="${chipH}" rx="8" fill="${t.tag}" stroke="${t.tagBorder}" stroke-width="1.2"/>` +
        T(cx + w / 2, 158, tag, 13.5, t.muted, { anchor: 'middle' }) +
        `</g>`
    );
    cx += w + gap;
  });
  return { w: W, h: H, body: parts.join('') };
}

function buildLink(t, link, index) {
  const W = 256;
  const H = 72;
  const parts = [frame(W, H, t)];
  const iconSize = 32;
  const gap = 12;
  const label = link.label || '';
  const totalW = iconSize + gap + tw(label, 17.5);
  const startX = (W - totalW) / 2;
  const cy = 36;
  const slug = String(link.icon || '').toLowerCase();
  let iconColor = link.color || null;
  if (slug === 'github') iconColor = t.text;
  if (slug === 'linkedin') iconColor = readable('#0A66C2', t);
  let content = iconMarkup({ icon: link.icon, color: iconColor }, startX + iconSize / 2, cy, iconSize, t);
  content += T(startX + iconSize + gap, 42, label, 17.5, t.text, { weight: 700 });
  parts.push(`<g class="f ${dc(120 + index * 90)}">${content}</g>`);
  return { w: W, h: H, body: parts.join('') };
}

function buildSeparator(t, index = 0) {
  const W = 1280;
  const H = 12;
  const barW = W - 24;
  const bx = 12;
  const by = 6;
  const rev = index % 2 === 1;
  const parts = [];
  parts.push(`<rect x="${bx}" y="${by}" width="${barW}" height="1.6" fill="url(#glowg)" opacity=".85"/>`);
  parts.push(
    `<g clip-path="url(#barclip)"><rect class="${rev ? 'splashrunR' : 'splashrun'}" x="${bx}" y="${by - 1.5}" width="300" height="4.6" fill="url(#splashg)"/></g>`
  );
  const defs =
    `<linearGradient id="glowg" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="#FF2D55"/><stop offset=".14" stop-color="#FF7A00"/><stop offset=".28" stop-color="#FFE600"/><stop offset=".43" stop-color="#22FF88"/><stop offset=".57" stop-color="#00E5FF"/><stop offset=".71" stop-color="#4F7CFF"/><stop offset=".85" stop-color="#C64BFF"/><stop offset="1" stop-color="#FF2D55"/></linearGradient>` +
    `<linearGradient id="splashg" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".12" stop-color="#FF2D55" stop-opacity=".9"/><stop offset=".27" stop-color="#FF7A00" stop-opacity=".95"/><stop offset=".4" stop-color="#FFE600"/><stop offset=".52" stop-color="#FFFFFF"/><stop offset=".64" stop-color="#22FF88"/><stop offset=".76" stop-color="#00E5FF"/><stop offset=".9" stop-color="#C64BFF" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<clipPath id="barclip"><rect x="${bx}" y="${by - 3.5}" width="${barW}" height="8.6" rx="4.3"/></clipPath>`;
  const extraCss =
    `@keyframes splashrun{0%{transform:translateX(-320px)}100%{transform:translateX(${barW + 320}px)}}` +
    `@keyframes splashrunR{0%{transform:translateX(${barW + 320}px)}100%{transform:translateX(-320px)}}` +
    `.splashrun{animation:splashrun 0.55s linear infinite both}` +
    `.splashrunR{animation:splashrunR 0.55s linear infinite both}`;
  return { w: W, h: H, body: parts.join(''), defs, extraCss };
}

function buildFooter(t) {
  const W = 630;
  const H = 134;
  const parts = [frame(W, H, t)];
  const cx = W / 2;
  const cy = 50;
  // Adopix UI "sunset glass" palette
  const CY = '#FFD166';
  const VI = '#FF7A59';
  const PK = '#FF4F9A';
  const OC = CY;
  const OV = VI;
  const OP = PK;

  // orbit loader (matching Adopix UI .ad-loader-orbit, sunset glass)
  const R1 = 24;
  const R2 = 16;
  const R3 = 33;
  const R4 = 23;
  const pt = (deg, r) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const arc = (a0, a1, color) => {
    const p0 = pt(a0, R2);
    const p1 = pt(a1, R2);
    return `<path d="M${N(p0[0])} ${N(p0[1])} A ${R2} ${R2} 0 0 1 ${N(p1[0])} ${N(p1[1])}" fill="none" stroke="${color}" stroke-width="2.2"/>`;
  };
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${R1}" fill="none" stroke="${t.dark ? 'rgba(255,255,255,.16)' : 'rgba(30,10,16,.16)'}" stroke-width="1.2"/>`);
  parts.push(`<g class="orbspin" style="transform-origin:${cx}px ${cy}px">${arc(225, 315, OC)}${arc(315, 405, OV)}</g>`);
  parts.push(
    `<g class="orbdot1" style="transform-origin:${cx}px ${cy}px">` +
      `<circle cx="${cx}" cy="${cy - R3}" r="11" fill="url(#dotglowG)"/>` +
      `<circle cx="${cx}" cy="${cy - R3}" r="4.4" fill="url(#dot1G)"/></g>`
  );
  parts.push(
    `<g class="orbdot2" style="transform-origin:${cx}px ${cy}px">` +
      `<circle cx="${cx}" cy="${cy - R4}" r="10" fill="url(#dotglowP)"/>` +
      `<circle cx="${cx}" cy="${cy - R4}" r="4.4" fill="url(#dot2G)"/></g>`
  );
  parts.push(`<circle cx="${cx}" cy="${cy}" r="3.5" fill="${t.dark ? '#EFE9E4' : '#9D9391'}" class="orbcore"/>`);

  // progress glow with a colour splash running through it
  const status = 'All Information Is Up To Date';
  const sx = (W - tw(status, 15)) / 2;
  parts.push(`<g class="f ${dc(400)}">` + T(sx, 120, status, 15, t.muted) + `</g>`);

  const defs =
    `<linearGradient id="orbg" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${OC}"/><stop offset="1" stop-color="${OV}"/></linearGradient>` +
    `<radialGradient id="dotglowG"><stop offset="0" stop-color="${OC}" stop-opacity=".55"/><stop offset="1" stop-color="${OC}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="dotglowP"><stop offset="0" stop-color="${OV}" stop-opacity=".55"/><stop offset="1" stop-color="${OV}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="dot1G" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#FFF7E6"/><stop offset=".5" stop-color="${OC}"/><stop offset="1" stop-color="#E8952A"/></radialGradient>` +
    `<radialGradient id="dot2G" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#FFD9C4"/><stop offset=".5" stop-color="${OV}"/><stop offset="1" stop-color="#D94E2A"/></radialGradient>` +
    ` `;
  const extraCss =
    `@keyframes orbspin{to{transform:rotate(360deg)}}` +
    `@keyframes orbback{to{transform:rotate(-360deg)}}` +
    `@keyframes orbcore{0%,100%{opacity:.55;transform:scale(.8)}50%{opacity:1;transform:scale(1.3)}}` +
    `.orbspin{animation:orbspin 1.15s linear infinite both}` +
    `.orbdot1{animation:orbspin 2.2s linear infinite both}` +
    `.orbdot2{animation:orbback 3.2s linear infinite both}` +
    `.orbcore{animation:orbcore 1.6s ease-in-out infinite both;transform-box:fill-box;transform-origin:center}`;
  return { w: W, h: H, body: parts.join(''), defs, extraCss };
}

/* ------------------------------------------------------------------ */
/* svg assembly                                                        */
/* ------------------------------------------------------------------ */

const FONT_REG = await readFile(path.join(HERE, 'fonts', 'JetBrainsMono-Regular.ttf'));
const FONT_BOLD = await readFile(path.join(HERE, 'fonts', 'JetBrainsMono-Bold.ttf'));
const fontCache = new Map();

async function fontCssFor(text) {
  const chars = [...new Set([...text])].sort().join('');
  if (fontCache.has(chars)) return fontCache.get(chars);
  const [reg, bold] = await Promise.all([
    subsetFont(FONT_REG, chars, { targetFormat: 'woff2', noHinting: true }),
    subsetFont(FONT_BOLD, chars, { targetFormat: 'woff2', noHinting: true }),
  ]);
  const css =
    `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400;src:url(data:font/woff2;base64,${reg.toString('base64')}) format('woff2')}` +
    `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:700;src:url(data:font/woff2;base64,${bold.toString('base64')}) format('woff2')}`;
  fontCache.set(chars, css);
  return css;
}

const KEYFRAMES = `
@keyframes pop{0%{opacity:0;transform:scale(.35)}5%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}93%,100%{opacity:0;transform:scale(.35)}}
@keyframes rise{0%{opacity:0;transform:translateY(8px)}4%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}93%,100%{opacity:0;transform:translateY(8px)}}
@keyframes drop{0%{opacity:0;transform:translateY(-64px)}5%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}93%,100%{opacity:0;transform:translateY(-64px)}}
@keyframes flip{0%{opacity:0;transform:scaleX(.05)}5%{opacity:1;transform:scaleX(1)}86%{opacity:1;transform:scaleX(1)}93%,100%{opacity:0;transform:scaleX(.05)}}
@keyframes fade{0%{opacity:0}4%{opacity:1}86%{opacity:1}93%,100%{opacity:0}}
@keyframes draw{0%{stroke-dashoffset:1}3%{stroke-dashoffset:1}25%{stroke-dashoffset:0}87%{stroke-dashoffset:0}94%,100%{stroke-dashoffset:1}}@keyframes grun{0%{stroke-dashoffset:1;opacity:0}5%{opacity:1}35%{stroke-dashoffset:0;opacity:1}60%{stroke-dashoffset:-0.18;opacity:0}100%{stroke-dashoffset:-0.18;opacity:0}}
@keyframes twinkle{0%,16%{opacity:0;transform:scale(.2) rotate(0deg)}20%{opacity:1;transform:scale(1.15) rotate(18deg)}24%{opacity:.25;transform:scale(.75) rotate(-8deg)}28%{opacity:1;transform:scale(1.1) rotate(12deg)}33%{opacity:.6;transform:scale(.9) rotate(0deg)}38%,100%{opacity:0;transform:scale(.2) rotate(0deg)}}
@keyframes ping{0%,10%{opacity:0;transform:scale(.9)}14%{opacity:.95;transform:scale(1.08)}22%{opacity:0;transform:scale(2)}26%{opacity:.9;transform:scale(1.08)}36%{opacity:0;transform:scale(2)}40%{opacity:.85;transform:scale(1.08)}50%,100%{opacity:0;transform:scale(2)}}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}
@keyframes glassin{0%{opacity:0;transform:scale(.3) rotate(-28deg)}3%{opacity:1;transform:scale(1.16) rotate(10deg)}6%{transform:scale(.93) rotate(-5deg)}9%{transform:scale(1.05) rotate(3deg)}12%{transform:scale(1) rotate(0deg)}26%{transform:translateY(-2.2px) scale(1) rotate(-1.4deg)}44%{transform:translateY(0) scale(1) rotate(1.4deg)}62%{transform:translateY(-1.8px) scale(1) rotate(-1deg)}80%{transform:translateY(0) scale(1) rotate(.6deg)}86%{opacity:1;transform:translateY(0) scale(1) rotate(0deg)}93%,100%{opacity:0;transform:scale(.3) rotate(22deg)}}
@keyframes glowpulse{0%,3%{opacity:0;transform:scale(.55)}7%{opacity:1;transform:scale(1.1)}11%{opacity:.8;transform:scale(1)}22%{opacity:1;transform:scale(1.07)}34%{opacity:.72;transform:scale(1)}46%{opacity:1;transform:scale(1.07)}58%{opacity:.72;transform:scale(1)}70%{opacity:1;transform:scale(1.07)}82%{opacity:.78;transform:scale(1)}86%{opacity:.92;transform:scale(1)}93%,100%{opacity:0;transform:scale(.6)}}
@keyframes glint{0%,16%{opacity:0;transform:translateX(-78px)}20%{opacity:.9}38%{opacity:0;transform:translateX(78px)}100%{opacity:0;transform:translateX(78px)}}
.ico{animation:glassin ${CYCLE}s ease-in-out infinite both}
.glow{animation:glowpulse ${CYCLE}s ease-in-out infinite both}
.shine{animation:glint ${CYCLE}s ease-in-out infinite both}
.p{animation:pop ${CYCLE}s cubic-bezier(.2,.85,.25,1) infinite both;transform-box:fill-box;transform-origin:center}
.f{animation:rise ${CYCLE}s cubic-bezier(.2,.85,.25,1) infinite both;transform-box:fill-box;transform-origin:center}
.drop{animation:drop ${CYCLE}s cubic-bezier(.25,.8,.25,1) infinite both;transform-box:fill-box;transform-origin:center}
.flip{animation:flip ${CYCLE}s cubic-bezier(.2,.85,.25,1) infinite both;transform-box:fill-box;transform-origin:center}
.o{animation:fade ${CYCLE}s linear infinite both}
.g{animation:draw ${CYCLE}s linear infinite both}
.grun{animation:grun ${CYCLE}s linear infinite both}
.tw{animation:twinkle ${CYCLE}s linear infinite both;transform-box:fill-box;transform-origin:center}
.ping{animation:ping ${CYCLE}s linear infinite both;transform-box:fill-box;transform-origin:center}
.blink{animation:blink 1.1s steps(1,end) infinite both}
`;

function extractText(svg) {
  let out = '';
  const re = /<text[^>]*>([\s\S]*?)<\/text>/g;
  let m;
  while ((m = re.exec(svg))) out += m[1];
  return out
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

function collectDelays(body) {
  const set = new Set();
  const re = /class="([^"]+)"/g;
  let m;
  while ((m = re.exec(body))) {
    for (const tok of m[1].split(/\s+/)) {
      if (/^d\d+$/.test(tok)) set.add(Number(tok.slice(1)));
    }
  }
  return set;
}

async function finalizeSvg(card, themeName, t) {
  const { w, h, body, defs = '', extraCss = '' } = card;
  const text = extractText(body);
  const fontCss = await fontCssFor(text);
  const delays = [...collectDelays(body)].sort((a, b) => a - b);
  const delayCss = delays.map((n) => `.d${n}{animation-delay:${n * 40}ms}`).join('');

  // palette rotation: pink -> gold -> blue, each holding a third of the cycle
  const palList = PALETTE_ORDER.map((name) => flattenPalette(PALETTES[name][themeName]));
  const decl = (flat) =>
    Object.entries(flat)
      .map(([k, v]) => `${cssVarName(k)}:${v}`)
      .join(';');
  const decls = palList.map(decl);
  const propCss = Object.keys(palList[0])
    .map((k) => `@property ${cssVarName(k)}{syntax:'<color>';inherits:true;initial-value:${palList[0][k]}}`)
    .join('');
  const blend = Math.min(10, (1.2 / PALETTE_CYCLE) * 100);
  const seg = 100 / palList.length;
  const stops = palList.map((_, i) => {
    const start = i === 0 ? 0 : Number((i * seg + blend / 2).toFixed(4));
    const end = Number(((i + 1) * seg - blend / 2).toFixed(4));
    return `${start}%,${end}%{${decls[i]}}`;
  });
  const paletteCss =
    `@keyframes palette{${stops.join('')}100%{${decls[0]}}}` +
    `svg{animation:palette ${PALETTE_CYCLE}s linear infinite both}`;

  const css = `${propCss}
${fontCss}
text{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace}
${paletteCss}
${KEYFRAMES}
${delayCss}
${extraCss}
@media (prefers-reduced-motion: reduce){.p,.f,.drop,.flip,.o,.g,.grun,.tw,.ping,.blink,.ico,.glow,.photoalt,.msg,.nameA,.nameB{animation:none!important}.sweep,.shine{display:none!important}svg{animation:none!important}}`;
  const PAD = 8;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h + PAD * 2}" viewBox="0 0 ${w} ${h + PAD * 2}" style="${decls[0]}">
<defs>${defs}</defs>
<style><![CDATA[${css}]]></style>
<g transform="translate(0,${PAD})">${body}</g>
</svg>
`;
  if (/undefined|NaN/.test(svg)) console.warn(`warning: suspicious token in ${themeName} card`);
  return svg;
}

/* ------------------------------------------------------------------ */
/* readme + preview                                                    */
/* ------------------------------------------------------------------ */

function buildReadme(forceTheme, base) {
  const img = (name, alt, width) => {
    if (forceTheme) {
      return `<img width="${width}%" alt="${esc(alt)}" src="${base}/${forceTheme}/${name}.svg">`;
    }
    return (
      `<picture>` +
      `<source media="(prefers-color-scheme: dark)" srcset="${base}/dark/${name}.svg">` +
      `<source media="(prefers-color-scheme: light)" srcset="${base}/light/${name}.svg">` +
      `<img width="${width}%" alt="${esc(alt)}" src="${base}/light/${name}.svg">` +
      `</picture>`
    );
  };
  const row = (...items) => `<p align="center">${items.join('')}</p>`;
  const h = config.header;
  const sampleWord = usingSample ? ' (sample data)' : '';
  const links = (config.links || []).filter((l) => l.url);
  const rows = [];
  rows.push(row(img('header', `${h.fullName} \u2014 ${h.role}`, 100)));
  rows.push(row(img('about', `About ${h.fullName} \u2014 recent work as a git log`, 100)));
  const stackGroups = Array.isArray(config.stack) ? { stack: config.stack } : (config.stack || {});
  for (const [group, list] of Object.entries(stackGroups)) {
    rows.push(row(img(`stack-${group}`, `${group[0].toUpperCase() + group.slice(1)} \u2014 ${(list || []).map((s) => s.name).join(', ')}`, 100)));
  }
  rows.push(
    row(
      img('stats', `GitHub stats \u2014 commits, pull requests, issues, stars and repos${sampleWord}`, 49) +
        img('languages', `Top languages${sampleWord}`, 49)
    )
  );
  rows.push(row(img('streak', `Contribution calendar and streaks${sampleWord}`, 100)));
  rows.push(row(img('projects-heading', 'Projects', 100)));
  for (let i = 0; i < config.projects.length; i += 2) {
    const pair = config.projects
      .slice(i, i + 2)
      .map((p, j) => img(`project-${i + j + 1}`, `${p.name} \u2014 ${p.description}`, 49));
    rows.push(row(...pair));
  }
  if (links.length) {
    rows.push(row(img('connect-heading', "Let's connect — find me around the web", 100)));
    rows.push(
      row(
        ...links.map(
          (l, i) => `<a href="${esc(l.url)}">${img(`link-${i + 1}`, `Link to ${l.label}`, 23)}</a>`
        )
      )
    );
  }
  rows.push(row(img('certifications', 'Certifications \u2014 currently preparing CompTIA PenTest+', 100)));
  rows.push(row(img('education', 'Education \u2014 Kali terminal output of cat education.txt', 100)));
  rows.push(row(img('experience', 'Experience \u2014 Kali terminal output of cat experience.txt', 100)));
  rows.push(row(img('motto', 'Always learning. Always building. Always investigating.', 100)));
  rows.push(row(img('footer', 'git push origin main \u2014 everything up-to-date', 100)));
  return `<!-- Generated by profile/render.mjs \u2014 edit profile/config.json and let the workflow rebuild. -->\n${rows.join('\n\n')}\n`;
}

function buildPreview() {
  const light = buildReadme('light', 'cards');
  const dark = buildReadme('dark', 'cards');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Profile README preview</title>
<style>
  html,body{margin:0;background:#0d1117;color:#e6edf3;font-family:ui-sans-serif,system-ui,sans-serif}
  .bar{position:sticky;top:0;z-index:2;display:flex;gap:8px;justify-content:center;padding:12px;background:#010409cc;backdrop-filter:blur(8px);border-bottom:1px solid #30363d}
  .bar button{cursor:pointer;border:1px solid #30363d;background:#21262d;color:#e6edf3;padding:6px 16px;border-radius:6px;font-size:14px}
  .bar button.on{background:#238636;border-color:#2ea043}
  .bar .hint{font-size:12.5px;color:#8b949e;align-self:center;margin-left:8px}
  .wrap{width:896px;max-width:calc(100vw - 24px);margin:0 auto;padding:20px 0 64px}
  .sheet{padding:16px 0;border-radius:8px}
  .sheet.light{background:#ffffff}
  .sheet.dark{background:#0d1117}
  .sheet p{margin:0 0 14px;line-height:0}
  .sheet img{max-width:100%;height:auto;vertical-align:middle}
  [hidden]{display:none!important}
</style>
</head>
<body>
<div class="bar">
  <button id="btn-light" class="on" onclick="show('light')">Light</button>
  <button id="btn-dark" onclick="show('dark')">Dark</button>
  <span class="hint">palette rotates pink \u21c4 gold \u21c4 green every ${Math.round(PALETTE_CYCLE / 3)}s</span>
</div>
<div class="wrap">
  <div id="sheet-light" class="sheet light">${light}</div>
  <div id="sheet-dark" class="sheet dark" hidden>${dark}</div>
</div>
<script>
  function show(name) {
    document.getElementById('sheet-light').hidden = name !== 'light';
    document.getElementById('sheet-dark').hidden = name !== 'dark';
    document.getElementById('btn-light').className = name === 'light' ? 'on' : '';
    document.getElementById('btn-dark').className = name === 'dark' ? 'on' : '';
  }
</script>
</body>
</html>
`;
}


function siIcon(slug) {
  if (!slug) return null;
  return SI.get(String(slug).toLowerCase()) || null;
}

const LOGO_CACHE = new Map();

async function preloadLogo(file) {
  if (LOGO_CACHE.has(file)) return;
  const buf = await readFile(path.join(ROOT, file));
  const ext = path.extname(file).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/svg+xml';
  let chip = null;
  try {
    const { data } = await sharp(buf).resize(8, 8, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let sum = 0;
    let wsum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] / 255;
      const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
      sum += lum * a;
      wsum += a;
    }
    const avg = wsum ? sum / wsum : 0.5;
    if (avg > 0.6) chip = '#0B0F14';
    else if (avg < 0.34) chip = '#F2F5F9';
  } catch (e) {
    // non-fatal: logo renders without a backing chip
  }
  LOGO_CACHE.set(file, { uri: `data:${mime};base64,${buf.toString('base64')}`, chip });
}

function iconMarkup(spec, cx, cy, size, t) {
  if (spec.logo) {
    const file = typeof spec.logo === 'string' ? spec.logo : t.dark ? spec.logo.dark : spec.logo.light;
    const entry = LOGO_CACHE.get(file);
    if (entry) {
      const box = size * 1.05;
      const chip = entry.chip
        ? `<circle cx="${N(cx)}" cy="${N(cy)}" r="${N(size * 0.58)}" fill="${entry.chip}" opacity=".92"/>`
        : '';
      return (
        chip +
        `<image x="${N(cx - box / 2)}" y="${N(cy - box / 2)}" width="${N(box)}" height="${N(box)}" preserveAspectRatio="xMidYMid meet" href="${entry.uri}"/>`
      );
    }
  }
  if (spec.emoji) {
    return `<text x="${N(cx)}" y="${N(cy + size * 0.36)}" text-anchor="middle" font-size="${N(size * 0.92)}" font-family="'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji','Twemoji Mozilla',sans-serif">${spec.emoji}</text>`;
  }
  const slug = String(spec.icon || '').toLowerCase();
  const si = siIcon(slug);
  if (si) {
    const raw = spec.color || (si.hex ? '#' + si.hex : null) || t.accent;
    const col = spec.color ? raw : readable(raw, t);
    const s = size / 24;
    return `<path d="${si.path}" fill="${col}" transform="translate(${N(cx - size / 2)},${N(cy - size / 2)}) scale(${N(s)})"/>`;
  }
  const markup = LINE_ICONS[slug];
  if (markup) {
    const col = spec.color || t.accent;
    const s = size / 24;
    return `<g transform="translate(${N(cx - size / 2)},${N(cy - size / 2)}) scale(${N(s)})" style="color:${col}" fill="none" stroke="currentColor" stroke-width="${N(1.9 / s)}" stroke-linecap="round" stroke-linejoin="round">${markup}</g>`;
  }
  const abbr = spec.abbr || '';
  if (!abbr) return '';
  return `<text x="${N(cx)}" y="${N(cy + size * 0.16)}" text-anchor="middle" font-size="${N(size * 0.44)}" font-weight="700" fill="${spec.color || t.accent}">${abbr}</text>`;
}

/* ------------------------------------------------------------------ */
/* photo                                                               */
/* ------------------------------------------------------------------ */

async function loadPhotoGridFromFile(filePath) {
  const p = config.photo || {};
  const file = path.resolve(ROOT, filePath || p.file || 'profile/avatar.jpg');
  const meta = await sharp(file).metadata();
  const zoom = p.zoom ?? 1;
  const cx = p.x ?? 0.5;
  const cy = p.y ?? 0.5;
  const minSide = Math.min(meta.width, meta.height);
  const cropSize = Math.max(8, Math.round(minSide / zoom));
  let left = Math.round(meta.width * cx - cropSize / 2);
  let top = Math.round(meta.height * cy - cropSize / 2);
  left = Math.min(Math.max(0, left), Math.max(0, meta.width - cropSize));
  top = Math.min(Math.max(0, top), Math.max(0, meta.height - cropSize));
  const raw = await sharp(file)
    .rotate()
    .extract({ left, top, width: cropSize, height: cropSize })
    .resize(40, 40, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer();
  const px = [];
  for (let i = 0; i < 1600; i++) px.push([raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]]);

  // optional oval mask: quantise luminance inside an ellipse and leave the rest empty
  if (p.ellipse && typeof p.ellipse === 'object') {
    const ex = p.ellipse.x ?? 0.5;
    const ey = p.ellipse.y ?? 0.5;
    const erx = p.ellipse.rx ?? 0.37;
    const ery = p.ellipse.ry ?? 0.495;
    const keep = [];
    const lum = [];
    const dist = [];
    const border = [];
    for (let x = 0; x < 40; x++) border.push(px[x], px[39 * 40 + x]);
    for (let y = 1; y < 39; y++) border.push(px[y * 40], px[y * 40 + 39]);
    const bg = [0, 1, 2].map((c) => median(border.map((v) => v[c])));
    const tol = p.backgroundTolerance ?? 0;
    for (let i = 0; i < 1600; i++) {
      const c = i % 40;
      const r = Math.floor(i / 40);
      const x = (c + 0.5) / 40;
      const y = (r + 0.5) / 40;
      keep[i] = ((x - ex) / erx) ** 2 + ((y - ey) / ery) ** 2 <= 1;
      lum[i] = 0.2126 * px[i][0] + 0.7152 * px[i][1] + 0.0722 * px[i][2];
      dist[i] = Math.hypot(px[i][0] - bg[0], px[i][1] - bg[1], px[i][2] - bg[2]);
    }
    const vals = lum.filter((_, i) => keep[i] && dist[i] >= tol).sort((a, b) => a - b);
    const loP = p.lowPercentile ?? 3;
    const hiP = p.highPercentile ?? 97;
    const gamma = p.gamma ?? 1;
    const lo = vals.length ? vals[Math.floor((vals.length - 1) * (loP / 100))] : 0;
    const hi = vals.length ? vals[Math.floor((vals.length - 1) * (hiP / 100))] : 255;
    return lum.map((v, i) => {
      if (!keep[i] || dist[i] < tol) return -1;
      let n = hi > lo ? (v - lo) / (hi - lo) : 0.5;
      n = Math.min(1, Math.max(0, n)) ** gamma;
      return Math.max(0, Math.min(6, Math.round(n * 6)));
    });
  }

  const border = [];
  for (let x = 0; x < 40; x++) border.push(px[x], px[39 * 40 + x]);
  for (let y = 1; y < 39; y++) border.push(px[y * 40], px[y * 40 + 39]);
  const bg = [0, 1, 2].map((c) => median(border.map((v) => v[c])));
  const tol = p.backgroundTolerance ?? 55;
  const vals = px.map((v) => ({
    dist: Math.hypot(v[0] - bg[0], v[1] - bg[1], v[2] - bg[2]),
    lum: 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2],
  }));
  const nonBg = vals
    .filter((v) => v.dist >= tol)
    .map((v) => v.lum)
    .sort((a, b) => a - b);
  const lo = nonBg.length ? nonBg[Math.floor(nonBg.length * 0.05)] : 0;
  const hi = nonBg.length ? nonBg[Math.floor(nonBg.length * 0.95)] : 255;
  return vals.map((v) => {
    if (v.dist < tol) return -1;
    const norm = hi > lo ? (v.lum - lo) / (hi - lo) : 0.5;
    return Math.max(0, Math.min(6, Math.round(norm * 6)));
  });
}

/* ------------------------------------------------------------------ */
/* cards                                                               */
/* ------------------------------------------------------------------ */



/* ------------------------------------------------------------------ */
/* run                                                                 */
/* ------------------------------------------------------------------ */

const photoFiles = (config.photo && Array.isArray(config.photo.files) && config.photo.files.length)
  ? config.photo.files
  : [(config.photo && config.photo.file) || 'profile/avatar.jpg'];
const photo = await loadPhotoGridFromFile(photoFiles[0]);
const photoAlt = await loadPhotoGridFromFile(photoFiles[1] || photoFiles[0]);
for (const f of photoFiles) await preloadLogo(f);
await rm(path.join(HERE, 'cards'), { recursive: true, force: true });

const stackGroups = Array.isArray(config.stack) ? { stack: config.stack } : (config.stack || {});
for (const list of Object.values(stackGroups)) {
  for (const it of list || []) {
    if (!it.logo) continue;
    for (const f of typeof it.logo === 'string' ? [it.logo] : Object.values(it.logo)) await preloadLogo(f);
  }
}

await preloadLogo('profile/logos/comptia-pentest.png');

for (const p of config.projects || []) {
  if (p.bg) await preloadLogo(p.bg);
}
for (const p of config.research || []) {
  if (p.bg) await preloadLogo(p.bg);
}

const linkList = (config.links || []).filter((l) => l.url);
for (const themeName of ['light', 'dark']) {
  const t = THEMES[themeName];
  const built = {
    header: buildHeader(t, themeName, photo, photoAlt),
    about: buildAbout(t),
    expertise: buildExpertise(t),
    ...Object.fromEntries(
      Object.entries(Array.isArray(config.stack) ? { stack: config.stack } : (config.stack || {})).map(([g, list]) => [`stack-${g}`, buildStack(t, g, list)])
    ),
    stats: buildStats(t),
    languages: buildLanguages(t),
    streak: buildStreak(t),
    'projects-heading': buildProjectsHeading(t),
    certifications: buildCertifications(t),
    education: buildEducationTerminal(t),
    experience: buildExperienceTerminal(t),
    separator: buildSeparator(t, 0),
    'separator-alt': buildSeparator(t, 1),
    motto: buildMotto(t),
  };
  (config.projects || []).forEach((p, i) => {
    built[`project-${i + 1}`] = buildProject(t, p, i);
  });
  (config.research || []).forEach((p, i) => {
    built[`research-${i + 1}`] = buildProject(t, p, i);
  });
  if (linkList.length) built['connect-heading'] = buildConnectHeading(t);
  linkList.forEach((l, i) => {
    built[`link-${i + 1}`] = buildLink(t, l, i);
  });
  built.footer = buildFooter(t);

  const dir = path.join(HERE, 'cards', themeName);
  await mkdir(dir, { recursive: true });
  let total = 0;
  for (const [name, card] of Object.entries(built)) {
    const svg = await finalizeSvg(card, themeName, t);
    total += Buffer.byteLength(svg);
    await writeFile(path.join(dir, `${name}.svg`), svg);
  }
  console.log(`rendered ${Object.keys(built).length} ${themeName} cards (${(total / 1024).toFixed(0)} KB)`);
}

// README.md is maintained manually
// await writeFile(path.join(ROOT, 'README.md'), buildReadme(null, 'profile/cards'));
await writeFile(path.join(HERE, 'preview.html'), buildPreview());
console.log(
  usingSample ? 'Using sample data (run fetch.mjs with a token for real numbers).' : `Using fetched GitHub data for ${data.login}.`
);
