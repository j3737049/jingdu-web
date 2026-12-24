'use strict';
const APP_VERSION = 'v16.0.4';   // 每次改版要和 sw.js 的 CACHE 版號一起更新
/* ========== 小工具 ========== */
const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
  }
  kids.flat().forEach(k => e.append(k)); return e;
};
const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  headphones: '<path d="M4 15v-3a8 8 0 0116 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  bookmarkFill: '<path class="f" d="M6 3h12v18l-6-4-6 4z"/>',
  stop: '<rect class="f" x="6" y="6" width="12" height="12" rx="1.5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  folder: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
  up: '<path d="M12 4v12M7 9l5-5 5 5M5 20h14"/>',
  down: '<path d="M12 16V4M7 11l5 5 5-5M5 20h14"/>',
  bolt: '<path class="f" d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  pause: '<rect class="f" x="6" y="5" width="4" height="14" rx="1"/><rect class="f" x="14" y="5" width="4" height="14" rx="1"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
};
const icon = n => `<svg viewBox="0 0 24 24">${ICONS[n]}</svg>`;
const setIcon = (sel, n) => { $(sel).innerHTML = icon(n); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); })).toUpperCase();

let toastTimer;
/** 一般提示是一顆小膠囊；ok 為 true 時是「打勾標題 + 說明文字」的成功提示（說明可長、會自動換行）。 */
function toast(msg, ms = 1500, ok = false) {
  const t = $('#toast'); t.textContent = ''; t.classList.toggle('ok', ok);
  if (ok) {
    const nl = msg.indexOf('\n'); const head = nl >= 0 ? msg.slice(0, nl) : msg;
    const h = el('div', { class: 'tt' }); h.innerHTML = icon('check'); h.append(head); t.append(h);
    if (nl >= 0) t.append(el('div', { class: 'tb', text: msg.slice(nl + 1) }));
  } else t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

/* ========== 設定 ========== */
const defaults = { fontSize: 20, lineSpacing: 8, theme: 'night', mode: 'paged', voice: '', rate: 1, ver: 2 };
const savedSettings = JSON.parse(localStorage.getItem('jd-settings') || '{}');
if ((savedSettings.ver || 0) < 2) { savedSettings.mode = 'paged'; savedSettings.ver = 2; }   // 預設改為左右翻頁（舊設定只升級一次）
const settings = { ...defaults, ...savedSettings };
const saveSettings = () => localStorage.setItem('jd-settings', JSON.stringify(settings));
function applyTheme() { document.body.dataset.theme = settings.theme; }
function applyTypography() {
  const c = $('#content');
  c.style.fontSize = settings.fontSize + 'px';
  c.style.lineHeight = ((settings.fontSize + settings.lineSpacing) / settings.fontSize).toFixed(3);
}

/* ========== IndexedDB ========== */
let db;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('jingdu', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('books', { keyPath: 'id' }); r.result.createObjectStore('texts', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const tx = (store, mode, fn) => new Promise((res, rej) => {
  const t = db.transaction(store, mode); const out = fn(t); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error);
});
const dbAll = store => new Promise(res => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(r.result); });
const dbGet = (store, id) => new Promise(res => { const r = db.transaction(store).objectStore(store).get(id); r.onsuccess = () => res(r.result); });
const dbPut = (store, v) => tx(store, 'readwrite', t => t.objectStore(store).put(v));
const dbDel = (store, id) => tx(store, 'readwrite', t => t.objectStore(store).delete(id));

/* ========== 文字處理（與 iPhone 版同一套規則，備份可互通） ========== */
function decodeText(buf) {
  const u8 = new Uint8Array(buf);
  if (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) return new TextDecoder('utf-8').decode(u8.subarray(3));
  if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8.subarray(2));
  if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8.subarray(2));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { /* 不是 UTF-8 */ }
  const common = new Set('的一是不了人我在有他這这中大來来上國国個个到說说們们為为你就會会也都要');
  const score = s => { let n = 0; for (const ch of s.slice(0, 20000)) if (common.has(ch)) n++; return n; };
  const cands = [];
  for (const enc of ['gb18030', 'big5']) { try { const s = new TextDecoder(enc).decode(u8); cands.push(s); } catch (e) { /* 不支援 */ } }
  if (!cands.length) return new TextDecoder('utf-8').decode(u8);
  return cands.sort((a, b) => score(b) - score(a))[0];
}
const TRIM = /^[\s\u3000\uFEFF]+|[\s\u3000\uFEFF]+$/g;
function splitLong(s, limit = 400) {
  const chars = Array.from(s);
  if (chars.length <= limit) return [s];
  const enders = new Set(['。', '！', '？', '…', '!', '?', '”', '」', '』']);
  const out = []; let cur = []; 
  for (const ch of chars) {
    cur.push(ch);
    if (cur.length >= limit / 2 && enders.has(ch)) { out.push(cur.join('')); cur = []; }
    else if (cur.length >= limit * 2) { out.push(cur.join('')); cur = []; }
  }
  if (cur.length) out.push(cur.join(''));
  return out;
}
function toParagraphs(text) {
  const out = [];
  for (const line of text.split(/\r\n|[\n\r\u0085\u2028\u2029\u000b\u000c]/)) {
    const t = line.replace(TRIM, '');
    if (t) out.push(...splitLong(t));
  }
  return out;
}
const CN = /^第[0-9零〇一二三四五六七八九十百千萬万两兩]+[章回節节卷集部篇].{0,30}$/;
const EN = /^chapter\s*[0-9ivxlc]+.{0,40}$/i;
function findChapters(paras) {
  const list = [];
  paras.forEach((p, i) => { if (Array.from(p).length <= 40 && (CN.test(p) || EN.test(p))) list.push({ id: i, title: p }); });
  return list;
}

/* ========== zip（只取 txt） ========== */
async function unzipTexts(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), out = [];
  let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) return out;
  const count = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  const name = b => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (x) { return new TextDecoder('gb18030').decode(b); } };
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    const nm = name(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    const base = nm.split('/').pop();
    if (nm.endsWith('/') || !/\.txt$/i.test(nm) || nm.startsWith('__MACOSX') || base.startsWith('._') || (flags & 1)) continue;
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    const comp = u8.subarray(start, start + csize);
    let data = null;
    if (method === 0) data = comp.slice().buffer;
    else if (method === 8) {
      try { data = await new Response(new Blob([comp]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); } catch (x) { data = null; }
    }
    if (data) out.push({ name: base.replace(/\.txt$/i, ''), data });
  }
  return out;
}

