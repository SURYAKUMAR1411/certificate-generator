// ── editor.js ── Single Certificate Editor ──

// ── State ──
let state = {
  bgImage: null,         // dataURL
  bgNaturalW: 1056,
  bgNaturalH: 748,
  elements: [],          // array of element objects
  selectedId: null,
  zoom: 1,
  showGrid: false,
  autoDate: false,
  certId: null,
  qrEnabled: false,
  qrDataURL: null,
};

let drag = {
  active: false,
  id: null,
  startX: 0,
  startY: 0,
  origX: 0,
  origY: 0,
};

// ── Init ──
window.addEventListener('DOMContentLoaded', () => {
  initKeyboardShortcuts();
  renderFontSelector('fontFamilyGroup', "'Playfair Display', serif", font => {
    updateSelectedProp('fontFamily', font);
  });
  renderColorSwatches('colorSwatches', '#1a1714', color => {
    updateSelectedProp('color', color);
  });

  setupDragZone(document.getElementById('templateUpload'), file => handleTemplateFile(file));
  setupDragZone(document.getElementById('templateFile2')?.parentElement, file => handleTemplateFile(file));
});

// ── Template Upload ──
function handleTemplateUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  handleTemplateFile(file);
}

async function handleTemplateFile(file) {
  if (!file) return;

  const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf'];
  if (!validTypes.includes(file.type)) {
    showToast('Unsupported file type. Use PNG, JPG, or PDF.', 'error');
    return;
  }

  if (file.size > 20 * 1024 * 1024) {
    showToast('File too large. Max 20MB.', 'error');
    return;
  }

  showToast('Loading template...', 'info', 1500);

  try {
    let dataURL;
    if (file.type === 'application/pdf') {
      dataURL = await pdfToImageDataURL(file);
    } else {
      dataURL = await fileToDataURL(file);
    }

    state.bgImage = dataURL;
    await initEditor(dataURL);
    showToast('Template loaded!', 'success');
  } catch (err) {
    console.error(err);
    showToast('Failed to load template.', 'error');
  }
}

