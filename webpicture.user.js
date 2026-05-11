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
  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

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
    hidden: false,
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
        alert('WebPicture: 存储空间不足，请使用较小的图片（建议 < 10MB）。');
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

  function getImgEl() {
    var bg = getBgEl();
    return bg ? bg.querySelector('img') : null;
  }

  function createBg() {
    if (getBgEl()) return getBgEl();
    var div = document.createElement('div');
    div.id = PREFIX + '-bg';
    div.style.cssText = 'position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;';
    var img = document.createElement('img');
    img.style.cssText = 'position:absolute;max-width:none;display:none;';
    img.draggable = false;
    div.appendChild(img);
    document.body.insertBefore(div, document.body.firstChild);
    bgEl = div;
    return div;
  }

  function removeBg() {
    var el = getBgEl();
    if (el) { el.remove(); bgEl = null; }
  }

  function applyBgStyle(settings) {
    createBg();
    var img = getImgEl();
    var s = settings || loadAll();

    if (!img || !s.imageData || !s.visible) {
      if (img) img.style.display = 'none';
      return;
    }
    img.style.display = '';
    img.src = s.imageData;
    img.style.width = s.scale + '%';
    img.style.opacity = s.opacity / 100;
    var pos = POSITIONS[s.position] || POSITIONS['center'];
    var ox = Number(s.offsetX) || 0;
    var oy = Number(s.offsetY) || 0;
    img.style.left = 'calc(' + pos.x + ' + ' + ox + 'px)';
    img.style.top = 'calc(' + pos.y + ' + ' + oy + 'px)';
    // translate to align image edge with container edge
    var tx = pos.x === '0%' ? '0' : pos.x === '50%' ? '-50%' : '-100%';
    var ty = pos.y === '0%' ? '0' : pos.y === '50%' ? '-50%' : '-100%';
    img.style.transform = 'translate(' + tx + ',' + ty + ')';
  }

  // ============================================================
  //  Control Panel
  // ============================================================

  var panelEl = null;
  var dragState = null;
  var dragMoved = false;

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
        '<span class="wp-title-text">WebPicture</span>',
        '<button class="wp-hide-btn" id="' + PREFIX + '-hide-panel">隐藏面板</button>',
      '</div>',
      '<div class="wp-body" id="' + PREFIX + '-body">',
        '<button class="wp-btn wp-btn-select" id="' + PREFIX + '-select">',
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
          '<span>选择图片</span>',
        '</button>',
        '<input type="file" accept="image/*" id="' + PREFIX + '-file" style="display:none">',
        '<div class="wp-section">',
          '<div class="wp-row">',
            '<label>透明度</label>',
            '<span class="wp-val" id="' + PREFIX + '-opacity-val">' + s.opacity + '%</span>',
          '</div>',
          '<input type="range" class="wp-range" id="' + PREFIX + '-opacity" min="0" max="100" value="' + s.opacity + '">',
        '</div>',
        '<div class="wp-section">',
          '<div class="wp-row">',
            '<label>缩放</label>',
            '<span class="wp-val" id="' + PREFIX + '-scale-val">' + s.scale + '%</span>',
          '</div>',
          '<input type="range" class="wp-range" id="' + PREFIX + '-scale" min="10" max="200" value="' + s.scale + '">',
        '</div>',
        '<div class="wp-section-label">位置</div>',
        '<div class="wp-grid" id="' + PREFIX + '-grid">' + gridBtns + '</div>',
        '<div class="wp-section">',
          '<div class="wp-row">',
            '<label>X 偏移</label>',
            '<span class="wp-val" id="' + PREFIX + '-offx-val">' + s.offsetX + 'px</span>',
          '</div>',
          '<input type="range" class="wp-range" id="' + PREFIX + '-offx" min="-500" max="500" value="' + s.offsetX + '">',
        '</div>',
        '<div class="wp-section">',
          '<div class="wp-row">',
            '<label>Y 偏移</label>',
            '<span class="wp-val" id="' + PREFIX + '-offy-val">' + s.offsetY + 'px</span>',
          '</div>',
          '<input type="range" class="wp-range" id="' + PREFIX + '-offy" min="-500" max="500" value="' + s.offsetY + '">',
        '</div>',
        '<div class="wp-actions">',
          '<button class="wp-btn wp-btn-link" id="' + PREFIX + '-reset-offset">重置偏移</button>',
          '<span class="wp-link-sep">·</span>',
          '<button class="wp-btn wp-btn-link" id="' + PREFIX + '-reset">全部初始化</button>',
          '<span class="wp-link-sep">·</span>',
          '<button class="wp-btn wp-btn-link" id="' + PREFIX + '-toggle">' + (s.visible ? '隐藏背景' : '显示背景') + '</button>',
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

  function getDotEl() {
    return document.getElementById(PREFIX + '-dot');
  }

  function removeDot() {
    var el = getDotEl();
    if (el) { el.remove(); }
  }

  function createDot(x, y) {
    if (getDotEl()) return getDotEl();
    var div = document.createElement('div');
    div.id = PREFIX + '-dot';
    document.body.appendChild(div);
    // position: use provided coords, saved coords, or default bottom-right
    if (x !== undefined && y !== undefined) {
      div.style.left = x + 'px';
      div.style.top = y + 'px';
    } else {
      var s = loadAll();
      if (s.panelX !== null && s.panelY !== null) {
        div.style.left = s.panelX + 'px';
        div.style.top = s.panelY + 'px';
      } else {
        div.style.right = '24px';
        div.style.bottom = '24px';
      }
    }
    // drag
    div.addEventListener('mousedown', function (e) {
      if (!div) return;
      dragMoved = false;
      var rect = div.getBoundingClientRect();
      dragState = {
        startX: e.clientX,
        startY: e.clientY,
        origLeft: rect.left,
        origTop: rect.top,
        dotDrag: true,
      };
      e.preventDefault();
    });
    // click to restore panel
    div.addEventListener('click', function (e) {
      if (dragMoved) return;
      var rect = div.getBoundingClientRect();
      setVal('panelX', rect.left);
      setVal('panelY', rect.top);
      setVal('hidden', false);
      div.remove();
      createPanel();
      applyPanelPosition();
      refreshPanelUI();
    });
    return div;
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
    if (!dragState) return;
    var el = dragState.dotDrag ? getDotEl() : panelEl;
    if (!el) return;
    var dx = e.clientX - dragState.startX;
    var dy = e.clientY - dragState.startY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragMoved = true;
    var newLeft = dragState.origLeft + dx;
    var newTop = dragState.origTop + dy;
    var pw = el.offsetWidth;
    var ph = el.offsetHeight;
    newLeft = Math.max(0, Math.min(newLeft, window.innerWidth - pw));
    newTop = Math.max(0, Math.min(newTop, window.innerHeight - ph));
    el.style.left = newLeft + 'px';
    el.style.top = newTop + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  }

  function onDragEnd() {
    if (!dragState) return;
    if (dragState.dotDrag) {
      var dot = getDotEl();
      if (dot) {
        var l = parseInt(dot.style.left, 10);
        var t = parseInt(dot.style.top, 10);
        if (!isNaN(l)) setVal('panelX', l);
        if (!isNaN(t)) setVal('panelY', t);
      }
    } else if (panelEl) {
      var left = parseInt(panelEl.style.left, 10);
      var top = parseInt(panelEl.style.top, 10);
      if (!isNaN(left)) setVal('panelX', left);
      if (!isNaN(top)) setVal('panelY', top);
    }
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
          alert('WebPicture: 图片文件过大（> 10MB），请选择较小的图片。');
          fileInput.value = '';
          return;
        }
        var reader = new FileReader();
        reader.onload = function () {
          console.log('[WebPicture] reader.onload: got data URL, length=' + reader.result.length);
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

    // reset offsets
    var resetOffBtn = document.getElementById(PREFIX + '-reset-offset');
    if (resetOffBtn) {
      resetOffBtn.addEventListener('click', function () {
        setVal('offsetX', 0);
        setVal('offsetY', 0);
        if (offxSlider) { offxSlider.value = 0; offxSlider.dispatchEvent(new Event('input', { bubbles: true })); }
        if (offySlider) { offySlider.value = 0; offySlider.dispatchEvent(new Event('input', { bubbles: true })); }
        if (offxVal) offxVal.textContent = '0px';
        if (offyVal) offyVal.textContent = '0px';
        applyBgStyle();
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
        removeDot();
        createBg();
        applyBgStyle();
        createPanel();
        applyPanelPosition();
        refreshPanelUI();
      });
    }

    // hide panel → dot
    var hideBtn = document.getElementById(PREFIX + '-hide-panel');
    if (hideBtn) {
      hideBtn.addEventListener('click', function () {
        var panel = getPanelEl();
        if (!panel) return;
        var rect = panel.getBoundingClientRect();
        setVal('hidden', true);
        panel.remove();
        panelEl = null;
        createDot(rect.right - 18, rect.bottom - 18);
      });
    }

    // wheel-to-adjust on all range sliders
    function addWheel(slider, step) {
      step = step || 1;
      slider.addEventListener('wheel', function (e) {
        e.preventDefault();
        var min = parseInt(slider.min, 10);
        var max = parseInt(slider.max, 10);
        var delta = e.deltaY > 0 ? -step : step;
        if (e.shiftKey) delta = e.deltaY > 0 ? -(step * 10) : (step * 10);
        var newVal = parseInt(slider.value, 10) + delta;
        newVal = Math.max(min, Math.min(max, newVal));
        slider.value = newVal;
        slider.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    if (opacitySlider) addWheel(opacitySlider);
    if (scaleSlider) addWheel(scaleSlider);
    if (offxSlider) addWheel(offxSlider, 3);
    if (offySlider) addWheel(offySlider, 3);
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
    var s = loadAll();
    var panel = getPanelEl();
    var dot = getDotEl();
    if (!panel && !dot) {
      if (s.hidden) { createDot(); } else { createPanel(); }
    } else if (panel && panel.parentNode !== document.body) {
      panel.remove();
      panelEl = null;
      if (s.hidden) { createDot(); } else { createPanel(); applyPanelPosition(); refreshPanelUI(); }
    } else if (dot && dot.parentNode !== document.body) {
      dot.remove();
      createDot();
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
      '@keyframes wpFadeIn {',
        'from { opacity:0; transform:translateY(12px) scale(0.96); }',
        'to   { opacity:1; transform:translateY(0) scale(1); }',
      '}',
      '@keyframes wpShimmer {',
        '0%   { background-position:-200% 0; }',
        '100% { background-position:200% 0; }',
      '}',
      '#' + PREFIX + '-panel {',
        'all:initial;',
        'position:fixed;z-index:2147483647;',
        'right:20px;bottom:20px;',
        'width:280px;',
        'background:linear-gradient(165deg,rgba(255,255,255,0.78) 0%,rgba(255,246,248,0.82) 35%,rgba(254,238,242,0.86) 100%);',
        'backdrop-filter:blur(32px) saturate(170%) brightness(1.05);',
        '-webkit-backdrop-filter:blur(32px) saturate(170%) brightness(1.05);',
        'color:#3d202a;',
        'border-radius:24px;',
        'border:1px solid rgba(228,140,152,0.16);',
        'box-shadow:0 1px 2px rgba(190,70,90,0.04),0 4px 16px rgba(190,70,90,0.06),0 12px 48px rgba(190,70,90,0.1),inset 0 1px 0 rgba(255,255,255,0.7),inset 0 -1px 0 rgba(255,255,255,0.2);',
        'font-family:"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;',
        'font-size:12px;line-height:1.55;',
        'user-select:none;',
        'overflow:hidden;',
        'animation:wpFadeIn 0.5s cubic-bezier(0.22,0.61,0.36,1) both;',
        'transition:box-shadow 0.4s ease,transform 0.35s cubic-bezier(0.22,0.61,0.36,1);',
      '}',
      '#' + PREFIX + '-panel::before {',
        'content:"";',
        'position:absolute;inset:0;pointer-events:none;z-index:1;',
        'border-radius:inherit;',
        'background:url("data:image/svg+xml,%3Csvg viewBox=\'0 0 256 256\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.75\' numOctaves=\'4\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\' opacity=\'0.03\'/%3E%3C/svg%3E");',
        'opacity:0.4;',
      '}',
      '#' + PREFIX + '-panel::after {',
        'content:"";',
        'position:absolute;top:0;left:12px;right:12px;height:1px;pointer-events:none;z-index:2;',
        'background:linear-gradient(90deg,transparent 0%,rgba(255,255,255,0.5) 20%,rgba(255,255,255,0.7) 50%,rgba(255,255,255,0.5) 80%,transparent 100%);',
      '}',
      '#' + PREFIX + '-panel:hover {',
        'box-shadow:0 2px 4px rgba(190,70,90,0.05),0 6px 24px rgba(190,70,90,0.08),0 16px 56px rgba(190,70,90,0.13),inset 0 1px 0 rgba(255,255,255,0.75),inset 0 -1px 0 rgba(255,255,255,0.25);',
        'transform:translateY(-2px);',
      '}',
      '#' + PREFIX + '-dot {',
        'position:fixed;z-index:2147483647;',
        'width:24px;height:24px;',
        'border-radius:50%;',
        'box-sizing:border-box;',
        'background:linear-gradient(165deg,rgba(255,255,255,0.65) 0%,rgba(255,246,248,0.7) 35%,rgba(254,238,242,0.75) 100%);',
        'backdrop-filter:blur(12px) saturate(150%);',
        '-webkit-backdrop-filter:blur(12px) saturate(150%);',
        'border:1px solid rgba(228,140,152,0.2);',
        'box-shadow:0 2px 8px rgba(190,70,90,0.08),0 0 0 1px rgba(196,77,97,0.04);',
        'cursor:pointer;',
        'user-select:none;',
        'transition:transform 0.25s ease,box-shadow 0.25s ease,opacity 0.3s ease;',
        'animation:wpFadeIn 0.35s cubic-bezier(0.22,0.61,0.36,1) both;',
      '}',
      '#' + PREFIX + '-dot:hover {',
        'transform:scale(1.25);',
        'box-shadow:0 4px 16px rgba(190,70,90,0.14),0 0 0 2px rgba(196,77,97,0.08);',
      '}',
      ':where(#' + PREFIX + '-panel) * {',
        'all:unset;',
        'display:revert;',
        'font-family:inherit;font-size:inherit;color:inherit;',
        'box-sizing:border-box;',
      '}',
      '#' + PREFIX + '-titlebar {',
        'display:flex;align-items:center;justify-content:space-between;',
        'padding:16px 20px 8px;',
        'cursor:grab;position:relative;z-index:3;',
      '}',
      '#' + PREFIX + '-titlebar:active {',
        'cursor:grabbing;',
      '}',
      '.wp-title-text {',
        'font-weight:300;font-size:19px;',
        'color:#c44d61;',
        'letter-spacing:0.04em;',
        'line-height:1;',
        'position:relative;',
      '}',
      '.wp-hide-btn {',
        'cursor:pointer;',
        'color:#c44d61;',
        'font-size:12px;font-weight:450;',
        'letter-spacing:0.02em;',
        'opacity:0.7;',
        'transition:opacity 0.2s ease;',
        'flex-shrink:0;',
        'line-height:1;',
      '}',
      '.wp-hide-btn:hover {',
        'opacity:1;',
      '}',
      '.wp-body {',
        'padding:4px 20px 20px;',
        'display:flex;flex-direction:column;',
        'gap:10px;',
        'position:relative;z-index:3;',
      '}',
      '.wp-btn {',
        'cursor:pointer;',
        'text-align:center;',
        'transition:all 0.3s cubic-bezier(0.22,0.61,0.36,1);',
        'display:flex;align-items:center;justify-content:center;',
        'gap:6px;',
      '}',
      '.wp-btn-select {',
        'padding:11px 18px;',
        'border-radius:16px;',
        'background:linear-gradient(135deg,#fce4ea 0%,#fde8ee 100%);',
        'color:#c44d61;',
        'font-weight:500;font-size:13px;',
        'letter-spacing:0.02em;',
        'border:1px solid rgba(228,140,152,0.18);',
        'box-shadow:0 2px 10px rgba(196,77,97,0.07),inset 0 1px 0 rgba(255,255,255,0.6);',
        'position:relative;overflow:hidden;',
      '}',
      '.wp-btn-select::after {',
        'content:"";',
        'position:absolute;inset:0;pointer-events:none;',
        'background:linear-gradient(90deg,transparent 0%,rgba(255,255,255,0.4) 50%,transparent 100%);',
        'background-size:200% 100%;',
        'animation:wpShimmer 3s ease-in-out infinite;',
      '}',
      '.wp-btn-select svg {',
        'display:block;position:relative;z-index:1;',
      '}',
      '.wp-btn-select span,',
      '.wp-btn-select text {',
        'position:relative;z-index:1;',
      '}',
      '.wp-btn-select:hover {',
        'background:linear-gradient(135deg,#fde8ee 0%,#fbedf2 100%);',
        'box-shadow:0 4px 18px rgba(196,77,97,0.14),inset 0 1px 0 rgba(255,255,255,0.7);',
        'border-color:rgba(228,140,152,0.3);',
        'transform:translateY(-1px);',
      '}',
      '.wp-btn-select:active {',
        'transform:translateY(0) scale(0.98);',
        'box-shadow:0 1px 4px rgba(196,77,97,0.05),inset 0 1px 0 rgba(255,255,255,0.4);',
      '}',
      '.wp-btn-link {',
        'background:none;',
        'padding:4px 4px;',
        'color:#c97a89;',
        'font-size:11px;',
        'font-weight:450;',
        'letter-spacing:0.02em;',
        'border:none;',
        'border-radius:0;',
        'position:relative;',
      '}',
      '.wp-btn-link::after {',
        'content:"";',
        'position:absolute;bottom:2px;left:4px;right:4px;height:1px;',
        'background:rgba(196,77,97,0.15);',
        'transform:scaleX(0);transition:transform 0.3s ease;',
      '}',
      '.wp-btn-link:hover {',
        'color:#c44d61;',
      '}',
      '.wp-btn-link:hover::after {',
        'transform:scaleX(1);',
        'background:rgba(196,77,97,0.35);',
      '}',
      '.wp-link-sep {',
        'color:rgba(196,77,97,0.15);',
        'font-size:11px;',
        'align-self:center;',
        'user-select:none;',
      '}',
      '.wp-section {',
        'display:flex;flex-direction:column;',
        'gap:5px;',
      '}',
      '.wp-section-label {',
        'font-size:9px;font-weight:600;',
        'color:rgba(180,100,115,0.4);',
        'text-transform:uppercase;',
        'letter-spacing:0.14em;',
      '}',
      '.wp-row {',
        'display:flex;align-items:baseline;justify-content:space-between;',
      '}',
      '.wp-row label {',
        'font-size:12px;color:#8c5b65;',
        'font-weight:450;letter-spacing:0.02em;',
      '}',
      '.wp-val {',
        'font-size:11px;',
        'color:#c97a89;',
        'min-width:40px;text-align:right;',
        'font-variant-numeric:tabular-nums;',
        'font-weight:500;',
      '}',
      '.wp-range {',
        'width:100%;height:6px;',
        'cursor:pointer;',
        'background:linear-gradient(90deg,rgba(245,200,210,0.4) 0%,rgba(245,200,210,0.85) 100%);',
        'border-radius:4px;',
        'appearance:none;-webkit-appearance:none;',
        'outline:none;',
      '}',
      '.wp-range::-webkit-slider-thumb {',
        'appearance:none;-webkit-appearance:none;',
        'width:18px;height:18px;',
        'border-radius:50%;',
        'background:#e8919c;',
        'cursor:pointer;',
        'border:2px solid #fff;',
        'box-shadow:0 2px 8px rgba(196,77,97,0.2),0 0 0 1px rgba(196,77,97,0.06);',
        'transition:transform 0.25s ease,box-shadow 0.25s ease;',
      '}',
      '.wp-range::-webkit-slider-thumb:hover {',
        'transform:scale(1.18);',
        'box-shadow:0 4px 18px rgba(196,77,97,0.32),0 0 0 2px rgba(196,77,97,0.08);',
      '}',
      '.wp-range::-webkit-slider-thumb:active {',
        'transform:scale(1.08);',
      '}',
      '.wp-range::-moz-range-thumb {',
        'width:18px;height:18px;',
        'border-radius:50%;',
        'background:#e8919c;',
        'cursor:pointer;',
        'border:2px solid #fff;',
        'box-shadow:0 2px 8px rgba(196,77,97,0.2),0 0 0 1px rgba(196,77,97,0.06);',
      '}',
      '.wp-range::-moz-range-thumb:hover {',
        'box-shadow:0 4px 18px rgba(196,77,97,0.32),0 0 0 2px rgba(196,77,97,0.08);',
      '}',
      '.wp-range::-moz-range-track {',
        'background:linear-gradient(90deg,rgba(245,200,210,0.4) 0%,rgba(245,200,210,0.85) 100%);',
        'border-radius:4px;',
        'height:6px;',
      '}',
      '.wp-grid {',
        'display:grid;grid-template-columns:repeat(3,1fr);',
        'gap:7px;',
        'justify-items:center;',
      '}',
      '.wp-pos-btn {',
        'cursor:pointer;',
        'width:40px;height:40px;',
        'display:flex;align-items:center;justify-content:center;',
        'background:rgba(252,228,234,0.45);',
        'border:1.5px solid rgba(228,140,152,0.12);',
        'border-radius:50%;',
        'font-size:13px;color:#c48b97;',
        'transition:all 0.3s cubic-bezier(0.22,0.61,0.36,1);',
        'position:relative;',
      '}',
      '.wp-pos-btn:hover {',
        'background:rgba(252,228,234,0.8);',
        'color:#c44d61;',
        'border-color:rgba(228,140,152,0.28);',
        'transform:scale(1.1);',
        'box-shadow:0 4px 16px rgba(196,77,97,0.1);',
      '}',
      '.wp-pos-btn:active {',
        'transform:scale(0.95);',
      '}',
      '.wp-pos-btn.wp-active {',
        'background:linear-gradient(135deg,#e8919c 0%,#e07d8a 100%);',
        'color:#fff;',
        'border-color:#d97280;',
        'box-shadow:0 4px 16px rgba(232,145,156,0.4),inset 0 1px 0 rgba(255,255,255,0.25);',
      '}',
      '.wp-actions {',
        'display:flex;align-items:center;justify-content:center;',
        'gap:2px;',
        'padding-top:6px;',
      '}',
      '#' + PREFIX + '-bg img {',
        'transition:opacity 0.45s ease;',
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

  function loadFont() {
    if (!document.head) return;
    try {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600&display=swap';
      document.head.appendChild(link);
    } catch (e) { /* CSP may block external fonts */ }
  }

  function init() {
    if (!document.body) {
      setTimeout(init, 50);
      return;
    }
    loadFont();
    injectCSS();
    createBg();
    applyBgStyle();
    var s = loadAll();
    if (s.hidden) {
      createDot();
    } else {
      createPanel();
      applyPanelPosition();
    }
    startObserver();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
