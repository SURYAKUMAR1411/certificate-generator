// ── bulk.js ── Bulk Certificate Generator with Live Preview ──

// ─────────────────────────────────────────────────
// STATE
// ─────────────────────────────────────────────────
let bulkState = {
  templateDataURL: null,
  templateNaturalW: 1056,
  templateNaturalH: 748,
  participants: [],
  columns: [],
  columnMapping: { name: '', college_name: '', prize: '', email: '' },
  generatedBlobs: [],

  // Preview participant index
  previewIdx: 0,

  // Active draggable element: 'name' | 'college' | 'prize'
  activeEl: 'name',

  // Per-element settings
  elements: {
    name: {
      xPct: 50, yPct: 50,          // position as % of canvas
      fontFamily: "'Playfair Display', serif",
      fontSize: 42,
      color: '#1a1714',
      bold: true, italic: false, underline: false,
      align: 'center',
      opacity: 1,
      visible: true,
    },
    college: {
      xPct: 50, yPct: 58,
      fontFamily: "'DM Sans', sans-serif",
      fontSize: 22,
      color: '#5a5449',
      bold: false, italic: false, underline: false,
      align: 'center', opacity: 1, visible: true,
    },
    prize: {
      xPct: 50, yPct: 42,
      fontFamily: "'Playfair Display', serif",
      fontSize: 24,
      color: '#c9622f',
      bold: true, italic: false, underline: false,
      align: 'center', opacity: 1, visible: true,
    },
  },
};

// Drag state
let drag = {
  active: false,
  elKey: null,
  startClientX: 0,
  startClientY: 0,
  startXPct: 0,
  startYPct: 0,
};

// Template image (preloaded)
let bgImg = null;

// ─────────────────────────────────────────────────
// INIT
// ─────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  initFontAndColor();
  setupDragZone(document.getElementById('bulkTemplateUpload'), f => handleBulkTemplateFile(f));
  setupDragZone(document.getElementById('bulkListUpload'), f => handleListFile(f));
  initKeyboard();
});

function initFontAndColor() {
  const el = bulkState.elements[bulkState.activeEl];
  renderFontSelector('bulkFontFamilyGroup', el.fontFamily, font => {
    bulkState.elements[bulkState.activeEl].fontFamily = font;
    refreshLivePreview();
  });
  renderColorSwatches('bulkColorSwatches', el.color, color => {
    bulkState.elements[bulkState.activeEl].color = color;
    refreshLivePreview();
  });
  syncPanelToActive();
}

// ─────────────────────────────────────────────────
// STEP MANAGEMENT
// ─────────────────────────────────────────────────
function setStep(step) {
  document.querySelectorAll('.step').forEach(s => {
    const n = +s.dataset.step;
    s.classList.remove('active', 'completed');
    if (n < step) s.classList.add('completed');
    if (n === step) s.classList.add('active');
  });
  ['step2Panel', 'step3Panel'].forEach((id, i) => {
    const panel = document.getElementById(id);
    if (!panel) return;
    const threshold = i + 2; // step2 unlocks at step>=2, step3 at step>=3
    const unlock = step >= threshold;
    panel.style.opacity = unlock ? '1' : '0.5';
    panel.style.pointerEvents = unlock ? 'auto' : 'none';
  });
}

// ─────────────────────────────────────────────────
// TEMPLATE UPLOAD
// ─────────────────────────────────────────────────
function handleBulkTemplate(event) {
  const file = event.target.files[0];
  if (file) handleBulkTemplateFile(file);
}

async function handleBulkTemplateFile(file) {
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) { showToast('File too large. Max 20MB.', 'error'); return; }
  showToast('Loading template...', 'info', 1500);
  try {
    let dataURL = file.type === 'application/pdf' ? await bulkPdfToImage(file) : await fileToDataURL(file);
    bulkState.templateDataURL = dataURL;

    bgImg = await loadImage(dataURL);
    bulkState.templateNaturalW = bgImg.naturalWidth || 1056;
    bulkState.templateNaturalH = bgImg.naturalHeight || 748;

    document.getElementById('bulkTemplatePreview').src = dataURL;
    document.getElementById('templatePreviewWrap').style.display = 'block';
    document.getElementById('bulkTemplateUpload').style.display = 'none';
    document.getElementById('templateFileChip').innerHTML = buildFileChip(file, 'removeTemplate()');

    setStep(2);
    showToast('Template loaded!', 'success');
    refreshLivePreview();
  } catch (e) {
    console.error(e);
    showToast('Failed to load template.', 'error');
  }
}

function removeTemplate() {
  bulkState.templateDataURL = null; bgImg = null;
  document.getElementById('templatePreviewWrap').style.display = 'none';
  document.getElementById('bulkTemplateUpload').style.display = '';
  document.getElementById('bulkTemplateFile').value = '';
  setStep(1);
}

async function bulkPdfToImage(file) {
  if (!window.pdfjsLib) {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  const ab = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: ab }).promise;
  const page = await pdf.getPage(1);
  const vp = page.getViewport({ scale: 2 });
  const canvas = document.createElement('canvas');
  canvas.width = vp.width; canvas.height = vp.height;
  await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
  return canvas.toDataURL('image/png');
}

