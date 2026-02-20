// ── pdf-engine.js ── PDF/High-res image export ──

// Load jsPDF dynamically
(function loadJSPDF() {
  if (window.jspdf) return;
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
  document.head.appendChild(s);
})();

// Load html2canvas
(function loadH2C() {
  if (window.html2canvas) return;
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  document.head.appendChild(s);
})();

/**
 * Export certificate canvas element as a high-quality PDF.
 * @param {HTMLElement} canvasWrapper - The wrapper containing bg + text elements
 * @param {string} filename
 * @param {number} scale - Render scale (2 = 2x resolution, good for print)
 * @returns {Promise<void>}
 */
async function exportAsPDF(canvasWrapper, filename = 'certificate.pdf', scale = 2) {
  await waitForLib(() => window.jspdf && window.html2canvas);

  try {
    // Hide selection handles temporarily
    document.querySelectorAll('.cert-text-element').forEach(el => {
      el.dataset.prevBorder = el.style.border;
      el.dataset.prevBoxShadow = el.style.boxShadow;
      el.classList.remove('selected');
    });

    const canvas = await html2canvas(canvasWrapper, {
      scale: scale,
      useCORS: true,
      allowTaint: true,
      backgroundColor: null,
      logging: false,
      removeContainer: true,
    });

    const imgData = canvas.toDataURL('image/jpeg', 0.97);
    const { jsPDF } = window.jspdf;

    const pw = canvasWrapper.offsetWidth;
    const ph = canvasWrapper.offsetHeight;
    const isLandscape = pw > ph;

    const pdf = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'px',
      format: [pw, ph],
      hotfixes: ['px_scaling'],
    });

    pdf.addImage(imgData, 'JPEG', 0, 0, pw, ph, '', 'FAST');
    pdf.save(filename);

    showToast('PDF downloaded successfully!', 'success');
  } catch (err) {
    console.error('PDF export error:', err);
    showToast('PDF export failed. Try again.', 'error');
  }
}

/**
 * Export as PNG data URL (for bulk generation)
 * @param {HTMLCanvasElement} canvas - A drawn canvas
 * @returns {string} dataURL
 */
function canvasToDataURL(canvas, quality = 0.95) {
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Draw certificate onto an offscreen canvas for bulk generation.
 * @param {object} config - { bgImage, elements, width, height }
 * @returns {Promise<HTMLCanvasElement>}
 */
async function drawCertificateCanvas(config) {
  const { bgImage, elements, width = 1056, height = 748 } = config;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Draw background
  if (bgImage) {
    await new Promise(res => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        ctx.drawImage(img, 0, 0, width, height);
        res();
      };
      img.onerror = res;
      img.src = bgImage;
    });
  } else {
    // White background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }

  // Draw each text element
  for (const el of elements) {
    if (!el.visible) continue;

    ctx.save();

    const fontSize = el.fontSize || 32;
    const fontFamily = el.fontFamily || 'Georgia, serif';
    let fontStyle = '';
    if (el.bold) fontStyle += 'bold ';
    if (el.italic) fontStyle += 'italic ';

    ctx.font = `${fontStyle}${fontSize}px ${fontFamily}`;
    ctx.fillStyle = el.color || '#1a1714';
    ctx.globalAlpha = el.opacity || 1;

    const text = el.text || '';
    let x = el.x || width / 2;
    let y = el.y || height / 2;

    ctx.textBaseline = 'top';

    if (el.align === 'center') {
      ctx.textAlign = 'center';
    } else if (el.align === 'right') {
      ctx.textAlign = 'right';
    } else {
      ctx.textAlign = 'left';
    }

    // Underline
    if (el.underline) {
      const metrics = ctx.measureText(text);
      const tw = metrics.width;
      let lx = x;
      if (el.align === 'center') lx = x - tw / 2;
      if (el.align === 'right') lx = x - tw;
      ctx.strokeStyle = el.color || '#1a1714';
      ctx.lineWidth = fontSize * 0.05;
      ctx.beginPath();
      ctx.moveTo(lx, y + fontSize * 1.1);
      ctx.lineTo(lx + tw, y + fontSize * 1.1);
      ctx.stroke();
    }

    ctx.fillText(text, x, y);
    ctx.restore();
  }

  return canvas;
}

/**
 * Generate a PDF blob from an offscreen canvas for bulk use.
 * @param {HTMLCanvasElement} canvas
 * @returns {Blob}
 */
function canvasToPDFBlob(canvas) {
  const { jsPDF } = window.jspdf;
  const w = canvas.width;
  const h = canvas.height;
  const imgData = canvas.toDataURL('image/jpeg', 0.92);

  const pdf = new jsPDF({
    orientation: w > h ? 'landscape' : 'portrait',
    unit: 'px',
    format: [w, h],
  });

  pdf.addImage(imgData, 'JPEG', 0, 0, w, h, '', 'FAST');
  return pdf.output('blob');
}

/**
 * Wait for a condition to be true (library loading)
 */
function waitForLib(condition, timeout = 10000, interval = 100) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      if (condition()) return resolve();
      if (Date.now() - start > timeout) return reject(new Error('Library load timeout'));
      setTimeout(check, interval);
    };
    check();
  });
}