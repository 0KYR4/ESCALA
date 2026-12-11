const taskPanel = document.getElementById('wlTaskPanel');
const teamPicker = document.getElementById('wTeamPicker');
const ganttControls = document.querySelector('.w-sticky-controls');
let pinnedHead;
let pinnedCalendar;
const ganttLinks = window.EscalaGanttVinculos;
const STORAGE_KEY = ganttLinks.storageKey(BASE_DATA);
const COLS_KEY = 'instagantt_widget_cols_v3';
const VIS_COLS_KEY = 'instagantt_widget_vis_cols_v1';
const WL_WIDTH_KEY = 'instagantt_widget_wl_w_v1';
const compactViewport = window.matchMedia('(max-width: 720px)');
const wideLayout = {
  suffix: '', nameWidth: 250, nameMax: 1000, visible: ['resp', 'start', 'due', 'pct', 'eh'],
  workload: { width: 278, min: 170, max: 460 }
};
const compactLayout = {
  suffix: '_compact', nameWidth: 156, nameMax: 205, visible: [],
  workload: { width: 146, min: 120, max: 220 }
};
let layout = compactViewport.matches ? compactLayout : wideLayout;
const COLS_DEF = [
  { key: 'name',   label: 'Tarefa / Etapa', optLabel: '',                         w: layout.nameWidth, min: 100, max: layout.nameMax, align: 'left', fixed: true },
  { key: 'resp',   label: 'Resp.',          optLabel: 'Assignee (Responsável)',   w: 82,  min: 36,  max: 300,  align: 'center' },
  { key: 'eh',     label: 'HE',             optLabel: 'Estimated hours',          w: 48,  min: 36,  max: 200,  align: 'center' },
  { key: 'start',  label: 'Início',         optLabel: 'Start (Início)',           w: 68,  min: 62,  max: 260,  align: 'center' },
  { key: 'due',    label: 'Prazo',          optLabel: 'Due date (Prazo)',         w: 68,  min: 62,  max: 260,  align: 'center' },
  { key: 'pct',    label: '%',              optLabel: 'Progress (%)',             w: 54,  min: 54,  max: 54,  align: 'center' },
  { key: 'ah',     label: 'HR',             optLabel: 'Actual hours',             w: 48,  min: 36,  max: 200,  align: 'center' },
  { key: 'pu',     label: 'Prior.',         optLabel: 'Priority',                 w: 58,  min: 42,  max: 200,  align: 'center' },
  { key: 'risk',   label: 'Risco',          optLabel: 'Risk',                     w: 54,  min: 42,  max: 200,  align: 'center' },
  { key: 'ec',     label: 'Custo Est.',     optLabel: 'Estimated cost',           w: 70,  min: 50,  max: 260,  align: 'center' },
  { key: 'ac',     label: 'Custo Real',     optLabel: 'Actual cost',              w: 70,  min: 50,  max: 260,  align: 'center' },
  { key: 'tags',   label: 'Tags',           optLabel: 'Tags',                     w: 96,  min: 48,  max: 360,  align: 'left'   },
  { key: 'dur_wd', label: 'Dias Út.',       optLabel: 'Duration (Working days)',  w: 56,  min: 44,  max: 200,  align: 'center' },
  { key: 'dur_cd', label: 'Dias Cor.',      optLabel: 'Duration (Calendar days)', w: 58,  min: 44,  max: 200,  align: 'center' },
  { key: 'deps',   label: 'Dep.',           optLabel: 'Dependencies',             w: 90,  min: 50,  max: 360,  align: 'center' },
];
const DAY_W = 30;
let DATA = loadState();
let colWidths = loadColWidths();
let visibleCols = loadVisCols();
let collapsed = new Set();
let collapsedNodes = new Set(BASE_DATA.sourceId ? DATA.tree.filter(node => node.ch && !node.sec).map(node => node.uid) : []);
let collapsedSearchNodes = new Set();
let treeFilterKey = '';
let collapsedWorkload = new Set();
let viewScope = 'tree';
let wlMetric = 'hours';
let wlLeftW = loadWorkloadWidth();
let undoStack = [];
let ctxTarget = null;
let linkSourceId = null;
let lastBarRects = {};
let lastDependencies = [];
let nameByUidMap = {};
let workloadTipTimer;
let workloadTipAnchor;
let taskDetailsUid;
let taskDetailsScope;
let taskPanelGeometry;
let locatedTask;
let locateTimer;
let treeMenuUid;
let copiedTreeBranch;
let calendarEdit;
let editFeedbackTimer;
let ownerEdit;
let syncGanttScrollbar = () => {};

function ganttControl(id) {
  return (pinnedHead?.shadowRoot || document).getElementById(id);
}

function setGanttColumnStyle(name, value) {
  document.documentElement.style.setProperty(name, value);
  pinnedHead?.style.setProperty(name, value);
}

function ganttHeader() {
  return (pinnedCalendar || document).querySelector('.w-hdr');
}

function showGanttHeader(root, header) {
  if (pinnedCalendar) pinnedCalendar.replaceChildren(header);
  else root.appendChild(header);
}

function escHtml(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function colDefByKey(k) { return COLS_DEF.find(c => c.key === k) || COLS_DEF[0]; }
function activeCols() { return COLS_DEF.filter(c => c.fixed || visibleCols.has(c.key)); }
function loadColWidths() {
  const out = {};
  COLS_DEF.forEach(c => { out[c.key] = c.w; });
  try {
    const s = localStorage.getItem(COLS_KEY + layout.suffix);
    if (s) {
      const o = JSON.parse(s);
      if (o && typeof o === 'object') {
        COLS_DEF.forEach(c => {
          if (o[c.key] !== undefined) out[c.key] = Math.max(c.min, Math.min(c.max, Number(o[c.key]) || c.w));
        });
      }
    }
  } catch {}
  return out;
}
function loadVisCols() {
  try {
    const s = localStorage.getItem(VIS_COLS_KEY + layout.suffix);
    if (s) {
      const a = JSON.parse(s);
      if (Array.isArray(a)) return new Set(a.filter(k => COLS_DEF.some(c => c.key === k && !c.fixed)));
    }
  } catch {}
  return new Set(layout.visible);
}
function loadWorkloadWidth() {
  const { width, min, max } = layout.workload;
  try {
    const saved = Number(localStorage.getItem(WL_WIDTH_KEY + layout.suffix));
    if (saved >= min && saved <= max) return saved;
  } catch {}
  return width;
}
function saveWorkloadWidth() { try { localStorage.setItem(WL_WIDTH_KEY + layout.suffix, String(wlLeftW)); } catch {} }
function saveVisCols() { try { localStorage.setItem(VIS_COLS_KEY + layout.suffix, JSON.stringify([...visibleCols])); } catch {} }
// Coluna Resp.: nome inteiro quando cabe; senao "Nome S." (primeiro nome + inicial do sobrenome).
// A coluna nao encolhe alem do maior nome abreviado, para todos sempre caberem.
const OWNER_PARTICLES = new Set(['da', 'das', 'de', 'do', 'dos', 'e']);
const OWNER_CELL_PAD = 12; // px-1 dos dois lados + folga
let ownerCanvas = null;
function ownerShort(name) {
  return String(name).split(/\s*,\s*/).map(part => {
    const words = part.trim().split(/\s+/).filter(Boolean);
    const surname = words.slice(1).find(word => !OWNER_PARTICLES.has(word.toLowerCase()));
    return surname ? `${words[0]} ${surname[0].toUpperCase()}.` : words[0] || '';
  }).join(', ');
}
function ownerTextWidth(text) {
  ownerCanvas ||= document.createElement('canvas').getContext('2d');
  ownerCanvas.font = `400 11px ${getComputedStyle(document.body).fontFamily}`;
  return ownerCanvas.measureText(text).width;
}
function ownerNames() {
  const names = new Set();
  (DATA.tree || []).forEach(node => { if (node.person && node.person !== '—') names.add(node.person); });
  (window.EscalaEquipe?.list?.() || []).forEach(person => { if (person.name) names.add(person.name); });
  return [...names];
}
function respMinWidth() {
  const def = colDefByKey('resp');
  const widest = Math.max(0, ...ownerNames().map(name => ownerTextWidth(ownerShort(name))));
  return Math.min(def.max, Math.max(def.min, Math.ceil(widest + OWNER_CELL_PAD)));
}
function ownerLabel(name, cellWidth) {
  if (!name) return '';
  return ownerTextWidth(name) + OWNER_CELL_PAD <= cellWidth ? name : ownerShort(name);
}
function fitOwnerNames() {
  const width = colWidths.resp || colDefByKey('resp').w;
  document.querySelectorAll('.w-owner-cell').forEach(cell => {
    const name = cell.title, label = cell.querySelector('.w-owner-name');
    if (name && label) label.textContent = ownerLabel(name, width);
  });
}
// Quando a fonte escolhida termina de carregar (ou muda), as larguras medidas mudam: refaz a coluna.
document.fonts?.addEventListener('loadingdone', () => { try { applyColWidths(); } catch {} });
function applyColWidths() {
  if (visibleCols.has('resp')) colWidths.resp = Math.max(colWidths.resp || 0, respMinWidth());
  const tpl = activeCols().map(c => (colWidths[c.key] || c.w) + 'px').join(' ');
  setGanttColumnStyle('--w-left-cols', tpl);
  ganttHeader()?.querySelector('.w-table-divider')?.setAttribute('aria-valuenow', String(colWidths.name));
  fitOwnerNames();
  syncGanttScrollbar();
}
function saveColWidths() { try { localStorage.setItem(COLS_KEY + layout.suffix, JSON.stringify(colWidths)); } catch {} }
function setColVis(key, on) {
  if (on) visibleCols.add(key); else visibleCols.delete(key);
  saveVisCols(); applyColWidths(); render();
}
function setAllCols(mode) {
  visibleCols = new Set(mode === 'all' ? COLS_DEF.filter(c => !c.fixed).map(c => c.key) : layout.visible);
  saveVisCols(); applyColWidths(); renderColsMenu(); render();
}
function renderColsMenu() {
  const m = ganttControl('wColsMenu');
  if (!m) return;
  const opts = COLS_DEF.filter(c => !c.fixed).map(c => `
    <label class="w-cols-opt">
      <input type="checkbox" ${visibleCols.has(c.key) ? 'checked' : ''} value="${c.key}">
      <span>${escHtml(c.optLabel)}</span>
    </label>`).join('');
  m.innerHTML = opts + '<div class="w-cols-foot"><button data-all="default">Padrão</button><button data-all="all">Marcar todas</button></div>';
  m.querySelectorAll('input').forEach(input => { input.onchange = () => setColVis(input.value, input.checked); });
  m.querySelectorAll('[data-all]').forEach(button => { button.onclick = () => setAllCols(button.dataset.all); });
}
function startColResize(e, key) {
  if (e.button !== 0) return;
  e.preventDefault(); e.stopPropagation();
  const handle = e.currentTarget;
  const pointerWindow = handle.ownerDocument.defaultView;
  const def = colDefByKey(key);
  handle.classList.add('active');
  const startX = e.clientX, startW = colWidths[key] || def.w;
  handle.ownerDocument.body.style.cursor = 'col-resize';
  const onMove = (ev) => {
    const min = key === 'resp' ? respMinWidth() : def.min;
    colWidths[key] = Math.max(min, Math.min(def.max, Math.round(startW + (ev.clientX - startX))));
    applyColWidths();
    refreshDeps();
  };
  const onUp = () => {
    pointerWindow.removeEventListener('pointermove', onMove);
    pointerWindow.removeEventListener('pointerup', onUp);
    pointerWindow.removeEventListener('pointercancel', onUp);
    handle.classList.remove('active');
    handle.ownerDocument.body.style.cursor = '';
    saveColWidths();
    refreshDeps();
  };
  pointerWindow.addEventListener('pointermove', onMove);
  pointerWindow.addEventListener('pointerup', onUp);
  pointerWindow.addEventListener('pointercancel', onUp);
}

function assignIds(d) {
  let seq = 1;
  const team = window.EscalaEquipe;
  const importedNames = [...(d.tree || []).map(task => task.person), ...(d.sections || []).flatMap(section => section.items.map(task => task.person))];
  const people = new Set(team.include(importedNames).map(person => person.id));
  const norm = (o, pfx) => {
    if (!o.uid) o.uid = pfx + (seq++);
    if (!Array.isArray(o.deps)) o.deps = [];
    if (!Array.isArray(o.tags)) o.tags = [];
    if (o.eh === undefined) o.eh = 0;
    if (o.ah === undefined) o.ah = 0;
    if (o.pu === undefined) o.pu = '';
    if (o.risk === undefined) o.risk = '';
    if (o.ec === undefined) o.ec = 0;
    if (o.ac === undefined) o.ac = 0;
    if (!o.personId) {
      const id = team.memberId(o.person);
      o.personId = people.has(id) ? id : null;
    }
  };
  (d.sections || []).forEach(s => s.items.forEach(it => norm(it, 'w_')));
  (d.tree || []).forEach(n => norm(n, 'n_'));
  return d;
}
function loadState() {
  return assignIds(ganttLinks.load(BASE_DATA));
}
function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(DATA)); } catch {} }
function pushUndo() {
  undoStack.push(JSON.stringify(DATA));
  if (undoStack.length > 30) undoStack.shift();
  ganttControl('wUndo').disabled = !undoStack.length;
}
function undo() {
  if (!undoStack.length) return;
  DATA = JSON.parse(undoStack.pop());
  ganttControl('wUndo').disabled = !undoStack.length;
  saveState(); render();
  if (taskPanel.open) updateTaskPanel(true);
}
async function resetEdits() {
  const confirmed = await window.EscalaDialogs.confirm(
    'Restaurar o Gantt semanal?',
    'As edições locais serão substituídas pelos dados originais desta semana.',
    'Restaurar Gantt'
  );
  if (!confirmed) return;
  pushUndo();
  DATA = assignIds(ganttLinks.load(BASE_DATA, { restore: true }));
  saveState(); render();
}

function parseYMD(s) { if (!s) return null; const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); }
const GANTT_MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function fmtGanttDate(s) {
  if (!s) return '-';
  const [year, month, day] = s.split('-');
  return `${day}/${GANTT_MONTHS[Number(month) - 1]}/${year.slice(-2)}`;
}
// Intervalo curto para o painel da tarefa: "16 nov — 2 dez 2026"; o ano aparece uma vez so quando e o mesmo.
function fmtCompactSpan(s, d) {
  const part = (v, withYear) => {
    const [year, month, day] = v.split('-');
    // Espacos nao separaveis: se faltar largura, a quebra acontece so entre as duas datas.
    return `${Number(day)}\u00a0${GANTT_MONTHS[Number(month) - 1]}` + (withYear ? `\u00a0${year}` : '');
  };
  if (!(s && d)) return part(d || s, true);
  if (s === d) return part(s, true);
  return `${part(s, s.slice(0, 4) !== d.slice(0, 4))} — ${part(d, true)}`;
}
function fmtSpan(s, d) { return (s && d) ? (s === d ? fmtGanttDate(s) : fmtGanttDate(s)+' a '+fmtGanttDate(d)) : fmtGanttDate(d||s); }
function addDays(dt, n) { const r = new Date(dt); r.setDate(r.getDate()+n); return r; }
function toYMD(dt) { return dt.getFullYear() + '-' + String(dt.getMonth()+1).padStart(2,'0') + '-' + String(dt.getDate()).padStart(2,'0'); }
function diffDays(a, b) { return Math.round((b - a) / 86400000); }
function isoWeek(dt) {
  const d = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil((((d - new Date(Date.UTC(d.getUTCFullYear(),0,1)))/86400000)+1)/7);
}
function itemStatus(it) {
  if (it.done) return 'done';
  const ref = it.due || it.start;
  return (ref && ref < DATA.today) ? 'late' : 'open';
}
function barBg(it, st) {
  return it.color || (st === 'done' ? 'var(--brand-green)' : (st === 'late' ? 'var(--impact-ink)' : 'var(--brand-teal)'));
}
function findItem(uid) {
  const tArr = DATA.tree || [];
  for (let i = 0; i < tArr.length; i++) if (tArr[i].uid === uid) return { arr: tArr, idx: i, it: tArr[i] };
  for (const s of DATA.sections) {
    for (let i = 0; i < s.items.length; i++) if (s.items[i].uid === uid) return { sec: s, arr: s.items, idx: i, it: s.items[i] };
  }
  return null;
}
function syncPeer(src) {
  const uid = src.uid;
  const apply = (dst) => {
    dst.done = src.done; dst.comp_at = src.comp_at;
    dst.start = src.start; dst.due = src.due;
    dst.color = src.color; dst.locked = src.locked;
    dst.milestone = src.milestone;
    dst.eh = Number(src.eh || 0); dst.ah = Number(src.ah || 0);
    dst.ec = Number(src.ec || 0); dst.ac = Number(src.ac || 0);
    dst.pu = src.pu || ''; dst.risk = src.risk || '';
    dst.tags = Array.isArray(src.tags) ? [...src.tags] : [];
    dst.deps = Array.isArray(src.deps) ? [...src.deps] : [];
    if ('pct' in dst) dst.pct = src.done ? 100 : 0;
  };
  (DATA.tree || []).forEach(n => { if (n !== src && n.uid === uid) { apply(n); n._edited = true; } });
  DATA.sections.forEach(s => s.items.forEach(it => { if (it !== src && it.uid === uid) apply(it); }));
  const map = {}; (DATA.tree || []).forEach(n => { map[n.uid] = n; });
  let cur = map[uid];
  while (cur && cur.pid && map[cur.pid]) { cur = map[cur.pid]; cur._edited = true; }
}