// ─────────────────────────────────────────────────
// LIST UPLOAD
// ─────────────────────────────────────────────────
function handleListUpload(event) {
  const file = event.target.files[0];
  if (file) handleListFile(file);
}

async function handleListFile(file) {
  if (!file) return;
  showToast('Reading participant list...', 'info', 2000);
  try {
    const ext = file.name.split('.').pop().toLowerCase();
    let result;
    if (ext === 'xlsx' || ext === 'xls') result = await parseExcel(file);
    else if (ext === 'csv') result = await parseCSV(file);
    else if (ext === 'txt') result = await parseTXT(file);
    else if (ext === 'pdf') result = await parsePDFText(file);
    else { showToast('Unsupported file type.', 'error'); return; }

    if (!result.participants.length) { showToast('No participants found.', 'warning'); return; }

    bulkState.participants = result.participants;
    bulkState.columns = result.columns;
    bulkState.generatedBlobs = [];
    bulkState.previewIdx = 0;

    // Auto-map columns
    autoMapColumns();

    document.getElementById('listFileChip').style.display = 'block';
    document.getElementById('listFileChip').innerHTML = buildFileChip(file, 'clearParticipants()', `${result.participants.length} participants`);
    document.getElementById('bulkListUpload').style.display = 'none';

    setStep(3);
    renderMappingUI();
    showPreviewAdjustView();
    updateCountBadge();
    renderParticipantTable();

    document.getElementById('generateAllBtn').disabled = false;
    document.getElementById('tabParticipantCount').textContent = result.participants.length;
    document.getElementById('participantSubtitle').textContent = `${result.participants.length} participants · ${result.columns.join(', ')}`;
    document.getElementById('generateCTA').style.display = 'flex';
    document.getElementById('ctaTitle').textContent = `${result.participants.length} participants ready`;
    document.getElementById('ctaSubtitle').textContent = 'Adjust text placement above, then generate all certificates.';

    refreshLivePreview();
    showToast(`${result.participants.length} participants loaded!`, 'success');
  } catch (e) {
    console.error(e);
    showToast('Failed to read file: ' + e.message, 'error');
  }
}

function autoMapColumns() {
  const cols = bulkState.columns;
  const normalize = s => s.toLowerCase().replace(/[\s_\-]/g, '');
  const placeholders = ['name', 'college_name', 'prize', 'email', 'department'];
  placeholders.forEach(ph => {
    const found = cols.find(c => normalize(c) === normalize(ph)) ||
                  cols.find(c => normalize(c).includes(normalize(ph))) || '';
    bulkState.columnMapping[ph] = found;
  });
}

// ─────────────────────────────────────────────────
// PARSERS
// ─────────────────────────────────────────────────
async function parseExcel(file) {
  if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
  const ab = await file.arrayBuffer();
  const wb = XLSX.read(ab, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
  if (!rows.length) throw new Error('Excel is empty');
  return { participants: rows, columns: Object.keys(rows[0]) };
}

async function parseCSV(file) {
  const text = await file.text();
  const lines = text.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
  const participants = lines.slice(1).filter(l => l.trim()).map(l => {
    const vals = l.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
    const row = {};
    headers.forEach((h, i) => { row[h] = vals[i] || ''; });
    return row;
  });
  return { participants, columns: headers };
}

async function parseTXT(file) {
  const text = await file.text();
  const lines = text.trim().split('\n').map(l => l.trim()).filter(Boolean);
  return { participants: lines.map(l => ({ name: l })), columns: ['name'] };
}

async function parsePDFText(file) {
  if (!window.pdfjsLib) {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  const ab = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: ab }).promise;
  let allText = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    allText += tc.items.map(t => t.str).join('\n');
  }
  const lines = allText.split('\n').map(l => l.trim()).filter(Boolean);
  return { participants: lines.map(l => ({ name: l })), columns: ['name'] };
}

// ─────────────────────────────────────────────────
// COLUMN MAPPING UI
// ─────────────────────────────────────────────────
function renderMappingUI() {
  const container = document.getElementById('mappingContainer');
  const placeholders = ['name', 'college_name', 'prize', 'email'];
  container.innerHTML = '';
  placeholders.forEach(ph => {
    const row = document.createElement('div');
    row.style.cssText = 'display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px;margin-bottom:8px;';
    const matched = bulkState.columnMapping[ph] || '';
    row.innerHTML = `
      <div style="font-size:11px;font-weight:700;padding:5px 8px;background:var(--accent-light);color:var(--accent);border-radius:6px;text-align:center;">${ph}</div>
      <div style="color:var(--ink-3);font-size:12px;">→</div>
      <select class="select" style="font-size:12px;padding:5px 8px;" onchange="bulkState.columnMapping['${ph}']=this.value;refreshLivePreview()">
        <option value="">— skip —</option>
        ${bulkState.columns.map(c => `<option value="${c}" ${c === matched ? 'selected' : ''}>${c}</option>`).join('')}
      </select>
    `;
    container.appendChild(row);
  });
}

