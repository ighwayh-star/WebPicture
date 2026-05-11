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
        '<span>WebPicture</span>',
        '<button class="wp-mini-btn" id="' + PREFIX + '-collapse" title="折叠/展开">' + (s.collapsed ? '▶' : '▼') + '</button>',
      '</div>',
      '<div class="wp-body" id="' + PREFIX + '-body" style="' + (s.collapsed ? 'display:none' : '') + '">',
        '<button class="wp-btn wp-btn-select" id="' + PREFIX + '-select">选择图片</button>',
        '<input type="file" accept="image/*" id="' + PREFIX + '-file" style="display:none">',
        '<div class="wp-row">',
          '<label>透明度</label>',
          '<span class="wp-val" id="' + PREFIX + '-opacity-val">' + s.opacity + '%</span>',
        '</div>',
        '<input type="range" class="wp-range" id="' + PREFIX + '-opacity" min="0" max="100" value="' + s.opacity + '">',
        '<div class="wp-row">',
          '<label>缩放</label>',
          '<span class="wp-val" id="' + PREFIX + '-scale-val">' + s.scale + '%</span>',
        '</div>',
        '<input type="range" class="wp-range" id="' + PREFIX + '-scale" min="10" max="200" value="' + s.scale + '">',
        '<div class="wp-row"><label>位置</label></div>',
        '<div class="wp-grid" id="' + PREFIX + '-grid">' + gridBtns + '</div>',
        '<div class="wp-row">',
          '<label>X偏移</label>',
          '<span class="wp-val" id="' + PREFIX + '-offx-val">' + s.offsetX + 'px</span>',
        '</div>',
        '<input type="range" class="wp-range" id="' + PREFIX + '-offx" min="-500" max="500" value="' + s.offsetX + '">',
        '<div class="wp-row">',
          '<label>Y偏移</label>',
          '<span class="wp-val" id="' + PREFIX + '-offy-val">' + s.offsetY + 'px</span>',
        '</div>',
        '<input type="range" class="wp-range" id="' + PREFIX + '-offy" min="-500" max="500" value="' + s.offsetY + '">',
        '<div class="wp-actions">',
          '<button class="wp-btn wp-btn-reset" id="' + PREFIX + '-reset">重置</button>',
          '<button class="wp-btn wp-btn-toggle" id="' + PREFIX + '-toggle">' + (s.visible ? '隐藏背景' : '显示背景') + '</button>',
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
        collapseBtn.textContent = collapsed ? '▶' : '▼';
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
        'width:240px;',
        'background:#1e1e1e;color:#d4d4d4;',
        'border-radius:8px;box-shadow:0 4px 24px rgba(0,0,0,0.5);',
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;',
        'font-size:13px;line-height:1.4;',
        'user-select:none;',
        'overflow:hidden;',
      '}',
      '#' + PREFIX + '-panel * {',
        'all:unset;',
        'display:revert;',
        'font-family:inherit;font-size:inherit;color:inherit;',
        'box-sizing:border-box;',
      '}',
      '#' + PREFIX + '-titlebar {',
        'display:flex;align-items:center;justify-content:space-between;',
        'padding:8px 10px;',
        'background:#333;',
        'cursor:move;',
        'font-weight:600;font-size:14px;color:#fff;',
      '}',
      '.wp-mini-btn {',
        'cursor:pointer;background:none;border:none;color:#aaa;font-size:12px;padding:2px 6px;',
        'border-radius:3px;',
      '}',
      '.wp-mini-btn:hover { background:#555;color:#fff; }',
      '.wp-body {',
        'padding:10px;display:flex;flex-direction:column;gap:8px;',
      '}',
      '.wp-btn {',
        'cursor:pointer;padding:6px 12px;border:none;border-radius:4px;',
        'font-weight:500;text-align:center;',
        'transition:background 0.15s;',
      '}',
      '.wp-btn-select {',
        'background:#4a9eff;color:#fff;',
      '}',
      '.wp-btn-select:hover { background:#3a8eef; }',
      '.wp-btn-reset {',
        'background:#555;color:#ddd;',
        'flex:1;',
      '}',
      '.wp-btn-reset:hover { background:#666; }',
      '.wp-btn-toggle {',
        'background:#444;color:#ddd;',
        'flex:1;',
      '}',
      '.wp-btn-toggle:hover { background:#555; }',
      '.wp-row {',
        'display:flex;align-items:center;justify-content:space-between;',
      '}',
      '.wp-row label {',
        'font-size:12px;color:#aaa;',
      '}',
      '.wp-val {',
        'font-size:12px;color:#999;min-width:40px;text-align:right;',
      '}',
      '.wp-range {',
        'width:100%;height:4px;',
        'cursor:pointer;',
        'background:#444;border-radius:2px;',
        'appearance:none;-webkit-appearance:none;',
      '}',
      '.wp-range::-webkit-slider-thumb {',
        'appearance:none;-webkit-appearance:none;',
        'width:14px;height:14px;border-radius:50%;',
        'background:#4a9eff;cursor:pointer;',
      '}',
      '.wp-range::-moz-range-thumb {',
        'width:14px;height:14px;border-radius:50%;',
        'background:#4a9eff;cursor:pointer;border:none;',
      '}',
      '.wp-grid {',
        'display:grid;grid-template-columns:repeat(3,1fr);',
        'gap:3px;',
      '}',
      '.wp-pos-btn {',
        'cursor:pointer;padding:4px 8px;',
        'background:#333;border:1px solid #444;border-radius:3px;',
        'text-align:center;font-size:14px;color:#ccc;',
        'transition:background 0.1s,border-color 0.1s;',
      '}',
      '.wp-pos-btn:hover { background:#444; }',
      '.wp-pos-btn.wp-active {',
        'background:#4a9eff;color:#fff;border-color:#4a9eff;',
      '}',
      '.wp-actions {',
        'display:flex;gap:6px;margin-top:2px;',
      '}',
      '#' + PREFIX + '-bg {',
        'transition:opacity 0.15s;',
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