function canEditTaskDates(item) {
  const node = (DATA.tree || []).find(task => task.uid === item.uid);
  return !item.locked && !node?.locked && !item.ch && !node?.ch;
}

function patchTaskCopies(uid, changes) {
  for (const task of DATA.tree || []) if (task.uid === uid) Object.assign(task, changes);
  for (const section of DATA.sections) {
    for (const task of section.items) if (task.uid === uid) Object.assign(task, changes);
  }
}

function saveTaskDates(item, start, due) {
  if (!canEditTaskDates(item) || (start && due && start > due)) return false;
  if (item.start === start && item.due === due) return true;
  pushUndo();
  patchTaskCopies(item.uid, { start, due });
  saveState();
  render();
  const dates = taskPanel.querySelector('#wlTaskDates');
  if (taskDetailsUid === item.uid && taskPanel.open) {
    dates.elements.start.value = start;
    dates.elements.due.value = due;
  }
  return true;
}

function showEditFeedback(message) {
  const feedback = document.getElementById('wEditFeedback');
  clearTimeout(editFeedbackTimer);
  feedback.textContent = message;
  feedback.hidden = false;
  feedback.style.top = `${Math.max(8, ganttVisibleBounds().bottom - 48)}px`;
  editFeedbackTimer = setTimeout(() => { feedback.hidden = true; }, 3200);
}

function getBounds(items, minDays = 0) {
  const todayDt = parseYMD(DATA.today);
  const floorD = addDays(todayDt, -11);
  let minD = addDays(todayDt, -8), maxD = addDays(todayDt, 9);
  items.forEach(it => {
    [it.start, it.due, it.comp_at].forEach(v => {
      const dt = parseYMD(v);
      if (dt) { const c = !DATA.sourceId && dt < floorD ? floorD : dt; if (c < minD) minD = c; if (c > maxD) maxD = c; }
    });
  });
  minD = addDays(minD, -1); maxD = addDays(maxD, 3);
  if (diffDays(minD, maxD) + 1 < minDays) maxD = addDays(minD, minDays - 1);
  const days = [];
  for (let d = new Date(minD); d <= maxD; d = addDays(d, 1)) days.push(new Date(d));
  return { minD, days };
}

function openMenu(btn, uid) {
  const found = findItem(uid); if (!found) return;
  ctxTarget = uid;
  const it = found.it;
  document.getElementById('mLockIco').textContent = it.locked ? '🔓' : '🔒';
  document.getElementById('mLockTxt').textContent = it.locked ? 'Destravar datas' : 'Travar datas';
  document.getElementById('mMileTxt').textContent = it.milestone ? 'Converter em tarefa' : 'Converter em marco';
  document.getElementById('mClearDep').style.display = (it.deps && it.deps.length) ? 'flex' : 'none';
  const menu = document.getElementById('wCtx');
  menu.classList.remove('hidden');
  const rect = btn.getBoundingClientRect();
  let left = Math.min(window.innerWidth - 215, rect.left), top = rect.bottom + 4;
  if (top + 230 > window.innerHeight) top = Math.max(8, rect.top - 234);
  menu.style.left = Math.max(8, left) + 'px';
  menu.style.top = top + 'px';
}

function menuAction(act, val) {
  document.getElementById('wCtx').classList.add('hidden');
  const found = findItem(ctxTarget); if (!found) return;
  const { sec, arr, idx, it } = found;
  if (act === 'lock') { pushUndo(); it.locked = !it.locked; syncPeer(it); }
  else if (act === 'removeDates') { saveTaskDates(it, '', ''); return; }
  else if (act === 'milestone') { if (!canEditTaskDates(it)) return; pushUndo(); it.milestone = !it.milestone; if (it.milestone && (it.due || it.start)) it.start = it.due || it.start; syncPeer(it); }
  else if (act === 'duplicate') {
    pushUndo();
    const cp = JSON.parse(JSON.stringify(it));
    cp.uid = 'w_' + Date.now() + '_' + Math.floor(Math.random()*999);
    if (cp.label) cp.label += ' (cópia)';
    if (cp.name) cp.name += ' (cópia)';
    cp.deps = [];
    if (arr) arr.splice(idx + 1, 0, cp);
    else if (sec) sec.items.splice(idx + 1, 0, cp);
  } else if (act === 'color') { pushUndo(); it.color = val; syncPeer(it); }
  else if (act === 'dependency') { startLinkMode(it.uid); return; }
  else if (act === 'clearDeps') { pushUndo(); it.deps = []; syncPeer(it); }
  saveState(); render();
}

function startLinkMode(uid) {
  linkSourceId = uid;
  const src = findItem(uid)?.it;
  const b = ganttControl('wLinkBanner');
  b.classList.remove('hidden'); b.classList.add('flex');
  ganttControl('wLinkText').textContent = 'Clique na tarefa destino para conectar após "' + (src ? (src.name || (src.label||'').split(' - ').slice(0,2).join(' - ')) : '') + '"';
}
function cancelLinkMode() {
  linkSourceId = null;
  const b = ganttControl('wLinkBanner');
  b.classList.add('hidden'); b.classList.remove('flex');
}

function startDrag(e, it, mode, minD) {
  if (linkSourceId || !canEditTaskDates(it)) return;
  e.preventDefault(); e.stopPropagation();
  const sOrig = parseYMD(it.start || it.due || it.comp_at);
  const eOrig = parseYMD(it.due || it.start || it.comp_at);
  if (!sOrig || !eOrig) return;
  const startX = e.clientX;
  const bar = e.currentTarget.closest('.g-bar, .wl-bar') || e.currentTarget;
  const isWlBar = bar.classList.contains('wl-bar');
  if (isWlBar) hideWorkloadTip();
  bar.classList.add('dragging');
  const tip = document.getElementById('wTip');
  let moved = false, lastDelta = 0;

  const onMove = (ev) => {
    if (bar.dataset.task && Math.abs(ev.clientX - startX) > 5) bar.dataset.dragged = 'true';
    const delta = Math.round((ev.clientX - startX) / DAY_W);
    if (delta !== 0) moved = true;
    lastDelta = delta;
    let ns = new Date(sOrig), ne = new Date(eOrig);
    if (mode === 'move') { ns = addDays(sOrig, delta); ne = addDays(eOrig, delta); }
    else if (mode === 'left') { ns = addDays(sOrig, delta); if (ns > ne) ns = new Date(ne); }
    else { ne = addDays(eOrig, delta); if (ne < ns) ne = new Date(ns); }
    bar.style.left = (diffDays(minD, ns) * DAY_W + (isWlBar ? 1 : 2)) + 'px';
    if (!it.milestone) bar.style.width = Math.max(DAY_W - (isWlBar ? 2 : 4), (diffDays(ns, ne) + 1) * DAY_W - (isWlBar ? 2 : 4)) + 'px';
    tip.classList.remove('hidden');
    tip.style.left = (ev.clientX + 12) + 'px';
    tip.style.top = (ev.clientY - 26) + 'px';
    tip.textContent = fmtSpan(toYMD(ns), toYMD(ne));
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    bar.classList.remove('dragging');
    tip.classList.add('hidden');
    if (!moved) return;
    let ns = new Date(sOrig), ne = new Date(eOrig);
    if (mode === 'move') { ns = addDays(sOrig, lastDelta); ne = addDays(eOrig, lastDelta); }
    else if (mode === 'left') { ns = addDays(sOrig, lastDelta); if (ns > ne) ns = new Date(ne); }
    else { ne = addDays(eOrig, lastDelta); if (ne < ns) ne = new Date(ns); }
    saveTaskDates(it, toYMD(ns), toYMD(ne));
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function drawDeps(root, rects, dependencies) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'wDepSvg';
  svg.setAttribute('style', 'position:absolute;top:0;left:0;pointer-events:none;z-index:7');
  svg.setAttribute('width', root.scrollWidth); svg.setAttribute('height', root.scrollHeight);
  svg.innerHTML = '<defs><marker id="wa" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#60a5fa"/></marker></defs>';
  for (const [from, to] of dependencies) {
    const a = rects[from], b = rects[to];
    const x1 = a.right, y1 = a.y, x2 = b.left, y2 = b.y, mx = x1 + 10;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', x2 >= x1+14 ? `M ${x1} ${y1} L ${mx} ${y1} L ${mx} ${y2} L ${x2} ${y2}` : `M ${x1} ${y1} L ${x1+10} ${y1} L ${x1+10} ${(y1+y2)/2} L ${x2-10} ${(y1+y2)/2} L ${x2-10} ${y2} L ${x2} ${y2}`);
    path.setAttribute('fill', 'none'); path.setAttribute('stroke', '#60a5fa'); path.setAttribute('stroke-width', '1.6'); path.setAttribute('marker-end', 'url(#wa)');
    svg.appendChild(path);
  }
  root.appendChild(svg);
}

function setScope(sc) {
  const changed = sc !== viewScope;
  if (changed && taskPanel.open) taskPanel.close();
  viewScope = sc;
  for (const [id, scope] of [['wBtnTree', 'tree'], ['wBtnPerson', 'person'], ['wBtnWorkload', 'workload']]) {
    ganttControl(id).setAttribute('aria-pressed', String(sc === scope));
  }
  ganttControl('wBtnWlMetric').hidden = sc !== 'workload';
  ganttControl('wColsBtn').hidden = sc === 'workload';
  ganttControls.querySelectorAll('[data-tree-level]').forEach(button => { button.hidden = sc !== 'tree'; });
  const search = ganttControl('wSearch');
  search.placeholder = sc === 'workload' ? 'Pessoa ou tarefa' : 'Buscar tarefa';
  search.setAttribute('aria-label', search.placeholder);
  ganttControl('wLegend').classList.toggle('for-workload', sc === 'workload');
  render();
  if (changed) window.EscalaMotion.enter(document.getElementById('wRoot'), { duration: 360 });
}
function toggleWlMetric() {
  wlMetric = wlMetric === 'hours' ? 'count' : 'hours';
  const btn = ganttControl('wBtnWlMetric');
  btn.querySelector('span').textContent = wlMetric === 'hours' ? 'Horas estimadas' : 'Tarefas por dia';
  btn.setAttribute('aria-pressed', String(wlMetric === 'count'));
  render();
}
// Abrir/fechar a arvore com animacao: as linhas que mudam de lugar deslizam ate a posicao nova
// (tecnica FLIP), as que aparecem surgem de cima e a seta gira. Respeita "reduzir movimento".
// Preferencia de animacoes do site (core/motion.js do painel), nao so a do sistema.
const siteReduced = () => (window.parent.EscalaMotion || window.EscalaMotion)?.reduced() ?? false;
const treeMotion = { get matches() { return siteReduced(); } };
const TREE_EASE = 'cubic-bezier(0.3, 0, 0.25, 1)';
function treeRows() {
  return Array.from(document.querySelectorAll('#wRoot :is(.g-row, .w-group-row.flex)')).filter(row => row.dataset.task || row.dataset.group);
}
function treeRowKey(row) { return row.dataset.task || row.dataset.group; }
function treeCaret(row) { return row.querySelector('.w-tree-tog, .w-group-caret'); }
function caretOpen(caret) { return caret.getAttribute('aria-expanded') === 'true' || caret.dataset.open === 'true'; }
function animateTree(change) {
  if (treeMotion.matches) { change(); return; }
  const before = new Map();
  for (const row of treeRows()) {
    const caret = treeCaret(row);
    before.set(treeRowKey(row), { top: row.getBoundingClientRect().top, open: caret ? caretOpen(caret) : null });
  }
  change();
  let entering = 0;
  for (const row of treeRows()) {
    const prev = before.get(treeRowKey(row));
    if (!prev) {
      row.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }],
        { duration: 220, delay: Math.min(entering++, 12) * 14, easing: TREE_EASE, fill: 'backwards' });
      continue;
    }
    const dy = prev.top - row.getBoundingClientRect().top;
    if (Math.abs(dy) > 0.5) row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 220, easing: TREE_EASE });
    const caret = treeCaret(row);
    if (caret && prev.open !== null && prev.open !== caretOpen(caret)) {
      const icon = caret.querySelector('.w-caret-icon') || caret;
      icon.animate([{ transform: prev.open ? 'rotate(90deg)' : 'none' }, { transform: caretOpen(caret) ? 'rotate(90deg)' : 'none' }], { duration: 200, easing: TREE_EASE });
    }
  }
}

function expandAll(col) {
  if (viewScope === 'tree') {
    const folded = treeFilterKey ? collapsedSearchNodes : collapsedNodes;
    folded.clear();
    if (col) (DATA.tree || []).forEach(node => { if (node.ch) folded.add(node.uid); });
  } else if (viewScope === 'workload') {
    collapsedWorkload.clear();
    if (col) collectWorkloadGroups().forEach(g => collapsedWorkload.add(g.person));
  } else {
    collapsed.clear();
    if (col) DATA.sections.forEach(s => collapsed.add(s.person));
  }
  animateTree(render);
}

function expandTreeLevel(collapse) {
  if (viewScope !== 'tree') return;
  const toggles = document.querySelectorAll(`.w-tree-tog[aria-expanded="${collapse}"]`);
  const visibleIds = new Set(Array.from(toggles, toggle => toggle.closest('.w-tree-row').dataset.task));
  const branches = DATA.tree.filter(node => visibleIds.has(node.uid));
  if (!branches.length) return;
  const depths = branches.map(node => node.depth);
  const depth = collapse ? Math.max(...depths) : Math.min(...depths);
  const level = new Set(branches.filter(node => node.depth === depth).map(node => node.uid));
  const folded = treeFilterKey ? collapsedSearchNodes : collapsedNodes;
  if (collapse) {
    level.forEach(uid => folded.add(uid));
  } else {
    level.forEach(uid => folded.delete(uid));
    // Uma abertura por nível mantém fechadas as ramificações recém-exibidas.
    for (const node of DATA.tree) if (node.ch && level.has(node.pid)) folded.add(node.uid);
  }
  animateTree(render);
}
function wlInitials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
function collectWorkloadGroups(inactive = ganttLinks.inactiveTaskIds(DATA.tree)) {
  const map = {};
  const summaryIds = new Set((DATA.tree || []).filter(node => node.ch).map(node => node.uid));
  DATA.sections.forEach(s => {
    const isAbs = s.person === 'Ausências (Time C)';
    s.items.forEach(it => {
      if (summaryIds.has(it.uid) || inactive.has(it.uid)) return;
      const pRaw = isAbs ? (it.person || s.person) : s.person;
      const p = (pRaw && pRaw !== '-') ? pRaw : 'Sem responsável';
      if (!map[p]) map[p] = { person: p, items: [] };
      const shortT = it.displayTitle || (it.label || '').split(' - ').slice(-2).join(' - ') || it.label;
      map[p].items.push({ ref: it, title: shortT, fullTitle: it.label, isAbs });
    });
  });
  return Object.values(map).sort((a, b) => {
    if (a.person === 'Sem responsável') return 1;
    if (b.person === 'Sem responsável') return -1;
    return a.person.localeCompare(b.person, 'pt-BR');
  });
}
function packWorkloadLanes(entries) {
  const dated = [];
  let undated = 0;
  entries.forEach(e => {
    const it = e.ref;
    const s = parseYMD(it.start || it.due || it.comp_at);
    const d = parseYMD(it.due || it.start || it.comp_at);
    if (!s || !d) { undated++; return; }
    const sY = toYMD(s <= d ? s : d), dY = toYMD(s <= d ? d : s);
    dated.push({ ...e, sY, dY });
  });
  dated.sort((a, b) => a.sY.localeCompare(b.sY) || a.dY.localeCompare(b.dY));
  const lanes = [];
  dated.forEach(item => {
    let placed = false;
    for (const lane of lanes) {
      if (item.sY > lane[lane.length - 1].dY) { lane.push(item); placed = true; break; }
    }
    if (!placed) lanes.push([item]);
  });
  if (!lanes.length) lanes.push([]);
  return { lanes, undated };
}
function computeDailyLoad(entries, days) {
  const dayKeys = days.map(toYMD);
  const hoursMap = {}, countMap = {};
  let totalEh = 0;
  let estimatedCount = 0;
  entries.forEach(e => {
    if (e.isAbs) return;
    const it = e.ref;
    const eh = Number(it.eh || 0);
    totalEh += eh;
    if (eh > 0) estimatedCount++;
    const s = parseYMD(it.start || it.due || it.comp_at);
    const d = parseYMD(it.due || it.start || it.comp_at);
    if (!s || !d) return;
    const a = s <= d ? s : d, b = s <= d ? d : s;
    const span = [], wk = [];
    for (let cur = new Date(a); cur <= b; cur = addDays(cur, 1)) {
      const k = toYMD(cur); span.push(k);
      const dw = cur.getDay(); if (dw !== 0 && dw !== 6) wk.push(k);
    }
    const active = wk.length ? wk : span;
    const perDay = eh > 0 && active.length ? (eh / active.length) : 0;
    active.forEach(k => {
      countMap[k] = (countMap[k] || 0) + 1;
      if (perDay > 0) hoursMap[k] = (hoursMap[k] || 0) + perDay;
    });
  });
  return { dayKeys, hoursMap, countMap, totalEh, estimatedCount };
}
function startWlResize(e) {
  e.preventDefault(); e.stopPropagation();
  const handle = e.currentTarget;
  const pointerWindow = handle.ownerDocument.defaultView; handle.classList.add('active');
  const startX = e.clientX, startW = wlLeftW;
  const { min, max } = layout.workload;
  handle.ownerDocument.body.style.cursor = 'col-resize';
  const onMove = (ev) => {
    wlLeftW = Math.max(min, Math.min(max, Math.round(startW + (ev.clientX - startX))));
    setGanttColumnStyle('--w-wl-left-w', wlLeftW + 'px');
  };
  const onUp = () => {
    pointerWindow.removeEventListener('pointermove', onMove); pointerWindow.removeEventListener('pointerup', onUp);
    handle.classList.remove('active'); handle.ownerDocument.body.style.cursor = '';
    saveWorkloadWidth();
  };
  pointerWindow.addEventListener('pointermove', onMove); pointerWindow.addEventListener('pointerup', onUp);
}
function editEstimatedHours(item, title) {
  const dialog = document.getElementById('wHoursDialog');
  const input = document.getElementById('wHoursInput');
  document.getElementById('wHoursTask').textContent = title;
  input.value = item.eh || 0;
  dialog.addEventListener('close', () => {
    if (!input.validity.valid || input.valueAsNumber === Number(item.eh || 0)) return;
    pushUndo();
    patchTaskCopies(item.uid, { eh: input.valueAsNumber });
    saveState();
    render();
  }, { once: true });
  dialog.showModal();
}

