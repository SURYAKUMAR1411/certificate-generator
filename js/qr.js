// ── qr.js ── QR Code Generation ──
// Uses a simple QR code library loaded from CDN via script tag,
// but we also provide a fallback canvas-based mini QR placeholder.

// Load qrcode.js dynamically if not already loaded
(function loadQR() {
  if (window.QRCode) return;
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
  s.onerror = () => console.warn('QR library failed to load from CDN');
  document.head.appendChild(s);
})();

/**
 * Generate a QR code as a data URL
 * @param {string} text - Content to encode
 * @param {number} size - Canvas size in pixels
 * @returns {Promise<string>} - dataURL
 */
function generateQRDataURL(text, size = 100) {
  return new Promise((resolve, reject) => {
    const tryGenerate = () => {
      if (!window.QRCode) {
        setTimeout(tryGenerate, 200);
        return;
      }
      const container = document.createElement('div');
      container.style.cssText = 'position:absolute;left:-9999px;top:-9999px;';
      document.body.appendChild(container);

      try {
        const qr = new QRCode(container, {
          text: text || 'https://certgen.app',
          width: size,
          height: size,
          colorDark: '#1a1714',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.M,
        });

        // Wait for QR to render
        setTimeout(() => {
          const img = container.querySelector('img') || container.querySelector('canvas');
          let dataUrl;
          if (img && img.tagName === 'IMG') {
            dataUrl = img.src;
          } else if (img && img.tagName === 'CANVAS') {
            dataUrl = img.toDataURL('image/png');
          } else {
            dataUrl = createFallbackQR(size);
          }
          document.body.removeChild(container);
          resolve(dataUrl);
        }, 100);
      } catch (e) {
        document.body.removeChild(container);
        resolve(createFallbackQR(size));
      }
    };

    tryGenerate();
  });
}

/**
 * Create a simple fallback QR placeholder when library unavailable
 */
function createFallbackQR(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // White background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Simple grid pattern as placeholder
  ctx.fillStyle = '#1a1714';
  const cell = size / 10;

  const pattern = [
    [0,0,1,0,0,0,1,0,0,0],
    [0,1,0,1,0,1,0,1,0,0],
    [1,0,1,0,1,0,1,0,1,0],
    [0,1,0,0,0,1,0,1,0,1],
    [0,0,1,0,1,0,1,0,1,0],
    [1,0,0,1,0,1,0,0,0,1],
    [0,1,0,0,1,0,1,0,1,0],
    [1,0,1,0,0,1,0,1,0,0],
    [0,1,0,1,0,0,1,0,1,1],
    [0,0,1,0,1,0,0,1,0,0],
  ];

  pattern.forEach((row, r) => {
    row.forEach((col, c) => {
      if (col) ctx.fillRect(c * cell, r * cell, cell - 0.5, cell - 0.5);
    });
  });

  // Corner squares (finder patterns)
  const drawFinder = (x, y) => {
    const s = cell * 3;
    ctx.fillStyle = '#1a1714';
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + cell * 0.5, y + cell * 0.5, s - cell, s - cell);
    ctx.fillStyle = '#1a1714';
    ctx.fillRect(x + cell, y + cell, cell, cell);
  };
  drawFinder(0, 0);
  drawFinder(size - cell * 3, 0);
  drawFinder(0, size - cell * 3);

  return canvas.toDataURL('image/png');
}

/**
 * Build QR verification URL
 * @param {string} certId
 * @returns {string}
 */
function buildVerifyURL(certId) {
  return `https://certgen.app/verify/${certId}`;
}