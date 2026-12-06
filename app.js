/* ارسم والوّن — تطبيق رسم للأطفال والكبار */
(function () {
  'use strict';

  /* ---------------- element refs ---------------- */
  var app = document.getElementById('app');
  var art = document.getElementById('art');
  var preview = document.getElementById('preview');
  var sheet = document.getElementById('sheet');
  var actx = art.getContext('2d', { willReadFrequently: true });
  var pctx = preview.getContext('2d');
  var paletteEl = document.getElementById('palette');
  var sizeRange = document.getElementById('sizeRange');
  var opacityRange = document.getElementById('opacityRange');
  var dotPreview = document.getElementById('dotPreview');
  var filledToggle = document.getElementById('filledToggle');
  var bgColor = document.getElementById('bgColor');
  var customColor = document.getElementById('customColor');
  var btnUndo = document.getElementById('btnUndo');
  var btnRedo = document.getElementById('btnRedo');
  var btnSave = document.getElementById('btnSave');
  var btnInstall = document.getElementById('btnInstall');
  var btnMode = document.getElementById('btnMode');
  var btnMore = document.getElementById('btnMore');
  var modalActions = document.getElementById('modalActions');
  var toastEl = document.getElementById('toast');
  var modal = document.getElementById('modal');
  var modalBody = document.getElementById('modalBody');
  var modalTitle = document.getElementById('modalTitle');
  var modalClose = document.getElementById('modalClose');
  var brushRow = document.getElementById('brushRow');

  /* ---------------- palettes ---------------- */
  var FULL_PALETTE = [
    '#000000', '#3d3d3d', '#6e6e6e', '#9e9e9e', '#d0d0d0', '#ffffff',
    '#7a3b1e', '#a0522d', '#c68642', '#e0ac69', '#f1c27d', '#ffdbac',
    '#ff2d55', '#ff5c8a', '#ff8fab', '#c81d4e', '#8b0033', '#ffd1dc',
    '#ff9500', '#ffb340', '#ffcc00', '#ffe066', '#fff3b0', '#c9a227',
    '#34c759', '#5ddc7c', '#a8e063', '#1b7f4b', '#0f5132', '#c6ffb3',
    '#00c2ff', '#3aa9ff', '#0a84ff', '#5e5ce6', '#7c5cff', '#c3a6ff',
    '#2ec4b6', '#00b3a4', '#7fffd4', '#b2f7ef', '#ff6b6b', '#e8356d'
  ];
  var KIDS_PALETTE = [
    '#000000', '#ffffff', '#ff2d55', '#ff9500',
    '#ffcc00', '#34c759', '#2ec4b6', '#00c2ff',
    '#7c5cff', '#ff8fab', '#c68642', '#a0522d'
  ];
  var KIDS_SIZES = [6, 16, 34];
  var STAMPS = ['⭐', '❤️', '🌸', '🦋', '🌈', '😺', '🐣', '🍓', '☀️', '🌙', '🎈', '🍭'];

  /* ---------------- state ---------------- */
  var state = {
    mode: 'kids',
    tool: 'brush',
    brush: 'pen',
    color: '#ff2d55',
    size: 10,
    opacity: 1,
    filled: false,
    bg: '#ffffff',
    stamp: '⭐'
  };

  var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  var history = [];
  var redoStack = [];
  var MAX_HISTORY = 24;
  var strokeCount = 0;
  var restoring = false;
  var drawing = false;
  var lastPoint = null;
  var shapeStart = null;
  var hue = 0;
  var strokeId = 0;

  /* ---------------- palette build ---------------- */
  function buildPalette(list) {
    paletteEl.innerHTML = '';
    list.forEach(function (hex) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.background = hex;
      b.dataset.color = hex;
      b.setAttribute('aria-label', hex);
      if (hex.toLowerCase() === state.color.toLowerCase()) b.classList.add('active');
      paletteEl.appendChild(b);
    });
  }

  function paintSwatches() {
    var all = paletteEl.querySelectorAll('.swatch');
    for (var i = 0; i < all.length; i++) {
      all[i].classList.toggle('active', all[i].dataset.color.toLowerCase() === state.color.toLowerCase());
    }
  }

  /* ---------------- stamps row ---------------- */
  var stampRow = document.createElement('div');
  stampRow.className = 'brush-row hidden';
  stampRow.id = 'stampRow';
  STAMPS.forEach(function (s) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.style.fontSize = '20px';
    b.textContent = s;
    b.dataset.stamp = s;
    if (s === state.stamp) b.classList.add('active');
    stampRow.appendChild(b);
  });
  document.querySelector('.dock').insertBefore(stampRow, document.querySelector('.palette-row'));

  /* ---------------- canvas sizing ---------------- */
  function fitCanvas() {
    var rect = sheet.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    var old = null;
    if (art.width > 1 && art.height > 1) {
      old = document.createElement('canvas');
      old.width = art.width;
      old.height = art.height;
      old.getContext('2d').drawImage(art, 0, 0);
    }
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    art.width = Math.round(w * dpr);
    art.height = Math.round(h * dpr);
    art.style.width = w + 'px';
    art.style.height = h + 'px';
    preview.width = art.width;
    preview.height = art.height;
    preview.style.width = w + 'px';
    preview.style.height = h + 'px';
    actx.lineJoin = 'round';
    actx.lineCap = 'round';
    pctx.lineJoin = 'round';
    pctx.lineCap = 'round';
    if (old) actx.drawImage(old, 0, 0, art.width, art.height);
  }

  /* ---------------- coordinates ---------------- */
  function pos(ev) {
    var r = art.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) * (art.width / r.width),
      y: (ev.clientY - r.top) * (art.height / r.height),
      p: ev.pressure && ev.pressure > 0 && ev.pressure !== 0.5 ? ev.pressure : 1,
      type: ev.pointerType || 'touch'
    };
  }

  /* ---------------- history ---------------- */
  function snapshot() {
    return art.toDataURL('image/png');
  }

  function pushHistory() {
    try {
      history.push(snapshot());
      if (history.length > MAX_HISTORY) history.shift();
      redoStack.length = 0;
      updateButtons();
    } catch (e) { /* canvas too large: skip snapshot */ }
  }

  function restore(dataUrl, done) {
    restoring = true;
    var img = new Image();
    img.onload = function () {
      actx.clearRect(0, 0, art.width, art.height);
      actx.drawImage(img, 0, 0, art.width, art.height);
      restoring = false;
      updateButtons();
      if (done) done();
    };
    img.onerror = function () { restoring = false; updateButtons(); };
    img.src = dataUrl;
  }

  function undo() {
    if (!history.length || restoring) return;
    var current = snapshot();
    var prev = history.pop();
    redoStack.push(current);
    restore(prev);
    toast('تراجع');
  }

  function redo() {
    if (!redoStack.length || restoring) return;
    var current = snapshot();
    var next = redoStack.pop();
    history.push(current);
    restore(next);
    toast('إعادة');
  }

  function updateButtons() {
    btnUndo.disabled = history.length === 0;
    btnRedo.disabled = redoStack.length === 0;
  }

  /* ---------------- drawing helpers ---------------- */
  function line(ctx, a, b) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function widthFor(p) {
    if (state.size < 4) return state.size;
    var base = state.size;
    if (p.type === 'pen' && p.p !== 1) base = state.size * (0.45 + 0.75 * p.p);
    return Math.max(1, base);
  }

  function jitter(amount) {
    return (Math.random() - 0.5) * amount;
  }

  function drawSegment(a, b, p) {
    if (state.tool === 'eraser') {
      actx.globalCompositeOperation = 'destination-out';
      actx.globalAlpha = 1;
      actx.strokeStyle = 'rgba(0,0,0,1)';
      actx.lineWidth = state.size * 1.5;
      line(actx, a, b);
      actx.globalCompositeOperation = 'source-over';
      return;
    }

    var w = widthFor(p);
    actx.strokeStyle = state.color;
    actx.fillStyle = state.color;

    if (state.tool === 'sparkle') {
      actx.globalAlpha = state.opacity;
      sparkleAlong(a, b, w);
      return;
    }

    switch (state.brush) {
      case 'marker':
        actx.globalAlpha = state.opacity * 0.5;
        actx.lineWidth = w * 1.7;
        line(actx, a, b);
        break;
      case 'crayon':
        actx.globalAlpha = state.opacity * 0.3;
        actx.lineWidth = Math.max(1, w * 0.35);
        for (var i = 0; i < 6; i++) {
          var dx = jitter(w * 0.9), dy = jitter(w * 0.9);
          line(actx,
            { x: a.x + dx, y: a.y + dy },
            { x: b.x + dx, y: b.y + dy });
        }
        break;
      case 'spray':
        actx.globalAlpha = state.opacity * 0.5;
        var radius = Math.max(6, w * 1.5);
        for (var j = 0; j < 16; j++) {
          var ang = Math.random() * Math.PI * 2;
          var rad = Math.sqrt(Math.random()) * radius;
          actx.beginPath();
          actx.arc(b.x + Math.cos(ang) * rad, b.y + Math.sin(ang) * rad, Math.max(0.6, w * 0.09), 0, Math.PI * 2);
          actx.fill();
        }
        break;
      case 'neon':
        actx.globalAlpha = state.opacity;
        actx.shadowColor = state.color;
        actx.shadowBlur = Math.max(8, w * 1.4);
        actx.lineWidth = Math.max(1.5, w * 0.75);
        line(actx, a, b);
        actx.shadowBlur = 0;
        actx.lineWidth = Math.max(0.8, w * 0.3);
        actx.strokeStyle = '#ffffff';
        actx.globalAlpha = state.opacity * 0.7;
        line(actx, a, b);
        break;
      case 'rainbow':
        var dist = Math.hypot(b.x - a.x, b.y - a.y);
        hue = (hue + dist * 0.7) % 360;
        actx.globalAlpha = state.opacity;
        actx.strokeStyle = 'hsl(' + hue + ',85%,55%)';
        actx.lineWidth = w;
        line(actx, a, b);
        break;
      default: /* pen */
        actx.globalAlpha = state.opacity;
        actx.lineWidth = w;
        line(actx, a, b);
    }
    actx.globalAlpha = 1;
  }

  function sparkleAlong(a, b, w) {
    var dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    var steps = Math.min(8, Math.max(1, Math.round(dist / 12)));
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var x = a.x + (b.x - a.x) * t + jitter(w * 0.8);
      var y = a.y + (b.y - a.y) * t + jitter(w * 0.8);
      var r = Math.max(2, w * (0.25 + Math.random() * 0.35));
      var gold = Math.random() < 0.45;
      actx.fillStyle = gold ? '#ffd166' : state.color;
      actx.beginPath();
      actx.moveTo(x, y - r * 1.7);
      actx.quadraticCurveTo(x, y, x + r * 1.7, y);
      actx.quadraticCurveTo(x, y, x, y + r * 1.7);
      actx.quadraticCurveTo(x, y, x - r * 1.7, y);
      actx.quadraticCurveTo(x, y, x, y - r * 1.7);
      actx.fill();
    }
  }

  /* ---------------- flood fill ---------------- */
  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16)
    };
  }

  function floodFill(x, y) {
    var W = art.width, H = art.height;
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;

    // composite view (background + art) so filling next to transparent areas works
    var comp = document.createElement('canvas');
    comp.width = W; comp.height = H;
    var cctx = comp.getContext('2d', { willReadFrequently: true });
    cctx.fillStyle = state.bg;
    cctx.fillRect(0, 0, W, H);
    cctx.drawImage(art, 0, 0);
    var img = cctx.getImageData(0, 0, W, H);
    var data = img.data;
    var idx = (y * W + x) * 4;
    var target = { r: data[idx], g: data[idx + 1], b: data[idx + 2] };
    var fill = hexToRgb(state.color);
    if (Math.abs(target.r - fill.r) < 3 && Math.abs(target.g - fill.g) < 3 && Math.abs(target.b - fill.b) < 3) return;

    var tol = 42;
    var mask = cctx.createImageData(W, H);
    var md = mask.data;
    var visited = new Uint8Array(W * H);
    var stack = [y * W + x];
    var alpha = Math.round(255 * state.opacity);
    var matches = function (i) {
      var o = i * 4;
      return Math.abs(data[o] - target.r) <= tol &&
             Math.abs(data[o + 1] - target.g) <= tol &&
             Math.abs(data[o + 2] - target.b) <= tol;
    };

    while (stack.length) {
      var i = stack.pop();
      if (visited[i]) continue;
      visited[i] = 1;
      if (!matches(i)) continue;
      var o = i * 4;
      md[o] = fill.r; md[o + 1] = fill.g; md[o + 2] = fill.b; md[o + 3] = alpha;
      var px = i % W, py = (i - px) / W;
      if (px > 0) stack.push(i - 1);
      if (px < W - 1) stack.push(i + 1);
      if (py > 0) stack.push(i - W);
      if (py < H - 1) stack.push(i + W);
    }

    var tmp = document.createElement('canvas');
    tmp.width = W; tmp.height = H;
    tmp.getContext('2d').putImageData(mask, 0, 0);
    actx.drawImage(tmp, 0, 0);
  }

  /* ---------------- shapes ---------------- */
  function drawShape(ctx, a, b, isPreview) {
    var w = state.size;
    ctx.save();
    ctx.globalAlpha = state.opacity;
    ctx.strokeStyle = state.color;
    ctx.fillStyle = state.color;
    ctx.lineWidth = Math.max(1, w);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (state.tool === 'line') {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    } else if (state.tool === 'rect') {
      var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
      var rw = Math.abs(b.x - a.x), rh = Math.abs(b.y - a.y);
      ctx.rect(x, y, rw, rh);
      if (state.filled) ctx.fill(); else ctx.stroke();
    } else if (state.tool === 'ellipse') {
      var cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      var rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2;
      ctx.ellipse(cx, cy, Math.max(rx, 0.5), Math.max(ry, 0.5), 0, 0, Math.PI * 2);
      if (state.filled) ctx.fill(); else ctx.stroke();
    }
    ctx.restore();
    if (isPreview) { /* preview drawn with dashed guide */ }
  }

  /* ---------------- stamps ---------------- */
  function stampAt(p) {
    var size = Math.max(28, state.size * 3.2);
    actx.save();
    actx.globalAlpha = state.opacity;
    actx.font = size + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    actx.textAlign = 'center';
    actx.textBaseline = 'middle';
    actx.fillText(state.stamp, p.x, p.y);
    actx.restore();
  }

  /* ---------------- pointer events ---------------- */
  function onDown(ev) {
    if (restoring) return;
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
    ev.preventDefault();
    var p = pos(ev);
    if (sheet.setPointerCapture) {
      try { sheet.setPointerCapture(ev.pointerId); } catch (e) {}
    }

    if (state.tool === 'fill') {
      pushHistory();
      floodFill(p.x, p.y);
      strokeCount++;
      updateButtons();
      return;
    }
    if (state.tool === 'stamp') {
      pushHistory();
      stampAt(p);
      strokeCount++;
      updateButtons();
      return;
    }

    pushHistory();
    drawing = true;
    strokeId++;
    hue = Math.random() * 360;
    lastPoint = p;

    if (state.tool === 'line' || state.tool === 'rect' || state.tool === 'ellipse') {
      shapeStart = p;
      return;
    }

    // dot on tap
    if (state.tool === 'brush' || state.tool === 'sparkle') {
      drawSegment({ x: p.x - 0.01, y: p.y - 0.01 }, p, p);
    } else {
      actx.globalCompositeOperation = 'destination-out';
      actx.globalAlpha = 1;
      actx.fillStyle = 'rgba(0,0,0,1)';
      actx.beginPath();
      actx.arc(p.x, p.y, state.size * 0.75, 0, Math.PI * 2);
      actx.fill();
      actx.globalCompositeOperation = 'source-over';
    }
  }

  function onMove(ev) {
    if (!drawing || restoring) return;
    ev.preventDefault();
    var events = (ev.getCoalescedEvents && ev.getCoalescedEvents()) || [];
    var points = events.length ? events.map(function (e) { return pos(e); }) : [pos(ev)];

    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      if (shapeStart) {
        pctx.clearRect(0, 0, preview.width, preview.height);
        drawShape(pctx, shapeStart, p, true);
        continue;
      }
      if (!lastPoint) { lastPoint = p; continue; }
      drawSegment(lastPoint, p, p);
      lastPoint = p;
    }
  }

  function onUp(ev) {
    if (!drawing || restoring) return;
    drawing = false;
    if (shapeStart) {
      var p = pos(ev);
      drawShape(actx, shapeStart, p, false);
      pctx.clearRect(0, 0, preview.width, preview.height);
      shapeStart = null;
    }
    lastPoint = null;
    strokeCount++;
    updateButtons();
  }

  sheet.addEventListener('pointerdown', onDown, { passive: false });
  sheet.addEventListener('pointermove', onMove, { passive: false });
  sheet.addEventListener('pointerup', onUp);
  sheet.addEventListener('pointercancel', onUp);
  sheet.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ---------------- UI wiring ---------------- */
  paletteEl.addEventListener('click', function (e) {
    var b = e.target.closest('.swatch');
    if (!b) return;
    setColor(b.dataset.color);
  });

  function setColor(hex) {
    state.color = hex;
    customColor.value = normalizeHex(hex);
    paintSwatches();
    dotPreview.style.background = hex;
  }

  function normalizeHex(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return '#' + h.toLowerCase();
  }

  customColor.addEventListener('input', function () { setColor(customColor.value); });
  bgColor.addEventListener('input', function () {
    state.bg = bgColor.value;
    sheet.style.background = state.bg;
  });

  sizeRange.addEventListener('input', function () {
    state.size = +sizeRange.value;
    dotPreview.style.width = Math.min(30, Math.max(8, state.size * 0.55)) + 'px';
    dotPreview.style.height = dotPreview.style.width;
  });
  opacityRange.addEventListener('input', function () {
    state.opacity = +opacityRange.value / 100;
  });
  filledToggle.addEventListener('change', function () {
    state.filled = filledToggle.checked;
  });

  document.getElementById('tools').addEventListener('click', function (e) {
    var b = e.target.closest('.tool-btn');
    if (!b) return;
    setTool(b.dataset.tool);
  });

  function setTool(tool) {
    state.tool = tool;
    var all = document.querySelectorAll('.tool-btn');
    for (var i = 0; i < all.length; i++) {
      all[i].classList.toggle('active', all[i].dataset.tool === tool);
    }
    stampRow.classList.toggle('hidden', tool !== 'stamp');
  }

  brushRow.addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (!b) return;
    state.brush = b.dataset.brush;
    var all = brushRow.querySelectorAll('.chip');
    for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i] === b);
    if (state.tool !== 'brush') setTool('brush');
  });

  stampRow.addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (!b) return;
    state.stamp = b.dataset.stamp;
    var all = stampRow.querySelectorAll('.chip');
    for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i] === b);
  });

  btnMode.addEventListener('click', function () {
    setMode(state.mode === 'kids' ? 'normal' : 'kids');
  });

  function setMode(mode) {
    state.mode = mode;
    app.classList.toggle('mode-kids', mode === 'kids');
    app.classList.toggle('mode-normal', mode === 'normal');
    document.querySelector('.mode-txt').textContent = mode === 'kids' ? 'أطفال' : 'كبار';
    btnMode.setAttribute('aria-label', mode === 'kids' ? 'الوضع الحالي أطفال، اضغطي للتبديل لكبار' : 'الوضع الحالي كبار، اضغطي للتبديل لأطفال');
    if (mode === 'kids') {
      buildPalette(KIDS_PALETTE);
      state.size = KIDS_SIZES[1];
      sizeRange.value = String(state.size);
      if (state.tool === 'line' || state.tool === 'rect' || state.tool === 'ellipse') setTool('brush');
      if (state.brush === 'neon' || state.brush === 'rainbow') state.brush = 'pen';
      state.opacity = 1;
      opacityRange.value = '100';
      if (!KIDS_PALETTE.some(function (c) { return c.toLowerCase() === state.color.toLowerCase(); })) {
        setColor(KIDS_PALETTE[2]);
      }
    } else {
      buildPalette(FULL_PALETTE);
    }
    paintSwatches();
    dotPreview.style.background = state.color;
    try { localStorage.setItem('rasm.mode', mode); } catch (e) {}
  }

  btnUndo.addEventListener('click', undo);
  btnRedo.addEventListener('click', redo);

  btnSave.addEventListener('click', saveDrawing);

  function clearDrawing() {
    if (!window.confirm('تحب نمسح الرسمة كلها؟')) return;
    pushHistory();
    actx.clearRect(0, 0, art.width, art.height);
    pctx.clearRect(0, 0, preview.width, preview.height);
    closeModal();
    toast('اتمسحت ✨');
  }

  function showAbout() {
    openModal('عن التطبيق',
      '<p><b>ارسم والوّن</b> تطبيق رسم للأطفال والكبار: فرش وألوان وأشكال، وحفظ الرسمة على الموبايل.</p>' +
      '<p><b>أطفال:</b> أزرار كبيرة وأدوات بسيطة. <b>كبار:</b> كل الأدوات، الأشكال، الشفافية، ولون مخصص.</p>' +
      '<p>التطبيق بيشتغل من غير إنترنت بعد التثبيت.</p>' +
      '<p style="margin-top:12px;opacity:.75">أمنية سليمان</p>');
  }

  btnMore.addEventListener('click', function () {
    openModal('المزيد', '', [
      { label: '🧹  امسح الرسمة', act: clearDrawing },
      { label: '⬇️  تثبيت التطبيق', act: function () { closeModal(); installFlow(); } },
      { label: 'ℹ️  عن التطبيق', act: showAbout }
    ]);
  });

  modalClose.addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });

  function openModal(title, html, actions) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html || '';
    modalBody.style.display = html ? '' : 'none';
    modalActions.innerHTML = '';
    (actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'modal-btn';
      b.textContent = a.label;
      b.addEventListener('click', a.act);
      modalActions.appendChild(b);
    });
    modal.classList.remove('hidden');
  }
  function closeModal() { modal.classList.add('hidden'); }

  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1600);
  }

  /* ---------------- save / export ---------------- */
  function saveDrawing() {
    var out = document.createElement('canvas');
    out.width = art.width;
    out.height = art.height;
    var octx = out.getContext('2d');
    octx.fillStyle = state.bg;
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(art, 0, 0);

    out.toBlob(function (blob) {
      if (!blob) { toast('مش عارفة أحفظ، جربي تاني'); return; }
      var d = new Date();
      var name = 'drawing-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.png';
      var file = new File([blob], name, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'رسمتي' }).then(function () {
          toast('اختاري «حفظ الصورة»');
        }).catch(function () { downloadBlob(blob, name); });
      } else {
        downloadBlob(blob, name);
      }
    }, 'image/png');
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 4000);
    toast('الرسمة اتحفظت 💾');
  }

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  /* ---------------- PWA ---------------- */
  var deferredPrompt = null;
  var swReg = null;

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (r) {
        swReg = r;
      }).catch(function () {});
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    btnInstall.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    btnInstall.classList.add('hidden');
    toast('اتثبت التطبيق 🎉');
  });

  btnInstall.addEventListener('click', installFlow);

  function installFlow() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function (choice) {
        if (choice && choice.outcome === 'accepted') toast('اتثبت التطبيق 🎉');
        deferredPrompt = null;
        btnInstall.classList.add('hidden');
      });
      return;
    }
    openModal('تثبيت التطبيق',
      '<p><b>آيفون / آيباد:</b> افتحي الصفحة في Safari، دوسي على زر المشاركة ⬆️ ثم <b>«إضافة إلى الشاشة الرئيسية»</b>.</p>' +
      '<p><b>أندرويد:</b> من Chrome دوسي على ⋮ ثم <b>«تثبيت التطبيق»</b> أو «إضافة إلى الشاشة الرئيسية».</p>');
  }

  /* ---------------- diagnostics (used for automated checks) ---------------- */
  window.__diag = function () {
    var ink = 0;
    try {
      var s = document.createElement('canvas');
      s.width = 60; s.height = 80;
      var sc = s.getContext('2d');
      sc.drawImage(art, 0, 0, 60, 80);
      var d = sc.getImageData(0, 0, 60, 80).data;
      for (var i = 3; i < d.length; i += 4) if (d[i] > 8) ink++;
    } catch (e) {}
    return {
      mode: state.mode,
      tool: state.tool,
      brush: state.brush,
      size: state.size,
      opacity: state.opacity,
      color: state.color,
      bg: state.bg,
      strokes: strokeCount,
      history: history.length,
      canvas: { w: art.width, h: art.height },
      inkSamples: ink,
      swController: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
      swRegistered: !!swReg,
      installPromptSeen: !!deferredPrompt,
      installButtonVisible: !btnInstall.classList.contains('hidden'),
      standalone: (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true
    };
  };

  /* ---------------- boot ---------------- */
  function boot() {
    fitCanvas();
    var saved = null;
    try { saved = localStorage.getItem('rasm.mode'); } catch (e) {}
    setMode(saved === 'normal' ? 'normal' : 'kids');
    setColor(state.mode === 'kids' ? KIDS_PALETTE[2] : '#ff2d55');
    state.size = KIDS_SIZES[1];
    sizeRange.value = String(state.size);
    dotPreview.style.background = state.color;
    dotPreview.style.width = '18px';
    dotPreview.style.height = '18px';
    sheet.style.background = state.bg;
    bgColor.value = state.bg;
    setTool('brush');
    updateButtons();
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(fitCanvas, 150);
  });
  window.addEventListener('orientationchange', function () {
    setTimeout(fitCanvas, 300);
  });

  boot();
})();