const WORKLOAD_STATUS = { open: 'No prazo', late: 'Em atraso', done: 'Concluída', absence: 'Ausência' };

function workloadTaskInfo(entry, treeByUid) {
  const item = entry.ref;
  const node = treeByUid.get(item.uid);
  const path = [];
  const seen = new Set([item.uid]);
  for (let parent = treeByUid.get(node?.pid); parent && !seen.has(parent.uid); parent = treeByUid.get(parent.pid)) {
    path.unshift(parent.name.replace(/:\s*$/, ''));
    seen.add(parent.uid);
  }
  const segments = (entry.fullTitle || '').split(' - ');
  const leaf = segments.pop();
  return {
    title: node?.name || item.displayTitle || leaf || entry.title || 'Tarefa',
    path: path.length ? path : segments,
    status: entry.isAbs ? 'absence' : itemStatus(item),
    dates: fmtSpan(item.start || item.comp_at, item.due || item.comp_at),
    progress: item.done ? 100 : Math.max(0, Math.min(100, parseFloat(item.pct ?? item.prog) || 0))
  };
}

function hideWorkloadTip() {
  clearTimeout(workloadTipTimer);
  if (!workloadTipAnchor) return;
  document.getElementById('wlTaskTip').hidden = true;
  workloadTipAnchor.removeAttribute('aria-describedby');
  workloadTipAnchor = null;
}

function ganttVisibleBounds() {
  const frame = window.frameElement;
  if (!frame) return { top: 0, bottom: window.innerHeight };
  const rect = frame.getBoundingClientRect();
  const header = frame.ownerDocument.querySelector('.site-header');
  const top = Math.max(0, (header?.getBoundingClientRect().bottom || 0) - rect.top);
  const scrollbar = frame.nextElementSibling?.getBoundingClientRect();
  return { top, bottom: Math.min(rect.height, (scrollbar?.top ?? window.parent.innerHeight) - rect.top) };
}

function measureTaskPanel() {
  const frame = window.frameElement;
  if (!frame) return;
  const parentDocument = frame.ownerDocument;
  const siteBottom = parentDocument.querySelector('.site-header')?.getBoundingClientRect().bottom || 0;
  const frameBounds = frame.getBoundingClientRect();
  const footerHeight = frame.nextElementSibling?.offsetHeight || 0;
  taskPanelGeometry = {
    firstRowOffset: frameBounds.top + window.parent.scrollY,
    pinnedBottom: siteBottom + (pinnedHead?.offsetHeight || 0),
    maxTop: Math.max(siteBottom, parentDocument.documentElement.clientHeight - footerHeight - 280),
  };
  const right = Math.max(0, parentDocument.body.getBoundingClientRect().right - frameBounds.right);
  taskPanel.style.setProperty('--gantt-panel-right', `${right}px`);
  taskPanel.style.setProperty('--gantt-panel-bottom', `${footerHeight}px`);
  positionTaskPanel();
}

function positionTaskPanel() {
  if (!taskPanelGeometry) return;
  const { firstRowOffset, pinnedBottom, maxTop } = taskPanelGeometry;
  const top = Math.min(maxTop, Math.max(pinnedBottom, firstRowOffset - window.parent.scrollY));
  const value = `${Math.round(top)}px`;
  if (taskPanel.style.getPropertyValue('--gantt-panel-top') !== value) {
    taskPanel.style.setProperty('--gantt-panel-top', value);
  }
}

