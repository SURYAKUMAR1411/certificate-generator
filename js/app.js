// ── app.js ── Landing Page Logic ──

document.addEventListener('DOMContentLoaded', () => {
  initLandingAnimations();
  initModeCardInteractions();
  initFeatureStripCounter();
  checkBrowserSupport();
});

// ── Staggered entrance animations ──
function initLandingAnimations() {
  const elements = [
    { selector: '.hero-eyebrow', delay: 0 },
    { selector: '.hero-title', delay: 80 },
    { selector: '.hero-subtitle', delay: 160 },
    { selector: '.mode-cards', delay: 260 },
    { selector: '.feature-strip', delay: 360 },
  ];

  elements.forEach(({ selector, delay }) => {
    const el = document.querySelector(selector);
    if (!el) return;
    el.style.opacity = '0';
    el.style.transform = 'translateY(24px)';
    el.style.transition = 'none';

    setTimeout(() => {
      el.style.transition = 'opacity 0.55s cubic-bezier(0.4,0,0.2,1), transform 0.55s cubic-bezier(0.34,1.56,0.64,1)';
      el.style.opacity = '1';
      el.style.transform = 'translateY(0)';
    }, delay);
  });
}

// ── Mode card hover interactions ──
function initModeCardInteractions() {
  const cards = document.querySelectorAll('.mode-card');

  cards.forEach(card => {
    // Tilt effect on mouse move
    card.addEventListener('mousemove', e => {
      const rect = card.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = (e.clientX - cx) / (rect.width / 2);
      const dy = (e.clientY - cy) / (rect.height / 2);
      card.style.transform = `translateY(-4px) rotateX(${-dy * 3}deg) rotateY(${dx * 3}deg)`;
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
      card.style.transition = 'all 0.4s cubic-bezier(0.4,0,0.2,1)';
    });

    card.addEventListener('mouseenter', () => {
      card.style.transition = 'box-shadow 0.2s, border-color 0.2s';
    });

    // Ripple on click
    card.addEventListener('click', function (e) {
      const ripple = document.createElement('span');
      const rect = card.getBoundingClientRect();
      ripple.style.cssText = `
        position:absolute;
        width:10px; height:10px;
        background: rgba(201,98,47,0.25);
        border-radius:50%;
        left:${e.clientX - rect.left - 5}px;
        top:${e.clientY - rect.top - 5}px;
        pointer-events:none;
        animation: rippleExpand 0.5s ease-out forwards;
        z-index:10;
      `;
      card.style.position = 'relative';
      card.appendChild(ripple);
      setTimeout(() => ripple.remove(), 600);
    });
  });

  // Inject ripple keyframe once
  if (!document.getElementById('rippleStyle')) {
    const style = document.createElement('style');
    style.id = 'rippleStyle';
    style.textContent = `
      @keyframes rippleExpand {
        from { transform: scale(1); opacity: 1; }
        to   { transform: scale(30); opacity: 0; }
      }
    `;
    document.head.appendChild(style);
  }
}

// ── Animated stat counters in feature strip ──
function initFeatureStripCounter() {
  // Nothing numeric on landing, but animate feature items on scroll
  const items = document.querySelectorAll('.feature-item');
  if (!items.length) return;

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.animation = 'featureItemIn 0.4s cubic-bezier(0.34,1.56,0.64,1) forwards';
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });

  // Inject animation
  if (!document.getElementById('featureStyle')) {
    const style = document.createElement('style');
    style.id = 'featureStyle';
    style.textContent = `
      @keyframes featureItemIn {
        from { opacity:0; transform:scale(0.8); }
        to   { opacity:1; transform:scale(1); }
      }
      .feature-item { opacity:0; }
    `;
    document.head.appendChild(style);
  }

  items.forEach((item, i) => {
    item.style.animationDelay = `${i * 60}ms`;
    observer.observe(item);
  });
}

// ── Browser support check ──
function checkBrowserSupport() {
  const issues = [];

  if (!window.FileReader) issues.push('FileReader API');
  if (!window.Blob) issues.push('Blob API');
  if (!HTMLCanvasElement.prototype.toDataURL) issues.push('Canvas API');

  if (issues.length > 0) {
    const banner = document.createElement('div');
    banner.style.cssText = `
      position:fixed; top:60px; left:0; right:0; z-index:999;
      background:#fef9e7; border-bottom:1px solid #f0d080;
      padding:10px 24px; text-align:center;
      font-size:13px; color:#7a6000;
    `;
    banner.innerHTML = `⚠ Your browser may not support: ${issues.join(', ')}. For best results, use Chrome or Firefox.
      <button onclick="this.parentElement.remove()" style="margin-left:12px;background:none;border:none;cursor:pointer;font-size:16px;color:#7a6000;">×</button>`;
    document.body.appendChild(banner);
  }
}

// ── Keyboard shortcut: press Enter or Space on mode cards ──
document.addEventListener('keydown', e => {
  const focused = document.activeElement;
  if (focused?.classList.contains('mode-card') && (e.key === 'Enter' || e.key === ' ')) {
    focused.click();
  }
});