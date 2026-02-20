// ── utils.js ── Shared utility functions ──

// ── Toast Notifications ──
function showToast(msg, type = 'info', duration = 3000) {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const icons = { info: 'ℹ', success: '✓', error: '✕', warning: '⚠' };
  const toast = document.createElement('div');
  toast.className = `toast ${type !== 'info' ? type : ''}`;
  toast.innerHTML = `<span>${icons[type] || 'ℹ'}</span> ${msg}`;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s forwards';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ── Date Formatting ──
function formatDateAuto(input) {
  const date = new Date(input);
  if (isNaN(date)) {
    // Try parsing DD/MM/YYYY or common formats
    const parts = input.split(/[\/\-\.]/);
    if (parts.length === 3) {
      const d = parseInt(parts[0]);
      const m = parseInt(parts[1]) - 1;
      const y = parseInt(parts[2]);
      const parsed = new Date(y, m, d);
      if (!isNaN(parsed)) return formatDate(parsed);
    }
    return input;
  }
  return formatDate(date);
}

function formatDate(date) {
  const months = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];
  const d = date.getDate();
  const suffix = d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : 'th';
  return `${d}${suffix} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function todayFormatted() {
  return formatDate(new Date());
}

// ── Certificate ID Generation ──
function generateCertId(prefix = 'CERT') {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

// ── File Size Formatting ──
function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── Image Load Helper ──
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// ── File to DataURL ──
function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ── Drag zone setup ──
function setupDragZone(zone, onFile) {
  zone.addEventListener('dragover', e => {
    e.preventDefault();
    zone.classList.add('drag-over');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  });
}

// ── Section Toggle ──
function toggleSection(header) {
  const section = header.closest('.sidebar-section');
  section.classList.toggle('collapsed');
}

// ── Clamp ──
function clamp(val, min, max) { return Math.min(Math.max(val, min), max); }

// ── Deep Clone ──
function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }

// ── UUID ──
function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

// ── Font Families List ──
const FONT_FAMILIES = [
  { label: 'Playfair', value: "'Playfair Display', serif" },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times', value: "'Times New Roman', serif" },
  { label: 'DM Sans', value: "'DM Sans', sans-serif" },
  { label: 'Trebuchet', value: "'Trebuchet MS', sans-serif" },
  { label: 'Courier', value: "'Courier New', monospace" },
  { label: 'Palatino', value: "Palatino, 'Palatino Linotype', serif" },
  { label: 'Garamond', value: 'Garamond, serif' },
];

// ── Color Presets ──
const COLOR_PRESETS = [
  '#1a1714', '#2c3e50', '#8b0000', '#1a472a',
  '#003366', '#4a0072', '#c9622f', '#b8860b',
  '#ffffff', '#f5f5f0', '#d4af37', '#c0c0c0',
];

// ── Render Font Selector ──
function renderFontSelector(containerId, currentFont, onChange) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';
  FONT_FAMILIES.forEach(f => {
    const wrap = document.createElement('div');
    wrap.className = 'checkbox-pill';
    const id = `font_${containerId}_${f.label.replace(/\s/g,'_')}`;
    wrap.innerHTML = `
      <input type="checkbox" id="${id}" ${currentFont === f.value ? 'checked' : ''} />
      <label for="${id}" style="font-family:${f.value}">${f.label}</label>
    `;
    wrap.querySelector('input').addEventListener('change', e => {
      if (e.target.checked) {
        container.querySelectorAll('input[type=checkbox]').forEach(cb => {
          if (cb !== e.target) cb.checked = false;
        });
        onChange(f.value);
      }
    });
    container.appendChild(wrap);
  });
}

// ── Render Color Swatches ──
function renderColorSwatches(containerId, currentColor, onChange) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';
  COLOR_PRESETS.forEach(c => {
    const s = document.createElement('div');
    s.className = `color-swatch ${c === currentColor ? 'active' : ''}`;
    s.style.background = c;
    s.style.border = c === '#ffffff' || c === '#f5f5f0' ? '2px solid var(--border)' : '2px solid transparent';
    s.title = c;
    s.addEventListener('click', () => {
      container.querySelectorAll('.color-swatch').forEach(sw => sw.classList.remove('active'));
      s.classList.add('active');
      onChange(c);
    });
    container.appendChild(s);
  });

  // Custom color picker
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.className = 'color-picker-native';
  picker.value = currentColor;
  picker.title = 'Custom color';
  picker.addEventListener('input', e => {
    container.querySelectorAll('.color-swatch').forEach(sw => sw.classList.remove('active'));
    onChange(e.target.value);
  });
  container.appendChild(picker);
}