// ── PDF → Image ──
async function pdfToImageDataURL(file) {
  // Simple approach: use PDF.js if available, otherwise warn user
  if (!window.pdfjsLib) {
    // Load PDF.js
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const page = await pdf.getPage(1);

  const scale = 2;
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;

  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  return canvas.toDataURL('image/png');
}

// ── Blank Canvas ──
function createBlankCanvas(orientation) {
  const canvas = document.createElement('canvas');
  if (orientation === 'landscape') {
    canvas.width = 1056; canvas.height = 748;
  } else {
    canvas.width = 748; canvas.height = 1056;
  }
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle border
  ctx.strokeStyle = '#e0dbd2';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

  state.bgImage = canvas.toDataURL('image/png');
  initEditor(state.bgImage);
}

// ── Init Editor ──
async function initEditor(bgDataURL) {
  const uploadScreen = document.getElementById('uploadScreen');
  const editorScreen = document.getElementById('editorScreen');
  const certBg = document.getElementById('certBg');

  certBg.src = bgDataURL;

  await new Promise(res => { certBg.onload = res; });

  state.bgNaturalW = certBg.naturalWidth;
  state.bgNaturalH = certBg.naturalHeight;

  uploadScreen.style.display = 'none';
  editorScreen.style.display = 'block';

  fitCanvas();
}

// ── Canvas Zoom ──
function zoom(delta) {
  if (delta === 0) {
    fitCanvas(); return;
  }
  state.zoom = clamp(state.zoom + delta, 0.2, 3);
  applyZoom();
}

function fitCanvas() {
  const main = document.getElementById('editorMain');
  const mw = main.clientWidth - 64;
  const mh = main.clientHeight - 64;
  const scaleW = mw / state.bgNaturalW;
  const scaleH = mh / state.bgNaturalH;
  state.zoom = Math.min(scaleW, scaleH, 1);
  applyZoom();
}

function applyZoom() {
  const wrapper = document.getElementById('canvasWrapper');
  wrapper.style.width = `${state.bgNaturalW * state.zoom}px`;
  wrapper.style.height = `${state.bgNaturalH * state.zoom}px`;

  const bg = document.getElementById('certBg');
  bg.style.width = '100%';
  bg.style.height = '100%';

  document.getElementById('zoomDisplay').textContent = `${Math.round(state.zoom * 100)}%`;

  reRenderElements();
}

// ── Grid ──
function toggleGrid() {
  state.showGrid = !state.showGrid;
  document.getElementById('canvasWrapper').classList.toggle('show-grid', state.showGrid);
}

// ── Add Field ──
function addField(type) {
  const defaults = {
    name:    { text: 'Participant Name', fontSize: 42, fontFamily: "'Playfair Display', serif", color: '#1a1714', x: null, y: null },
    college: { text: 'College Name', fontSize: 24, fontFamily: "'DM Sans', sans-serif", color: '#5a5449', x: null, y: null },
    event:   { text: 'Event Name', fontSize: 20, fontFamily: "'DM Sans', sans-serif", color: '#5a5449', x: null, y: null },
    prize:   { text: 'First Prize', fontSize: 22, fontFamily: "'Playfair Display', serif", color: '#c9622f', x: null, y: null },
    date:    { text: state.autoDate ? todayFormatted() : todayFormatted(), fontSize: 18, fontFamily: "'DM Sans', sans-serif", color: '#9a9087', x: null, y: null },
    custom:  { text: 'Custom Text', fontSize: 18, fontFamily: "'DM Sans', sans-serif", color: '#1a1714', x: null, y: null },
  };

  const d = defaults[type] || defaults.custom;

  // Auto-position: stack vertically near center
  const cw = state.bgNaturalW;
  const ch = state.bgNaturalH;
  const yOffsets = { name: 0.48, college: 0.58, event: 0.38, prize: 0.65, date: 0.72, custom: 0.55 };
  const xPos = cw / 2;
  const yPos = ch * (yOffsets[type] || 0.5);

  const el = {
    id: uuid(),
    type,
    text: d.text,
    x: xPos,
    y: yPos,
    fontSize: d.fontSize,
    fontFamily: d.fontFamily,
    color: d.color,
    bold: type === 'name',
    italic: false,
    underline: false,
    align: 'center',
    opacity: 1,
    visible: true,
  };

  state.elements.push(el);
  renderElement(el);
  selectElement(el.id);
  renderElementList();

  showToast(`${type} field added`, 'success', 1500);
}

// ── Render Element on Canvas ──
function renderElement(el) {
  const overlay = document.getElementById('canvasOverlay');
  let domEl = document.getElementById(`el_${el.id}`);

  if (!domEl) {
    domEl = document.createElement('div');
    domEl.id = `el_${el.id}`;
    domEl.className = 'cert-text-element';
    overlay.appendChild(domEl);
    setupElementDrag(domEl, el.id);
  }

  const scale = state.zoom;
  const fx = el.x * scale;
  const fy = el.y * scale;

  domEl.style.cssText = `
    position: absolute;
    left: ${fx}px;
    top: ${fy}px;
    font-size: ${el.fontSize * scale}px;
    font-family: ${el.fontFamily};
    color: ${el.color};
    font-weight: ${el.bold ? 'bold' : 'normal'};
    font-style: ${el.italic ? 'italic' : 'normal'};
    text-decoration: ${el.underline ? 'underline' : 'none'};
    text-align: ${el.align};
    opacity: ${el.opacity};
    transform: ${el.align === 'center' ? 'translateX(-50%)' : el.align === 'right' ? 'translateX(-100%)' : 'none'};
    cursor: move;
    user-select: none;
    padding: 4px 6px;
    border: 1.5px dashed transparent;
    border-radius: 4px;
    transition: border-color 0.15s;
    white-space: nowrap;
    line-height: 1.2;
  `;
  domEl.textContent = el.text;

  if (state.selectedId === el.id) {
    domEl.style.borderColor = 'rgba(201,98,47,0.6)';
    domEl.style.boxShadow = '0 0 0 2px rgba(201,98,47,0.15)';
  }
}

function reRenderElements() {
  state.elements.forEach(el => renderElement(el));
}

// ── Drag Setup ──
function setupElementDrag(domEl, id) {
  domEl.addEventListener('mousedown', e => {
    e.stopPropagation();
    selectElement(id);

    drag.active = true;
    drag.id = id;
    drag.startX = e.clientX;
    drag.startY = e.clientY;
    const el = state.elements.find(e => e.id === id);
    drag.origX = el.x;
    drag.origY = el.y;

    document.body.style.cursor = 'grabbing';
    e.preventDefault();
  });

  // Touch support
  domEl.addEventListener('touchstart', e => {
    selectElement(id);
    const t = e.touches[0];
    drag.active = true;
    drag.id = id;
    drag.startX = t.clientX;
    drag.startY = t.clientY;
    const el = state.elements.find(e => e.id === id);
    drag.origX = el.x;
    drag.origY = el.y;
  }, { passive: true });
}

document.addEventListener('mousemove', e => {
  if (!drag.active || !drag.id) return;
  const dx = (e.clientX - drag.startX) / state.zoom;
  const dy = (e.clientY - drag.startY) / state.zoom;
  const el = state.elements.find(e => e.id === drag.id);
  if (!el) return;

  el.x = clamp(drag.origX + dx, 0, state.bgNaturalW);
  el.y = clamp(drag.origY + dy, 0, state.bgNaturalH);

  renderElement(el);
  updatePositionInputs(el);
});

document.addEventListener('mouseup', () => {
  drag.active = false;
  drag.id = null;
  document.body.style.cursor = '';
});

document.addEventListener('touchmove', e => {
  if (!drag.active || !drag.id) return;
  const t = e.touches[0];
  const dx = (t.clientX - drag.startX) / state.zoom;
  const dy = (t.clientY - drag.startY) / state.zoom;
  const el = state.elements.find(e => e.id === drag.id);
  if (!el) return;

  el.x = clamp(drag.origX + dx, 0, state.bgNaturalW);
  el.y = clamp(drag.origY + dy, 0, state.bgNaturalH);
  renderElement(el);
}, { passive: true });

document.addEventListener('touchend', () => { drag.active = false; drag.id = null; });

// ── Select Element ──
function selectElement(id) {
  state.selectedId = id;
  const el = state.elements.find(e => e.id === id);
  if (!el) return;

  // Update DOM
  document.querySelectorAll('.cert-text-element').forEach(d => {
    d.style.borderColor = 'transparent';
    d.style.boxShadow = 'none';
  });
  const domEl = document.getElementById(`el_${id}`);
  if (domEl) {
    domEl.style.borderColor = 'rgba(201,98,47,0.6)';
    domEl.style.boxShadow = '0 0 0 2px rgba(201,98,47,0.15)';
  }

  // Show properties panel
  document.getElementById('noSelectionPanel').style.display = 'none';
  document.getElementById('propertiesPanel').style.display = 'block';

  // Populate properties
  document.getElementById('propContent').value = el.text;
  updatePositionInputs(el);
  document.getElementById('fontSizeSlider').value = el.fontSize;
  document.getElementById('fontSizeVal').textContent = `${el.fontSize}px`;
  document.getElementById('opacitySlider').value = Math.round(el.opacity * 100);
  document.getElementById('opacityVal').textContent = `${Math.round(el.opacity * 100)}%`;

  // Bold/italic/underline
  document.getElementById('btnBold').classList.toggle('active', !!el.bold);
  document.getElementById('btnItalic').classList.toggle('active', !!el.italic);
  document.getElementById('btnUnderline').classList.toggle('active', !!el.underline);

  // Alignment
  ['Left', 'Center', 'Right'].forEach(a => {
    document.getElementById(`align${a}`)?.classList.toggle('active', el.align === a.toLowerCase());
  });

  // Font family & color
  renderFontSelector('fontFamilyGroup', el.fontFamily, font => updateSelectedProp('fontFamily', font));
  renderColorSwatches('colorSwatches', el.color, color => updateSelectedProp('color', color));

  // Update element list
  renderElementList();
}

function updatePositionInputs(el) {
  const px = document.getElementById('propX');
  const py = document.getElementById('propY');
  if (px) px.value = Math.round(el.x);
  if (py) py.value = Math.round(el.y);
}

// ── Update Property ──
function updateSelectedProp(prop, value) {
  if (!state.selectedId) return;
  const el = state.elements.find(e => e.id === state.selectedId);
  if (!el) return;

  if (prop === 'x' || prop === 'y') {
    el[prop] = +value;
    updatePositionInputs(el);
  } else {
    el[prop] = value;
  }

  renderElement(el);
}

// ── Toggle Style ──
function toggleStyle(style) {
  if (!state.selectedId) return;
  const el = state.elements.find(e => e.id === state.selectedId);
  if (!el) return;
  el[style] = !el[style];
  document.getElementById(`btn${style.charAt(0).toUpperCase() + style.slice(1)}`).classList.toggle('active', el[style]);
  renderElement(el);
}

// ── Alignment ──
function setAlign(align) {
  if (!state.selectedId) return;
  updateSelectedProp('align', align);
  ['Left', 'Center', 'Right'].forEach(a => {
    document.getElementById(`align${a}`)?.classList.toggle('active', align === a.toLowerCase());
  });
}

// ── Delete ──
function deleteSelected() {
  if (!state.selectedId) return;
  const domEl = document.getElementById(`el_${state.selectedId}`);
  if (domEl) domEl.remove();
  state.elements = state.elements.filter(e => e.id !== state.selectedId);
  state.selectedId = null;
  document.getElementById('noSelectionPanel').style.display = 'block';
  document.getElementById('propertiesPanel').style.display = 'none';
  renderElementList();
  showToast('Element deleted', 'info', 1500);
}

// ── Element List (sidebar) ──
const fieldIcons = { name: '👤', college: '🏛', event: '🏆', prize: '🥇', date: '📅', custom: '✏️' };

function renderElementList() {
  const list = document.getElementById('elementList');
  list.innerHTML = '';

  if (state.elements.length === 0) {
    list.innerHTML = '<p style="font-size:12px;color:var(--ink-3);text-align:center;padding:8px 0;">No elements yet.</p>';
    return;
  }

  state.elements.forEach((el, idx) => {
    const item = document.createElement('div');
    item.className = `element-item ${state.selectedId === el.id ? 'selected' : ''}`;
    item.innerHTML = `
      <div class="element-icon">${fieldIcons[el.type] || '✏️'}</div>
      <span class="element-item-name">${el.text.substring(0, 20)}</span>
      <div class="element-item-actions">
        <button class="element-action-btn" title="Toggle visibility" onclick="toggleElementVisibility('${el.id}');event.stopPropagation()">
          ${el.visible ? '👁' : '🚫'}
        </button>
        <button class="element-action-btn delete" title="Delete" onclick="deleteElement('${el.id}');event.stopPropagation()">🗑</button>
      </div>
    `;
    item.addEventListener('click', () => selectElement(el.id));
    list.appendChild(item);
  });
}

function toggleElementVisibility(id) {
  const el = state.elements.find(e => e.id === id);
  if (!el) return;
  el.visible = !el.visible;
  const domEl = document.getElementById(`el_${id}`);
  if (domEl) domEl.style.opacity = el.visible ? el.opacity : 0.2;
  renderElementList();
}

function deleteElement(id) {
  const domEl = document.getElementById(`el_${id}`);
  if (domEl) domEl.remove();
  state.elements = state.elements.filter(e => e.id !== id);
  if (state.selectedId === id) {
    state.selectedId = null;
    document.getElementById('noSelectionPanel').style.display = 'block';
    document.getElementById('propertiesPanel').style.display = 'none';
  }
  renderElementList();
}

// ── Advanced Features ──
function toggleAutoDate() {
  state.autoDate = document.getElementById('autoDateToggle').checked;
  const dateEls = state.elements.filter(e => e.type === 'date');
  if (state.autoDate && dateEls.length > 0) {
    dateEls.forEach(el => { el.text = todayFormatted(); renderElement(el); });
    showToast(`Date auto-formatted: ${todayFormatted()}`, 'success');
  }
}

async function toggleCertId() {
  const enabled = document.getElementById('certIdToggle').checked;
  if (enabled) {
    state.certId = generateCertId('CERT');
    document.getElementById('certIdBadge').style.display = 'inline-flex';
    document.getElementById('certIdBadge').textContent = `ID: ${state.certId}`;
    showToast(`Cert ID: ${state.certId}`, 'success');
  } else {
    state.certId = null;
    document.getElementById('certIdBadge').style.display = 'none';
  }
}

async function toggleQR() {
  const enabled = document.getElementById('qrToggle').checked;
  if (enabled) {
    showToast('Generating QR code...', 'info', 1500);
    const certId = state.certId || generateCertId('CERT');
    const verifyUrl = buildVerifyURL(certId);
    try {
      state.qrDataURL = await generateQRDataURL(verifyUrl, 80);
      // Add QR as a positioned element (shown as badge in corner)
      if (!state.elements.find(e => e.id === 'qr_element')) {
        const qrEl = document.createElement('img');
        qrEl.id = 'qr_overlay_img';
        qrEl.src = state.qrDataURL;
        qrEl.style.cssText = `
          position:absolute; right:${20 * state.zoom}px; bottom:${20 * state.zoom}px;
          width:${80 * state.zoom}px; height:${80 * state.zoom}px;
          border-radius:4px; border:2px solid rgba(0,0,0,0.1);
          pointer-events:none; z-index:5;
        `;
        document.getElementById('canvasOverlay').appendChild(qrEl);
      }
      showToast('QR code added!', 'success');
    } catch (e) {
      showToast('QR generation failed', 'error');
    }
  } else {
    state.qrDataURL = null;
    const qrImg = document.getElementById('qr_overlay_img');
    if (qrImg) qrImg.remove();
  }
}

// ── Keyboard Shortcuts ──
function initKeyboardShortcuts() {
  document.addEventListener('keydown', e => {
    // Don't intercept when typing in inputs
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

    if (e.key === 'Escape') {
      state.selectedId = null;
      document.querySelectorAll('.cert-text-element').forEach(d => {
        d.style.borderColor = 'transparent';
        d.style.boxShadow = 'none';
      });
      document.getElementById('noSelectionPanel').style.display = 'block';
      document.getElementById('propertiesPanel').style.display = 'none';
      renderElementList();
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (state.selectedId) { deleteSelected(); }
    }

    // Arrow key nudging
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key) && state.selectedId) {
      e.preventDefault();
      const el = state.elements.find(e => e.id === state.selectedId);
      if (!el) return;
      const step = e.shiftKey ? 10 : 1;
      if (e.key === 'ArrowLeft') el.x -= step;
      if (e.key === 'ArrowRight') el.x += step;
      if (e.key === 'ArrowUp') el.y -= step;
      if (e.key === 'ArrowDown') el.y += step;
      renderElement(el);
      updatePositionInputs(el);
    }

    // Ctrl+S download
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      downloadPDF();
    }
  });
}