/* ========== 書庫 ========== */
let books = [];
const REF = 978307200; // Swift Date 以 2001-01-01 起算
async function loadBooks() { books = await dbAll('books'); books.sort((a, b) => b.lastRead - a.lastRead); }
async function addBook(title, text) {
  const paras = toParagraphs(text);
  if (!paras.length) return false;
  const b = { id: uuid(), title, paragraphCount: paras.length, progress: 0, lastRead: Date.now(), bookmarks: [] };
  await dbPut('texts', { id: b.id, paras }); await dbPut('books', b); books.unshift(b);
  return true;
}
async function importBackup(json) {
  const bk = JSON.parse(json);
  const toMs = v => (typeof v === 'number' ? (v + REF) * 1000 : Date.parse(v) || Date.now());
  let added = 0;
  for (const rb of bk.books || []) {
    const id = String(rb.id).toUpperCase();
    const mine = books.find(b => b.id === id);
    const marks = (rb.bookmarks || []).map(m => ({ id: String(m.id).toUpperCase(), paragraph: m.paragraph, snippet: m.snippet, date: toMs(m.date) }));
    if (mine) {
      const last = toMs(rb.lastRead);
      if (last > mine.lastRead) { mine.progress = rb.progress; mine.lastRead = last; }
      const known = new Set(mine.bookmarks.map(m => m.id));
      mine.bookmarks.push(...marks.filter(m => !known.has(m.id)));
      await dbPut('books', mine);
    } else if (bk.texts && bk.texts[rb.id] != null) {
      const paras = toParagraphs(bk.texts[rb.id]);
      const b = { id, title: rb.title, paragraphCount: paras.length, progress: rb.progress || 0, lastRead: toMs(rb.lastRead), bookmarks: marks };
      await dbPut('texts', { id, paras }); await dbPut('books', b); books.push(b); added++;
    }
  }
  books.sort((a, b) => b.lastRead - a.lastRead);
  return added;
}
async function importFiles(files) {
  const titles = []; let restored = false, failed = [];
  for (const f of files) {
    try {
      const buf = await f.arrayBuffer(); const ext = f.name.split('.').pop().toLowerCase();
      if (ext === 'json') { await importBackup(new TextDecoder().decode(buf)); restored = true; }
      else if (ext === 'zip') {
        let n = 0;
        for (const e of await unzipTexts(buf)) if (await addBook(e.name, decodeText(e.data))) { n++; titles.push(e.name); }
        if (!n) failed.push(f.name);
      } else {
        const title = f.name.replace(/\.[^.]+$/, '');
        if (await addBook(title, decodeText(buf))) titles.push(title); else failed.push(f.name);
      }
    } catch (e) { failed.push(f.name); }
  }
  renderShelf();
  if (failed.length) { toast('無法匯入：' + failed.join('、'), 2500); return; }
  const n = titles.length;
  if (n) toast('匯入成功\n' + titles.slice(0, 6).join('，') + (n > 6 ? `…等共 ${n} 本` : ''), 2000, true);
  else if (restored) toast('還原成功', 2000, true);
  else { toast('沒有新增的書'); return; }
  // 成功後回到書架列表
  closeSheet(); if (cur.id) $('#btnBack').click();
}
async function exportBackup() {
  const texts = {};
  for (const b of books) { const t = await dbGet('texts', b.id); if (t) texts[b.id] = t.paras.join('\n'); }
  const out = {
    version: 1,
    books: books.map(b => ({ id: b.id, title: b.title, paragraphCount: b.paragraphCount, progress: b.progress, lastRead: b.lastRead / 1000 - REF,
      bookmarks: b.bookmarks.map(m => ({ id: m.id, paragraph: m.paragraph, snippet: m.snippet, date: m.date / 1000 - REF })) })),
    texts
  };
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const name = `靜讀備份-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' })), download: name });
  document.body.append(a); a.click(); a.remove(); toast('已匯出備份');
}
const pickFiles = () => $('#fileIn').click();
$('#fileIn').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) importFiles(fs); });

/* 拖放 */
let dragDepth = 0;
addEventListener('dragenter', e => { e.preventDefault(); dragDepth++; $('#dropHint').hidden = false; });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#dropHint').hidden = true; } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; $('#dropHint').hidden = true; if (e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]); });

/* ========== 書架 ========== */
function renderShelf() {
  const ul = $('#books'); ul.innerHTML = '';
  $('#empty').hidden = books.length > 0;
  for (const b of books) {
    const frac = b.paragraphCount > 1 ? Math.min(1, b.progress / (b.paragraphCount - 1)) : 0;
    const li = el('li', { onclick: () => openReader(b.id) },
      el('div', { class: 'bk' },
        el('div', { class: 't' }, el('span', { text: b.title }), el('span', { text: Math.floor(frac * 100) + '%' })),
        el('div', { class: 'bar-bg' }, el('i', { style: `width:${frac * 100}%` }))),
      el('button', { class: 'ico del', 'aria-label': '刪除', onclick: async ev => {
        ev.stopPropagation();
        if (!confirm(`刪除「${b.title}」？此動作無法復原。`)) return;
        await dbDel('books', b.id); await dbDel('texts', b.id); books = books.filter(x => x.id !== b.id); renderShelf();
      } }));
    li.querySelector('.del').innerHTML = icon('trash');
    ul.append(li);
  }
}

/* ========== 面板與選單 ========== */
let sheetOnClose = null;
function openSheet(title, nodes, onClose) {
  $('#sheetTitle').textContent = title; const body = $('#sheetBody'); body.innerHTML = '';
  [].concat(nodes).forEach(n => body.append(n)); $('#sheetWrap').hidden = false; sheetOnClose = onClose || null;
}
function closeSheet() { if ($('#sheetWrap').hidden) return; $('#sheetWrap').hidden = true; const f = sheetOnClose; sheetOnClose = null; if (f) f(); }
$('#sheetClose').onclick = closeSheet; $('#sheetBack').onclick = closeSheet;
const sheetOpen = () => !$('#sheetWrap').hidden;

function showMenu(anchor, items) {
  const m = $('#menu'); m.innerHTML = '';
  for (const [ic, label, fn] of items) {
    const b = el('button', { onclick: () => { m.hidden = true; fn(); } }); b.innerHTML = icon(ic).replace('<svg', '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"') + `<span>${label}</span>`;
    m.append(b);
  }
  const r = anchor.getBoundingClientRect(); m.hidden = false;
  m.style.top = r.bottom + 6 + 'px'; m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px';
}
addEventListener('pointerdown', e => { const m = $('#menu'); if (!m.hidden && !m.contains(e.target) && !e.target.closest('#btnAdd')) m.hidden = true; });

/* 設定面板 */
function slider(min, max, step, value, onInput) { const i = el('input', { type: 'range', min, max, step, value }); i.oninput = () => onInput(+i.value); return i; }
function buildSettings(inReader) {
  const nodes = [];
  if (inReader) {
    const b = books.find(x => x.id === cur.id);
    const marked = b.bookmarks.some(m => m.paragraph === cur.index);
    const r = el('div', { class: 'iconrow' });
    const s1 = el('button', { class: 'ico', 'aria-label': '搜尋全文', onclick: () => { closeSheet(); setTimeout(openSearch, 50); } }); s1.innerHTML = icon('search');
    const s2 = el('button', { class: 'ico', 'aria-label': marked ? '移除此處書籤' : '在此處加書籤', onclick: () => { closeSheet(); setTimeout(toggleBookmark, 50); } }); s2.innerHTML = icon(marked ? 'bookmarkFill' : 'bookmark');
    r.append(s1, s2); nodes.push(el('div', { class: 'sec' }, el('h3', { text: '工具' }), r));

  }
  const seg = el('div', { class: 'seg' });
  [['scroll', '上下滑動'], ['paged', '左右翻頁']].forEach(([k, t]) => seg.append(el('button', { text: t, class: settings.mode === k ? 'on' : '', onclick: () => {
    settings.mode = k; saveSettings(); [...seg.children].forEach(c => c.classList.toggle('on', c.textContent === t)); if (inReader) relayout();
  } })));
  const fs = el('div', { class: 'field' }, el('span', { text: '字' }), slider(14, 34, 1, settings.fontSize, v => { settings.fontSize = v; saveSettings(); if (inReader) relayout(); }));
  const ls = el('div', { class: 'field' }, el('span', { text: '行距' }), slider(2, 20, 1, settings.lineSpacing, v => { settings.lineSpacing = v; saveSettings(); if (inReader) relayout(); }));
  const th = el('div', { class: 'themes' });
  [['white', '白色', '#fff'], ['eye', '護眼', '#f4ecd8'], ['green', '豆沙綠', '#c7edcc'], ['night', '夜間', '#1c1c1e']].forEach(([k, t, c]) => {
    const b = el('button', { class: settings.theme === k ? 'on' : '', onclick: () => { settings.theme = k; saveSettings(); applyTheme(); [...th.children].forEach(x => x.classList.toggle('on', x === b)); } }, el('i', { style: `background:${c}` }), el('span', { text: t }));
    th.append(b);
  });
  nodes.push(el('div', { class: 'sec' }, el('h3', { text: '外觀' }), seg, fs, ls, th));
  const voiceSel = el('select'); voiceSel.append(el('option', { value: '', text: '系統預設' }));
  voices().forEach(v => voiceSel.append(el('option', { value: v.voiceURI, text: `${v.name}（${v.lang}）` })));
  voiceSel.value = settings.voice; voiceSel.onchange = () => { settings.voice = voiceSel.value; saveSettings(); };
  const rateTxt = el('span', { text: settings.rate.toFixed(1) + 'x' });
  const rate = slider(0.6, 2, 0.1, settings.rate, v => { setRate(v); rateTxt.textContent = v.toFixed(1) + 'x'; });
  const sleepSel = el('select');
  [[0, '關閉'], [15, '15 分鐘後停止'], [30, '30 分鐘後停止'], [45, '45 分鐘後停止'], [60, '60 分鐘後停止'], [90, '90 分鐘後停止']].forEach(([m, t]) => sleepSel.append(el('option', { value: m, text: t })));
  sleepSel.value = sleepMinutes; sleepSel.onchange = () => setSleep(+sleepSel.value);
  nodes.push(el('div', { class: 'sec' }, el('h3', { text: '語音朗讀' }),
    el('div', { class: 'field' }, el('span', { text: '語音' }), voiceSel),
    el('div', { class: 'field' }, el('span', { text: '語速' }), rate, rateTxt),
    el('div', { class: 'field' }, el('span', { text: '睡眠定時' }), sleepSel),
    el('div', { class: 'note', text: '提示：離線時只能使用裝置已安裝的中文語音；想要更自然的聲音，可在系統設定下載進階語音，或使用 Edge 的線上語音（需連網）。' })));
  const diagOut = el('div', { class: 'note', text: '' });
  const diagBtn = el('button', { class: 'item', onclick: () => {
    const lines = []; const show = () => { diagOut.textContent = lines.join('\n'); diagOut.style.whiteSpace = 'pre-wrap'; };
    if (!synth) { lines.push('此瀏覽器不支援語音朗讀'); show(); return; }
    const vs = voices(); lines.push('中文語音：' + vs.length + ' 個' + (vs[0] ? '（' + vs[0].name + '）' : '') + '；IOS=' + IOS);
    synth.cancel(); if (IOS) keepAudioStart();
    const u = new SpeechSynthesisUtterance('測試朗讀，一二三四五。'); const t0 = Date.now(); const v = pickVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'zh-TW';
    u.onstart = () => { lines.push('開始 +' + (Date.now() - t0) + 'ms'); show(); };
    u.onend = () => { lines.push('結束 +' + (Date.now() - t0) + 'ms'); show(); keepAudioStop(); };
    u.onerror = e => { lines.push('錯誤：' + e.error); show(); keepAudioStop(); };
    synth.speak(u); lines.push('已送出（speaking=' + synth.speaking + '）'); show();
    setTimeout(() => {
      if (!lines.some(l => l.startsWith('開始'))) lines.push('3 秒內沒有開始');
      lines.push('audioSession=' + (navigator.audioSession ? navigator.audioSession.type : '不支援') + '；無聲音訊=' + (keepAudio && !keepAudio.paused ? '播放中' : '未播放')); show();
    }, 3000);
  } }); diagBtn.innerHTML = '<span class="grow">朗讀測試（沒有聲音時使用）</span>';
  const bk = el('div', { class: 'sec' }, el('h3', { text: '備份' }));
  const e1 = el('button', { class: 'item', onclick: exportBackup }); e1.innerHTML = icon('up').replace('<svg', '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"') + '<span class="grow">匯出全部書與進度</span>';
  const e2 = el('button', { class: 'item', onclick: pickFiles }); e2.innerHTML = icon('down').replace('<svg', '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"') + '<span class="grow">從備份還原</span>';
  bk.append(e1, e2, el('div', { class: 'note', text: '備份檔可與 iPhone 版「靜讀」互通。' })); nodes.push(bk);
  nodes.push(el('div', { class: 'sec' }, el('h3', { text: '診斷' }), diagBtn, diagOut));
  nodes.push(el('div', { class: 'note', style: 'text-align:center;opacity:.6;padding:12px 0 4px', text: '靜讀 網頁版 ' + APP_VERSION }));
  return nodes;
}

/* ========== 閱讀器 ========== */
const cur = { id: null, paras: [], index: 0, chapters: [] };
let showBars = true, session = false, speaking = false;
const content = () => $('#content');
let winStart = 0, winEnd = 0; const WIN = 120;
let saveTimer;

const paused = () => session && !speaking;
function percentText() { const n = cur.paras.length; return n > 1 ? Math.floor(Math.min(1, cur.index / (n - 1)) * 100) + '%' : '0%'; }
/** 目前所在章節（最後一個起點不超過目前段落的章節），找不到回傳 -1 */
function chapterAt(i) {
  const cs = cur.chapters; let lo = 0, hi = cs.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (cs[m].id <= i) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans;
}
const pad2 = n => String(n).padStart(2, '0');
function tickClock() { const d = new Date(); $('#clock').textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
function initBattery() {
  if (!navigator.getBattery) return;
  navigator.getBattery().then(b => {
    const show = () => {
      const desktop = b.level === 1 && b.charging && b.chargingTime === 0 && b.dischargingTime === Infinity;   // 沒有電池的桌機
      $('#battery').innerHTML = desktop ? '' : (b.charging ? icon('bolt') : '') + Math.round(b.level * 100) + '%';
    };
    show(); ['levelchange', 'chargingchange'].forEach(ev => b.addEventListener(ev, show));
  }).catch(() => {});
}
function updateChrome() {
  const p = paused();
  $('#topbar').hidden = !(showBars && !p);
  $('#bottombar').hidden = !showBars;
  $('#progressRow').hidden = p; $('#speedRow').hidden = !p;
  $('#titleStrip').hidden = showBars && !p;
  $('#footer').hidden = showBars;
  const n = cur.paras.length;
  $('#progress').value = n > 1 ? Math.round(cur.index / (n - 1) * 1000) : 0;
  $('#percent').textContent = percentText();
  const k = chapterAt(cur.index); $('#fchap').textContent = k >= 0 ? cur.chapters[k].title : '';
  $('#fpct').textContent = percentText();
  $('#btnToc').hidden = !showBars;
  $('#speed').value = settings.rate; $('#speedText').textContent = settings.rate.toFixed(1) + 'x';
  document.body.classList.toggle('session', session);
  // 右緣中間的朗讀鈕（與左邊的目錄鈕對稱）：朗讀中是暫停，暫停中換成停止
  const sp = $('#btnSpeak'), want = p ? 'stop' : speaking ? 'pause' : 'headphones';
  sp.hidden = !showBars;
  if (sp.dataset.ic !== want) { sp.dataset.ic = want; sp.innerHTML = icon(want); sp.setAttribute('aria-label', p ? '結束朗讀' : speaking ? '暫停朗讀' : '開始朗讀'); }
}
function saveProgressSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const b = books.find(x => x.id === cur.id); if (!b) return;
    b.progress = cur.index; b.lastRead = Date.now(); await dbPut('books', b);
  }, 500);
}
function setIndex(i, save = true) { cur.index = Math.max(0, Math.min(cur.paras.length - 1, i)); updateChrome(); if (save) saveProgressSoon(); }

async function openReader(id) {
  const b = books.find(x => x.id === id); const t = await dbGet('texts', id); if (!b || !t) return;
  Object.assign(cur, { id, paras: t.paras, index: Math.min(b.progress, t.paras.length - 1), chapters: findChapters(t.paras) });
  $('#bookTitle').textContent = b.title; $('#stripTitle').textContent = b.title;
  $('#shelf').hidden = true; $('#reader').hidden = false;
  showBars = false; session = false; speaking = false;
  relayout(); history.pushState({ reader: true }, '');
}
async function closeReader() {
  stopSpeech(false); clearTimeout(saveTimer);
  const b = books.find(x => x.id === cur.id); if (b) { b.progress = cur.index; b.lastRead = Date.now(); await dbPut('books', b); }
  books.sort((a, b) => b.lastRead - a.lastRead);
  $('#reader').hidden = true; $('#shelf').hidden = false; cur.id = null; renderShelf();
}
addEventListener('popstate', () => { if (cur.id) closeReader(); });
$('#btnBack').onclick = () => { if (history.state && history.state.reader) history.back(); else closeReader(); };

const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const paraHTML = (i, a, b) => { let h = ''; for (let k = a; k < b; k++) h += `<p data-i="${k}">${esc(cur.paras[k])}</p>`; return h; };

function relayout() {
  const c = content(); applyTypography();
  const paged = settings.mode === 'paged'; c.classList.toggle('paged', paged); c.scrollLeft = 0; c.scrollTop = 0; c.onscroll = null;
  if (paged) {
    c.style.columnWidth = c.clientWidth + 'px'; c.style.height = c.parentElement.clientHeight - 64 + 'px';
    c.style.setProperty('--px', Math.max(18, Math.floor((c.clientWidth - 760) / 2)) + 'px');
    winStart = Math.max(0, cur.index - 40); winEnd = Math.min(cur.paras.length, winStart + WIN + 40);
    c.innerHTML = paraHTML(0, winStart, winEnd); requestAnimationFrame(() => { gotoPara(cur.index, true, true); updateChrome(); ensureVisible(); });
  } else {
    c.style.columnWidth = ''; c.style.height = '';
    c.innerHTML = paraHTML(0, 0, cur.paras.length);
    requestAnimationFrame(() => { scrollToPara(cur.index); requestAnimationFrame(() => { scrollToPara(cur.index); c.onscroll = onScroll; ensureVisible(); }); });
    updateChrome();
  }
  paintSpeech();
}
const pEl = i => content().querySelector(`p[data-i="${i}"]`);
function scrollToPara(i) { const p = pEl(i); if (p) content().scrollTop = p.offsetTop - content().offsetTop; }
let scrollTick = false;
function onScroll() {
  if (scrollTick) return; scrollTick = true;
  requestAnimationFrame(() => {
    scrollTick = false; const c = content(); const r = c.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 24);
    const p = hit && hit.closest && hit.closest('p[data-i]');
    if (p) { if (c.scrollTop + c.clientHeight >= c.scrollHeight - 2) setIndex(cur.paras.length - 1); else setIndex(+p.dataset.i); }
  });
}

/* 翻頁模式 */
const pageW = () => content().clientWidth;
function gotoPara(i, instant, keep = false) {   // keep：只翻到該頁，不重新推算目前段落（重排時用，避免進度被往後推）
  const c = content();
  if (i < winStart || i >= winEnd) {
    winStart = Math.max(0, i - 40); winEnd = Math.min(cur.paras.length, winStart + WIN + 40);
    c.innerHTML = paraHTML(0, winStart, winEnd); paintSpeech();
  }
  const p = pEl(i); if (!p) return;
  c.scrollLeft = Math.floor(p.offsetLeft / pageW()) * pageW();
  if (keep) { cur.index = i; updateChrome(); } else pagedSync();
}
/** 目前這一頁最上面的段落：從上一頁延續過來的段落優先，否則是本頁第一個開頭的段落 */
function pagedCurrent() {
  const c = content(), ps = c.querySelectorAll('p'); if (!ps.length) return 0;
  const x = c.scrollLeft - 1; let lo = 0, hi = ps.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ps[m].offsetLeft >= x) hi = m; else lo = m + 1; }   // 第一個起點在本頁之後的段落
  if (lo > 0 && ps[lo - 1].getBoundingClientRect().right > c.getBoundingClientRect().left + 4) return +ps[lo - 1].dataset.i;
  return +ps[Math.min(lo, ps.length - 1)].dataset.i;
}
function pagedSync() {
  const c = content(); let i = pagedCurrent();
  if (winEnd >= cur.paras.length && c.scrollLeft + c.clientWidth >= c.scrollWidth - 2) i = cur.paras.length - 1;
  setIndex(i);
}
function turn(dir) {
  if (settings.mode !== 'paged') { const c = content(); c.scrollBy({ top: dir * (c.clientHeight - 60), behavior: 'smooth' }); return; }
  const c = content(), W = pageW();
  if (dir > 0) {
    if (c.scrollLeft + W >= c.scrollWidth - 2) {
      if (winEnd >= cur.paras.length) { toast('已經是最後一頁'); return; }
      const e = Math.min(cur.paras.length, winEnd + WIN); c.insertAdjacentHTML('beforeend', paraHTML(0, winEnd, e)); winEnd = e; paintSpeech();
    }
    c.scrollLeft += W;
  } else {
    if (c.scrollLeft <= 0) {
      if (winStart <= 0) { toast('已經是第一頁'); return; }
      const old = winStart; winStart = Math.max(0, old - WIN); c.innerHTML = paraHTML(0, winStart, winEnd); paintSpeech();
      const p = pEl(old); const page = Math.max(0, Math.floor((p.offsetLeft - 1) / W)); c.scrollLeft = page * W;
    } else c.scrollLeft -= W;
  }
  pagedSync();
}

/* 點擊 */
let sessionEndedAt = 0, lastPauseTap = 0, downX = 0, downY = 0;
let downT = 0;
$('#content').addEventListener('pointerdown', e => { downX = e.clientX; downY = e.clientY; downT = Date.now(); });
// 用 pointerup 判斷點擊（手機 Safari 對非可點元素的 click 不可靠）
$('#content').addEventListener('pointerup', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10 || Date.now() - downT > 600) return;
  if (!session && e.pointerType === 'mouse' && String(getSelection()).length) return;
  const x = e.clientX / innerWidth;
  if (session) return handleTap();
  if (settings.mode === 'paged' && x < 0.3) return turn(-1);
  if (settings.mode === 'paged' && x > 0.7) return turn(1);
  toggleBars();
});
/* 朗讀時按住拖曳：移動反白游標（滑鼠、觸控都可以），放開後從該句繼續 */
const drag = { on: false, down: false, startY: 0, baseY: 0, baseX: 0, wasSpeaking: false, lastTurn: 0 };
function cursorRect() {
  const p = pEl(spIndex); if (!p || !p.firstChild) return null;
  if (hlRange && hlRange[0] === spIndex) {
    const r = new Range(), len = p.firstChild.length; r.setStart(p.firstChild, Math.min(hlRange[1], len)); r.setEnd(p.firstChild, Math.min(hlRange[2], len));
    const rects = r.getClientRects(); if (rects.length) return rects[0];
  }
  return p.getBoundingClientRect();
}
function caretAt(x, y) {
  let node, off;
  if (document.caretPositionFromPoint) { const c = document.caretPositionFromPoint(x, y); if (c) { node = c.offsetNode; off = c.offset; } }
  else if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(x, y); if (r) { node = r.startContainer; off = r.startOffset; } }
  if (!node || node.nodeType !== 3) return null;
  const p = node.parentElement && node.parentElement.closest('p[data-i]'); if (!p) return null;
  return { idx: +p.dataset.i, off };
}
function moveCursorTo(y) {
  const c = content(), cr = c.getBoundingClientRect();
  const yy = Math.max(cr.top + 8, Math.min(cr.bottom - 8, y));
  const hit = caretAt(drag.baseX, yy); if (!hit) return;
  const text = cur.paras[hit.idx]; const [a, b] = sentenceAround(text, hit.off);
  spIndex = hit.idx; spOffset = a; spPos = a; hlRange = [hit.idx, a, b]; paintSpeech(); setIndex(hit.idx, false);
}
$('#content').addEventListener('pointerdown', e => {
  if (!session || e.button !== 0) return;
  drag.down = true; drag.on = false; drag.startY = e.clientY;
});
addEventListener('pointermove', e => {
  if (!drag.down || !session) return;
  const dy = e.clientY - drag.startY;
  if (!drag.on) {
    if (Math.abs(dy) < 8) return;
    drag.on = true; drag.wasSpeaking = speaking; if (speaking) pauseSpeech();
    const r = cursorRect(); const cr = content().getBoundingClientRect();
    drag.baseY = r ? r.top + Math.min(r.height, 40) / 2 : cr.top + cr.height / 2;
    drag.baseX = r ? Math.max(cr.left + 4, Math.min(cr.right - 4, r.left + 6)) : cr.left + cr.width / 2;
    showBars = true; updateChrome();
  }
  const c = content(), cr = c.getBoundingClientRect();
  let y = drag.baseY + dy * 1.3;   // 與 App 相同：反白移動 = 手指移動的 1.3 倍
  if (settings.mode === 'paged') {
    const now = Date.now();
    if (now - drag.lastTurn > 450) {
      if (y > cr.bottom - 4) { drag.lastTurn = now; turn(1); drag.baseY -= cr.height * 0.85; drag.startY = e.clientY; y = cr.top + 20; }
      else if (y < cr.top + 4) { drag.lastTurn = now; turn(-1); drag.baseY += cr.height * 0.85; drag.startY = e.clientY; y = cr.bottom - 20; }
    }
  } else {
    if (y > cr.bottom - 50) { c.scrollTop += 14; } else if (y < cr.top + 50) { c.scrollTop -= 14; }
  }
  moveCursorTo(y);
});
addEventListener('pointerup', () => {
  if (!drag.down) return; const was = drag.on; drag.down = false; drag.on = false;
  if (!was || !session) return;
  if (drag.wasSpeaking) { showBars = false; speakFrom(spIndex, spOffset); } else { saveProgressSoon(); updateChrome(); }
});
addEventListener('pointercancel', () => { drag.down = false; drag.on = false; });
function toggleBars() { showBars = !showBars; updateChrome(); }
let pendingResume = 0;
function handleTap() {
  if (speaking) { pauseSpeech(); showBars = true; lastPauseTap = Date.now(); }
  else if (pendingResume) { clearTimeout(pendingResume); pendingResume = 0; endSpeech(); }   // 暫停中連點兩下：結束朗讀
  else if (Date.now() - lastPauseTap < 400) endSpeech();
  else pendingResume = setTimeout(() => { pendingResume = 0; if (session && !speaking) { resumeSpeech(); updateChrome(); } }, 500);   // 點一下：等 0.5 秒沒有第二下才繼續
  updateChrome();
}
$('#progress').oninput = e => {
  const n = cur.paras.length; const i = Math.round(+e.target.value / 1000 * (n - 1));
  if (settings.mode === 'paged') gotoPara(i, true); else scrollToPara(i);
  setIndex(i);
};
/* 拉動視窗：不重建內容，只重算分頁並停在原本的段落；每 ~100ms 更新一次，放開後再補一次 */
function reflow() {
  if (!cur.id || $('#reader').hidden) return;
  const c = content();
  if (settings.mode === 'paged') {
    c.style.columnWidth = c.clientWidth + 'px'; c.style.height = c.parentElement.clientHeight - 64 + 'px';
    c.style.setProperty('--px', Math.max(18, Math.floor((c.clientWidth - 760) / 2)) + 'px');
    gotoPara(cur.index, true, true);
  } else scrollToPara(cur.index);
  ensureVisible();   // 朗讀中（或暫停中）重排後，游標所在的字要仍在畫面上
}
let rzLast = 0, rzTimer;
addEventListener('resize', () => {
  if (!cur.id || $('#reader').hidden) return;
  clearTimeout(rzTimer); const now = Date.now();
  if (now - rzLast > 100) { rzLast = now; reflow(); }
  rzTimer = setTimeout(() => { rzLast = Date.now(); reflow(); }, 120);
});
/* 桌面獨立視窗（Edge／Chrome 的 App 模式）：視窗被拉得比下限窄或矮時，自動撐回下限 */
const MIN_W = 420, MIN_H = 520;
let minTimer;
addEventListener('resize', () => {
  if (/Mobi|Android|iP(hone|ad|od)/.test(navigator.userAgent) || !matchMedia('(display-mode: standalone)').matches) return;
  clearTimeout(minTimer);
  minTimer = setTimeout(() => {
    if (innerWidth >= MIN_W && innerHeight >= MIN_H) return;
    try { resizeTo(Math.max(outerWidth, MIN_W + outerWidth - innerWidth), Math.max(outerHeight, MIN_H + outerHeight - innerHeight)); } catch (e) { /* 不允許調整就算了 */ }
  }, 200);
});
addEventListener('keydown', e => {
  if (e.target.matches('input[type=text],input[type=search],select')) return;
  if (e.key === 'Escape') { if (sheetOpen()) closeSheet(); else if (cur.id) $('#btnBack').click(); return; }
  if (!cur.id || sheetOpen()) return;
  if (e.key === ' ') { e.preventDefault(); if (session) handleTap(); else startFromView(); }
  else if (e.key === 'ArrowRight' || e.key === 'PageDown') { if (settings.mode === 'paged') { e.preventDefault(); turn(1); } }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { if (settings.mode === 'paged') { e.preventDefault(); turn(-1); } }
});

/* ========== 書籤、目錄、搜尋 ========== */
function jumpTo(i) {
  closeSheet(); stopSpeechSilently();
  if (settings.mode === 'paged') gotoPara(i, true); else scrollToPara(i);
  setIndex(i); showBars = false; updateChrome();
}
async function toggleBookmark() {
  const b = books.find(x => x.id === cur.id); const i = cur.index; const at = b.bookmarks.findIndex(m => m.paragraph === i);
  if (at >= 0) { b.bookmarks.splice(at, 1); toast('已移除書籤'); }
  else { b.bookmarks.push({ id: uuid(), paragraph: i, snippet: Array.from(cur.paras[i]).slice(0, 30).join(''), date: Date.now() }); toast('已加入書籤'); }
  await dbPut('books', b);
}
/** 章節列表：只畫看得到的那幾列（固定列高），幾千章也能立刻打開；上方可搜尋。 */
function chapterList(curCh) {
  const ROW = 48;
  const all = cur.chapters.map((c, k) => ({ c, k, low: c.title.toLowerCase() }));
  let data = all;
  const input = el('input', { type: 'search', placeholder: '搜尋章節', style: 'width:100%;margin:8px 0' });
  const rows = el('div', { class: 'vrows' }), spacer = el('div', { class: 'vspacer' }, rows), box = el('div', { class: 'vlist' }, spacer);
  const none = el('div', { class: 'note', text: '找不到相符的章節' }); none.hidden = true;
  const paint = () => {
    const h = box.clientHeight || 480;
    const a = Math.max(0, Math.floor(box.scrollTop / ROW) - 4), b = Math.min(data.length, a + Math.ceil(h / ROW) + 9);
    rows.style.transform = `translateY(${a * ROW}px)`; rows.textContent = '';
    for (let i = a; i < b; i++) {
      const { c, k } = data[i];
      rows.append(el('button', { class: 'item vrow' + (k === curCh ? ' now' : ''), onclick: () => jumpTo(c.id) },
        el('span', { class: 'grow', text: c.title }), k === curCh ? el('span', { class: 'cur-mark', text: '目前' }) : ''));
    }
  };
  let tick = false;
  box.addEventListener('scroll', () => { if (tick) return; tick = true; requestAnimationFrame(() => { tick = false; paint(); }); });
  const setData = d => { data = d; spacer.style.height = d.length * ROW + 'px'; none.hidden = d.length > 0; };
  let t; input.oninput = () => {
    clearTimeout(t); t = setTimeout(() => { const q = input.value.trim().toLowerCase(); setData(q ? all.filter(x => x.low.includes(q)) : all); box.scrollTop = 0; paint(); }, 150);
  };
  return {
    node: el('div', {}, input, box, none),
    init() { setData(all); const at = all.findIndex(x => x.k === curCh); box.scrollTop = at > 3 ? (at - 3) * ROW : 0; paint(); }
  };
}
function openToc(tab = 'toc') {
  const b = books.find(x => x.id === cur.id); const wrap = el('div'); 
  const render = t => {
    wrap.innerHTML = '';
    const tabs = el('div', { class: 'tabs' }, el('button', { text: '目錄', class: t === 'toc' ? 'on' : '', onclick: () => render('toc') }), el('button', { text: '書籤', class: t === 'bm' ? 'on' : '', onclick: () => render('bm') }));
    wrap.append(tabs); const sec = el('div', { class: 'sec' });
    if (t === 'toc') {
      if (!cur.chapters.length) { sec.append(el('div', { class: 'note', text: '沒有偵測到章節標題' })); wrap.append(sec); return; }
      let curCh = -1; cur.chapters.forEach((c, k) => { if (c.id <= cur.index) curCh = k; });
      const vl = chapterList(curCh); wrap.append(vl.node); requestAnimationFrame(vl.init); return;
    } else {
      if (!b.bookmarks.length) sec.append(el('div', { class: 'note', text: '還沒有書籤' }));
      [...b.bookmarks].sort((x, y) => x.paragraph - y.paragraph).forEach(m => {
        const row = el('div', { class: 'item' }, el('button', { class: 'grow', style: 'text-align:left', onclick: () => jumpTo(m.paragraph), text: m.snippet }),
          el('small', { text: Math.floor(m.paragraph / Math.max(1, cur.paras.length - 1) * 100) + '%' }),
          el('button', { class: 'ico', 'aria-label': '刪除書籤', onclick: async () => { b.bookmarks = b.bookmarks.filter(x => x.id !== m.id); await dbPut('books', b); render('bm'); } }));
        row.lastChild.innerHTML = icon('trash'); sec.append(row);
      });
    }
    wrap.append(sec);
  };
  render(tab); openSheet('目錄', wrap);
}
function openSearch() {
  const input = el('input', { type: 'search', placeholder: '搜尋這本書', style: 'width:100%;margin:8px 0' });
  const res = el('div', { class: 'sec' }); const info = el('div', { class: 'note' });
  const run = () => {
    const q = input.value.trim().toLowerCase(); res.innerHTML = ''; info.textContent = ''; if (!q) return;
    let n = 0;
    for (let i = 0; i < cur.paras.length; i++) {
      const p = cur.paras[i], at = p.toLowerCase().indexOf(q); if (at < 0) continue;
      const s = Math.max(0, at - 20), e = Math.min(p.length, at + q.length + 40);
      const row = el('button', { class: 'item', onclick: () => jumpTo(i) });
      row.append(el('span', { class: 'grow', style: 'white-space:normal' }, (s > 0 ? '…' : '') + p.slice(s, at), el('span', { class: 'hl', text: p.slice(at, at + q.length) }), p.slice(at + q.length, e) + (e < p.length ? '…' : '')));
      res.append(row); if (++n >= 100) { info.textContent = '僅顯示前 100 筆'; break; }
    }
    if (!n) info.textContent = '找不到相符的內容';
  };
  let t; input.oninput = () => { clearTimeout(t); t = setTimeout(run, 250); };
  openSheet('搜尋', [input, info, res]); input.focus();
}
$('#btnToc').onclick = () => openToc();
$('#btnSettings').onclick = () => openSheet('閱讀設定', buildSettings(true));
$('#btnHomeSettings').onclick = () => openSheet('設定', buildSettings(false));
$('#btnEmptyImport').onclick = pickFiles;
$('#btnAdd').onclick = e => showMenu(e.currentTarget, [['folder', '從檔案匯入', pickFiles]]);

/* ========== 朗讀 ========== */
const synth = window.speechSynthesis;
let voiceList = [];
function voices() { if (synth) voiceList = synth.getVoices(); return voiceList.filter(v => /^(zh|cmn|yue)/i.test(v.lang)); }
if (synth) synth.onvoiceschanged = () => voices();
let spIndex = 0, spOffset = 0, spPos = 0, spToken = 0, sleepMinutes = 0, sleepTimer = null;   // spPos：目前唸到的字（段內位置）
let rateTimer = 0;
function setRate(v) {
  settings.rate = Math.round(v * 10) / 10; saveSettings(); updateChrome();
  clearTimeout(rateTimer);   // 拖動滑桿時不要每一格都重啟朗讀，停手 0.3 秒後再套用
  if (speaking) rateTimer = setTimeout(() => { if (speaking) speakFrom(spIndex, spOffset); }, 300);
}
/** 實測 iPhone 對 rate 很敏感（放大換算後 1.2x 就變很快且斷斷續續），所以直接使用滑桿值，不做額外換算 */
function ttsRate(s) { return s; }
$('#speed').oninput = e => setRate(+e.target.value);
function setSleep(m) { sleepMinutes = m; clearTimeout(sleepTimer); if (m) sleepTimer = setTimeout(() => { if (session) { pauseSpeech(); toast('定時時間到，已暫停朗讀'); updateChrome(); } sleepMinutes = 0; }, m * 60000); }

const SENT_END = '。！？!?…；;\n'; const CLOSERS = '”」』）)"\'';
function sentenceAround(text, pos) {
  let s = 0; for (let i = Math.min(pos, text.length) - 1; i >= 0; i--) { if (SENT_END.includes(text[i]) && !CLOSERS.includes(text[i + 1] || '')) { s = i + 1; break; } }
  let e = text.length; for (let i = pos; i < text.length; i++) { if (SENT_END.includes(text[i])) { e = i + 1; while (e < text.length && CLOSERS.includes(text[e])) e++; break; } }
  return [s, e];
}
let hlRange = null; // [para, from, to]
function paintSpeech() {
  document.querySelectorAll('#content p.cur').forEach(p => p.classList.remove('cur'));
  document.querySelectorAll('#content .hl').forEach(d => d.remove());
  if (!session) return;
  const p = pEl(spIndex); if (!p) return; p.classList.add('cur');
  // 用絕對定位的色塊當反白（不使用 CSS Highlight API：iPhone 上會畫錯位置，例如標到左下角的時間）
  if (hlRange && hlRange[0] === spIndex && p.firstChild && p.firstChild.nodeType === 3) {
    const t = p.firstChild, r = new Range(), len = t.length, c = content(), cr = c.getBoundingClientRect();
    r.setStart(t, Math.min(hlRange[1], len)); r.setEnd(t, Math.min(hlRange[2], len));
    for (const q of r.getClientRects()) {
      if (q.width < 1) continue;
      const d = document.createElement('div'); d.className = 'hl';
      d.style.cssText = 'left:' + (q.left - cr.left + c.scrollLeft) + 'px;top:' + (q.top - cr.top + c.scrollTop - 2) + 'px;width:' + q.width + 'px;height:' + (q.height + 4) + 'px';
      c.append(d);
    }
  }
}
/** 目前唸到的那個字（段落 spIndex 的第 spPos 個字）在畫面上的矩形；取不到就用整段的矩形 */
function speechRect() {
  const p = pEl(spIndex); if (!p) return null;
  const t = p.firstChild;
  if (t && t.nodeType === 3 && t.length) {
    const a = Math.min(spPos, t.length - 1), r = new Range(); r.setStart(t, a); r.setEnd(t, a + 1);
    const rs = r.getClientRects(); if (rs.length) return rs[0];
  }
  return p.getBoundingClientRect();
}
/** 確認「現在唸的字」真的在畫面上：翻頁模式要在目前這一頁，上下滑動模式要在可視範圍內；不在就直接修正。回傳是否有調整。 */
function ensureVisible() {
  if (!session || drag.on || $('#reader').hidden) return false;
  const c = content();
  if (!pEl(spIndex)) { if (settings.mode !== 'paged') return false; gotoPara(spIndex, true, true); if (!pEl(spIndex)) return false; }
  const r = speechRect(); if (!r) return false;
  const cr = c.getBoundingClientRect(); let moved = false;
  if (settings.mode === 'paged') {
    const W = pageW(), x = r.left - cr.left + c.scrollLeft, target = Math.max(0, Math.floor((x + 1) / W)) * W;
    if (Math.abs(c.scrollLeft - target) > 1) { c.scrollLeft = target; moved = true; }
  } else if (r.top < cr.top + 4 || r.bottom > cr.bottom - 60) {
    c.scrollTop += r.top - cr.top - cr.height * 0.25; moved = true;
  }
  if (moved) { paintSpeech(); setIndex(spIndex); }
  return moved;
}
setInterval(() => { if (speaking) ensureVisible(); }, 1000);                       // 保險：每秒檢查一次
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  reflow();          // 回到畫面時整頁重新排版，避免停在離開前的舊內容
  ensureVisible();   // 從外部回來：版面可能還在重排、朗讀還在往前走，稍後再確認兩次位置
  setTimeout(() => { if (session) ensureVisible(); }, 600); setTimeout(() => { if (session) ensureVisible(); }, 1500);
});
function pickVoice() { const v = voices(); return v.find(x => x.voiceURI === settings.voice) || v.find(x => /zh-TW|zh-HK/i.test(x.lang)) || v[0] || null; }
/* iOS：網頁朗讀會被靜音開關擋住；同時播放一段無聲音訊，可讓系統改用「播放」音訊模式 */
let keepAudio = null, keepTimer = 0;
/** Safari 16.4+：宣告為「媒體播放」，不受側邊靜音開關影響。越早設定越好（不必等到開始朗讀那一刻） */
function setAudioSession() { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} }
function keepAudioStart() {
  clearTimeout(keepTimer); setAudioSession();
  try {
    if (!keepAudio) {
      // 16-bit、振幅 ±1 的極微弱訊號（約 -90dB，聽不到）；純靜音(全 0 / 全 128)可能不被系統視為「正在播放」
      const sr = 22050, n = sr * 2, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
      const w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n, true);
      for (let i = 0; i < sr; i++) v.setInt16(44 + i * 2, i % 2 ? 1 : -1, true);
      keepAudio = new Audio(); keepAudio.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
      keepAudio.loop = true; keepAudio.volume = 1; keepAudio.preload = 'auto'; keepAudio.setAttribute('playsinline', '');
    }
    if (keepAudio.paused) { const p = keepAudio.play(); if (p && p.catch) p.catch(() => {}); }
  } catch (e) {}
}
function keepAudioStop() { clearTimeout(keepTimer); try { if (keepAudio) keepAudio.pause(); } catch (e) {} }
/** 暫停時先不關掉無聲音訊（馬上繼續時不必重新啟動、不會又被靜音開關擋住）；暫停超過 60 秒才真正關閉 */
function keepAudioLater() { clearTimeout(keepTimer); keepTimer = setTimeout(keepAudioStop, 60000); }
setAudioSession();
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** 進入第 i 段（從第 o 個字起）：更新目前位置、反白與畫面 */
function enterPara(i, o) {
  spIndex = i; spOffset = o; spPos = o; hlRange = [i, o, cur.paras[i].length];
  ensureVisible(); paintSpeech(); setIndex(i); updateChrome();
}
/** 建立某一段的朗讀 utterance。q 是這一輪朗讀的共用狀態（q.q = 已排進佇列的最後一段） */
function makeUtt(i, o, token, noVoice, q) {
  const text = cur.paras[i];
  const u = new SpeechSynthesisUtterance(text.slice(o)); const v = noVoice ? null : pickVoice();
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'zh-TW';
  u.rate = ttsRate(settings.rate);
  u.onstart = () => {
    if (token !== spToken) return;
    q.started = true;
    if (spIndex !== i || spOffset !== o) enterPara(i, o); else ensureVisible();
    enqueueNext(i + 1, token, noVoice, q);   // 這段開始唸時，先把下一段排進佇列，換段才不會有空檔
  };
  u.onboundary = e => {
    if (token !== spToken || e.name === 'sentence') return;
    const abs = o + e.charIndex; const [a, b] = sentenceAround(text, abs);
    spOffset = a; spPos = abs; hlRange = [i, a, Math.max(b, abs + 1)]; paintSpeech(); ensureVisible();
  };
  u.onend = () => {
    if (token !== spToken) return;
    if (i + 1 >= cur.paras.length) { finishBook(); return; }
    if (q.q <= i) speakFrom(i + 1, 0, noVoice);   // 沒有預先排好才重新開始（保險）
  };
  u.onerror = e => {
    if (token !== spToken) return; if (e.error === 'canceled' || e.error === 'interrupted') return;
    if (!noVoice && v) { speakFrom(i, o, true); return; } // 指定的語音失敗 → 改用系統預設再試
    speaking = false; updateChrome(); toast('朗讀失敗：' + (e.error || '未知錯誤'));
  };
  return u;
}
function enqueueNext(i, token, noVoice, q) {
  while (i < cur.paras.length && !cur.paras[i].trim()) i++;   // 跳過空段落
  if (token !== spToken || i >= cur.paras.length || q.q >= i) return;
  q.q = i; synth.speak(makeUtt(i, 0, token, noVoice, q));
}
function speakFrom(idx, offset = 0, noVoice = false) {
  if (!synth) { toast('此瀏覽器不支援朗讀'); return; }
  const token = ++spToken; synth.cancel(); if (IOS) keepAudioStart();
  session = true; speaking = true; enterPara(idx, offset);
  const q = { q: idx, started: false };
  const u = makeUtt(idx, offset, token, noVoice, q);
  const go = () => {
    if (token !== spToken) return;
    synth.speak(u);
    if (synth.paused) synth.resume();
    enqueueNext(idx + 1, token, noVoice, q);
    setTimeout(() => { if (token === spToken && !q.started && speaking) toast(IOS ? '沒有聲音？請關閉靜音開關、調高音量' : '沒有聲音？請確認手機媒體音量，以及系統已安裝中文語音'); }, 3500);
  };
  // iOS 必須在點擊當下同步 speak；Android Chrome 在 cancel() 後立刻 speak() 會被吞掉，所以稍等
  if (IOS) go(); else setTimeout(go, 80);
}
function startSpeech(idx, off = 0) { showBars = false; speakFrom(idx == null ? cur.index : idx, off); }
/* 從畫面最上方看得到的那一句開始唸（而不是從該段開頭或其他位置） */
function startFromView() {
  const c = content(), cr = c.getBoundingClientRect(); const tb = $('#topbar');
  const top = Math.max(cr.top, tb.hidden ? 0 : tb.getBoundingClientRect().bottom) + 6;
  const x = cr.left + cr.width / 2;
  for (let dy = 0; dy < 60; dy += 6) {
    const hit = caretAt(x, top + dy);
    if (hit) { const [a] = sentenceAround(cur.paras[hit.idx], hit.off); return startSpeech(hit.idx, a); }
  }
  startSpeech(cur.index, 0);
}
function pauseSpeech() {
  keepAudioLater(); spToken++; if (synth) synth.cancel(); speaking = false;
  const text = cur.paras[spIndex] || ''; const [a, b] = sentenceAround(text, spOffset); hlRange = [spIndex, a, b]; spOffset = a; paintSpeech();
}
function resumeSpeech() { showBars = false; speakFrom(spIndex, spOffset); }
function stopSpeechSilently() { keepAudioStop(); sessionEndedAt = Date.now(); spToken++; if (synth) synth.cancel(); session = false; speaking = false; hlRange = null; paintSpeech(); }
function stopSpeech() { stopSpeechSilently(); updateChrome(); }
function endSpeech() { stopSpeechSilently(); showBars = false; updateChrome(); toast('已停止朗讀'); }
function finishBook() { stopSpeechSilently(); showBars = false; updateChrome(); toast('朗讀完畢'); }
$('#btnSpeak').onclick = () => {
  if (paused()) endSpeech();
  else if (speaking) { pauseSpeech(); showBars = true; updateChrome(); }
  else startFromView();
};
addEventListener('pagehide', () => { if (synth) synth.cancel(); });

/* ========== 啟動 ========== */
async function init() {
  setIcon('#btnHomeSettings', 'gear'); setIcon('#btnAdd', 'plus'); setIcon('#btnBack', 'back'); setIcon('#btnSpeak', 'headphones');
  setIcon('#btnToc', 'list'); setIcon('#btnSettings', 'gear');
  tickClock(); setInterval(tickClock, 15000); initBattery();
  applyTheme(); db = await openDB(); await loadBooks(); renderShelf();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
init();