// ─────────────────────────────────────────────────
// VIEWS
// ─────────────────────────────────────────────────
function showPreviewAdjustView() {
  document.getElementById('bulkEmptyState').style.display = 'none';
  document.getElementById('previewAdjustView').style.display = 'block';
  document.getElementById('generationView').style.display = 'none';
  document.getElementById('previewGridView').style.display = 'none';
  renderElementSelector();
}

function switchTab(tab) {
  const isPreview = tab === 'preview';
  document.getElementById('tabBtnPreview').classList.toggle('active', isPreview);
  document.getElementById('tabBtnParticipants').classList.toggle('active', !isPreview);
  document.getElementById('tabPreviewContent').style.display = isPreview ? 'block' : 'none';
  document.getElementById('tabParticipantsContent').style.display = isPreview ? 'none' : 'block';
}

function clearParticipants() {
  bulkState.participants = []; bulkState.columns = [];
  bulkState.generatedBlobs = []; bulkState.previewIdx = 0;
  document.getElementById('listFileChip').style.display = 'none';
  document.getElementById('bulkListUpload').style.display = '';
  document.getElementById('bulkListFile').value = '';
  document.getElementById('bulkEmptyState').style.display = 'flex';
  document.getElementById('previewAdjustView').style.display = 'none';
  document.getElementById('generateAllBtn').disabled = true;
  document.getElementById('downloadZipBtn').disabled = true;
  updateCountBadge();
  setStep(2);
}

function backToPreview() {
  document.getElementById('previewGridView').style.display = 'none';
  document.getElementById('generationView').style.display = 'none';
  showPreviewAdjustView();
  refreshLivePreview();
}

function updateCountBadge() {
  const badge = document.getElementById('countBadge');
  const n = bulkState.participants.length;
  badge.style.display = n > 0 ? 'inline-flex' : 'none';
  badge.textContent = `${n} participants`;
}