function showWorkloadTip(bar, task, item, delay = 0) {
  hideWorkloadTip();
  workloadTipTimer = setTimeout(() => {
    if (!bar.isConnected || bar.classList.contains('dragging')) return;
    const tip = document.getElementById('wlTaskTip');
    const path = tip.querySelector('.wl-task-path');
    path.textContent = task.path.join(' › ');
    path.hidden = !task.path.length;
    tip.querySelector('.wl-task-tip-title').textContent = task.title;
    tip.querySelector('.wl-task-tip-meta').textContent = [task.dates, WORKLOAD_STATUS[task.status], item.eh > 0 ? `${item.eh.toLocaleString('pt-BR')} h estimadas` : ''].filter(Boolean).join(' · ');
    tip.hidden = false;
    const anchor = bar.getBoundingClientRect();
    const bounds = tip.getBoundingClientRect();
    const viewport = ganttVisibleBounds();
    const roomBelow = viewport.bottom - anchor.bottom;
    const idealTop = roomBelow < bounds.height + 16 && anchor.top - viewport.top > roomBelow ? anchor.top - bounds.height - 8 : anchor.bottom + 8;
    tip.style.top = `${Math.max(viewport.top + 8, Math.min(idealTop, viewport.bottom - bounds.height - 8))}px`;
    tip.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - bounds.width - 8))}px`;
    workloadTipAnchor = bar;
    bar.setAttribute('aria-describedby', tip.id);
  }, delay);
}

function getWorkloadTask(uid) {
  for (const section of DATA.sections) {
    const ref = section.items.find(task => task.uid === uid);
    if (!ref) continue;
    const isAbs = section.person === 'Ausências (Time C)';
    const person = isAbs ? ref.person || section.person : section.person;
    return { entry: { ref, fullTitle: ref.label, title: ref.displayTitle, isAbs }, person: person && person !== '-' ? person : 'Sem responsável' };
  }
  return null;
}

function getPanelTask(uid, tree = DATA.tree || []) {
  const inactive = ganttLinks.inactiveTaskIds(tree);
  if (inactive.has(uid)) return null;
  const workload = getWorkloadTask(uid);
  if (viewScope === 'workload') return workload && { ...workload, editItem: workload.entry.ref };
  if (viewScope !== 'tree') return null;
  const node = tree.find(item => item.uid === uid);
  if (!node) return null;
  const rollups = node.ch ? computeTreeMeta(tree, inactive) : null;
  const rollup = rollups?.[uid];
  const ref = rollup ? { ...node, start: rollup.start, due: rollup.due, comp_at: '', pct: rollup.pct, done: rollup.pct >= 100, eh: rollup.eh, ah: rollup.ah } : node;
  return {
    entry: { ref, fullTitle: node.name, isAbs: Boolean(workload?.entry.isAbs) },
    person: node.person && node.person !== '-' ? node.person : workload?.person || '—',
    editItem: workload?.entry.ref || node,
    rollups
  };
}

function updateTaskPanel(loadNote = false) {
  const tree = DATA.tree || [];
  const selected = getPanelTask(taskDetailsUid, tree);
  const panel = taskPanel;
  if (!selected) {
    if (panel.open) panel.close();
    return;
  }
  const { entry, person, editItem, rollups } = selected;
  const item = entry.ref;
  const index = new Map(tree.map(node => [node.uid, node]));
  const task = workloadTaskInfo(entry, index);
  const linkedTask = index.get(item.uid) || item;
  const link = ganttLinks.projectLink(index, linkedTask);
  const project = !entry.isAbs && link.id
    ? window.parent.EscalaStore?.getProjects().find(record => record.id === link.id)
    : null;
  const projectAnchor = panel.querySelector('#wlTaskProjectLink');
  projectAnchor.hidden = !project;
  if (project) {
    projectAnchor.href = new URL('../../admin.html' + ganttLinks.projectUrl(project.id), window.location.href).href;
    projectAnchor.querySelector('.key-pill').textContent = project.chave;
    projectAnchor.querySelector('.wl-task-project-name').textContent = project.empreendimento;
  }
  const status = taskPanel.querySelector('#wlTaskStatus');
  status.textContent = WORKLOAD_STATUS[task.status];
  status.dataset.status = task.status;
  const path = taskPanel.querySelector('#wlTaskPath');
  path.textContent = task.path.join(' › ');
  path.hidden = !task.path.length;
  taskPanel.querySelector('#wlTaskName').textContent = task.title;
  const ownerLabel = person === '—' ? 'Sem responsável' : person;
  taskPanel.querySelector('#wlTaskOwner').textContent = ownerLabel;
  taskPanel.querySelector('#wlTaskOwner').title = ownerLabel;
  taskPanel.querySelector('#wlTaskOwnerButton').disabled = Boolean(item.ch);
  taskPanel.querySelector('#wlTaskAvatar').textContent = person === '—' || person === 'Sem responsável' ? '—' : wlInitials(person);
  const tags = taskPanel.querySelector('#wlTaskTags');
  tags.hidden = !item.tags?.length;
  tags.textContent = item.tags?.length ? 'Etiquetas · ' + item.tags.join(', ') : '';
  const progress = taskPanel.querySelector('#wlTaskProgress');
  progress.hidden = entry.isAbs;
  progress.querySelector('progress').value = task.progress;
  progress.querySelector('span').textContent = `${task.progress}% concluído`;
  const datesForm = taskPanel.querySelector('#wlTaskDates');
  const datesSummary = taskPanel.querySelector('#wlTaskDatesSummary');
  const datesEditable = canEditTaskDates(item);
  taskPanel.querySelector('#wlTaskEditDates').hidden = !datesEditable;
  if (!datesEditable) toggleTaskEditor('wlTaskEditDates', 'wlTaskDates', false);
  const dateValue = datesSummary.querySelector('strong');
  dateValue.textContent = item.start || item.due ? fmtCompactSpan(item.start, item.due) : 'Sem datas';
  dateValue.title = item.start || item.due ? fmtSpan(item.start, item.due) : '';
  const dateHint = datesSummary.querySelector('.wl-task-date-hint');
  dateHint.hidden = datesEditable;
  dateHint.textContent = item.ch ? 'Das subtarefas' : 'Travadas';
  dateHint.title = item.ch ? 'Datas herdadas das subtarefas' : 'Datas travadas';
  if (loadNote && datesEditable) {
    datesForm.elements.start.value = item.start || '';
    datesForm.elements.due.value = item.due || '';
    taskPanel.querySelector('#wlTaskDatesFeedback').textContent = '';
  }
  const phases = project && link.root?.uid === item.uid && window.parent.EscalaGanttFases;
  const stages = phases ? phases.projectStages(BASE_DATA.tree) : [];
  const listsPhases = Boolean(phases && linkedTask.name && !phases.stageFor(stages, linkedTask.name));
  const addsTask = Boolean(project && !listsPhases && (linkedTask.pid === link.root?.uid || link.root?.uid === item.uid));
  const add = panel.querySelector('#wlTaskShowAdd');
  const addInput = panel.querySelector('#wlTaskAdd').elements.title;
  add.hidden = entry.isAbs;
  add.dataset.kind = listsPhases ? 'phase' : addsTask ? 'task' : 'checklist';
  add.textContent = listsPhases ? '+ Fase' : addsTask ? '+ Tarefa' : '+ Adicionar';
  addInput.placeholder = listsPhases ? 'Nome da nova fase' : addsTask ? 'Nome da nova tarefa' : 'Nova subtarefa';
  addInput.setAttribute('aria-label', addInput.placeholder);
  taskPanel.querySelector('#wlTaskSubtasks').hidden = entry.isAbs;
  taskPanel.querySelector('#wlTaskSubtasksTitle').textContent = listsPhases ? 'Fases do cronograma' : 'Subtarefas';
  renderTaskChecklist(tree, item.uid, editItem, rollups, listsPhases ? { stages, stageFor: phases.stageFor } : null);
  if (loadNote) taskPanel.querySelector('#wlTaskNote').elements.note.value = editItem.workloadNote || '';
}

function renderTaskChecklist(tree, uid, editItem, rollups, phases) {
  const checklist = taskPanel.querySelector('#wlTaskChecklist');
  const local = editItem.workloadSubtasks || [];
  const children = tree.filter(node => node.pid === uid);
  const meta = rollups || (children.some(node => node.ch) ? computeTreeMeta(tree) : {});
  const linked = children.map(node => {
    const stage = phases?.stageFor(phases.stages, node.name);
    const done = node.ch ? meta[node.uid]?.pct >= 100 : Boolean(node.done);
    return { title: stage?.name || node.name, order: stage?.order ?? Infinity, done, node };
  });
  if (phases) {
    const scheduled = new Set(linked.map(row => row.order));
    for (const stage of phases.stages) {
      if (!scheduled.has(stage.order)) linked.push({ title: stage.name, order: stage.order, stage });
    }
    linked.sort((a, b) => a.order - b.order);
  }
  const rows = [...linked, ...local];
  const active = rows.filter(row => !row.stage && !row.node?.phaseInactive);
  taskPanel.querySelector('#wlTaskCount').textContent = active.length ? `${active.filter(row => row.done).length}/${active.length}` : '';
  checklist.replaceChildren();
  rows.forEach((row, index) => {
    const li = document.createElement('li');
    if (row.stage || row.node?.phaseInactive) {
      li.className = 'wl-phase-row is-unscheduled';
      const marker = document.createElement('span');
      marker.className = 'gantt-task-check';
      marker.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.textContent = row.title;
      li.append(marker, name, makePhaseAction(uid, row, true));
      checklist.appendChild(li);
      return;
    }
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'gantt-task-check';
    checkbox.checked = row.done;
    checkbox.disabled = Boolean(row.node?.ch);
    checkbox.dataset.late = String(Boolean(row.node && itemStatus(row.node) === 'late'));
    if (phases && row.node && viewScope === 'tree') {
      const content = document.createElement('div');
      content.className = 'wl-phase-row';
      checkbox.setAttribute('aria-label', `Conclusão de ${row.title}`);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'wl-phase-open';
      button.setAttribute('aria-haspopup', 'dialog');
      const name = document.createElement('span');
      name.textContent = row.title;
      const arrow = document.createElement('span');
      arrow.className = 'client-chevron';
      arrow.setAttribute('aria-hidden', 'true');
      button.append(name, arrow);
      button.onclick = () => openTaskPanel(row.node.uid);
      content.append(checkbox, button, makePhaseAction(uid, row, false));
      li.appendChild(content);
    } else {
      const label = document.createElement('label');
      label.append(checkbox, document.createTextNode(row.title));
      li.appendChild(label);
    }
    checkbox.onchange = () => {
      pushUndo();
      const target = row.node || row;
      target.done = checkbox.checked;
      if (row.node) {
        target.comp_at = target.done ? DATA.today : '';
        target.pct = target.done ? 100 : 0;
        syncPeer(target);
      }
      saveState();
      if (row.node) render();
      else updateTaskPanel();
      checklist.children[index]?.querySelector('input')?.focus();
    };
    checklist.appendChild(li);
  });
}

function makePhaseAction(parentUid, row, activate) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'wl-phase-action';
  button.textContent = activate ? (row.node ? 'Reativar' : 'Ativar') : 'Desativar';
  button.dataset.phaseAction = row.node?.uid || row.stage.uid;
  button.setAttribute('aria-label', `${button.textContent} fase ${row.title}`);
  button.onclick = () => {
    const parent = treePlacement(parentUid);
    if (!parent) return;
    pushUndo();
    const phase = row.node || appendScheduleBranch(parent, row.title, { phase: true, stage: row.stage });
    phase.phaseInactive = !activate;
    markScheduleParents(parent.node);
    saveState();
    render();
    taskPanel.querySelector(`[data-phase-action="${CSS.escape(phase.uid)}"]`)?.focus({ preventScroll: true });
  };
  return button;
}

function appendScheduleBranch(parent, name, { phase = false, stage } = {}) {
  const template = BASE_DATA.tree;
  const templateIndex = stage ? template.findIndex(task => task.uid === stage.uid) : -1;
  const source = templateIndex >= 0 ? template.slice(templateIndex, treeBranchEnd(template, templateIndex)) : [{ uid: '', depth: 0 }];
  const ids = new Map(source.map(task => [task.uid, crypto.randomUUID()]));
  const branch = source.map((task, index) => ({
    uid: ids.get(task.uid),
    pid: index ? ids.get(task.pid) : parent.node.uid,
    depth: parent.node.depth + 1 + task.depth - source[0].depth,
    name: index ? ganttLinks.taskName(task.name) : name,
    ch: Boolean(task.ch),
    ganttPhase: phase && index === 0,
    person: '',
    start: '',
    due: '',
    done: false,
    pct: 0,
    deps: (task.deps || []).filter(id => ids.has(id)).map(id => ids.get(id)),
  }));
  parent.tree.splice(treeBranchEnd(parent.tree, parent.index), 0, ...branch);
  parent.node.ch = true;
  assignIds(DATA);
  branch.filter(task => !task.ch).forEach(task => setTaskOwner(task, ''));
  return branch[0];
}

function markScheduleParents(node) {
  const index = new Map(DATA.tree.map(task => [task.uid, task]));
  for (const task of [...ganttLinks.ancestry(index, node), node]) task._edited = true;
}

function openTaskPanel(uid) {
  hideWorkloadTip();
  taskDetailsUid = uid;
  taskDetailsScope = viewScope;
  taskPanel.querySelector('#wlTaskAdd').reset();
  taskPanel.querySelector('#wlTaskAddFeedback').textContent = '';
  toggleTaskEditor('wlTaskShowAdd', 'wlTaskAdd', false);
  toggleTaskEditor('wlTaskEditDates', 'wlTaskDates', false);
  setTaskRenameMode(false);
  taskPanel.querySelector('#wlTaskFeedback').textContent = '';
  updateTaskPanel(true);
  const panel = taskPanel;
  measureTaskPanel();
  if (!panel.open) panel.show();
  panel.scrollTop = 0;
  taskPanel.querySelector('#wlTaskClose').focus();
}

function showTaskInTree(uid) {
  const tree = DATA.tree || [];
  const index = new Map(tree.map(node => [node.uid, node]));
  const task = index.get(uid);
  if (!task || ganttLinks.inactiveTaskIds(tree).has(uid)) return;
  ganttControl('wSearch').value = '';
  ganttControl('wPerson').value = '';
  ganttControl('wStatus').value = '';
  for (const node of [...ganttLinks.ancestry(index, task), task]) collapsedNodes.delete(node.uid);
  setScope('tree');
  return document.querySelector(`.w-tree-row[data-task="${CSS.escape(uid)}"]`);
}

function revealGanttTask(uid, openDetails) {
  const row = showTaskInTree(uid);
  if (!row) return;
  row.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  if (openDetails) openTaskPanel(uid);
}

function locateGanttTask() {
  const uid = taskDetailsUid;
  if (!uid) return;
  const selector = `[data-task="${CSS.escape(uid)}"]`;
  const row = document.querySelector('.w-tree-row' + selector) || showTaskInTree(uid);
  const bar = row?.querySelector('.g-bar, .w-tree-summary-bar') || document.querySelector('.wl-bar' + selector);
  const target = row || bar;
  if (!target) return;
  taskPanel.close();
  (row?.querySelector('.w-tree-task') || bar).focus({ preventScroll: true });
  clearTimeout(locateTimer);
  locatedTask?.classList.remove('is-located');
  locatedTask = target;
  target.classList.add('is-located');
  locateTimer = setTimeout(() => {
    target.classList.remove('is-located');
    locatedTask = null;
  }, 2400);

  // A altura do iframe é atualizada depois de abrir os níveis da árvore.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!target.isConnected || locatedTask !== target) return;
    const behavior = siteReduced() ? 'instant' : 'smooth';
    const frame = window.frameElement;
    if (frame) {
      const { top, bottom } = ganttVisibleBounds();
      const headerBottom = pinnedHead.getBoundingClientRect().bottom - frame.getBoundingClientRect().top;
      const center = (Math.min(bottom, Math.max(top, headerBottom)) + bottom) / 2;
      const bounds = target.getBoundingClientRect();
      window.parent.scrollBy({ top: bounds.top + bounds.height / 2 - center, behavior });
    } else {
      target.scrollIntoView({ block: 'center', inline: 'nearest', behavior });
    }
    if (!bar) return;
    const chart = document.querySelector('.gantt-scroll');
    const left = (row || bar.closest('.wl-lane-row')).firstElementChild.getBoundingClientRect().right;
    const right = chart.getBoundingClientRect().right;
    const bounds = bar.getBoundingClientRect();
    const fullyVisible = bounds.left >= left && bounds.right <= right;
    const fillsTimeline = bounds.left <= left && bounds.right >= right;
    if (right <= left || fullyVisible || fillsTimeline) return;
    const offset = bounds.width > right - left ? bounds.left - left : (bounds.left + bounds.right - left - right) / 2;
    chart.scrollBy({ left: offset, behavior });
  }));
}

function showGanttTemplate() {
  const template = DATA.tree.find(node => node.sec && /^template\s*:?$/i.test(node.name.trim()));
  if (template) revealGanttTask(template.uid, false);
}

function toggleTaskEditor(buttonId, formId, open) {
  taskPanel.querySelector('#' + formId).hidden = !open;
  taskPanel.querySelector('#' + buttonId).setAttribute('aria-expanded', String(open));
}

function setTaskRenameMode(open) {
  taskPanel.querySelector('#wlTaskTitle').hidden = open;
  const form = taskPanel.querySelector('#wlTaskRenameForm');
  form.hidden = !open;
  if (open) {
    form.elements.title.value = taskPanel.querySelector('#wlTaskName').textContent;
    form.elements.title.focus();
    form.elements.title.select();
  }
}

function renamePanelTask(uid, title) {
  pushUndo();
  const node = (DATA.tree || []).find(task => task.uid === uid);
  const workload = getWorkloadTask(uid);
  if (workload) {
    const task = workload.entry.ref;
    const label = task.label || '';
    const previous = task.displayTitle || node?.name;
    const separator = label.lastIndexOf(' - ');
    const nameStart = previous && label.endsWith(previous) ? label.length - previous.length : separator < 0 ? 0 : separator + 3;
    task.label = label.slice(0, nameStart) + title;
    task.displayTitle = title;
  }
  if (node) node.name = title;
  saveState();
  render();
}

function positionGridPopover(popover, x, y) {
  const viewport = ganttVisibleBounds();
  const { width, height } = popover.getBoundingClientRect();
  popover.style.left = `${Math.max(6, Math.min(x, window.innerWidth - width - 6))}px`;
  popover.style.top = `${Math.max(viewport.top + 6, Math.min(y, viewport.bottom - height - 6))}px`;
}

function treeBranchEnd(tree, index) {
  let end = index + 1;
  while (end < tree.length && tree[end].depth > tree[index].depth) end++;
  return end;
}

function treePlacement(uid) {
  const tree = DATA.tree || [];
  const index = tree.findIndex(node => node.uid === uid);
  if (index < 0) return null;
  const node = tree[index];
  const parentIndex = tree.findIndex(candidate => candidate.uid === node.pid);
  const prev = tree.slice(0, index).findLast(candidate => candidate.pid === node.pid && candidate.depth === node.depth);
  return { tree, index, node, parentIndex, prev };
}

function openTreeMenu(event, uid) {
  const placement = treePlacement(uid);
  if (!placement) return;
  event.preventDefault();
  treeMenuUid = uid;
  const { tree, node, parentIndex, prev } = placement;
  const menu = document.getElementById('wTreeMenu');
  const blocked = {
    sibling: node.sec, copy: node.sec, paste: node.sec || !copiedTreeBranch,
    indent: node.sec || !prev, outdent: parentIndex < 0 || tree[parentIndex].sec
  };
  menu.querySelectorAll('button').forEach(button => { button.disabled = Boolean(blocked[button.dataset.action]); });
  if (!menu.matches(':popover-open')) menu.showPopover();
  const rect = event.target.getBoundingClientRect();
  positionGridPopover(menu, event.clientX || rect.left, event.clientY || rect.bottom);
  menu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}

function runTreeAction(action) {
  const placement = treePlacement(treeMenuUid);
  if (viewScope !== 'tree' || !placement) return;
  const { tree, index, node, parentIndex, prev } = placement;
  const end = treeBranchEnd(tree, index);
  if (action === 'open') { openTaskPanel(node.uid); return; }
  if (action === 'copy' && !node.sec) {
    copiedTreeBranch = tree.slice(index, end).map(task => {
      const peer = getWorkloadTask(task.uid)?.entry.ref;
      return structuredClone({ ...task, workloadNote: peer?.workloadNote ?? task.workloadNote, workloadSubtasks: peer?.workloadSubtasks ?? task.workloadSubtasks });
    });
    showEditFeedback('Tarefa copiada');
    return;
  }
  if ((action === 'sibling' || action === 'paste') && !node.sec) {
    if (action === 'paste' && !copiedTreeBranch) return;
    const source = action === 'paste' ? copiedTreeBranch : [{ uid: '', depth: node.depth, name: 'Nova tarefa', person: '', start: '', due: '', done: false, pct: 0 }];
    const ids = new Map(source.map(task => [task.uid, crypto.randomUUID()]));
    const branch = source.map((task, offset) => ({ ...structuredClone(task), uid: ids.get(task.uid), pid: offset ? ids.get(task.pid) : node.pid,
      depth: node.depth + task.depth - source[0].depth, sec: false, deps: (task.deps || []).filter(id => ids.has(id)).map(id => ids.get(id)) }));
    pushUndo();
    tree.splice(end, 0, ...branch);
    assignIds(DATA);
    branch.filter(task => !task.ch).forEach(task => setTaskOwner(task, task.person || ''));
    treeMenuUid = branch[0].uid;
    saveState(); render();
    if (action === 'sibling') { openTaskPanel(treeMenuUid); setTaskRenameMode(true); }
    return;
  }
  const parent = tree[parentIndex];
  if ((action === 'indent' && prev && !node.sec) || (action === 'outdent' && parent && !parent.sec)) {
    pushUndo();
    const insert = action === 'outdent' ? treeBranchEnd(tree, parentIndex) : end;
    const branch = tree.splice(index, end - index);
    const delta = action === 'indent' ? 1 : -1;
    branch[0].pid = action === 'indent' ? prev.uid : parent.pid;
    branch.forEach(task => { task.depth += delta; });
    tree.splice(insert - branch.length, 0, ...branch);
    const parents = new Set(tree.map(task => task.pid));
    tree.forEach(task => { task.ch = parents.has(task.uid); });
    if (action === 'indent') {
      collapsedNodes.delete(prev.uid);
      collapsedSearchNodes.delete(prev.uid);
    }
    saveState(); render();
    document.querySelector(`.w-tree-task[data-task="${CSS.escape(node.uid)}"]`)?.focus({ preventScroll: true });
  }
}

function openCellCalendar(cell, item, field) {
  if (!canEditTaskDates(item)) return;
  const date = parseYMD(item[field] || item.start || item.due || DATA.today);
  const calendar = document.getElementById('wCalendar');
  document.getElementById('wCalendarFeedback').hidden = true;
  calendarEdit?.cell.setAttribute('aria-expanded', 'false');
  calendarEdit = { cell, item, field, month: new Date(date.getFullYear(), date.getMonth(), 1) };
  cell.setAttribute('aria-expanded', 'true');
  renderCellCalendar();
  if (!calendar.matches(':popover-open')) calendar.showPopover();
  const rect = cell.getBoundingClientRect();
  positionGridPopover(calendar, rect.left, rect.bottom + 5);
  (calendar.querySelector('[aria-current="date"]') || calendar.querySelector('[data-date]'))?.focus({ preventScroll: true });
}

function renderCellCalendar() {
  const { item, field, month } = calendarEdit;
  const grid = document.getElementById('wCalendarGrid');
  document.getElementById('wCalendarMonth').textContent = month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  grid.innerHTML = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(day => `<span>${day}</span>`).join('');
  const start = addDays(month, -month.getDay());
  for (let offset = 0; offset < 42; offset++) {
    const day = addDays(start, offset);
    const ymd = toYMD(day);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = day.getDate();
    button.dataset.date = ymd;
    button.classList.toggle('other-month', day.getMonth() !== month.getMonth());
    button.setAttribute('aria-label', day.toLocaleDateString('pt-BR', { dateStyle: 'long' }));
    if (ymd === item[field]) button.setAttribute('aria-current', 'date');
    grid.appendChild(button);
  }
}

function commitCalendarDate(value) {
  const { item, field } = calendarEdit;
  const start = field === 'start' ? value : item.start || '';
  const due = field === 'due' ? value : item.due || '';
  if (!saveTaskDates(item, start, due)) {
    const feedback = document.getElementById('wCalendarFeedback');
    feedback.textContent = 'O prazo deve ser igual ou posterior ao início.';
    feedback.hidden = false;
    const calendar = document.getElementById('wCalendar');
    const { left, top } = calendar.getBoundingClientRect();
    positionGridPopover(calendar, left, top);
    return;
  }
  document.getElementById('wCalendar').hidePopover();
  const row = document.querySelector(`.w-tree-row[data-task="${CSS.escape(item.uid)}"]`);
  row?.querySelector(`[data-field="${field}"]`)?.focus({ preventScroll: true });
}

function renderWorkload(root, groups, days, minD, totalW, hdrR, gridTpl, todayLine) {
  setGanttColumnStyle('--w-wl-left-w', wlLeftW + 'px');
  const hdr = document.createElement('div');
  hdr.className = 'w-hdr flex items-stretch border-b sticky top-0 z-30 font-semibold text-[11px]';
  const hdrL = document.createElement('div');
  hdrL.className = 'wl-left w-hdr-cell';
  hdrL.innerHTML = `<span>Membros da equipe</span><span class="wl-count-pill">${groups.length}</span>`;
  const res = document.createElement('div');
  res.className = 'w-col-resizer';
  res.title = 'Arraste para redimensionar';
  res.onpointerdown = startWlResize;
  res.ondblclick = (ev) => {
    ev.stopPropagation(); wlLeftW = layout.workload.width;
    setGanttColumnStyle('--w-wl-left-w', wlLeftW + 'px');
    saveWorkloadWidth();
  };
  hdrL.appendChild(res);
  hdr.appendChild(hdrL);
  hdr.appendChild(hdrR);
  showGanttHeader(root, hdr);

  const maxE = days[days.length - 1];
  const formatLoad = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  const treeByUid = new Map((DATA.tree || []).map(node => [node.uid, node]));
  const calendarGrid = `<div class="absolute inset-0 flex pointer-events-none">${gridTpl}</div>${todayLine}`;
  groups.forEach(g => {
    const isCol = collapsedWorkload.has(g.person);
    const { lanes, undated } = packWorkloadLanes(g.items);
    const { dayKeys, hoursMap, countMap, totalEh, estimatedCount } = computeDailyLoad(g.items, days);
    const group = document.createElement('section');
    group.className = 'wl-member';
    group.setAttribute('aria-label', g.person);
    group.dataset.member = g.person;
    const taskCount = g.items.filter(item => !item.isAbs).length;
    const visLanes = isCol ? [lanes[0]] : lanes;

    visLanes.forEach((lane, lIdx) => {
      const row = document.createElement('div');
      row.className = 'wl-lane-row' + (lIdx === 0 ? ' first' : '');
      const lp = document.createElement(lIdx === 0 ? 'button' : 'div');
      if (lIdx === 0) {
        lp.type = 'button';
        lp.setAttribute('aria-expanded', String(!isCol));
        lp.className = 'wl-left wl-member-left';
        lp.title = 'Clique para recolher/expandir tarefas de ' + g.person;
        lp.innerHTML = '<span class="wl-chevron" aria-hidden="true"></span>'
          + `<span class="wl-avatar" aria-hidden="true">${escHtml(wlInitials(g.person))}</span>`
          + `<span class="wl-member-name">${escHtml(g.person)}</span>`
          + `<span class="wl-member-sub" title="${taskCount} tarefas${undated ? ' · ' + undated + ' sem data' : ''}">${taskCount}${undated ? ' · ' + undated + ' s/d' : ''}</span>`;
        lp.onclick = () => {
          if (collapsedWorkload.has(g.person)) collapsedWorkload.delete(g.person);
          else collapsedWorkload.add(g.person);
          render();
          root.querySelector(`.wl-member[data-member="${CSS.escape(g.person)}"] .wl-member-left`)?.focus({ preventScroll: true });
        };
      } else {
        lp.className = 'wl-left wl-lane-spacer';
      }
      const rp = document.createElement('div');
      rp.className = 'wl-timeline';
      rp.style.width = totalW + 'px';
      rp.innerHTML = calendarGrid;

      if (!isCol) {
        lane.forEach(entry => {
          const it = entry.ref;
          const st = itemStatus(it);
          const sDate = parseYMD(entry.sY), eDate = parseYMD(entry.dY);
          const sC = sDate < minD ? minD : sDate, eC = eDate > maxE ? maxE : eDate;
          if (eC < minD) return;
          const leftPx = diffDays(minD, sC) * DAY_W + 1;
          const widthPx = Math.max(DAY_W - 2, (diffDays(sC, eC) + 1) * DAY_W - 2);
          const bar = document.createElement('div');
          bar.className = `wl-bar wl-bar-${entry.isAbs ? 'absence' : st}${it.locked ? ' locked' : ''}`;
          if (it.color) {
            bar.classList.add('custom-color');
            bar.style.setProperty('--wl-custom-color', it.color);
          }
          bar.style.left = leftPx + 'px';
          bar.style.width = widthPx + 'px';
          const task = workloadTaskInfo(entry, treeByUid);
          bar.tabIndex = 0;
          bar.dataset.task = it.uid;
          bar.setAttribute('role', 'group');
          bar.setAttribute('aria-label', task.title);
          bar.onpointerenter = event => { if (event.pointerType === 'mouse') showWorkloadTip(bar, task, it, 180); };
          bar.onpointerleave = hideWorkloadTip;
          bar.onfocus = () => showWorkloadTip(bar, task, it);
          bar.onblur = hideWorkloadTip;
          bar.onkeydown = event => {
            if (event.target !== bar || !['Enter', ' '].includes(event.key)) return;
            event.preventDefault();
            openTaskPanel(it.uid);
          };
          bar.onclick = event => {
            if (event.target.closest('.wl-bar-act, .g-bar-handle') || bar.dataset.dragged) return;
            openTaskPanel(it.uid);
          };
          const label = widthPx <= DAY_W ? entry.title.slice(0, 2) : entry.title;
          bar.innerHTML = `<span class="wl-bar-prog" style="width:${task.progress}%"></span>`
            + `<span class="wl-bar-txt">${escHtml(label)}</span>`
            + `<span class="wl-bar-act"><button class="wl-bar-btn" aria-label="${it.done ? 'Reabrir tarefa' : 'Concluir tarefa'}">${it.done ? '↺' : '✓'}</button><button class="wl-bar-btn" aria-label="Editar horas estimadas" ${entry.isAbs ? 'hidden' : ''}>⏱</button><button class="wl-bar-btn wrench-btn" aria-label="Opções da tarefa">🔧</button></span>`;
          const [bDone, bHe, bWrench] = bar.querySelectorAll('.wl-bar-btn');
          bDone.onpointerdown = (ev) => ev.stopPropagation();
          bDone.onclick = (ev) => {
            ev.stopPropagation(); pushUndo();
            it.done = !it.done; it.comp_at = it.done ? DATA.today : '';
            syncPeer(it); saveState(); render();
          };
          bHe.onpointerdown = (ev) => ev.stopPropagation();
          bHe.onclick = (ev) => {
            ev.stopPropagation();
            editEstimatedHours(it, entry.fullTitle);
          };
          bWrench.onpointerdown = (ev) => ev.stopPropagation();
          bWrench.onclick = (ev) => { ev.stopPropagation(); openMenu(bWrench, it.uid); };

          if (!it.locked) {
            const hl = document.createElement('div'); hl.className = 'g-bar-handle left';
            hl.onpointerdown = (ev) => startDrag(ev, it, 'left', minD);
            const hr = document.createElement('div'); hr.className = 'g-bar-handle right';
            hr.onpointerdown = (ev) => startDrag(ev, it, 'right', minD);
            bar.appendChild(hl); bar.appendChild(hr);
            bar.onpointerdown = (ev) => {
              if (ev.target.classList.contains('g-bar-handle') || ev.target.closest('.wl-bar-act')) return;
              delete bar.dataset.dragged;
              if (ev.button !== 0) return;
              startDrag(ev, it, 'move', minD);
            };
          }
          rp.appendChild(bar);
        });
      }
      row.appendChild(lp); row.appendChild(rp); group.appendChild(row);
    });

    const hrRow = document.createElement('div');
    hrRow.className = 'wl-hours-row';
    const hrL = document.createElement('div');
    hrL.className = 'wl-left';
    hrL.innerHTML = wlMetric === 'hours'
      ? `<span>Horas estimadas</span><strong>${estimatedCount ? formatLoad.format(totalEh) + ' h' : '—'}</strong>`
      : `<span>Tarefas por dia</span>`;
    if (wlMetric === 'hours') hrL.title = estimatedCount ? `${estimatedCount} de ${taskCount} tarefas com estimativa` : 'Sem estimativas cadastradas';
    const hrR = document.createElement('div');
    hrR.className = 'wl-timeline';
    hrR.style.width = totalW + 'px';
    hrR.innerHTML = calendarGrid;
    dayKeys.forEach((dk, idx) => {
      const hrs = hoursMap[dk] || 0, cnt = countMap[dk] || 0;
      const inHours = wlMetric === 'hours';
      if (!(inHours ? hrs : cnt)) return;
      const pill = document.createElement('div');
      pill.className = 'wl-day-load ' + (inHours && hrs > 8 ? 'wl-load-over' : 'wl-load-ok');
      pill.style.left = (idx * DAY_W + 1) + 'px';
      pill.style.width = (DAY_W - 2) + 'px';
      pill.textContent = inHours ? formatLoad.format(hrs) : String(cnt);
      pill.title = `${fmtGanttDate(dk)} · ${inHours ? formatLoad.format(hrs) + ' h' : cnt + (cnt === 1 ? ' tarefa' : ' tarefas')}`;
      hrR.appendChild(pill);
    });
    hrRow.appendChild(hrL); hrRow.appendChild(hrR); group.appendChild(hrRow);
    root.appendChild(group);
  });
}
function computeTreeMeta(nodes, inactive = ganttLinks.inactiveTaskIds(nodes)) {
  const parentsWithInactivePhases = new Set(nodes.filter(node => node.phaseInactive).map(node => node.pid));
  nodes = nodes.filter(node => !inactive.has(node.uid));
  const meta = {}, chMap = {};
  nodes.forEach(n => {
    meta[n.uid] = {
      start: n.start||'', due: n.due||'', pct: n.done ? 100 : (n.pct||0),
      leaves: 0, doneLeaves: 0,
      eh: Number(n.eh || 0), ah: Number(n.ah || 0), ec: Number(n.ec || 0), ac: Number(n.ac || 0),
    };
    if (n.pid) (chMap[n.pid] = chMap[n.pid]||[]).push(n);
  });
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i], m = meta[n.uid], ch = chMap[n.uid];
    if ((!ch || !ch.length) && parentsWithInactivePhases.has(n.uid)) {
      Object.assign(m, { start: '', due: '', pct: 0, eh: 0, ah: 0, ec: 0, ac: 0 });
    } else if (!ch || !ch.length) { m.leaves = 1; m.doneLeaves = n.done ? 1 : 0; m.pct = n.done ? 100 : (n.pct||0); }
    else {
      let minS = '', maxD = '', sumL = 0, sumDL = 0, eh = 0, ah = 0, ec = 0, ac = 0;
      ch.forEach(c => {
        const cm = meta[c.uid];
        const start = cm.start || cm.due;
        const due = cm.due || cm.start;
        if (start && (!minS || start < minS)) minS = start;
        if (due && (!maxD || due > maxD)) maxD = due;
        sumL += cm.leaves; sumDL += cm.doneLeaves;
        eh += cm.eh; ah += cm.ah; ec += cm.ec; ac += cm.ac;
      });
      m.start = minS; m.due = maxD; m.leaves = sumL; m.doneLeaves = sumDL;
      m.eh = eh || Number(n.eh || 0); m.ah = ah || Number(n.ah || 0);
      m.ec = ec || Number(n.ec || 0); m.ac = ac || Number(n.ac || 0);
      m.pct = n._edited ? (sumL ? Math.round((sumDL/sumL)*100) : 0) : (n.origPct ?? n.pct ?? 0);
    }
  }
  return meta;
}
function calcCalendarDays(s, d) {
  const ds = parseYMD(s), dd = parseYMD(d);
  if (!ds || !dd) return '-';
  const df = diffDays(ds, dd) + 1;
  return (df > 0 ? df : 1) + 'd';
}
function calcWorkingDays(s, d) {
  const ds = parseYMD(s), dd = parseYMD(d);
  if (!ds || !dd) return '-';
  if (dd < ds) return '1d';
  let cnt = 0;
  for (let cur = new Date(ds); cur <= dd; cur = addDays(cur, 1)) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) cnt++;
  }
  return (cnt || 1) + 'd';
}
function startInlineEdit(cell, obj, field, type) {
  if (cell.querySelector('input')) return;
  const cur = field === 'tags' ? (obj.tags || []).join(', ') : (obj[field] ?? '');
  const inp = document.createElement('input');
  inp.className = 'w-inline-inp';
  inp.setAttribute('aria-label', cell.getAttribute('aria-label') || field);
  if (type === 'num') {
    inp.type = 'number'; inp.step = 'any'; inp.min = '0';
    if (field === 'pct') inp.max = '100';
  }
  inp.value = cur;
  cell.innerHTML = '';
  cell.appendChild(inp);
  inp.focus(); inp.select();
  let committed = false;
  const commit = (ok) => {
    if (committed) return;
    committed = true;
    if (ok && !inp.validity.valid) showEditFeedback(field === 'pct' ? 'Informe um valor de 0 a 100.' : 'Informe um valor válido.');
    if (ok && inp.validity.valid && inp.value.trim() !== String(cur)) {
      pushUndo();
      const value = type === 'num' ? Math.round(Number(inp.value) * 100) / 100 : inp.value.trim();
      if (field === 'pct') {
        patchTaskCopies(obj.uid, { pct: value, prog: `${value}%`, done: value === 100, comp_at: value === 100 ? obj.comp_at || DATA.today : '' });
        const byId = new Map((DATA.tree || []).map(node => [node.uid, node]));
        for (let parent = byId.get(obj.pid); parent; parent = byId.get(parent.pid)) parent._edited = true;
      } else {
        patchTaskCopies(obj.uid, { [field]: field === 'tags' ? value.split(',').map(tag => tag.trim()).filter(Boolean) : value });
      }
      saveState();
    }
    render();
  };
  inp.onclick = (ev) => ev.stopPropagation();
  inp.onkeydown = (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); commit(true); }
    else if (ev.key === 'Escape') { ev.preventDefault(); commit(false); }
  };
  inp.onblur = () => commit(true);
}

function setTaskOwner(item, person) {
  const team = window.EscalaEquipe;
  const member = team.list().find(candidate => candidate.id === team.memberId(person));
  person = member?.name || person;
  patchTaskCopies(item.uid, { person, personId: member?.id || null });
  const current = DATA.sections.find(section => section.items.some(task => task.uid === item.uid));
  if (current?.person === 'Ausências (Time C)') return;
  const owner = person || 'Sem responsável';
  if (current?.person === owner) return;
  const itemIndex = current?.items.findIndex(task => task.uid === item.uid);
  const entry = current ? current.items.splice(itemIndex, 1)[0] : { ...structuredClone(item), label: item.name || item.label, prog: `${item.pct || 0}%` };
  let target = DATA.sections.find(section => section.person === owner);
  if (!target) {
    target = { person: owner, items: [] };
    DATA.sections.push(target);
    syncPersonOptions();
  }
  target.items.push(entry);
}

function openTeamPicker(anchor, item) {
  const picker = teamPicker;
  const choices = picker.querySelector('#wTeamChoices');
  const people = window.EscalaEquipe.list();
  ownerEdit?.anchor.setAttribute('aria-expanded', 'false');
  ownerEdit = { item, anchor, people };
  anchor.setAttribute('aria-expanded', 'true');
  const option = (id, label) => `<button type="button" data-person="${escHtml(id)}" aria-pressed="${id === (item.personId || '')}">${escHtml(label)}</button>`;
  choices.innerHTML = option('', 'Sem responsável') + people.map(person => option(person.id, person.name)).join('');
  if (!picker.matches(':popover-open')) picker.showPopover();
  const rect = anchor.getBoundingClientRect();
  const host = picker.ownerDocument.defaultView;
  if (host === window) {
    positionGridPopover(picker, rect.left, rect.bottom + 5);
  } else {
    const frameRect = anchor.ownerDocument === document ? window.frameElement.getBoundingClientRect() : { left: 0, top: 0 };
    const { width, height } = picker.getBoundingClientRect();
    picker.style.left = `${Math.max(6, Math.min(rect.left + frameRect.left, host.innerWidth - width - 6))}px`;
    picker.style.top = `${Math.max(6, Math.min(rect.bottom + frameRect.top + 5, host.innerHeight - height - 6))}px`;
  }
  choices.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
}

function makeGridEditable(cell, label, activate) {
  cell.classList.add('w-edit-cell');
  cell.tabIndex = 0;
  cell.setAttribute('role', 'button');
  cell.setAttribute('aria-label', label);
  cell.onclick = event => { event.stopPropagation(); activate(); };
  cell.onkeydown = event => {
    if (event.target !== cell || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    activate();
  };
}
function appendExtraCells(lp, obj, effStart, effDue, pctVal, st, isSummary, metaObj) {
  const cols = activeCols().slice(1);
  const lvlOpts = ['', 'Baixa', 'Média', 'Alta'];
  const lvlStyles = {
    'Baixa': 'background:#e0f2fe;color:#0369a1;',
    'Média': 'background:#fef3c7;color:#b45309;',
    'Alta':  'background:#fee2e2;color:#b91c1c;',
  };
  cols.forEach(c => {
    const el = document.createElement('div');
    el.dataset.field = c.key;
    const edit = (type, label = c.label) => makeGridEditable(el, `Editar ${label}`, () => startInlineEdit(el, obj, c.key, type));
    if (c.key === 'resp') {
      el.className = 'w-owner-cell px-1 text-center text-[11px]';
      el.style.color = 'var(--w-muted)';
      const owner = document.createElement('span');
      owner.className = 'w-owner-name';
      owner.textContent = obj.person ? ownerLabel(obj.person, colWidths.resp || c.w) : (isSummary ? '' : '—');
      el.appendChild(owner);
      el.title = obj.person || '';
      if (!isSummary) makeGridEditable(el, 'Editar responsável', () => openTeamPicker(el, obj));
    } else if (c.key === 'start') {
      el.className = 'px-1 text-center text-[11px] tabular-nums';
      el.style.color = 'var(--w-muted)';
      el.textContent = fmtGanttDate(effStart);
      if (!isSummary && canEditTaskDates(obj)) makeGridEditable(el, 'Editar início', () => openCellCalendar(el, obj, 'start'));
    } else if (c.key === 'due') {
      el.className = 'px-1 text-center text-[11px] tabular-nums' + ((!isSummary && st === 'late') ? ' text-[#dc2626] font-semibold' : '');
      if (isSummary || st !== 'late') el.style.color = 'var(--w-muted)';
      el.textContent = fmtGanttDate(effDue);
      if (!isSummary && canEditTaskDates(obj)) makeGridEditable(el, 'Editar prazo', () => openCellCalendar(el, obj, 'due'));
    } else if (c.key === 'pct') {
      el.className = 'px-1 flex items-center';
      el.innerHTML = pctBadge(pctVal, st, !isSummary);
      if (!isSummary) edit('num', 'progresso');
    } else if (c.key === 'eh' || c.key === 'ah') {
      el.className = 'px-1 text-center text-[11px] tabular-nums';
      el.style.color = 'var(--w-muted)';
      const val = isSummary && metaObj ? metaObj[c.key] : Number(obj[c.key] || 0);
      el.textContent = val ? (Number.isInteger(val) ? val : val.toFixed(1)) + 'h' : '-';
      if (!isSummary) edit('num', c.key === 'eh' ? 'horas estimadas' : 'horas realizadas');
    } else if (c.key === 'ec' || c.key === 'ac') {
      el.className = 'px-1 text-center text-[11px] tabular-nums';
      el.style.color = 'var(--w-muted)';
      const val = isSummary && metaObj ? metaObj[c.key] : Number(obj[c.key] || 0);
      el.textContent = val ? 'R$' + val.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : '-';
      if (!isSummary) edit('num');
    } else if (c.key === 'pu' || c.key === 'risk') {
      el.className = 'px-1 text-center text-[11px]';
      el.style.color = 'var(--w-muted)';
      const cur = obj[c.key] || '';
      el.innerHTML = cur ? `<span class="w-badge-mini" style="${lvlStyles[cur] || 'background:#f1f5f9;color:#475569;'}">${escHtml(cur)}</span>` : '<span style="opacity:0.45">-</span>';
      if (!isSummary) {
        el.style.cursor = 'pointer'; el.title = 'Clique para alternar';
        el.onclick = (ev) => {
          ev.stopPropagation(); pushUndo();
          patchTaskCopies(obj.uid, { [c.key]: lvlOpts[(lvlOpts.indexOf(cur) + 1) % lvlOpts.length] });
          saveState(); render();
        };
      }
    } else if (c.key === 'tags') {
      el.className = 'px-1 truncate text-[11px]';
      el.style.color = 'var(--w-muted)';
      const tags = Array.isArray(obj.tags) ? obj.tags : [];
      el.innerHTML = tags.length ? tags.map(t => `<span class="w-tag-pill">${escHtml(t)}</span>`).join('') : '<span style="opacity:0.45">-</span>';
      el.title = tags.join(', ');
      if (!isSummary) edit('text', 'etiquetas');
    } else if (c.key === 'dur_wd') {
      el.className = 'px-1 text-center text-[11px] tabular-nums';
      el.style.color = 'var(--w-muted)';
      el.textContent = calcWorkingDays(effStart, effDue);
    } else if (c.key === 'dur_cd') {
      el.className = 'px-1 text-center text-[11px] tabular-nums';
      el.style.color = 'var(--w-muted)';
      el.textContent = calcCalendarDays(effStart, effDue);
    } else if (c.key === 'deps') {
      el.className = 'px-1 text-center truncate text-[11px]';
      el.style.color = 'var(--w-muted)';
      const deps = Array.isArray(obj.deps) ? obj.deps : [];
      const names = deps.map(id => nameByUidMap[id] || id);
      el.textContent = deps.length ? `${deps.length} (${names[0]})` : '-';
      el.title = names.join(' | ');
      if (!isSummary) { el.classList.add('w-edit-cell'); el.onclick = (ev) => { ev.stopPropagation(); startLinkMode(obj.uid); }; }
    }
    lp.appendChild(el);
  });
}
function pctBadge(pct, st, isLeaf) {
  let fillBg = 'rgba(99,102,241,0.18)', txtStyle = '';
  if (pct >= 100) { fillBg = 'rgba(34,197,94,0.28)'; txtStyle = 'color:#15803d;'; }
  else if (isLeaf && st === 'late') { fillBg = 'rgba(239,68,68,0.22)'; txtStyle = 'color:#b91c1c;'; }
  else if (pct > 0) { fillBg = 'rgba(79,70,229,0.22)'; txtStyle = 'color:#3730a3;'; }
  return `<span class="pct-pill st-pill" style="${txtStyle}"><span class="pct-fill" style="width:${pct}%;background:${fillBg}"></span><span class="pct-txt">${pct}%</span></span>`;
}
function taskCheckMarkup(task, status, name) {
  return `<button type="button" class="chk-btn gantt-task-check" aria-pressed="${Boolean(task.done)}"
    aria-label="Conclusão de ${escHtml(name)}" data-late="${status === 'late'}"></button>`;
}
function buildBarCell(r, it, lbl, days, minD, gridTpl, todayLine, barRects, isSum, pctVal) {
  const st = isSum ? (pctVal >= 100 ? 'done' : ((it.due && it.due < DATA.today) ? 'late' : 'open')) : itemStatus(it);
  r.innerHTML = `<div class="absolute inset-0 flex pointer-events-none">${gridTpl}</div>${todayLine}`;
  const sDate = parseYMD(it.start||it.due||it.comp_at), eDate = parseYMD(it.due||it.start||it.comp_at);
  let bL = 10, bR = 30, hasBar = false;
  if (sDate && eDate) {
    hasBar = true;
    const maxE = days[days.length-1];
    let lp, wp;
    if (eDate < minD) { lp = 4; wp = 48; }
    else {
      const sC = sDate < minD ? minD : sDate, eC = eDate > maxE ? maxE : eDate;
      lp = diffDays(minD, sC) * DAY_W + 2;
      wp = it.milestone ? 12 : Math.max(DAY_W - 4, (diffDays(sC, eC) + 1) * DAY_W - 4);
    }
    bL = lp; bR = lp + wp;
    if (isSum) {
      const gb = document.createElement('div'); gb.style.left = lp+'px'; gb.style.width = wp+'px';
      gb.style.background = it.sec ? 'var(--brand-navy)' : barBg(it, st);
      gb.className = 'absolute h-2 rounded z-10 opacity-85'; gb.title = `${lbl} (${fmtSpan(it.start, it.due)})`;
      if (viewScope === 'tree') {
        gb.classList.add('w-tree-summary-bar');
        gb.onclick = () => openTaskPanel(it.uid);
      }
      r.appendChild(gb);
      const ext = document.createElement('span'); ext.style.left = (bR + 8)+'px'; ext.style.color = 'var(--w-muted)';
      ext.className = 'bar-ext-lbl absolute text-[11px] whitespace-nowrap z-10 pointer-events-none'; ext.textContent = lbl;
      r.appendChild(ext);
    } else {
      const bar = document.createElement('div');
      bar.className = `g-bar absolute h-[15px] rounded-[3px] px-1 flex items-center font-semibold text-[11px] z-10 cursor-grab ${it.locked?'locked':''} ${it.milestone?'milestone':''}`;
      bar.style.background = barBg(it, st); bar.style.color = '#fff'; bar.title = `${lbl} (${fmtSpan(it.start, it.due)})`;
      if (eDate < minD) bar.textContent = '◂ ' + fmtGanttDate(it.due||it.start);
      else if (!it.milestone && sDate < minD) bar.textContent = '◂';
      bar.style.left = lp+'px'; if (!it.milestone) bar.style.width = wp+'px';
      if (viewScope === 'tree') {
        bar.dataset.task = it.uid;
        bar.onclick = ev => {
          if (!bar.dataset.dragged && !ev.target.closest('.g-bar-handle')) openTaskPanel(it.uid);
        };
      }
      if (!it.locked && !it.milestone && eDate >= minD) {
        const hl = document.createElement('div'); hl.className = 'g-bar-handle left'; hl.onpointerdown = ev => startDrag(ev, it, 'left', minD);
        const hr = document.createElement('div'); hr.className = 'g-bar-handle right'; hr.onpointerdown = ev => startDrag(ev, it, 'right', minD);
        bar.appendChild(hl); bar.appendChild(hr);
      }
      bar.onpointerdown = (ev) => {
        if (ev.target.classList.contains('g-bar-handle')) return;
        if (ev.button !== 0) return;
        delete bar.dataset.dragged;
        if (linkSourceId) {
          ev.stopPropagation();
          if (linkSourceId !== it.uid && !it.deps.includes(linkSourceId)) { pushUndo(); it.deps.push(linkSourceId); syncPeer(it); saveState(); }
          cancelLinkMode(); render(); return;
        }
        startDrag(ev, it, 'move', minD);
      };
      r.appendChild(bar);
      const ext = document.createElement('span'); ext.style.left = (bR + 8)+'px'; ext.style.color = 'var(--w-muted)';
      ext.className = 'bar-ext-lbl shiftable absolute text-[11px] whitespace-nowrap z-10 pointer-events-none'; ext.textContent = lbl; r.appendChild(ext);
      const dot = document.createElement('div'); dot.className = 'conn-dot'; dot.title = 'Conectar dependência';
      dot.style.left = Math.max(2, bL - 13) + 'px'; dot.onclick = (ev) => { ev.stopPropagation(); startLinkMode(it.uid); }; r.appendChild(dot);
    }
  } else if (!isSum) {
    const chip = document.createElement('span'); chip.style.left = '8px'; chip.style.color = 'var(--w-muted)'; chip.style.borderColor = 'var(--w-border)';
    chip.className = 'absolute text-[11px] border border-dashed rounded px-1.5 py-0.5 cursor-pointer z-10'; chip.textContent = '+ Agendar';
    chip.onclick = (ev) => { ev.stopPropagation(); saveTaskDates(it, DATA.today, DATA.today); };
    r.appendChild(chip); bR = 72;
  }
  if (!isSum) {
    const tools = document.createElement('div'); tools.className = 'g-bar-tools'; tools.style.left = (bR + 4) + 'px';
    const wb = document.createElement('button'); wb.className = 'wrench-btn w-ctrl px-1 py-0 rounded border text-[11px] cursor-pointer';
    wb.textContent = '🔧'; wb.title = 'Opções da tarefa'; wb.onclick = (ev) => { ev.stopPropagation(); openMenu(wb, it.uid); };
    tools.appendChild(wb); r.appendChild(tools);
  }
  if (hasBar) barRects[it.uid] = { rp: r, bL, bR };
}

function scrollToReference(behavior = 'smooth') {
  const scroll = document.querySelector('.gantt-scroll');
  const header = ganttHeader();
  const reference = header?.querySelector('[data-reference-day]');
  if (!reference) return;
  const left = reference.getBoundingClientRect().left - header.lastElementChild.getBoundingClientRect().left;
  const reduced = siteReduced();
  scroll.scrollTo({ left: left - DAY_W * 3, behavior: reduced ? 'instant' : behavior });
}

function buildCalendarWeekBand(days) {
  const band = document.createElement('div');
  band.className = 'w-calendar-band w-calendar-weeks';
  for (let start = 0; start < days.length;) {
    const week = isoWeek(days[start]);
    let end = start + 1;
    while (end < days.length && isoWeek(days[end]) === week) end++;
    const length = end - start;
    const cell = document.createElement('div');
    cell.className = 'w-calendar-period';
    cell.classList.toggle('w-calendar-period-short', length === 1);
    cell.style.width = `${length * DAY_W}px`;
    cell.title = `Semana ${week}`;
    const weekLabel = document.createElement('span');
    weekLabel.className = 'w-calendar-week-label';
    weekLabel.textContent = `S${week}`;
    cell.appendChild(weekLabel);
    const monthStart = days.slice(start, end).find(day => day.getDate() === 1) || (start === 0 ? days[start] : null);
    if (monthStart) {
      const monthLabel = document.createElement('span');
      const month = GANTT_MONTHS[monthStart.getMonth()];
      monthLabel.className = 'w-calendar-month-label';
      monthLabel.textContent = length === 1 ? month : `${month}/${String(monthStart.getFullYear()).slice(-2)}`;
      monthLabel.title = monthStart.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      cell.appendChild(monthLabel);
    }
    band.appendChild(cell);
    start = end;
  }
  return band;
}

function measureCalendarWeekLabels(header) {
  const origin = header.lastElementChild.getBoundingClientRect().left;
  return Array.from(header.querySelectorAll('.w-calendar-period'), period => {
    const bounds = period.getBoundingClientRect();
    const pad = period.classList.contains('w-calendar-period-short') ? 1 : 4;
    const start = bounds.left - origin;
    const week = period.firstElementChild;
    const month = week.nextElementSibling;
    return {
      start, end: bounds.right - origin, pad, week, month,
      weekWidth: week.getBoundingClientRect().width,
      weekOrigin: start + week.offsetLeft,
      monthWidth: month?.getBoundingClientRect().width || 0,
      monthOrigin: month ? start + month.offsetLeft : 0,
    };
  });
}

function fitCalendarWeekLabels(periods, visibleStart, visibleWidth) {
  const visibleEnd = visibleStart + visibleWidth;
  for (const { start, end, pad, week, month, weekWidth, weekOrigin, monthWidth, monthOrigin } of periods) {
    const left = Math.max(start, visibleStart) + pad;
    const right = Math.min(end, visibleEnd) - pad;
    const weekStart = Math.max(left, Math.min(weekOrigin, right - weekWidth));
    const weekFits = right - left >= weekWidth;
    const weekOffset = weekStart - weekOrigin;
    week.style.visibility = weekFits ? '' : 'hidden';
    week.style.translate = weekFits && weekOffset ? `${weekOffset}px 0` : '';
    if (month) {
      const monthStart = Math.min(monthOrigin, right - monthWidth);
      const monthFits = weekFits && monthStart >= weekStart + weekWidth + pad;
      const monthOffset = monthStart - monthOrigin;
      month.style.visibility = monthFits ? '' : 'hidden';
      month.style.translate = monthFits && monthOffset ? `${monthOffset}px 0` : '';
    }
  }
}

function buildImportedCalendarGrid(days, workload, recessStart) {
  const weekday = days[0].getDay();
  const week = DAY_W * 7;
  const weekend = DAY_W * 2;
  const saturdayOffset = ((6 - weekday + 7) % 7) * DAY_W;
  const mondayOffset = ((1 - weekday + 7) % 7) * DAY_W;
  const firstRecess = days.findIndex(day => toYMD(day) >= recessStart);
  const lastRecess = days.findLastIndex(day => toYMD(day) <= '2027-01-03');
  const layers = [
    `linear-gradient(90deg, var(--w-mon) 0 1px, transparent 1px) ${mondayOffset}px 0 / ${week}px 100% repeat-x`,
    `linear-gradient(90deg, var(--w-wknd) 0 ${weekend}px, transparent ${weekend}px) ${saturdayOffset}px 0 / ${week}px 100% repeat-x`
  ];
  if (workload) layers.unshift(`repeating-linear-gradient(90deg, transparent 0 ${DAY_W - 1}px, var(--divider) ${DAY_W - 1}px ${DAY_W}px)`);
  const recess = firstRecess >= 0 && lastRecess >= firstRecess
    ? `<div class="recess-bg" style="position:absolute;inset-block:0;left:${firstRecess * DAY_W}px;width:${(lastRecess - firstRecess + 1) * DAY_W}px"></div>`
    : '';
  return `<div style="position:absolute;inset:0;background:${layers.join(',')}">${recess}</div>`;
}

function render() {
  hideWorkloadTip();
  const inactive = ganttLinks.inactiveTaskIds(DATA.tree);
  syncPersonOptions(inactive);
  const q = ganttControl('wSearch').value.trim().toLowerCase();
  const pf = ganttControl('wPerson').value;
  const sf = ganttControl('wStatus').value;
  const filterKey = q || pf || sf ? JSON.stringify([q, pf, sf]) : '';
  if (treeFilterKey !== filterKey) {
    treeFilterKey = filterKey;
    collapsedSearchNodes.clear();
  }
  ganttControl('wFiltersBtn').toggleAttribute('data-filtered', Boolean(pf || sf));
  let total = 0, doneC = 0, lateC = 0;
  let treeRows = [], filtered = [], wlGroups = [], boundsItems = [], meta = {};

  if (viewScope === 'workload') {
    wlGroups = collectWorkloadGroups(inactive)
      .filter(g => !pf || g.person === pf)
      .map(g => ({
        person: g.person,
        items: g.items.filter(e => {
          const st = itemStatus(e.ref);
          if (sf && st !== sf) return false;
          if (q && !(e.fullTitle + ' ' + g.person).toLowerCase().includes(q)) return false;
          return true;
        })
      }))
      .filter(g => g.items.length > 0);
    wlGroups.forEach(g => g.items.forEach(e => {
      boundsItems.push(e.ref);
      if (e.isAbs) return;
      total++;
      const st = itemStatus(e.ref);
      if (st === 'done') doneC++;
      else if (st === 'late') lateC++;
    }));
  } else if (viewScope === 'tree') {
    const base = DATA.tree.filter(task => !inactive.has(task.uid));
    meta = computeTreeMeta(DATA.tree, inactive);
    const keep = new Set();
    if (!q && !pf && !sf) {
      base.forEach(n => keep.add(n.uid));
    } else {
      const mp = new Map(base.map(n => [n.uid, n]));
      base.forEach(n => {
        const m = meta[n.uid] || {};
        const st = n.done ? 'done' : ((m.due||m.start) && (m.due||m.start) < DATA.today ? 'late' : 'open');
        if ((pf && n.person !== pf) || (sf && (n.ch || st !== sf))) return;
        const path = [];
        for (let cur = n; cur; cur = mp.get(cur.pid)) path.push(cur);
        if (!q || path.some(node => `${node.name} ${node === n ? node.person : ''}`.toLowerCase().includes(q))) {
          path.forEach(node => keep.add(node.uid));
        }
      });
    }
    treeRows = base.filter(n => keep.has(n.uid));
    treeRows.forEach(n => {
      if (!n.ch) { total++; const st = itemStatus(n); if (st==='done') doneC++; else if (st==='late') lateC++; }
      const m = meta[n.uid] || {};
      boundsItems.push({ start: m.start, due: m.due, comp_at: n.ch ? '' : n.comp_at });
    });
  } else {
    filtered = DATA.sections
      .filter(s => !pf || s.person === pf)
      .map(s => ({ person: s.person, items: s.items.filter(it => !inactive.has(it.uid) && (!sf || itemStatus(it) === sf) && (!q || (it.label + ' ' + it.person).toLowerCase().includes(q))) }))
      .filter(s => s.items.length > 0);
    filtered.forEach(s => s.items.forEach(it => { total++; const st = itemStatus(it); if (st==='done') doneC++; else if (st==='late') lateC++; boundsItems.push(it); }));
  }
  ganttControl('wStats').textContent = `${total} ${total === 1 ? 'tarefa' : 'tarefas'} · ${doneC} concluídas · ${lateC} em atraso`;

  nameByUidMap = {};
  (DATA.tree || []).forEach(n => { if (n.uid) nameByUidMap[n.uid] = n.name; });
  (DATA.sections || []).forEach(s => s.items.forEach(it => { if (it.uid && !nameByUidMap[it.uid]) nameByUidMap[it.uid] = it.label; }));

  const workload = viewScope === 'workload';
  const chart = document.querySelector('.gantt-scroll');
  const tableWidth = workload ? wlLeftW : activeCols().reduce((total, column) => total + colWidths[column.key], 1);
  const minDays = Math.max(0, Math.ceil((chart.clientWidth - tableWidth) / DAY_W));
  const { minD, days } = getBounds(boundsItems, minDays);
  const totalW = days.length * DAY_W;
  const todayIdx = diffDays(minD, parseYMD(DATA.today));
  const root = document.getElementById('wRoot');
  root.innerHTML = '';

  const hdr = document.createElement('div');
  hdr.className = 'w-hdr flex items-stretch border-b sticky top-0 z-30 font-semibold text-[11px]';
  const hdrL = document.createElement('div');
  hdrL.className = 'w-cell-sticky w-col-grid sticky left-0 z-35 border-r shrink-0 items-center';
  activeCols().forEach((colDef, idx) => {
    const c = document.createElement('div');
    c.className = 'w-hdr-cell h-10 leading-10 truncate ' + (idx === 0 || colDef.align === 'left' ? 'px-2.5' : 'px-1 text-center');
    c.textContent = colDef.label;
    if (colDef.optLabel) c.title = colDef.optLabel;
    hdrL.appendChild(c);
    if (colDef.min === colDef.max) return;
    const res = document.createElement('div');
    res.className = 'w-col-resizer';
    res.title = 'Arraste para redimensionar · Duplo clique para restaurar padrão';
    res.onpointerdown = (ev) => startColResize(ev, colDef.key);
    res.ondblclick = (ev) => { ev.stopPropagation(); colWidths[colDef.key] = colDef.w; applyColWidths(); saveColWidths(); refreshDeps(); };
    c.appendChild(res);
  });
  const divider = document.createElement('div');
  const nameCol = COLS_DEF[0];
  const labelDivider = () => divider.setAttribute('aria-valuenow', String(colWidths.name));
  divider.className = 'w-col-resizer w-table-divider';
  divider.tabIndex = 0;
  divider.setAttribute('role', 'separator');
  divider.setAttribute('aria-orientation', 'vertical');
  divider.setAttribute('aria-label', 'Largura da tabela de tarefas');
  divider.setAttribute('aria-valuemin', String(nameCol.min));
  divider.setAttribute('aria-valuemax', String(nameCol.max));
  divider.title = 'Arraste para ajustar a tabela e o calendário · Duplo clique para restaurar';
  labelDivider();
  divider.onpointerdown = event => startColResize(event, 'name');
  divider.ondblclick = () => {
    colWidths.name = nameCol.w;
    applyColWidths(); saveColWidths(); refreshDeps(); labelDivider();
  };
  divider.onkeydown = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 16 : -16;
    colWidths.name = Math.max(nameCol.min, Math.min(nameCol.max, colWidths.name + step));
    applyColWidths(); saveColWidths(); refreshDeps(); labelDivider();
  };
  hdrL.appendChild(divider);
  const hdrR = document.createElement('div');
  hdrR.className = 'flex flex-col shrink-0'; hdrR.style.width = totalW + 'px';
  const dRow = document.createElement('div'); dRow.className = 'flex h-[22px]';
  days.forEach(d => {
    const isT = toYMD(d) === DATA.today, isMon = d.getDay() === 1;
    const isWeekend = d.getDay() === 0 || d.getDay() === 6;
    const el = document.createElement('div'); el.style.width = DAY_W + 'px';
    el.className = 'flex items-center justify-center shrink-0 text-[10px]' + (isMon ? ' border-l border-[var(--w-mon)]' : '');
    el.title = fmtGanttDate(toYMD(d));
    if (isT) { el.dataset.referenceDay = ''; el.classList.add('w-today-head'); }
    const dateClass = isT ? 'bg-[#f97316] text-white font-bold rounded-full px-1 leading-4' : isWeekend ? 'w-weekend-date' : '';
    el.innerHTML = `<span class="${dateClass}">${d.getDate()}</span>`;
    dRow.appendChild(el);
  });
  hdrR.append(buildCalendarWeekBand(days), dRow);

  const recessStart = DATA.today.slice(0,7) === '2026-12' ? '2026-12-17' : '9999-12-31';
  const gridTpl = DATA.sourceId ? buildImportedCalendarGrid(days, workload, recessStart) : days.map(d => {
    const ymd = toYMD(d), isWk = d.getDay()===0||d.getDay()===6, isRec = ymd >= recessStart && ymd <= '2027-01-03', isMon = d.getDay()===1;
    const dayStyle = isRec ? 'recess-bg' : isWk ? 'w-weekend-cell' : '';
    return `<div style="width:${DAY_W}px" class="h-full shrink-0 ${workload ? 'wl-grid-day' : ''} ${dayStyle} ${isMon ? 'border-l border-[var(--w-mon)]' : ''}"></div>`;
  }).join('');
  const todayLine = (todayIdx >= 0 && todayIdx < days.length) ? `<div style="left:${todayIdx * DAY_W + DAY_W/2}px" class="w-today-line" aria-hidden="true"></div>` : '';

  if (workload) {
    const oldDep = document.getElementById('wDepSvg'); if (oldDep) oldDep.remove();
    renderWorkload(root, wlGroups, days, minD, totalW, hdrR, gridTpl, todayLine);
    syncGanttScrollbar();
    if (taskPanel.open) updateTaskPanel();
    if (!wlGroups.length) {
      const message = document.createElement('p');
      message.className = 'wl-empty';
      message.textContent = 'Nenhum resultado para a busca ou os filtros.';
      root.appendChild(message);
    }
    return;
  }
  hdr.appendChild(hdrL); hdr.appendChild(hdrR); showGanttHeader(root, hdr);

  const barRects = {};
  const taskRows = [];
  if (viewScope === 'tree') {
    const ICON_COLS = ['#475569', '#2563eb', '#7c3aed', '#0284c7', '#d97706', '#db2777'];
    const RAIL_COLS = ['#94a3b8', '#60a5fa', '#a78bfa', '#38bdf8', '#f59e0b', '#f472b6'];
    const visible = [];
    const folded = treeFilterKey ? collapsedSearchNodes : collapsedNodes;
    const visibleParents = new Set(treeRows.map(node => node.pid));
    let skipDepth = null;
    treeRows.forEach(n => {
      if (skipDepth !== null) { if (n.depth > skipDepth) return; skipDepth = null; }
      visible.push(n);
      if (n.ch && folded.has(n.uid)) skipDepth = n.depth;
    });
    const railOpen = {};
    visible.forEach((n, vIdx) => {
      const isCol = n.ch && folded.has(n.uid);
      let isLast = true;
      for (let j = vIdx + 1; j < visible.length; j++) {
        if (visible[j].depth < n.depth) break;
        if (visible[j].depth === n.depth) { isLast = false; break; }
      }
      const hasVisChild = n.ch && !isCol && vIdx + 1 < visible.length && visible[vIdx + 1].depth > n.depth;
      const m = meta[n.uid] || {};
      const effS = n.ch ? m.start : n.start;
      const effD = n.ch ? m.due : n.due;
      const pctV = n.ch ? (m.pct ?? 0) : (n.done ? 100 : (n.pct || 0));
      const st = n.ch ? (pctV >= 100 ? 'done' : ((effD && effD < DATA.today) ? 'late' : 'open')) : itemStatus(n);

      const row = document.createElement('div');
      row.className = 'g-row w-task-row w-tree-row flex items-stretch border-b ' + (n.sec ? 'w-sec-row' : (n.ch ? 'w-parent-row' : '')) + (n.depth > 0 ? ' w-lvl-' + Math.min(n.depth, 5) : '');
      row.dataset.task = n.uid;
      row.oncontextmenu = event => {
        if (!event.target.closest('input')) openTreeMenu(event, n.uid);
      };
      const l = document.createElement('div');
      l.className = (n.sec ? 'w-group-row' : 'w-cell-sticky') + ' w-col-grid sticky left-0 z-20 border-r shrink-0 h-7 items-center';

      let paths = '';
      if (n.depth >= 1) {
        for (let d = 0; d < n.depth - 1; d++) {
          if (railOpen[d]) {
            const x = d * 18 + 9.5, c = RAIL_COLS[Math.min(d, RAIL_COLS.length - 1)];
            paths += `<line x1="${x}" y1="0" x2="${x}" y2="29" stroke="${c}" stroke-width="1"/>`;
          }
        }
        const pd = n.depth - 1, px = pd * 18 + 9.5, pc = RAIL_COLS[Math.min(pd, RAIL_COLS.length - 1)];
        paths += `<path d="M ${px} 0 V ${isLast ? 14.5 : 29} M ${px} 14.5 H ${px + 8}" fill="none" stroke="${pc}" stroke-width="1"/>`;
      }
      if (hasVisChild) {
        const selfX = n.depth * 18 + 9.5, dropC = RAIL_COLS[Math.min(n.depth, RAIL_COLS.length - 1)];
        paths += `<line x1="${selfX}" y1="21" x2="${selfX}" y2="29" stroke="${dropC}" stroke-width="1"/>`;
      }
      const rails = paths ? `<svg class="w-tree-svg" width="${(n.depth + 1) * 18}" height="29">${paths}</svg>` : '';
      if (n.depth >= 1) railOpen[n.depth - 1] = !isLast;

      const selfC = ICON_COLS[Math.min(n.depth, ICON_COLS.length - 1)];
      const lead = n.ch
        ? (visibleParents.has(n.uid) ? `<button type="button" class="w-tree-tog" aria-expanded="${!isCol}" aria-label="${isCol ? 'Expandir' : 'Recolher'} ${escHtml(n.name)}" style="color:${selfC};font-weight:700"><span class="w-caret-icon" aria-hidden="true">▸</span></button>` : '')
        : taskCheckMarkup(n, st, n.name);
      l.innerHTML = `
        <div class="w-tree-description relative pr-1.5 pl-1.5 flex items-center min-w-0 overflow-visible">${rails}<span class="w-node-slot" style="margin-left:${n.depth * 18}px">${lead}</span><button type="button" class="w-tree-task truncate ml-1.5" aria-haspopup="dialog" title="${escHtml(n.name)}">${escHtml(n.name)}${n.locked ? ' 🔒' : ''}</button></div>`;
      const taskButton = l.querySelector('.w-tree-task');
      taskButton.dataset.task = n.uid;
      taskButton.onclick = () => { treeMenuUid = n.uid; openTaskPanel(n.uid); };
      l.querySelector('.w-tree-description').onclick = event => {
        if (!event.target.closest('button')) taskButton.click();
      };

      let tg = null;
      if (n.ch) {
        const toggle = l.querySelector('.w-tree-tog');
        if (toggle) toggle.onclick = (ev) => {
          ev.stopPropagation();
          animateTree(() => {
            if (folded.has(n.uid)) folded.delete(n.uid);
            else folded.add(n.uid);
            render();
          });
          root.querySelector(`.w-node-slot:has(+ .w-tree-task[data-task="${CSS.escape(n.uid)}"]) .w-tree-tog`)?.focus({ preventScroll: true });
        };
      } else {
        tg = (ev) => { ev.stopPropagation(); pushUndo(); n.done = !n.done; n.comp_at = n.done ? DATA.today : ''; n.pct = n.done ? 100 : 0; syncPeer(n); saveState(); render(); };
        l.querySelector('.chk-btn').onclick = tg;
      }
      appendExtraCells(l, n, effS, effD, pctV, st, n.ch, m);
      const r = document.createElement('div');
      r.className = 'gantt-timeline relative shrink-0 h-7 flex items-center'; r.style.width = totalW + 'px';
      buildBarCell(r, n.ch ? { ...n, start: effS, due: effD, comp_at: '' } : n, n.name, days, minD, gridTpl, todayLine, barRects, n.ch, pctV);
      row.append(l, r);
      taskRows.push(row);
    });
  } else {
    filtered.forEach(sec => {
      const gRow = document.createElement('div');
      gRow.className = 'w-group-row flex items-stretch border-b font-semibold cursor-pointer';
      const isCol = collapsed.has(sec.person), secDone = sec.items.filter(i => i.done).length;
      const secPct = sec.items.length ? Math.round((secDone / sec.items.length) * 100) : 0;
      gRow.dataset.group = sec.person;
      gRow.onclick = () => animateTree(() => { if (collapsed.has(sec.person)) collapsed.delete(sec.person); else collapsed.add(sec.person); render(); });
      const gL = document.createElement('div');
      gL.className = 'w-group-row w-col-grid sticky left-0 z-20 border-r border-r-[var(--w-border)] shrink-0 h-7 items-center';
      gL.innerHTML = `<div class="px-2.5 truncate"><span class="w-group-caret" data-open="${!isCol}"><span class="w-caret-icon" aria-hidden="true">▸</span></span> ${escHtml(sec.person)} (${sec.items.length})</div>`;
      appendExtraCells(gL, { person: '', eh: 0, ah: 0, ec: 0, ac: 0, tags: [], deps: [] }, '', '', secPct, 'open', true, null, null);
      const gR = document.createElement('div'); gR.className = 'gantt-timeline relative shrink-0 h-7 flex items-center'; gR.style.width = totalW + 'px';
      gR.innerHTML = `<div class="absolute inset-0 flex pointer-events-none">${gridTpl}</div>${todayLine}`;
      let gMin = null, gMax = null;
      sec.items.forEach(it => { const s = parseYMD(it.start||it.due||it.comp_at), e = parseYMD(it.due||it.start||it.comp_at); if(s&&(!gMin||s<gMin)) gMin=s; if(e&&(!gMax||e>gMax)) gMax=e; });
      if (gMin && gMax) {
        const maxE = days[days.length-1], gs = gMin<minD?minD:(gMin>maxE?maxE:gMin), ge = gMax<minD?minD:(gMax>maxE?maxE:gMax);
        const gb = document.createElement('div'); gb.style.left = (diffDays(minD,gs)*DAY_W+2)+'px'; gb.style.width = Math.max(DAY_W-4,(diffDays(gs,ge)+1)*DAY_W-4)+'px';
        gb.style.background = 'var(--w-group-bar)'; gb.className = 'absolute h-1.5 rounded-full z-10'; gR.appendChild(gb);
      }
      gRow.append(gL, gR);
      taskRows.push(gRow);
      if (isCol) return;

      sec.items.forEach(it => {
        const st = itemStatus(it), pctV = it.done ? 100 : 0;
        const row = document.createElement('div'); row.className = 'g-row w-task-row flex items-stretch border-b';
        row.dataset.group = sec.person + '|' + (it.uid || it.id || it.label);
        const l = document.createElement('div');
        l.className = 'w-cell-sticky w-col-grid sticky left-0 z-20 border-r shrink-0 h-7 items-center';
        l.innerHTML = `
          <div class="px-2.5 flex items-center gap-1.5 min-w-0" title="${escHtml(it.label)}">
            ${taskCheckMarkup(it, st, it.label)}
            <span class="truncate">${escHtml(it.label)}${it.locked ? ' 🔒' : ''}</span>
          </div>`;
        const tog = (ev) => { ev.stopPropagation(); pushUndo(); it.done = !it.done; it.comp_at = it.done ? DATA.today : ''; syncPeer(it); saveState(); render(); };
        l.querySelector('.chk-btn').onclick = tog;
        appendExtraCells(l, it, it.start, it.due, pctV, st, false, null);
        const r = document.createElement('div'); r.className = 'gantt-timeline relative shrink-0 h-7 flex items-center'; r.style.width = totalW + 'px';
        buildBarCell(r, it, it.label.split(' - ').slice(0,2).join(' - '), days, minD, gridTpl, todayLine, barRects, false, pctV);
        row.append(l, r);
        taskRows.push(row);
      });
    });
  }

  const tasks = viewScope === 'tree' ? treeRows : filtered.flatMap(section => section.items);
  lastDependencies = tasks.flatMap(task => barRects[task.uid]
    ? (task.deps || []).filter(from => barRects[from]).map(from => [from, task.uid])
    : []);
  lastBarRects = barRects;
  // As linhas de dependência atravessam grupos e ficam atrás da coluna fixa.
  // Quando elas estão presentes, todas as linhas compartilham a mesma camada.
  if (!lastDependencies.length && taskRows.length > 72) {
    const groupSize = 24;
    for (let start = 0; start < taskRows.length; start += groupSize) {
      const rows = taskRows.slice(start, start + groupSize);
      const group = document.createElement('div');
      group.className = 'w-task-row-group';
      group.style.setProperty('--w-row-group-height', `${rows.length * 29}px`);
      group.append(...rows);
      root.appendChild(group);
    }
  } else {
    root.append(...taskRows);
  }
  syncGanttScrollbar();
  if (taskPanel.open) updateTaskPanel();
  requestAnimationFrame(refreshDeps);
}

function refreshDeps() {
  const root = document.getElementById('wRoot');
  document.getElementById('wDepSvg')?.remove();
  if (!root || !lastDependencies.length || viewScope === 'workload') return;
  const rects = {}, rr = root.getBoundingClientRect();
  for (const uid of new Set(lastDependencies.flat())) {
    const inf = lastBarRects[uid];
    const rp = inf.rp.getBoundingClientRect();
    rects[uid] = { left: rp.left - rr.left + inf.bL, right: rp.left - rr.left + inf.bR, y: rp.top - rr.top + rp.height / 2 };
  }
  drawDeps(root, rects, lastDependencies);
}

function syncPersonOptions(inactive = ganttLinks.inactiveTaskIds(DATA.tree)) {
  const sel = ganttControl('wPerson');
  const current = sel.value;
  const options = DATA.sections.map(section => {
    const count = section.items.filter(task => !inactive.has(task.uid)).length;
    return [section.person, `${section.person} (${count})`];
  });
  if (sel.options.length === options.length + 1 && options.every(([value, label], index) => sel.options[index + 1].value === value && sel.options[index + 1].textContent === label)) return;
  sel.replaceChildren(new Option('Todos', ''), ...options.map(([value, label]) => new Option(label, value)));
  if (options.some(([value]) => value === current)) sel.value = current;
}

function mountGanttHeader(frame) {
  const hostDocument = frame.ownerDocument;
  const modeBar = frame.parentElement.querySelector('[data-schedule-nav]');
  const focusedMode = modeBar?.contains(hostDocument.activeElement) ? hostDocument.activeElement : null;
  if (modeBar?.firstElementChild) {
    ganttControls.querySelector('.w-view-bar').append(modeBar.firstElementChild);
    modeBar.remove();
  }
  pinnedHead = hostDocument.createElement('div');
  pinnedHead.className = 'gantt-pinned-head';
  const shadow = pinnedHead.attachShadow({ mode: 'open' });
  window.parent.EscalaMotion?.applyTo(pinnedHead);
  for (const file of ['../../styles.css?v=20261211-30', 'gantt-utilitarios.css', 'gantt-semanal.css?v=20261211-27']) {
    const link = hostDocument.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL(file, window.location.href).href;
    shadow.append(link);
  }
  const controls = hostDocument.createElement('div');
  controls.className = 'gantt-week gantt-pinned-surface text-xs';
  pinnedCalendar = hostDocument.createElement('div');
  pinnedCalendar.className = 'gantt-pinned-calendar';
  const popovers = ['wFilters', 'wColsMenu', 'wOptions'].map(id => document.getElementById(id));
  controls.append(ganttControls, pinnedCalendar, ...popovers);
  shadow.append(controls);
  const actions = new Map([
    ["setScope('tree')", () => setScope('tree')],
    ["setScope('person')", () => setScope('person')],
    ["setScope('workload')", () => setScope('workload')],
    ['showGanttTemplate()', showGanttTemplate],
    ['toggleWlMetric()', toggleWlMetric], ['scrollToReference()', () => scrollToReference()],
    ['undo()', undo], ['cancelLinkMode()', cancelLinkMode], ['expandAll(false)', () => expandAll(false)],
    ['expandAll(true)', () => expandAll(true)], ['expandTreeLevel(false)', () => expandTreeLevel(false)],
    ['expandTreeLevel(true)', () => expandTreeLevel(true)], ['resetEdits()', resetEdits]
  ]);
  controls.querySelectorAll('button[onclick]').forEach(button => {
    const action = actions.get(button.getAttribute('onclick'));
    button.removeAttribute('onclick');
    button.onclick = action || null;
  });
  frame.before(pinnedHead);
  focusedMode?.focus({ preventScroll: true });
}

(function init() {
  const frame = window.frameElement;
  if (frame) {
    mountGanttHeader(frame);
    const teamLink = teamPicker.querySelector('#wTeamLink');
    teamLink.href = new URL('../../admin.html?privado=1#/equipe', window.location.href).href;
    teamLink.target = '_self';
    frame.parentElement.append(taskPanel, teamPicker);
  }
  applyColWidths();
  ganttControl('wBtnTemplate').hidden = !DATA.tree.some(node => node.sec && /^template\s*:?$/i.test(node.name.trim()));
  ganttControl('wReferenceLabel').textContent = `Referência (${fmtGanttDate(DATA.today)})`;
  renderColsMenu();
  ganttControls.querySelectorAll('.w-toolbar [popovertarget]').forEach(button => {
    const panel = button.popoverTargetElement;
    panel.addEventListener('beforetoggle', event => {
      if (event.newState !== 'open') return;
      const anchor = button.getBoundingClientRect();
      const host = button.ownerDocument.defaultView;
      const panelWidth = parseFloat(host.getComputedStyle(panel).width);
      panel.style.left = Math.max(8, Math.min(anchor.left, host.innerWidth - panelWidth - 8)) + 'px';
      panel.style.top = anchor.bottom + 5 + 'px';
    });
  });
  const sel = ganttControl('wPerson');
  ganttControl('wSearch').addEventListener('input', render);
  sel.addEventListener('change', render);
  ganttControl('wStatus').addEventListener('change', render);
  const panel = taskPanel;
  const menu = document.getElementById('wTreeMenu');
  const calendar = document.getElementById('wCalendar');
  teamPicker.addEventListener('beforetoggle', event => {
    if (event.newState === 'closed') ownerEdit?.anchor.setAttribute('aria-expanded', 'false');
  });
  taskPanel.querySelector('#wlTaskOwnerButton').onclick = event => {
    const task = getPanelTask(taskDetailsUid);
    if (task && !task.entry.ref.ch) openTeamPicker(event.currentTarget, task.editItem);
  };
  teamPicker.onclick = event => {
    const button = event.target.closest('[data-person]');
    if (!button) return;
    const { item, anchor, people } = ownerEdit;
    const person = people.find(member => member.id === button.dataset.person);
    teamPicker.hidePopover();
    if ((item.personId || '') !== button.dataset.person) {
      pushUndo();
      setTaskOwner(item, person?.name || '');
      saveState(); render();
    }
    if (anchor.isConnected) anchor.focus({ preventScroll: true });
    else document.querySelector(`.w-tree-row[data-task="${CSS.escape(item.uid)}"] [data-field="resp"]`)?.focus({ preventScroll: true });
  };
  calendar.addEventListener('beforetoggle', event => {
    if (event.newState === 'closed') calendarEdit?.cell.setAttribute('aria-expanded', 'false');
  });
  menu.onclick = event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    menu.hidePopover();
    runTreeAction(action);
  };
  calendar.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.month) {
      calendarEdit.month.setMonth(calendarEdit.month.getMonth() + Number(button.dataset.month));
      renderCellCalendar();
    } else if (button.id === 'wCalendarClear' || button.dataset.date) commitCalendarDate(button.dataset.date || '');
  };
  const hideGridPopovers = (includeTeamPicker = true) => {
    if (menu.matches(':popover-open')) menu.hidePopover();
    if (calendar.matches(':popover-open')) calendar.hidePopover();
    if (includeTeamPicker && teamPicker.matches(':popover-open')) teamPicker.hidePopover();
  };
  taskPanel.querySelector('#wlTaskClose').onclick = () => panel.close();
  taskPanel.querySelector('#wlTaskLocate').onclick = locateGanttTask;
  const renameButton = taskPanel.querySelector('#wlTaskRename');
  const renameForm = taskPanel.querySelector('#wlTaskRenameForm');
  const finishRename = () => {
    setTaskRenameMode(false);
    renameButton.focus();
  };
  renameButton.onclick = () => setTaskRenameMode(true);
  const renameCancel = taskPanel.querySelector('#wlTaskRenameCancel');
  renameCancel.onpointerdown = event => event.preventDefault();
  renameCancel.onclick = finishRename;
  const commitRename = () => {
    if (renameForm.hidden) return;
    const title = ganttLinks.taskName(renameForm.elements.title.value);
    if (title && title !== taskPanel.querySelector('#wlTaskName').textContent) renamePanelTask(taskDetailsUid, title);
    setTaskRenameMode(false);
  };
  renameForm.onsubmit = event => { event.preventDefault(); commitRename(); renameButton.focus(); };
  renameForm.elements.title.onblur = event => { if (event.relatedTarget !== renameCancel) commitRename(); };
  const datesForm = taskPanel.querySelector('#wlTaskDates');
  const datesFeedback = taskPanel.querySelector('#wlTaskDatesFeedback');
  taskPanel.querySelector('#wlTaskEditDates').onclick = () => {
    const open = datesForm.hidden;
    toggleTaskEditor('wlTaskEditDates', 'wlTaskDates', open);
    if (open) datesForm.elements.start.focus();
  };
  const addForm = taskPanel.querySelector('#wlTaskAdd');
  const addFeedback = taskPanel.querySelector('#wlTaskAddFeedback');
  addForm.oninput = () => { addFeedback.textContent = ''; };
  taskPanel.querySelector('#wlTaskShowAdd').onclick = () => {
    const open = addForm.hidden;
    toggleTaskEditor('wlTaskShowAdd', 'wlTaskAdd', open);
    if (open) addForm.elements.title.focus();
  };
  datesForm.oninput = () => { datesFeedback.textContent = ''; };
  const commitPanelDates = () => {
    const selected = getPanelTask(taskDetailsUid);
    if (!selected || !canEditTaskDates(selected.entry.ref)) return;
    const start = datesForm.elements.start.value;
    const due = datesForm.elements.due.value;
    if (start === (selected.editItem.start || '') && due === (selected.editItem.due || '')) return;
    const saved = saveTaskDates(selected.editItem, start, due);
    datesFeedback.dataset.error = String(!saved);
    datesFeedback.textContent = saved ? 'Datas salvas' : 'O prazo deve ser igual ou posterior ao início.';
  };
  datesForm.addEventListener('focusout', event => { if (!datesForm.contains(event.relatedTarget)) commitPanelDates(); });
  datesForm.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); commitPanelDates(); } };
  panel.addEventListener('close', () => {
    if (panel.open) return;
    if (viewScope === taskDetailsScope) {
      const selector = viewScope === 'tree' ? '.w-tree-task' : '.wl-bar';
      document.querySelector(`${selector}[data-task="${CSS.escape(taskDetailsUid || '')}"]`)?.focus({ preventScroll: true });
    }
    taskDetailsUid = null;
    teamPicker.hidePopover();
    hideWorkloadTip();
  });
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (!renameForm.hidden) finishRename();
    else panel.close();
  });
  const commitSubtask = () => {
    const selected = getPanelTask(taskDetailsUid);
    const title = ganttLinks.taskName(addForm.elements.title.value);
    if (!selected || selected.entry.isAbs || taskPanel.querySelector('#wlTaskShowAdd').hidden || !title) return;
    const kind = taskPanel.querySelector('#wlTaskShowAdd').dataset.kind;
    if (kind !== 'checklist') {
      const parent = treePlacement(taskDetailsUid);
      if (!parent) return;
      const phases = window.parent.EscalaGanttFases;
      const stages = kind === 'phase' ? phases.projectStages(BASE_DATA.tree) : [];
      const stage = kind === 'phase' ? phases.stageFor(stages, title) : null;
      const matches = kind === 'phase' && parent.tree.some(task => task.pid === parent.node.uid &&
        (stage ? phases.stageFor(stages, task.name) === stage : phases.phaseKey(task.name) === phases.phaseKey(title)));
      if (matches) {
        addFeedback.textContent = 'Essa fase já está na lista. Use o controle da própria fase.';
        return;
      }
      pushUndo();
      appendScheduleBranch(parent, stage?.name || title, { phase: kind === 'phase', stage });
      markScheduleParents(parent.node);
      saveState();
      addForm.reset();
      render();
      return;
    }
    pushUndo();
    (selected.editItem.workloadSubtasks ??= []).push({ title, done: false });
    saveState();
    addForm.reset();
    updateTaskPanel();
  };
  addForm.onsubmit = event => { event.preventDefault(); commitSubtask(); };
  addForm.elements.title.onblur = commitSubtask;
  const noteInput = taskPanel.querySelector('#wlTaskNote').elements.note;
  noteInput.onblur = () => {
    const item = getPanelTask(taskDetailsUid)?.editItem;
    if (!item) return;
    const note = noteInput.value.trim();
    if ((item.workloadNote || '') !== note) {
      pushUndo();
      item.workloadNote = note;
      saveState();
      taskPanel.querySelector('#wlTaskFeedback').textContent = 'Nota atualizada';
    }
  };
  document.querySelector('.gantt-scroll').addEventListener('scroll', () => { hideWorkloadTip(); hideGridPopovers(); }, { passive: true });
  document.addEventListener('click', (e) => {
    const m = document.getElementById('wCtx');
    if (!m.classList.contains('hidden') && !m.contains(e.target) && !e.target.closest('.wrench-btn')) m.classList.add('hidden');
    if (teamPicker.matches(':popover-open') && !ownerEdit?.anchor.contains(e.target) && !teamPicker.contains(e.target)) teamPicker.hidePopover();
  });
  document.addEventListener('keydown', (e) => {
    if (viewScope === 'tree' && !panel.open && !e.target.matches('input, textarea, select')) {
      const row = e.target.closest('.w-tree-row');
      if (row && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) {
        openTreeMenu(e, row.dataset.task);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && copiedTreeBranch && (row || treeMenuUid)) {
        e.preventDefault();
        if (row) treeMenuUid = row.dataset.task;
        menu.hidePopover();
        runTreeAction('paste');
        return;
      }
    }
    if (e.key === 'Escape' && !document.querySelector('#wHoursDialog[open], .site-action-dialog[open]')) {
      hideWorkloadTip();
      if (panel.open) {
        if (!renameForm.hidden) { finishRename(); return; }
        panel.close();
        return;
      }
    }
    if (document.querySelector('dialog[open]') || e.target.matches('input, textarea')) return;
    if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z') { e.preventDefault(); undo(); }
    else if (e.key==='Escape') {
      document.getElementById('wCtx').classList.add('hidden');
      cancelLinkMode();
    }
  });
  render();
  scrollToReference('instant');
  let lastWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    const width = window.innerWidth;
    if (width !== lastWidth) {
      const nextLayout = compactViewport.matches ? compactLayout : wideLayout;
      if (nextLayout !== layout) {
        layout = nextLayout;
        Object.assign(COLS_DEF[0], { w: layout.nameWidth, max: layout.nameMax });
        colWidths = loadColWidths();
        visibleCols = loadVisCols();
        wlLeftW = loadWorkloadWidth();
        applyColWidths();
        renderColsMenu();
      }
      render();
    }
    lastWidth = width;
    if (panel.open) measureTaskPanel();
  });
  if (frame) {
    const shell = document.querySelector('.w-shell');
    const chart = document.querySelector('.gantt-scroll');
    const scrollbar = frame.nextElementSibling?.querySelector('.gantt-horizontal-scroll');
    const events = new AbortController();
    const siteHeader = frame.ownerDocument.querySelector('.site-header');
    // O iframe precisa comecar num pixel inteiro: em meio pixel o navegador desenha o Gantt
    // inteiro "entre pixels" e os textos ficam borrados. Compensa a sobra com margem no topo.
    // Vale tambem para a faixa fixa (abas, busca, colunas), que fica logo acima do iframe.
    const snapTop = (el) => {
      const applied = parseFloat(el.style.marginTop) || 0;
      const top = el.getBoundingClientRect().top + el.ownerDocument.defaultView.scrollY - applied;
      // O layout trabalha em 1/64 de pixel: a compensacao usa essa mesma grade para fechar exata.
      const fix = Math.round((Math.ceil(top - 0.001) - top) * 64) / 64;
      const next = fix > 0 ? `${fix}px` : '';
      if (el.style.marginTop !== next) el.style.marginTop = next;
    };
    const snapFrame = () => {
      if (!pinnedHead.classList.contains('is-joined')) snapTop(pinnedHead);
      snapTop(frame);
    };
    const fitFrame = () => { frame.style.height = `${Math.ceil(shell.getBoundingClientRect().height)}px`; snapFrame(); };
    const observer = new ResizeObserver(fitFrame);
    observer.observe(shell);
    fitFrame();
    const joinGlass = () => {
      const siteHeight = siteHeader?.offsetHeight || 0;
      const joined = pinnedHead.getBoundingClientRect().top <= siteHeight + 0.5;
      pinnedHead.classList.toggle('is-joined', joined);
      siteHeader?.classList.toggle('is-joined', joined);
    };
    const updateHeaderLayout = () => {
      const siteHeight = siteHeader?.offsetHeight || 0;
      pinnedHead.style.setProperty('--gantt-pinned-top', `${siteHeight}px`);
      measureTaskPanel();
      joinGlass();
      snapFrame();
    };
    const panelObserver = new ResizeObserver(updateHeaderLayout);
    if (siteHeader) panelObserver.observe(siteHeader);
    panelObserver.observe(pinnedHead);
    if (frame.nextElementSibling) panelObserver.observe(frame.nextElementSibling);
    updateHeaderLayout();
    if (scrollbar) {
      chart.classList.add('has-fixed-scrollbar');
      const bar = scrollbar.parentElement;
      const root = document.getElementById('wRoot');
      let syncedLeft;
      let measuredHeader;
      let measuredHeight;
      let weekLabels = [];
      let timelineViewport = 0;
      const followChart = (force = false) => {
        const left = chart.scrollLeft;
        if (!force && left === syncedLeft) return;
        syncedLeft = left;
        if (scrollbar.scrollLeft !== left) scrollbar.scrollLeft = left;
        if (pinnedCalendar.scrollLeft !== left) pinnedCalendar.scrollLeft = left;
        pinnedCalendar.style.setProperty('--gantt-pinned-scroll', `${left}px`);
        fitCalendarWeekLabels(weekLabels, left, timelineViewport);
      };
      syncGanttScrollbar = () => {
        const header = ganttHeader();
        if (!header?.lastElementChild) return;
        const tableWidth = header.firstElementChild.offsetWidth;
        const timelineWidth = header.lastElementChild.offsetWidth;
        const headerHeight = header.offsetHeight;
        if (header !== measuredHeader || headerHeight !== measuredHeight) {
          weekLabels = measureCalendarWeekLabels(header);
          measuredHeader = header;
          measuredHeight = headerHeight;
        }
        timelineViewport = pinnedCalendar.clientWidth - tableWidth;
        root.style.minWidth = `${tableWidth + timelineWidth}px`;
        const max = Math.max(0, tableWidth + timelineWidth - chart.clientWidth);
        const frameRect = frame.getBoundingClientRect();
        const chartRect = chart.getBoundingClientRect();
        const pageRight = frame.ownerDocument.body.getBoundingClientRect().right;
        const right = Math.max(0, pageRight - frameRect.left - chartRect.right);
        const left = Math.min(frameRect.left + chartRect.left + tableWidth, pageRight - right - 44);
        bar.style.setProperty('--gantt-scroll-left', `${Math.max(0, left)}px`);
        bar.style.setProperty('--gantt-scroll-right', `${right}px`);
        scrollbar.firstElementChild.style.width = `${scrollbar.clientWidth + max}px`;
        followChart(true);
      };
      scrollbar.addEventListener('scroll', () => {
        const left = scrollbar.scrollLeft;
        if (left === syncedLeft) return;
        chart.scrollLeft = left;
        followChart(true);
      }, { passive: true, signal: events.signal });
      chart.addEventListener('scroll', () => followChart(), { passive: true, signal: events.signal });
      const scrollObserver = new ResizeObserver(syncGanttScrollbar);
      scrollObserver.observe(chart);
      scrollObserver.observe(root);
      scrollObserver.observe(pinnedHead);
      syncGanttScrollbar();
      scrollToReference('instant');
      const linkedTask = new URLSearchParams(window.parent.location.search).get('tarefa');
      if (linkedTask) requestAnimationFrame(() => revealGanttTask(linkedTask, true));
      window.addEventListener('pagehide', () => { scrollObserver.disconnect(); syncGanttScrollbar = () => {}; }, { once: true });
    }
    requestAnimationFrame(() => frame.classList.add('is-ready'));
    window.parent.addEventListener('scroll', () => {
      joinGlass();
      if (panel.open) positionTaskPanel();
      hideWorkloadTip();
      hideGridPopovers(ownerEdit?.anchor.ownerDocument === document);
    }, { passive: true, signal: events.signal });
    window.addEventListener('pagehide', () => {
      observer.disconnect(); panelObserver.disconnect(); events.abort(); taskPanel.remove(); teamPicker.remove(); pinnedHead.remove();
      siteHeader?.classList.remove('is-joined');
    }, { once: true });
  }
})();