// ── Download PDF ──
async function downloadPDF() {
  if (!state.bgImage) {
    showToast('Upload a template first.', 'error'); return;
  }

  const btn = document.getElementById('downloadBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="loading-spinner"></span> Generating...';

  // Temporarily remove selection borders
  state.selectedId = null;
  document.querySelectorAll('.cert-text-element').forEach(d => {
    d.style.borderColor = 'transparent';
    d.style.boxShadow = 'none';
  });

  await new Promise(r => setTimeout(r, 100));

  try {
    const wrapper = document.getElementById('canvasWrapper');
    const name = state.elements.find(e => e.type === 'name')?.text || 'certificate';
    const filename = `${name.replace(/[^a-z0-9]/gi, '_')}_certificate.pdf`;
    await exportAsPDF(wrapper, filename, 2);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '⬇ Download PDF';
  }
}

// ── SVG Preview (open in new tab) ──
function exportSVG() {
  if (!state.bgImage) { showToast('Upload a template first.', 'error'); return; }
  showToast('Opening preview...', 'info', 1000);

  const pw = window.open('', '_blank');
  const html = `<!DOCTYPE html>
<html><head><title>Certificate Preview</title>
<style>body{margin:0;background:#888;display:flex;align-items:center;justify-content:center;min-height:100vh;}
.cert{position:relative;display:inline-block;}</style></head>
<body>
<div class="cert">
  ${document.getElementById('canvasWrapper').outerHTML}
</div>
<script>document.querySelectorAll('.cert-text-element').forEach(el=>{el.style.borderColor='transparent';el.style.boxShadow='none';el.style.cursor='default';});<\/script>
</body></html>`;
  pw.document.write(html);
  pw.document.close();
}