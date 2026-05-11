// ==UserScript==
// @name         WebPicture
// @namespace    webpicture.local
// @version      1.0.0
// @description  将本机图片设为网页背景，可快捷调整大小、透明度、位置
// @author       WebPicture
// @match        *://*/*
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// ==/UserScript==

(function () {
  'use strict';

  const PREFIX = 'webpicture';
  const STORE_KEY = 'webpicture_settings';
  const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4MB

  const POSITIONS = {
    'top-left':     { x: '0%',   y: '0%',   label: '↖' },
    'top-center':   { x: '50%',  y: '0%',   label: '↑' },
    'top-right':    { x: '100%', y: '0%',   label: '↗' },
    'center-left':  { x: '0%',   y: '50%',  label: '←' },
    'center':       { x: '50%',  y: '50%',  label: '⊙' },
    'center-right': { x: '100%', y: '50%',  label: '→' },
    'bottom-left':  { x: '0%',   y: '100%', label: '↙' },
    'bottom-center': { x: '50%', y: '100%', label: '↓' },
    'bottom-right': { x: '100%', y: '100%', label: '↘' },
  };

  const DEFAULTS = {
    imageData: '',
    opacity: 100,
    scale: 100,
    position: 'center',
    offsetX: 0,
    offsetY: 0,
    visible: true,
    panelX: null,
    panelY: null,
    collapsed: false,
  };

  // ============================================================
  //  Settings Store
  // ============================================================

  function getVal(key, fallback) {
    try {
      if (typeof GM_getValue !== 'undefined') {
        var v = GM_getValue(key);
        if (v !== undefined && v !== null) return v;
      }
    } catch (e) { /* ignore */ }
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var obj = JSON.parse(raw);
        if (key in obj) return obj[key];
      }
    } catch (e) { /* ignore */ }
    return fallback !== undefined ? fallback : DEFAULTS[key];
  }

  function setVal(key, value) {
    var gmOk = false;
    try {
      if (typeof GM_setValue !== 'undefined') {
        GM_setValue(key, value);
        gmOk = true;
      }
    } catch (e) { /* ignore */ }
    try {
      var raw = localStorage.getItem(STORE_KEY);
      var obj = raw ? JSON.parse(raw) : {};
      obj[key] = value;
      var str = JSON.stringify(obj);
      localStorage.setItem(STORE_KEY, str);
    } catch (e) {
      if (!gmOk) {
        alert('WebPicture: 存储空间不足，请使用较小的图片（建议 < 4MB）。');
      }
    }
  }

  function loadAll() {
    var settings = {};
    for (var k in DEFAULTS) {
      settings[k] = getVal(k);
    }
    return settings;
  }

  // ============================================================
  //  Background Layer
  // ============================================================

  var bgEl = null;

  function getBgEl() {
    return document.getElementById(PREFIX + '-bg');
  }

  function createBg() {
    if (getBgEl()) return getBgEl();
    var div = document.createElement('div');
    div.id = PREFIX + '-bg';
    div.style.cssText =
      'position:fixed;inset:0;z-index:0;pointer-events:none;' +
      'background-repeat:no-repeat;background-attachment:fixed;';
    document.body.insertBefore(div, document.body.firstChild);
    bgEl = div;
    return div;
  }

  function removeBg() {
    var el = getBgEl();
    if (el) { el.remove(); bgEl = null; }
  }

  function applyBgStyle(settings) {
    var el = getBgEl() || createBg();
    var s = settings || loadAll();

    if (!s.imageData || !s.visible) {
      el.style.display = 'none';
      return;
    }
    el.style.display = '';
    el.style.backgroundImage = 'url(' + s.imageData + ')';
    el.style.backgroundSize = s.scale + '%';
    el.style.opacity = s.opacity / 100;
    var pos = POSITIONS[s.position] || POSITIONS['center'];
    var ox = Number(s.offsetX) || 0;
    var oy = Number(s.offsetY) || 0;
    el.style.backgroundPosition = 'calc(' + pos.x + ' + ' + ox + 'px) calc(' + pos.y + ' + ' + oy + 'px)';
  }

  // ============================================================
  //  Control Panel
  // ============================================================

  var panelEl = null;
  var dragState = null;

  function getPanelEl() {
    return document.getElementById(PREFIX + '-panel');
  }

  function buildPanelHTML() {
    var s = loadAll();
    var posKeys = Object.keys(POSITIONS);
    var checked = function (k) { return s.position === k ? ' wp-active' : ''; };
    var gridBtns = posKeys.map(function (k) {
      return '<button class="wp-pos-btn' + checked(k) + '" data-pos="' + k + '" title="' + k + '">' + POSITIONS[k].label + '</button>';
    }).join('');

    return [
      '<div class="wp-titlebar" id="' + PREFIX + '-titlebar">',
        '<div class="wp-titlebar-left">',
          '<span class="wp-logo"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg></span>',
          '<span class="wp-title-text">WebPicture</span>',
        '</div>',
        '<button class="wp-mini-btn" id="' + PREFIX + '-collapse" title="折叠/展开"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="' + (s.collapsed ? '9,18 15,12 9,6' : '6,9 12,15 18,9') + '"/></svg></button>',
      '</div>',
      '<div class="wp-body" id="' + PREFIX + '-body" style="' + (s.collapsed ? 'display:none' : '') + '">',
        '<button class="wp-btn wp-btn-primary" id="' + PREFIX + '-select">',
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
          ' 选择图片',
        '</button>',
        '<input type="file" accept="image/*" id="' + PREFIX + '-file" style="display:none">',
        '<div class="wp-divider"></div>',
        '<div class="wp-slider-group">',
          '<div class="wp-row">',
            '<label>透明度</label>',
            '<span class="wp-val" id="' + PREFIX + '-opacity-val">' + s.opacity + '%</span>',
          '</div>',
          '<input type="range" class="wp-range" id="' + PREFIX + '-opacity" min="0" max="100" value="' + s.opacity + '">',
        '</div>',
        '<div class="wp-slider-group">',
          '<div class="wp-row">',
            '<label>缩放</label>',
            '<span class="wp-val" id="' + PREFIX + '-scale-val">' + s.scale + '%</span>',
          '</div>',
          '<input type="range" class="wp-range" id="' + PREFIX + '-scale" min="10" max="200" value="' + s.scale + '">',
        '</div>',
        '<div class="wp-divider"></div>',
        '<div class="wp-section-label">位置</div>',
        '<div class="wp-grid" id="' + PREFIX + '-grid">' + gridBtns + '</div>',
        '<div class="wp-slider-group">',
          '<div class="wp-row">',
            '<label>X 偏移</label>',
            '<span class="wp-val" id="' + PREFIX + '-offx-val">' + s.offsetX + 'px</span>',
          '</div>',
          '<input type="range" class="wp-range" id="' + PREFIX + '-offx" min="-500" max="500" value="' + s.offsetX + '">',
        '</div>',
        '<div class="wp-slider-group">',
          '<div class="wp-row">',
            '<label>Y 偏移</label>',
            '<span class="wp-val" id="' + PREFIX + '-offy-val">' + s.offsetY + 'px</span>',
          '</div>',
          '<input type="range" class="wp-range" id="' + PREFIX + '-offy" min="-500" max="500" value="' + s.offsetY + '">',
        '</div>',
        '<div class="wp-divider"></div>',
        '<div class="wp-actions">',
          '<button class="wp-btn wp-btn-ghost" id="' + PREFIX + '-reset">重置</button>',
          '<button class="wp-btn wp-btn-ghost" id="' + PREFIX + '-toggle">' + (s.visible ? '隐藏背景' : '显示背景') + '</button>',
        '</div>',
      '</div>'
    ].join('');
  }

  function createPanel() {
    if (getPanelEl()) return getPanelEl();
    var div = document.createElement('div');
    div.id = PREFIX + '-panel';
    div.innerHTML = buildPanelHTML();
    document.body.appendChild(div);
    panelEl = div;
    applyPanelPosition();
    bindPanelEvents();
    return div;
  }

  function applyPanelPosition() {
    if (!panelEl) return;
    var s = loadAll();
    if (s.panelX !== null && s.panelY !== null) {
      panelEl.style.left = s.panelX + 'px';
      panelEl.style.top = s.panelY + 'px';
      panelEl.style.right = 'auto';
      panelEl.style.bottom = 'auto';
    }
  }

  function refreshPanelUI() {
    var s = loadAll();
    var opacitySlider = document.getElementById(PREFIX + '-opacity');
    var scaleSlider = document.getElementById(PREFIX + '-scale');
    var offxSlider = document.getElementById(PREFIX + '-offx');
    var offySlider = document.getElementById(PREFIX + '-offy');
    if (opacitySlider) opacitySlider.value = s.opacity;
    if (scaleSlider) scaleSlider.value = s.scale;
    if (offxSlider) offxSlider.value = s.offsetX;
    if (offySlider) offySlider.value = s.offsetY;
    var ov = document.getElementById(PREFIX + '-opacity-val');
    var sv = document.getElementById(PREFIX + '-scale-val');
    var xv = document.getElementById(PREFIX + '-offx-val');
    var yv = document.getElementById(PREFIX + '-offy-val');
    if (ov) ov.textContent = s.opacity + '%';
    if (sv) sv.textContent = s.scale + '%';
    if (xv) xv.textContent = s.offsetX + 'px';
    if (yv) yv.textContent = s.offsetY + 'px';
    var toggleBtn = document.getElementById(PREFIX + '-toggle');
    if (toggleBtn) toggleBtn.textContent = s.visible ? '隐藏背景' : '显示背景';
    // position grid
    var btns = document.querySelectorAll('.wp-pos-btn');
    btns.forEach(function (b) {
      b.classList.toggle('wp-active', b.dataset.pos === s.position);
    });
  }

  function removePanel() {
    var el = getPanelEl();
    if (el) { el.remove(); panelEl = null; }
  }

  // ============================================================
  //  Drag
  // ============================================================

  function onDragStart(e) {
    if (!panelEl) return;
    var rect = panelEl.getBoundingClientRect();
    dragState = {
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
    };
    e.preventDefault();
  }

  function onDragMove(e) {
    if (!dragState || !panelEl) return;
    var dx = e.clientX - dragState.startX;
    var dy = e.clientY - dragState.startY;
    var newLeft = dragState.origLeft + dx;
    var newTop = dragState.origTop + dy;
    // clamp to viewport
    var pw = panelEl.offsetWidth;
    var ph = panelEl.offsetHeight;
    newLeft = Math.max(0, Math.min(newLeft, window.innerWidth - pw));
    newTop = Math.max(0, Math.min(newTop, window.innerHeight - ph));
    panelEl.style.left = newLeft + 'px';
    panelEl.style.top = newTop + 'px';
    panelEl.style.right = 'auto';
    panelEl.style.bottom = 'auto';
  }

  function onDragEnd() {
    if (!dragState || !panelEl) return;
    var left = parseInt(panelEl.style.left, 10);
    var top = parseInt(panelEl.style.top, 10);
    if (!isNaN(left)) setVal('panelX', left);
    if (!isNaN(top)) setVal('panelY', top);
    dragState = null;
  }

  // ============================================================
  //  Event Bindings
  // ============================================================

  function bindPanelEvents() {
    // titlebar drag
    var titlebar = document.getElementById(PREFIX + '-titlebar');
    if (titlebar) {
      titlebar.addEventListener('mousedown', onDragStart);
    }
    document.addEventListener('mousemove', onDragMove);
    document.addEventListener('mouseup', onDragEnd);

    // file picker
    var selectBtn = document.getElementById(PREFIX + '-select');
    var fileInput = document.getElementById(PREFIX + '-file');
    if (selectBtn && fileInput) {
      selectBtn.addEventListener('click', function () {
        fileInput.click();
      });
      fileInput.addEventListener('change', function () {
        var file = fileInput.files[0];
        if (!file) return;
        if (file.size > MAX_FILE_SIZE) {
          alert('WebPicture: 图片文件过大（> 4MB），请选择较小的图片。');
          fileInput.value = '';
          return;
        }
        var reader = new FileReader();
        reader.onload = function () {
          setVal('imageData', reader.result);
          applyBgStyle();
          fileInput.value = '';
        };
        reader.onerror = function () {
          alert('WebPicture: 读取图片失败，请重试。');
          fileInput.value = '';
        };
        reader.readAsDataURL(file);
      });
    }

    // opacity slider
    var opacitySlider = document.getElementById(PREFIX + '-opacity');
    var opacityVal = document.getElementById(PREFIX + '-opacity-val');
    if (opacitySlider) {
      opacitySlider.addEventListener('input', function () {
        var v = parseInt(opacitySlider.value, 10);
        if (opacityVal) opacityVal.textContent = v + '%';
        setVal('opacity', v);
        applyBgStyle();
      });
    }

    // scale slider
    var scaleSlider = document.getElementById(PREFIX + '-scale');
    var scaleVal = document.getElementById(PREFIX + '-scale-val');
    if (scaleSlider) {
      scaleSlider.addEventListener('input', function () {
        var v = parseInt(scaleSlider.value, 10);
        if (scaleVal) scaleVal.textContent = v + '%';
        setVal('scale', v);
        applyBgStyle();
      });
    }

    // position grid
    var grid = document.getElementById(PREFIX + '-grid');
    if (grid) {
      grid.addEventListener('click', function (e) {
        var btn = e.target.closest('.wp-pos-btn');
        if (!btn) return;
        var pos = btn.dataset.pos;
        setVal('position', pos);
        applyBgStyle();
        refreshPanelUI();
      });
    }

    // offset X slider
    var offxSlider = document.getElementById(PREFIX + '-offx');
    var offxVal = document.getElementById(PREFIX + '-offx-val');
    if (offxSlider) {
      offxSlider.addEventListener('input', function () {
        var v = parseInt(offxSlider.value, 10);
        if (offxVal) offxVal.textContent = v + 'px';
        setVal('offsetX', v);
        applyBgStyle();
      });
    }

    // offset Y slider
    var offySlider = document.getElementById(PREFIX + '-offy');
    var offyVal = document.getElementById(PREFIX + '-offy-val');
    if (offySlider) {
      offySlider.addEventListener('input', function () {
        var v = parseInt(offySlider.value, 10);
        if (offyVal) offyVal.textContent = v + 'px';
        setVal('offsetY', v);
        applyBgStyle();
      });
    }

    // toggle visibility
    var toggleBtn = document.getElementById(PREFIX + '-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        var s = loadAll();
        var vis = !s.visible;
        setVal('visible', vis);
        applyBgStyle();
        refreshPanelUI();
      });
    }

    // reset
    var resetBtn = document.getElementById(PREFIX + '-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (!confirm('确定要重置所有设置吗？这将清除当前背景图片。')) return;
        for (var k in DEFAULTS) {
          setVal(k, DEFAULTS[k]);
        }
        removeBg();
        removePanel();
        createBg();
        applyBgStyle();
        createPanel();
        applyPanelPosition();
        refreshPanelUI();
      });
    }

    // collapse
    var collapseBtn = document.getElementById(PREFIX + '-collapse');
    var body = document.getElementById(PREFIX + '-body');
    if (collapseBtn && body) {
      collapseBtn.addEventListener('click', function () {
        var collapsed = body.style.display !== 'none';
        body.style.display = collapsed ? 'none' : '';
        var poly = collapseBtn.querySelector('polyline');
        if (poly) poly.setAttribute('points', collapsed ? '9,18 15,12 9,6' : '6,9 12,15 18,9');
        setVal('collapsed', collapsed);
      });
    }
  }

  // ============================================================
  //  MutationObserver (SPA support)
  // ============================================================

  function ensureBgInBody() {
    if (!document.body) return;
    var bg = getBgEl();
    if (!bg) {
      createBg();
      applyBgStyle();
    } else if (bg.parentNode !== document.body) {
      bg.remove();
      createBg();
      applyBgStyle();
    }
  }

  function ensurePanelInBody() {
    if (!document.body) return;
    var panel = getPanelEl();
    if (!panel) {
      createPanel();
    } else if (panel.parentNode !== document.body) {
      panel.remove();
      createPanel();
      applyPanelPosition();
      refreshPanelUI();
    }
  }

  var observerStarted = false;
  function startObserver() {
    if (observerStarted) return;
    observerStarted = true;
    var observer = new MutationObserver(function () {
      // Only act if body exists but our elements are missing
      if (document.body) {
        ensureBgInBody();
        ensurePanelInBody();
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  // ============================================================
  //  CSS Injection
  // ============================================================

  function injectCSS() {
    var css = [
      '#' + PREFIX + '-panel {',
        'all:initial;',
        'position:fixed;z-index:2147483647;',
        'right:16px;bottom:16px;',
        'width:248px;',
        'background:linear-gradient(180deg,rgba(28,28,31,0.95) 0%,rgba(20,20,23,0.97) 100%);',
        'backdrop-filter:blur(24px) saturate(180%);',
        '-webkit-backdrop-filter:blur(24px) saturate(180%);',
        'color:#e4dfd7;',
        'border-radius:14px;',
        'border:1px solid rgba(255,255,255,0.07);',
        'box-shadow:0 8px 40px rgba(0,0,0,0.55),0 0 0 1px rgba(255,255,255,0.03) inset;',
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;',
        'font-size:12px;line-height:1.5;',
        'user-select:none;',
        'overflow:hidden;',
        'transition:box-shadow 0.3s ease;',
      '}',
      '#' + PREFIX + '-panel:hover {',
        'box-shadow:0 12px 48px rgba(0,0,0,0.65),0 0 0 1px rgba(255,255,255,0.05) inset;',
      '}',
      '#' + PREFIX + '-panel * {',
        'all:unset;',
        'display:revert;',
        'font-family:inherit;font-size:inherit;color:inherit;',
        'box-sizing:border-box;',
      '}',
      '#' + PREFIX + '-titlebar {',
        'display:flex;align-items:center;justify-content:space-between;',
        'padding:10px 14px;',
        'background:rgba(255,255,255,0.025);',
        'border-bottom:1px solid rgba(255,255,255,0.05);',
        'cursor:grab;',
      '}',
      '#' + PREFIX + '-titlebar:active {',
        'cursor:grabbing;',
      '}',
      '.wp-titlebar-left {',
        'display:flex;align-items:center;gap:8px;',
      '}',
      '.wp-logo {',
        'display:flex;align-items:center;justify-content:center;',
        'width:26px;height:26px;',
        'background:linear-gradient(135deg,#bfa575 0%,#8b7340 100%);',
        'border-radius:7px;',
        'color:#1c1c1f;',
        'flex-shrink:0;',
      '}',
      '.wp-logo svg {',
        'display:block;width:14px;height:14px;',
      '}',
      '.wp-title-text {',
        'font-weight:600;font-size:13px;',
        'color:#e4dfd7;',
        'letter-spacing:0.02em;',
      '}',
      '.wp-mini-btn {',
        'cursor:pointer;',
        'width:24px;height:24px;',
        'display:flex;align-items:center;justify-content:center;',
        'border-radius:6px;',
        'color:rgba(255,255,255,0.3);',
        'transition:all 0.2s ease;',
        'flex-shrink:0;',
      '}',
      '.wp-mini-btn svg {',
        'display:block;',
      '}',
      '.wp-mini-btn:hover {',
        'background:rgba(255,255,255,0.07);',
        'color:rgba(255,255,255,0.7);',
      '}',
      '.wp-body {',
        'padding:10px 14px 14px;',
        'display:flex;flex-direction:column;',
        'gap:5px;',
      '}',
      '.wp-btn {',
        'cursor:pointer;',
        'padding:8px 14px;',
        'border:none;border-radius:8px;',
        'font-weight:500;font-size:12px;',
        'text-align:center;',
        'transition:all 0.2s cubic-bezier(0.4,0,0.2,1);',
        'display:flex;align-items:center;justify-content:center;',
        'gap:6px;',
      '}',
      '.wp-btn-primary {',
        'background:linear-gradient(135deg,rgba(191,165,117,0.18) 0%,rgba(191,165,117,0.08) 100%);',
        'color:#c9ae7a;',
        'border:1px solid rgba(191,165,117,0.18);',
      '}',
      '.wp-btn-primary:hover {',
        'background:linear-gradient(135deg,rgba(191,165,117,0.28) 0%,rgba(191,165,117,0.14) 100%);',
        'border-color:rgba(191,165,117,0.3);',
        'color:#d4b982;',
      '}',
      '.wp-btn-primary svg {',
        'display:block;',
      '}',
      '.wp-btn-ghost {',
        'background:rgba(255,255,255,0.03);',
        'color:#8b857a;',
        'border:1px solid rgba(255,255,255,0.05);',
        'flex:1;',
        'padding:7px 10px;',
        'font-size:11px;',
        'font-weight:500;',
      '}',
      '.wp-btn-ghost:hover {',
        'background:rgba(255,255,255,0.07);',
        'color:#c5bfb4;',
        'border-color:rgba(255,255,255,0.1);',
      '}',
      '.wp-divider {',
        'height:1px;',
        'background:rgba(255,255,255,0.05);',
        'margin:4px 0;',
      '}',
      '.wp-slider-group {',
        'display:flex;flex-direction:column;',
        'gap:3px;',
      '}',
      '.wp-section-label {',
        'font-size:10px;font-weight:600;',
        'color:rgba(255,255,255,0.28);',
        'text-transform:uppercase;',
        'letter-spacing:0.08em;',
      '}',
      '.wp-row {',
        'display:flex;align-items:center;justify-content:space-between;',
      '}',
      '.wp-row label {',
        'font-size:11px;color:#8b857a;',
        'font-weight:450;',
      '}',
      '.wp-val {',
        'font-size:11px;',
        'color:#bfa575;',
        'min-width:36px;text-align:right;',
        'font-variant-numeric:tabular-nums;',
        'font-weight:500;',
      '}',
      '.wp-range {',
        'width:100%;height:4px;',
        'cursor:pointer;',
        'background:rgba(255,255,255,0.07);',
        'border-radius:3px;',
        'appearance:none;-webkit-appearance:none;',
        'outline:none;',
      '}',
      '.wp-range::-webkit-slider-thumb {',
        'appearance:none;-webkit-appearance:none;',
        'width:16px;height:16px;',
        'border-radius:50%;',
        'background:#bfa575;',
        'cursor:pointer;',
        'border:2px solid #1c1c1f;',
        'box-shadow:0 2px 8px rgba(0,0,0,0.35);',
        'transition:transform 0.15s ease,box-shadow 0.15s ease;',
      '}',
      '.wp-range::-webkit-slider-thumb:hover {',
        'transform:scale(1.15);',
        'box-shadow:0 2px 14px rgba(191,165,117,0.45);',
      '}',
      '.wp-range::-moz-range-thumb {',
        'width:16px;height:16px;',
        'border-radius:50%;',
        'background:#bfa575;',
        'cursor:pointer;',
        'border:2px solid #1c1c1f;',
        'box-shadow:0 2px 8px rgba(0,0,0,0.35);',
      '}',
      '.wp-range::-moz-range-thumb:hover {',
        'box-shadow:0 2px 14px rgba(191,165,117,0.45);',
      '}',
      '.wp-range::-moz-range-track {',
        'background:rgba(255,255,255,0.07);',
        'border-radius:3px;',
        'height:4px;',
      '}',
      '.wp-grid {',
        'display:grid;grid-template-columns:repeat(3,1fr);',
        'gap:4px;',
      '}',
      '.wp-pos-btn {',
        'cursor:pointer;',
        'padding:6px 8px;',
        'background:rgba(255,255,255,0.025);',
        'border:1px solid rgba(255,255,255,0.05);',
        'border-radius:7px;',
        'text-align:center;font-size:13px;color:#6b6760;',
        'transition:all 0.2s ease;',
      '}',
      '.wp-pos-btn:hover {',
        'background:rgba(255,255,255,0.06);',
        'color:#b5afa4;',
        'border-color:rgba(255,255,255,0.1);',
      '}',
      '.wp-pos-btn.wp-active {',
        'background:linear-gradient(135deg,rgba(191,165,117,0.22) 0%,rgba(191,165,117,0.12) 100%);',
        'color:#bfa575;',
        'border-color:rgba(191,165,117,0.3);',
        'box-shadow:0 0 16px rgba(191,165,117,0.08);',
      '}',
      '.wp-actions {',
        'display:flex;gap:6px;',
      '}',
      '#' + PREFIX + '-bg {',
        'transition:opacity 0.3s ease;',
      '}',
    ].join('\n');

    var style = document.createElement('style');
    style.id = PREFIX + '-style';
    style.textContent = css;
    document.head.appendChild(style);
  }

  // ============================================================
  //  Init
  // ============================================================

  function init() {
    if (!document.body) {
      // body not ready yet, wait
      setTimeout(init, 50);
      return;
    }
    injectCSS();
    createBg();
    applyBgStyle();
    createPanel();
    applyPanelPosition();
    startObserver();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