// ─────────────────────────────────────────────────
// ELEMENT SELECTOR (name / college / prize)
// ─────────────────────────────────────────────────
function renderElementSelector() {
  const section = document.getElementById('elSelectorSection');
  const container = document.getElementById('elSelector');
  const p = bulkState.participants[0] || {};

  const elKeys = [];
  const nameCol = bulkState.columnMapping['name'] || 'name';
  const collegeCol = bulkState.columnMapping['college_name'];
  const prizeCol = bulkState.columnMapping['prize'];

  if (nameCol) elKeys.push({ key: 'name', label: '👤 Name' });
  if (collegeCol && p[collegeCol]) elKeys.push({ key: 'college', label: '🏛 College' });
  if (prizeCol && p[prizeCol]) elKeys.push({ key: 'prize', label: '🏆 Prize' });

  container.innerHTML = '';
  elKeys.forEach(({ key, label }) => {
    const btn = document.createElement('button');
    btn.className = `el-sel-btn ${key === bulkState.activeEl ? 'active' : ''}`;
    btn.textContent = label;
    btn.onclick = () => {
      bulkState.activeEl = key;
      container.querySelectorAll('.el-sel-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      syncPanelToActive();
    };
    container.appendChild(btn);
  });

  section.style.display = elKeys.length > 1 ? 'block' : 'none';
}

// ─────────────────────────────────────────────────
// SYNC PANEL → ACTIVE ELEMENT SETTINGS
// ─────────────────────────────────────────────────
function syncPanelToActive() {
  const el = bulkState.elements[bulkState.activeEl];
  if (!el) return;

  document.getElementById('bulkFontSizeSlider').value = el.fontSize;
  document.getElementById('bulkFontSizeVal').textContent = el.fontSize + 'px';
  document.getElementById('bulkOpacitySlider').value = Math.round(el.opacity * 100);
  document.getElementById('bulkOpacityVal').textContent = Math.round(el.opacity * 100) + '%';
  document.getElementById('nameXSlider').value = el.xPct;
  document.getElementById('nameYSlider').value = el.yPct;
  document.getElementById('xPctLabel').textContent = el.xPct + '%';
  document.getElementById('yPctLabel').textContent = el.yPct + '%';

  const px = getPxFromPct(el.xPct, el.yPct);
  document.getElementById('namePxX').value = Math.round(px.x);
  document.getElementById('namePxY').value = Math.round(px.y);

  ['Bold', 'Italic', 'Underline'].forEach(s => {
    document.getElementById(`bulkBtn${s}`).classList.toggle('active', !!el[s.toLowerCase()]);
  });

  ['Left', 'Center', 'Right'].forEach(a => {
    document.getElementById(`bulkAlign${a}`)?.classList.toggle('active', el.align === a.toLowerCase());
  });

  renderFontSelector('bulkFontFamilyGroup', el.fontFamily, font => {
    bulkState.elements[bulkState.activeEl].fontFamily = font;
    refreshLivePreview();
  });
  renderColorSwatches('bulkColorSwatches', el.color, color => {
    bulkState.elements[bulkState.activeEl].color = color;
    refreshLivePreview();
  });
}

function getPxFromPct(xPct, yPct) {
  return {
    x: (xPct / 100) * bulkState.templateNaturalW,
    y: (yPct / 100) * bulkState.templateNaturalH,
  };
}

function getPctFromPx(x, y) {
  return {
    xPct: (x / bulkState.templateNaturalW) * 100,
    yPct: (y / bulkState.templateNaturalH) * 100,
  };
}

// ─────────────────────────────────────────────────
// CONTROL HANDLERS
// ─────────────────────────────────────────────────
function onSliderX(val) {
  val = +val;
  bulkState.elements[bulkState.activeEl].xPct = val;
  document.getElementById('xPctLabel').textContent = val + '%';
  const px = getPxFromPct(val, bulkState.elements[bulkState.activeEl].yPct);
  document.getElementById('namePxX').value = Math.round(px.x);
  refreshLivePreview();
}

function onSliderY(val) {
  val = +val;
  bulkState.elements[bulkState.activeEl].yPct = val;
  document.getElementById('yPctLabel').textContent = val + '%';
  const px = getPxFromPct(bulkState.elements[bulkState.activeEl].xPct, val);
  document.getElementById('namePxY').value = Math.round(px.y);
  refreshLivePreview();
}

function onPxX(val) {
  const pct = Math.round((val / bulkState.templateNaturalW) * 100);
  bulkState.elements[bulkState.activeEl].xPct = clamp(pct, 0, 100);
  document.getElementById('nameXSlider').value = bulkState.elements[bulkState.activeEl].xPct;
  document.getElementById('xPctLabel').textContent = bulkState.elements[bulkState.activeEl].xPct + '%';
  refreshLivePreview();
}

function onPxY(val) {
  const pct = Math.round((val / bulkState.templateNaturalH) * 100);
  bulkState.elements[bulkState.activeEl].yPct = clamp(pct, 0, 100);
  document.getElementById('nameYSlider').value = bulkState.elements[bulkState.activeEl].yPct;
  document.getElementById('yPctLabel').textContent = bulkState.elements[bulkState.activeEl].yPct + '%';
  refreshLivePreview();
}

function onFontSize(val) {
  bulkState.elements[bulkState.activeEl].fontSize = +val;
  document.getElementById('bulkFontSizeVal').textContent = val + 'px';
  refreshLivePreview();
}

function onOpacity(val) {
  bulkState.elements[bulkState.activeEl].opacity = val / 100;
  document.getElementById('bulkOpacityVal').textContent = val + '%';
  refreshLivePreview();
}

function toggleBulkStyle(style) {
  const el = bulkState.elements[bulkState.activeEl];
  el[style] = !el[style];
  document.getElementById(`bulkBtn${style.charAt(0).toUpperCase() + style.slice(1)}`).classList.toggle('active', el[style]);
  refreshLivePreview();
}

function setBulkAlign(align) {
  bulkState.elements[bulkState.activeEl].align = align;
  ['Left', 'Center', 'Right'].forEach(a => {
    document.getElementById(`bulkAlign${a}`)?.classList.toggle('active', align === a.toLowerCase());
  });
  refreshLivePreview();
}

// ─────────────────────────────────────────────────
// LIVE PREVIEW CANVAS
// ─────────────────────────────────────────────────
let previewRafPending = false;
function refreshLivePreview() {
  if (previewRafPending) return;
  previewRafPending = true;
  requestAnimationFrame(() => {
    previewRafPending = false;
    drawLivePreview();
  });
}

function drawLivePreview() {
  const canvas = document.getElementById('livePreviewCanvas');
  if (!canvas || !bulkState.templateDataURL) return;

  const wrap = document.getElementById('previewCanvasWrap');
  const maxW = wrap.parentElement.clientWidth - 10;

  // Set canvas dimensions
  const scale = Math.min(1, maxW / bulkState.templateNaturalW);
  canvas.width = Math.round(bulkState.templateNaturalW * scale);
  canvas.height = Math.round(bulkState.templateNaturalH * scale);

  const ctx = canvas.getContext('2d');

  // Draw background
  if (bgImg) {
    ctx.drawImage(bgImg, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Get current participant data
  const p = bulkState.participants[bulkState.previewIdx] || {};
  const nameText = p[bulkState.columnMapping['name'] || 'name'] || 'Participant Name';
  const collegeText = p[bulkState.columnMapping['college_name']] || '';
  const prizeText = p[bulkState.columnMapping['prize']] || '';

  const autoDate = document.getElementById('bulkAutoDate')?.checked;
  const showCertId = document.getElementById('bulkCertId')?.checked;

  // Draw each element
  drawTextEl(ctx, canvas, bulkState.elements.name, nameText, scale);
  if (collegeText) drawTextEl(ctx, canvas, bulkState.elements.college, collegeText, scale);
  if (prizeText) drawTextEl(ctx, canvas, bulkState.elements.prize, prizeText, scale);

  if (autoDate) {
    drawSimpleText(ctx, canvas, todayFormatted(), scale, { xPct: 75, yPct: 84, fontSize: 14, color: '#9a9087', fontFamily: "'DM Sans', sans-serif" });
  }
  if (showCertId) {
    drawSimpleText(ctx, canvas, 'ID: CERT-PREVIEW-' + bulkState.previewIdx, scale, { xPct: 50, yPct: 93, fontSize: 11, color: '#9a9087', fontFamily: "'DM Mono', monospace", opacity: 0.7 });
  }

  // Update drag labels
  updateDragLabels(scale, p);

  // Update position inputs
  const pnavName = document.getElementById('pnavName');
  const pnavCount = document.getElementById('pnavCount');
  if (pnavName) pnavName.textContent = nameText;
  if (pnavCount) pnavCount.textContent = `${bulkState.previewIdx + 1} / ${bulkState.participants.length}`;

  // Update nav buttons
  const prev = document.getElementById('prevBtn');
  const next = document.getElementById('nextBtn');
  if (prev) prev.disabled = bulkState.previewIdx === 0;
  if (next) next.disabled = bulkState.previewIdx >= bulkState.participants.length - 1;
}

function drawTextEl(ctx, canvas, el, text, scale) {
  if (!el || !el.visible) return;
  ctx.save();

  const fs = el.fontSize * scale;
  let fontStr = '';
  if (el.bold) fontStr += 'bold ';
  if (el.italic) fontStr += 'italic ';
  fontStr += `${fs}px ${el.fontFamily}`;
  ctx.font = fontStr;
  ctx.fillStyle = el.color;
  ctx.globalAlpha = el.opacity;
  ctx.textBaseline = 'middle';

  const x = (el.xPct / 100) * canvas.width;
  const y = (el.yPct / 100) * canvas.height;

  ctx.textAlign = el.align || 'center';

  if (el.underline) {
    const m = ctx.measureText(text);
    const tw = m.width;
    let lx = x;
    if (el.align === 'center') lx = x - tw / 2;
    else if (el.align === 'right') lx = x - tw;
    ctx.strokeStyle = el.color;
    ctx.lineWidth = fs * 0.06;
    ctx.globalAlpha = el.opacity;
    ctx.beginPath();
    ctx.moveTo(lx, y + fs * 0.62);
    ctx.lineTo(lx + tw, y + fs * 0.62);
    ctx.stroke();
  }

  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawSimpleText(ctx, canvas, text, scale, opts) {
  ctx.save();
  ctx.font = `${(opts.fontSize || 14) * scale}px ${opts.fontFamily || 'sans-serif'}`;
  ctx.fillStyle = opts.color || '#000';
  ctx.globalAlpha = opts.opacity || 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, (opts.xPct / 100) * canvas.width, (opts.yPct / 100) * canvas.height);
  ctx.restore();
}

// ─────────────────────────────────────────────────
// DRAG LABELS (visual handles over canvas)
// ─────────────────────────────────────────────────
function updateDragLabels(scale, p) {
  const canvas = document.getElementById('livePreviewCanvas');
  const w = canvas.width;
  const h = canvas.height;

  const nameText = p[bulkState.columnMapping['name'] || 'name'] || 'Participant Name';
  const collegeText = p[bulkState.columnMapping['college_name']] || '';
  const prizeText = p[bulkState.columnMapping['prize']] || '';

  positionDragLabel('dragName', bulkState.elements.name, nameText, scale, w, h, true);
  positionDragLabel('dragCollege', bulkState.elements.college, collegeText, scale, w, h, !!collegeText);
  positionDragLabel('dragPrize', bulkState.elements.prize, prizeText, scale, w, h, !!prizeText);
}

function positionDragLabel(id, el, text, scale, w, h, visible) {
  const label = document.getElementById(id);
  if (!label) return;

  if (!visible || !text) { label.style.display = 'none'; return; }

  const fs = el.fontSize * scale;
  label.style.display = 'block';
  label.style.fontFamily = el.fontFamily;
  label.style.fontSize = fs + 'px';
  label.style.fontWeight = el.bold ? 'bold' : 'normal';
  label.style.fontStyle = el.italic ? 'italic' : 'normal';
  label.style.color = el.color;
  label.style.opacity = el.opacity;
  label.style.textDecoration = el.underline ? 'underline' : 'none';
  label.textContent = text;

  // Measure approximate width
  const approxCharW = fs * 0.6;
  const textWidth = text.length * approxCharW;

  let left = (el.xPct / 100) * w;
  const top = (el.yPct / 100) * h;

  if (el.align === 'center') left -= textWidth / 2;
  else if (el.align === 'right') left -= textWidth;

  label.style.left = left + 'px';
  label.style.top = (top - fs / 2) + 'px';
  label.style.background = `rgba(255,255,255,0.06)`;
  label.classList.toggle('active-el', id === 'drag' + capitalize(bulkState.activeEl));

  // Setup drag if not already
  if (!label._dragSetup) {
    label._dragSetup = true;
    const elKey = id.replace('drag', '').toLowerCase();
    setupLabelDrag(label, elKey);
  }
}

function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// ─────────────────────────────────────────────────
// DRAG INTERACTION on labels
// ─────────────────────────────────────────────────
function setupLabelDrag(label, elKey) {
  label.addEventListener('mousedown', e => {
    e.preventDefault();
    e.stopPropagation();
    bulkState.activeEl = elKey;

    // Update selector UI
    document.querySelectorAll('.el-sel-btn').forEach(b => {
      b.classList.toggle('active', b.textContent.toLowerCase().includes(elKey));
    });
    syncPanelToActive();

    drag.active = true;
    drag.elKey = elKey;
    drag.startClientX = e.clientX;
    drag.startClientY = e.clientY;
    drag.startXPct = bulkState.elements[elKey].xPct;
    drag.startYPct = bulkState.elements[elKey].yPct;
    label.classList.add('dragging');
    document.getElementById('previewCanvasWrap').classList.add('show-guides');
  });

  label.addEventListener('touchstart', e => {
    const t = e.touches[0];
    bulkState.activeEl = elKey;
    syncPanelToActive();
    drag.active = true; drag.elKey = elKey;
    drag.startClientX = t.clientX; drag.startClientY = t.clientY;
    drag.startXPct = bulkState.elements[elKey].xPct;
    drag.startYPct = bulkState.elements[elKey].yPct;
    label.classList.add('dragging');
  }, { passive: true });
}

document.addEventListener('mousemove', e => {
  if (!drag.active || !drag.elKey) return;
  const canvas = document.getElementById('livePreviewCanvas');
  if (!canvas) return;

  const cw = canvas.width;
  const ch = canvas.height;
  const dxPct = ((e.clientX - drag.startClientX) / cw) * 100;
  const dyPct = ((e.clientY - drag.startClientY) / ch) * 100;

  bulkState.elements[drag.elKey].xPct = clamp(drag.startXPct + dxPct, 0, 100);
  bulkState.elements[drag.elKey].yPct = clamp(drag.startYPct + dyPct, 0, 100);

  // Update guide lines
  const guideH = document.getElementById('guideH');
  const guideV = document.getElementById('guideV');
  if (guideH) guideH.style.top = (bulkState.elements[drag.elKey].yPct / 100) * ch + 'px';
  if (guideV) guideV.style.left = (bulkState.elements[drag.elKey].xPct / 100) * cw + 'px';

  // Sync sliders
  document.getElementById('nameXSlider').value = bulkState.elements[drag.elKey].xPct;
  document.getElementById('nameYSlider').value = bulkState.elements[drag.elKey].yPct;
  document.getElementById('xPctLabel').textContent = Math.round(bulkState.elements[drag.elKey].xPct) + '%';
  document.getElementById('yPctLabel').textContent = Math.round(bulkState.elements[drag.elKey].yPct) + '%';

  const px = getPxFromPct(bulkState.elements[drag.elKey].xPct, bulkState.elements[drag.elKey].yPct);
  document.getElementById('namePxX').value = Math.round(px.x);
  document.getElementById('namePxY').value = Math.round(px.y);

  refreshLivePreview();
});

document.addEventListener('mouseup', () => {
  if (!drag.active) return;
  drag.active = false;
  document.querySelectorAll('.preview-drag-label').forEach(l => l.classList.remove('dragging'));
  document.getElementById('previewCanvasWrap')?.classList.remove('show-guides');
  drag.elKey = null;
});

document.addEventListener('touchmove', e => {
  if (!drag.active || !drag.elKey) return;
  const t = e.touches[0];
  const canvas = document.getElementById('livePreviewCanvas');
  if (!canvas) return;
  const cw = canvas.width; const ch = canvas.height;
  const dxPct = ((t.clientX - drag.startClientX) / cw) * 100;
  const dyPct = ((t.clientY - drag.startClientY) / ch) * 100;
  bulkState.elements[drag.elKey].xPct = clamp(drag.startXPct + dxPct, 0, 100);
  bulkState.elements[drag.elKey].yPct = clamp(drag.startYPct + dyPct, 0, 100);
  refreshLivePreview();
}, { passive: true });

document.addEventListener('touchend', () => {
  drag.active = false;
  document.querySelectorAll('.preview-drag-label').forEach(l => l.classList.remove('dragging'));
});

// ─────────────────────────────────────────────────
// KEYBOARD
// ─────────────────────────────────────────────────
function initKeyboard() {
  document.addEventListener('keydown', e => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const el = bulkState.elements[bulkState.activeEl];
    if (!el) return;
    const step = e.shiftKey ? 10 : 1;
    let moved = false;
    if (e.key === 'ArrowLeft') { el.xPct = clamp(el.xPct - (step / bulkState.templateNaturalW) * 100, 0, 100); moved = true; }
    if (e.key === 'ArrowRight') { el.xPct = clamp(el.xPct + (step / bulkState.templateNaturalW) * 100, 0, 100); moved = true; }
    if (e.key === 'ArrowUp') { el.yPct = clamp(el.yPct - (step / bulkState.templateNaturalH) * 100, 0, 100); moved = true; }
    if (e.key === 'ArrowDown') { el.yPct = clamp(el.yPct + (step / bulkState.templateNaturalH) * 100, 0, 100); moved = true; }
    if (moved) {
      e.preventDefault();
      document.getElementById('nameXSlider').value = el.xPct;
      document.getElementById('nameYSlider').value = el.yPct;
      document.getElementById('xPctLabel').textContent = Math.round(el.xPct) + '%';
      document.getElementById('yPctLabel').textContent = Math.round(el.yPct) + '%';
      const px = getPxFromPct(el.xPct, el.yPct);
      document.getElementById('namePxX').value = Math.round(px.x);
      document.getElementById('namePxY').value = Math.round(px.y);
      refreshLivePreview();
    }
  });
}

// ─────────────────────────────────────────────────
// PARTICIPANT NAVIGATOR
// ─────────────────────────────────────────────────
function navParticipant(dir) {
  bulkState.previewIdx = clamp(bulkState.previewIdx + dir, 0, bulkState.participants.length - 1);
  refreshLivePreview();
}

// ─────────────────────────────────────────────────
// PARTICIPANT TABLE
// ─────────────────────────────────────────────────
function renderParticipantTable() {
  const cols = bulkState.columns.slice(0, 6);
  document.getElementById('tableHead').innerHTML = `<tr>${cols.map(c => `<th>${c}</th>`).join('')}<th>Status</th></tr>`;
  const tbody = document.getElementById('tableBody');
  tbody.innerHTML = '';
  bulkState.participants.slice(0, 150).forEach((p, i) => {
    const tr = document.createElement('tr');
    tr.innerHTML = cols.map(c => `<td>${String(p[c] || '').substring(0, 40)}</td>`).join('') +
      `<td><span class="status-dot pending"></span> Pending</td>`;
    tbody.appendChild(tr);
  });
  if (bulkState.participants.length > 150) {
    tbody.innerHTML += `<tr><td colspan="${cols.length + 1}" style="text-align:center;color:var(--ink-3);font-size:13px;padding:10px;">
      + ${bulkState.participants.length - 150} more participants</td></tr>`;
  }
}

// ─────────────────────────────────────────────────
// GENERATION
// ─────────────────────────────────────────────────
function confirmAndGenerate() {
  if (!bulkState.templateDataURL) { showToast('Upload a template first.', 'error'); return; }
  if (!bulkState.participants.length) { showToast('Upload a participant list first.', 'error'); return; }
  generateAll();
}

async function generateAll() {
  document.getElementById('bulkEmptyState').style.display = 'none';
  document.getElementById('previewAdjustView').style.display = 'none';
  document.getElementById('previewGridView').style.display = 'none';
  document.getElementById('generationView').style.display = 'block';

  const genCount = document.getElementById('genCount');
  const genTitle = document.getElementById('genTitle');
  const genSubtitle = document.getElementById('genSubtitle');
  const genProgress = document.getElementById('genProgress');
  const genActions = document.getElementById('genActions');
  const genIcon = document.getElementById('genIcon');

  genIcon.textContent = '⚙️';
  genTitle.textContent = 'Generating Certificates...';
  genSubtitle.textContent = 'Starting...';
  genActions.style.display = 'none';
  genProgress.style.width = '0%';
  setStep(4);

  await waitForLib(() => window.jspdf, 8000);

  const total = bulkState.participants.length;
  bulkState.generatedBlobs = [];
  const autoDate = document.getElementById('bulkAutoDate').checked;
  const showCertId = document.getElementById('bulkCertId').checked;

  for (let i = 0; i < total; i++) {
    const p = bulkState.participants[i];
    const nameCol = bulkState.columnMapping['name'] || 'name';
    const name = p[nameCol] || `Participant ${i + 1}`;
    const college = p[bulkState.columnMapping['college_name']] || '';
    const prize = p[bulkState.columnMapping['prize']] || '';

    const elements = buildCanvasElements({ name, college, prize, autoDate, showCertId });

    try {
      const canvas = await drawCertificateCanvas({
        bgImage: bulkState.templateDataURL,
        elements,
        width: bulkState.templateNaturalW,
        height: bulkState.templateNaturalH,
      });
      const blob = canvasToPDFBlob(canvas);
      const thumbUrl = canvasToDataURL(canvas, 0.7);
      const certId = showCertId ? generateCertId('CERT') : null;
      bulkState.generatedBlobs.push({ blob, name, thumbUrl, certId });

      // Update status dot in table
      const dot = document.getElementById(`sd_${i}`);
      if (dot) { dot.className = 'status-dot done'; dot.nextSibling.textContent = ' Done'; }
    } catch (err) {
      console.error(`Error for ${name}:`, err);
      bulkState.generatedBlobs.push({ blob: null, name, thumbUrl: null, certId: null, error: true });
    }

    const pct = Math.round(((i + 1) / total) * 100);
    genCount.textContent = i + 1;
    genSubtitle.textContent = `${pct}% — ${name}`;
    genProgress.style.width = pct + '%';
    if (i % 5 === 0) await new Promise(r => setTimeout(r, 1));
  }

  genIcon.textContent = '✅';
  genTitle.textContent = 'All Done!';
  genSubtitle.textContent = `${total} certificates generated successfully.`;
  genProgress.style.width = '100%';
  genActions.style.display = 'flex';
  document.getElementById('downloadZipBtn').disabled = false;
  showToast(`${total} certificates ready!`, 'success');
}

// Build elements using current bulk settings
function buildCanvasElements({ name, college, prize, autoDate, showCertId }) {
  const w = bulkState.templateNaturalW;
  const h = bulkState.templateNaturalH;
  const toEl = (key, text) => {
    const s = bulkState.elements[key];
    return {
      id: key + '_el',
      type: key,
      text,
      x: (s.xPct / 100) * w,
      y: (s.yPct / 100) * h,
      fontSize: s.fontSize,
      fontFamily: s.fontFamily,
      color: s.color,
      bold: s.bold,
      italic: s.italic,
      underline: s.underline,
      align: s.align,
      opacity: s.opacity,
      visible: true,
    };
  };

  const elements = [toEl('name', name)];
  if (college) elements.push(toEl('college', college));
  if (prize) elements.push(toEl('prize', prize));

  if (autoDate) {
    elements.push({
      id: 'date_el', type: 'date', text: todayFormatted(),
      x: w * 0.75, y: h * 0.85,
      fontSize: Math.max(12, Math.round(bulkState.elements.name.fontSize * 0.36)),
      fontFamily: "'DM Sans', sans-serif", color: '#9a9087',
      bold: false, italic: false, underline: false,
      align: 'center', opacity: 1, visible: true,
    });
  }

  if (showCertId) {
    elements.push({
      id: 'certid_el', type: 'certid', text: generateCertId('CERT'),
      x: w * 0.5, y: h * 0.93,
      fontSize: Math.max(9, Math.round(bulkState.elements.name.fontSize * 0.26)),
      fontFamily: "'DM Mono', monospace", color: '#9a9087',
      bold: false, italic: false, underline: false,
      align: 'center', opacity: 0.7, visible: true,
    });
  }

  return elements;
}

// ─────────────────────────────────────────────────
// DOWNLOAD GRID
// ─────────────────────────────────────────────────
function showDownloadGrid() {
  document.getElementById('generationView').style.display = 'none';
  document.getElementById('previewGridView').style.display = 'block';

  const count = bulkState.generatedBlobs.filter(b => !b.error).length;
  document.getElementById('previewGridSubtitle').textContent = `${count} certificates ready · download individually or as ZIP`;

  const grid = document.getElementById('previewGrid');
  grid.innerHTML = '';

  bulkState.generatedBlobs.forEach((item, i) => {
    const card = document.createElement('div');
    card.className = 'preview-card animate-fadeIn';
    card.style.animationDelay = Math.min(i, 20) * 30 + 'ms';
    const thumb = item.thumbUrl
      ? `<img src="${item.thumbUrl}" style="width:100%;height:100%;object-fit:cover;" />`
      : `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--ink-3);font-size:24px;">⚠</div>`;
    card.innerHTML = `
      <div class="preview-card-img">${thumb}</div>
      <div class="preview-card-body">
        <div class="preview-card-name">${item.name}</div>
        <div class="preview-card-meta">${item.certId || (item.error ? '⚠ Generation error' : '')}</div>
        <div class="preview-card-actions">
          ${item.blob ? `<button class="btn btn-primary btn-sm" onclick="downloadSingle(${i})" style="flex:1;">⬇ PDF</button>` : ''}
          ${item.error ? `<span class="badge badge-warning">Error</span>` : ''}
        </div>
      </div>`;
    grid.appendChild(card);
  });
}

function downloadSingle(i) {
  const item = bulkState.generatedBlobs[i];
  if (!item?.blob) return;
  const url = URL.createObjectURL(item.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${item.name.replace(/[^a-z0-9]/gi, '_')}_certificate.pdf`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Downloaded: ' + item.name, 'success', 1500);
}

async function downloadAllZip() {
  const valid = bulkState.generatedBlobs.filter(b => b.blob);
  if (!valid.length) { showToast('Generate certificates first.', 'error'); return; }
  showToast(`Packing ${valid.length} PDFs...`, 'info', 3000);
  try {
    await waitForLib(() => window.JSZip, 8000);
    const zip = new JSZip();
    const folder = zip.folder('certificates');
    valid.forEach(item => {
      folder.file(`${item.name.replace(/[^a-z0-9]/gi, '_')}_certificate.pdf`, item.blob);
    });
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `certificates_${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`ZIP with ${valid.length} certificates downloaded!`, 'success');
  } catch (err) {
    showToast('ZIP failed: ' + err.message, 'error');
  }
}

// ─────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────
function buildFileChip(file, removeFn, extraInfo = '') {
  const exts = { 'image/png': '🖼', 'image/jpeg': '🖼', 'application/pdf': '📄', 'text/plain': '📝', 'text/csv': '📊' };
  const icon = exts[file.type] || '📄';
  return `
    <div class="file-chip">
      <div class="file-chip-icon">${icon}</div>
      <div class="file-chip-info">
        <div class="file-chip-name">${file.name}</div>
        <div class="file-chip-size">${formatFileSize(file.size)}${extraInfo ? ' · ' + extraInfo : ''}</div>
      </div>
      <button class="file-chip-remove" onclick="${removeFn}">×</button>
    </div>
  `;
}

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}