/* The Sleep Almanac — Caffeine Half-Life & Sleep Cutoff Calculator
   Typical caffeine amounts follow the Mayo Clinic caffeine chart (Feb 2025) and the FDA 400 mg guide.
   Half-life model: C(t) = C0 × 0.5^(t / half-life). Educational estimate only. */
(function () {
  var root = document.getElementById('caffeineCalc');
  if (!root) return;

  var DRINKS = [
    { id: 'espresso',   name: 'Espresso',       serving: '1 shot (1 fl oz)', mg: 63,  note: '63 mg per shot' },
    { id: 'brewed',     name: 'Brewed coffee',  serving: '8 fl oz',          mg: 96,  note: '96 mg per cup' },
    { id: 'instant',    name: 'Instant coffee', serving: '8 fl oz',          mg: 62,  note: '62 mg per cup' },
    { id: 'matcha',     name: 'Matcha tea',     serving: '8 fl oz (1 tsp)',  mg: 70,  note: '~70 mg typical' },
    { id: 'greentea',   name: 'Green tea',      serving: '8 fl oz',          mg: 29,  note: '29 mg per cup' },
    { id: 'blacktea',   name: 'Black tea',      serving: '8 fl oz',          mg: 48,  note: '48 mg per cup' },
    { id: 'energy',     name: 'Energy drink',   serving: '8 fl oz',          mg: 79,  note: '79 mg per can' },
    { id: 'cola',       name: 'Cola',           serving: '8 fl oz',          mg: 33,  note: '33 mg per glass' },
    { id: 'shot',       name: 'Energy shot',    serving: '2 fl oz',          mg: 200, note: '200 mg per shot' },
    { id: 'decaf',      name: 'Decaf coffee',   serving: '8 fl oz',          mg: 2,   note: 'Not zero: 2–15 mg' }
  ];

  var state = {
    items: [{ id: 'brewed', time: '08:00', qty: 1 }],
    bed: '23:00',
    hl: 5
  };

  var picker = document.getElementById('drinkPicker');
  var listEl = document.getElementById('drinkList');
  var bedInput = document.getElementById('bedTime');
  var hlSeg = document.getElementById('halfLifeSeg');
  var resultEl = document.getElementById('cafResult');

  function drinkById(id) {
    for (var i = 0; i < DRINKS.length; i++) if (DRINKS[i].id === id) return DRINKS[i];
    return null;
  }
  function parseTime(v) {
    if (!v || v.indexOf(':') < 0) return null;
    var p = v.split(':');
    var h = parseInt(p[0], 10), m = parseInt(p[1], 10);
    if (isNaN(h) || isNaN(m)) return null;
    return h * 60 + m;
  }
  function fmt(mins) {
    mins = ((Math.round(mins) % 1440) + 1440) % 1440;
    var h = Math.floor(mins / 60), m = Math.round(mins % 60);
    if (m === 60) { h += 1; m = 0; }
    var ampm = h >= 12 ? 'PM' : 'AM';
    var hh = h % 12; if (hh === 0) hh = 12;
    return hh + ':' + (m < 10 ? '0' + m : m) + ' ' + ampm;
  }
  function fmtHrs(h) {
    if (h < 1) return Math.round(h * 60) + ' min';
    var hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    if (mm === 60) { hh += 1; mm = 0; }
    return hh + ' h' + (mm ? ' ' + mm + ' min' : '');
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* ---------- Picker ---------- */
  function renderPicker() {
    var html = '';
    for (var i = 0; i < DRINKS.length; i++) {
      var d = DRINKS[i];
      html += '<button type="button" class="drink-btn" data-add="' + d.id + '" aria-label="Add ' + esc(d.name) + ', ' + d.mg + ' milligrams">' +
        '<span class="dn">' + esc(d.name) + '</span>' +
        '<span class="dm">' + esc(d.serving) + ' · ' + d.mg + ' mg</span>' +
        '<span class="add">+ Add</span></button>';
    }
    picker.innerHTML = html;
  }

  /* ---------- Drink list ---------- */
  function renderList() {
    if (!state.items.length) {
      listEl.innerHTML = '<div class="empty-note">No drinks yet. Tap a drink above to add it — water and herbal tea are always 0 mg.</div>';
      return;
    }
    var html = '';
    for (var i = 0; i < state.items.length; i++) {
      var it = state.items[i];
      var d = drinkById(it.id);
      if (!d) continue;
      html += '<div class="drink-row" data-idx="' + i + '">' +
        '<div class="dr-info"><div class="dr-name">' + esc(d.name) + '</div><div class="dr-meta">' + esc(d.serving) + ' · ' + d.mg + ' mg each</div></div>' +
        '<div class="dr-controls">' +
          '<input type="time" value="' + esc(it.time) + '" data-time="' + i + '" aria-label="Time you drank ' + esc(d.name) + '">' +
          '<span class="qty"><button type="button" data-qty="-1" data-idx="' + i + '" aria-label="One fewer ' + esc(d.name) + '">−</button><span>' + it.qty + '</span><button type="button" data-qty="1" data-idx="' + i + '" aria-label="One more ' + esc(d.name) + '">+</button></span>' +
        '</div>' +
        '<button type="button" class="rm" data-remove="' + i + '" aria-label="Remove ' + esc(d.name) + '">×</button>' +
        '</div>';
    }
    listEl.innerHTML = html;
  }

  /* ---------- Calculations ---------- */
  function compute() {
    var bedMin = parseTime(state.bed);
    if (bedMin === null) bedMin = 23 * 60;
    var bedAbs = bedMin < 720 ? bedMin + 1440 : bedMin; /* a 1 AM "bedtime" means the coming night */
    var hl = state.hl;
    var rows = [];
    var totalDay = 0;
    var remBed = 0;
    var earliest = bedAbs - 60, latestDrink = null;

    for (var i = 0; i < state.items.length; i++) {
      var it = state.items[i];
      var d = drinkById(it.id);
      if (!d) continue;
      var t = parseTime(it.time);
      if (t === null) t = 8 * 60;
      var mg = d.mg * it.qty;
      totalDay += mg;
      var afterBed = t > bedAbs;
      var hoursBefore = Math.max(0, (bedAbs - t) / 60);
      var remaining = afterBed ? mg : mg * Math.pow(0.5, hoursBefore / hl);
      remBed += remaining;
      if (t < earliest) earliest = t;
      if (latestDrink === null || t > latestDrink) latestDrink = t;
      var cutoffHrs = (mg > 25) ? hl * Math.log(mg / 25) / Math.LN2 : 0;
      var cutoffMin = bedAbs - cutoffHrs * 60;
      rows.push({
        name: d.name, mg: mg, time: t, qty: it.qty, hoursBefore: hoursBefore,
        remaining: remaining, afterBed: afterBed, cutoffHrs: cutoffHrs, cutoffMin: cutoffMin,
        late: mg > 25 && hoursBefore + 0.001 < cutoffHrs
      });
    }

    return { bedMin: bedMin, bedAbs: bedAbs, hl: hl, rows: rows, totalDay: totalDay, remBed: remBed, earliest: earliest, latestDrink: latestDrink };
  }

  function curveAt(T, rows, hl) {
    var v = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (T >= r.time) v += r.mg * Math.pow(0.5, (T - r.time) / (hl * 60));
    }
    return v;
  }

  /* ---------- SVG chart ---------- */
  function buildChart(c) {
    if (!c.rows.length) {
      return '<div class="chart-wrap"><p class="chart-title">Hour-by-hour caffeine in your body</p><div class="empty-note">Add a drink to draw your caffeine curve.</div></div>';
    }
    var W = 720, H = 280, L = 48, R = 16, T = 16, B = 34;
    var pw = W - L - R, ph = H - T - B;
    var end = Math.ceil((c.bedAbs + 360) / 60) * 60;
    var start = Math.floor((Math.min(c.earliest, c.bedAbs - 120) - 60) / 60) * 60;

    /* find peak on a fine grid */
    var peak = 0, N = 220, i, pts = [];
    for (i = 0; i <= N; i++) {
      var tt = start + (end - start) * i / N;
      var v = curveAt(tt, c.rows, c.hl);
      if (v > peak) peak = v;
      pts.push([tt, v]);
    }
    var step = peak <= 100 ? 25 : peak <= 200 ? 50 : peak <= 400 ? 100 : 200;
    var yMax = Math.max(step * 2, Math.ceil(peak / step) * step);
    var x = function (t) { return L + (t - start) / (end - start) * pw; };
    var y = function (v) { return T + ph - (v / yMax) * ph; };

    var line = '';
    for (i = 0; i < pts.length; i++) {
      line += (i === 0 ? 'M' : 'L') + x(pts[i][0]).toFixed(1) + ' ' + y(pts[i][1]).toFixed(1) + ' ';
    }
    var area = line + 'L' + x(end).toFixed(1) + ' ' + y(0).toFixed(1) + ' L' + x(start).toFixed(1) + ' ' + y(0).toFixed(1) + ' Z';

    var grid = '';
    for (i = 0; i <= 4; i++) {
      var yv = yMax * i / 4;
      var yy = y(yv);
      grid += '<line x1="' + L + '" y1="' + yy.toFixed(1) + '" x2="' + (W - R) + '" y2="' + yy.toFixed(1) + '" stroke="#E7E1D6" stroke-width="1"/>';
      grid += '<text x="' + (L - 8) + '" y="' + (yy + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#7B8494">' + Math.round(yv) + '</text>';
    }
    var xl = '';
    for (var m = Math.ceil(start / 240) * 240; m <= end; m += 240) {
      var xx = x(m);
      var anchor = (xx < L + 44) ? 'start' : (xx > W - R - 44 ? 'end' : 'middle');
      xl += '<line x1="' + xx.toFixed(1) + '" y1="' + T + '" x2="' + xx.toFixed(1) + '" y2="' + (T + ph) + '" stroke="#EFEAE1" stroke-width="1"/>';
      xl += '<text x="' + xx.toFixed(1) + '" y="' + (H - 10) + '" text-anchor="' + anchor + '" font-size="12" fill="#7B8494">' + fmt(m) + '</text>';
    }
    var bed = c.bedAbs;
    var bx = x(bed), bv = curveAt(bed, c.rows, c.hl);
    var bedLabelAnchor = bx > W - 110 ? 'end' : 'start';
    var bedLabelX = bedLabelAnchor === 'end' ? bx - 6 : bx + 6;
    var thY = y(25);
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Caffeine remaining in the body hour by hour, with a marker at bedtime">' +
      '<defs><linearGradient id="cafFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#D97742" stop-opacity=".28"/><stop offset="100%" stop-color="#D97742" stop-opacity=".02"/></linearGradient></defs>' +
      grid + xl +
      '<line x1="' + L + '" y1="' + thY.toFixed(1) + '" x2="' + (W - R) + '" y2="' + thY.toFixed(1) + '" stroke="#8FA98F" stroke-width="1.5" stroke-dasharray="5 5"/>' +
      '<text x="' + (W - R - 4) + '" y="' + (thY - 5).toFixed(1) + '" text-anchor="end" font-size="11" fill="#3E7C5B">25 mg line</text>' +
      '<path d="' + area + '" fill="url(#cafFill)"/>' +
      '<path d="' + line + '" fill="none" stroke="#D97742" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<line x1="' + bx.toFixed(1) + '" y1="' + T + '" x2="' + bx.toFixed(1) + '" y2="' + (T + ph) + '" stroke="#1B263B" stroke-width="2" stroke-dasharray="4 4"/>' +
      '<text x="' + bedLabelX.toFixed(1) + '" y="' + (T + 12) + '" text-anchor="' + bedLabelAnchor + '" font-size="11.5" font-weight="700" fill="#1B263B">Bedtime ' + fmt(bed) + '</text>' +
      '<circle cx="' + bx.toFixed(1) + '" cy="' + y(bv).toFixed(1) + '" r="5.5" fill="#1B263B" stroke="#fff" stroke-width="2.5"/>' +
      '<text x="' + (L + 4) + '" y="' + (H - 10) + '" font-size="11" fill="#7B8494">mg</text>' +
      '</svg>';
    return '<div class="chart-wrap"><p class="chart-title">Hour-by-hour caffeine in your body</p>' + svg +
      '<div class="chart-legend"><span><i style="background:#D97742"></i>Caffeine remaining (mg)</span><span><i style="background:#1B263B"></i>Bedtime</span><span><i style="background:#8FA98F"></i>25 mg target line</span></div></div>';
  }

  /* ---------- Results ---------- */
  function renderResults() {
    var c = compute();
    var bedLabel = fmt(c.bedMin);
    var rem = c.remBed;
    var cls, ico, title, sub;

    if (!c.rows.length) {
      cls = 'safe'; ico = '☾'; title = 'Add a drink to see your bedtime load';
      sub = 'Choose what you drank and when. We will show how much caffeine is still active at bedtime.';
    } else if (rem < 20) {
      cls = 'safe'; ico = '✓';
      title = Math.round(rem) + ' mg still active at bedtime';
      sub = 'That is a low bedtime load — roughly ' + Math.round(rem / c.totalDay * 100) + '% of the caffeine you had today. For most people that is unlikely to disturb sleep.';
    } else if (rem <= 50) {
      cls = 'caution'; ico = '~';
      title = Math.round(rem) + ' mg still active at bedtime';
      sub = 'A noticeable amount is still circulating — about ' + Math.round(rem / c.totalDay * 100) + '% of today\u2019s caffeine. Sensitive sleepers may feel it.';
    } else {
      cls = 'high'; ico = '!';
      title = Math.round(rem) + ' mg still active at bedtime';
      sub = 'A substantial dose is likely still blocking adenosine at ' + bedLabel + ' — about ' + Math.round(rem / c.totalDay * 100) + '% of today\u2019s caffeine. This can delay sleep and cut deep sleep.';
    }

    var head = '<div class="result-head ' + cls + '">' +
      '<div class="result-top"><div class="result-ico" aria-hidden="true">' + ico + '</div>' +
      '<div><h2 class="result-title">' + title + '</h2><p class="result-sub">' + sub + '</p></div></div></div>';

    var body = '<div class="result-body">';

    /* metric cards */
    var pct = Math.min(400, c.totalDay) / 400 * 100;
    var barCls = c.totalDay > 400 ? 'over' : (c.totalDay > 300 ? 'warn' : '');
    var hoursSince = c.latestDrink === null ? 0 : Math.max(0, (c.bedAbs - c.latestDrink) / 60);
    body += '<div class="metric-grid">' +
      '<div class="metric-card"><div class="metric-label">Caffeine today</div><div class="metric-main">' + Math.round(c.totalDay) + ' mg</div>' +
        '<div class="progress"><div class="bar ' + barCls + '" style="width:' + pct.toFixed(1) + '%"></div></div>' +
        '<div class="metric-sub">' + Math.round(c.totalDay / 400 * 100) + '% of the FDA 400 mg daily guide for most healthy adults</div></div>' +
      '<div class="metric-card"><div class="metric-label">At bedtime · ' + bedLabel + '</div><div class="metric-main">' + Math.round(rem) + ' mg</div>' +
        '<div class="metric-sub">' + (c.totalDay ? Math.round(rem / c.totalDay * 100) + '% of today\u2019s caffeine still active' : 'No drinks logged yet') + '</div></div>' +
      '<div class="metric-card"><div class="metric-label">Last drink at bedtime</div><div class="metric-main">' + fmtHrs(hoursSince) + ' ago</div>' +
        '<div class="metric-sub">' + (c.latestDrink === null ? 'Add a drink to see timing' : 'Last caffeinated drink at ' + fmt(c.latestDrink)) + '</div></div>' +
      '</div>';

    /* chart */
    body += buildChart(c);

    /* cutoff list */
    if (c.rows.length) {
      body += '<div class="section-block"><h3>Your sleep cutoff times</h3><div class="cutoff-list">';
      for (var i = 0; i < c.rows.length; i++) {
        var r = c.rows[i];
        if (r.mg <= 25) {
          body += '<div class="cutoff-row ok"><div><div class="cl-name">' + esc(r.name) + ' · ' + r.mg + ' mg</div><div class="cl-note">Under 25 mg — small enough that timing rarely matters for sleep.</div></div><div class="cl-time">Any time</div></div>';
        } else {
          body += '<div class="cutoff-row ' + (r.late ? 'late' : 'ok') + '"><div><div class="cl-name">' + esc(r.name) + ' · ' + r.mg + ' mg</div>' +
            '<div class="cl-note">Drank at ' + fmt(r.time) + ' · to keep under 25 mg by ' + bedLabel + ', finish by <strong>' + fmt(r.cutoffMin) + '</strong>' + (r.late ? ' — you are ' + fmtHrs(r.hoursBefore - r.cutoffHrs) + ' late' : ' — on time') + '</div></div>' +
            '<div class="cl-time">' + fmt(r.cutoffMin) + '</div></div>';
        }
      }
      body += '</div><p class="field-hint">Cutoffs use your selected ' + c.hl + '-hour half-life and a target of under 25 mg at bedtime (about a quarter of a standard cup of brewed coffee).</p></div>';
    }

    /* action list */
    var eightBefore = c.bedAbs - 480;
    var acts = [];
    if (c.totalDay > 400) {
      acts.push('You are at <strong>' + Math.round(c.totalDay) + ' mg</strong> today — above the FDA\u2019s 400 mg daily guide for most healthy adults. Swap your next drink for water, herbal tea or decaf.');
    }
    if (rem > 50) {
      acts.push('Move your last caffeinated drink earlier: finish by <strong>' + fmt(eightBefore) + '</strong> (8 hours before bed) and aim for the cutoff times above.');
    } else if (rem > 20) {
      acts.push('Try finishing your last caffeinated drink by <strong>' + fmt(eightBefore) + '</strong> — 8 hours before bed is the sleep-friendly rule most specialists recommend.');
    } else if (c.rows.length) {
      acts.push('Your timing looks sleep-friendly: your last caffeinated drink was ' + fmtHrs(hoursSince) + ' before bed. Keep the 8-hour rule — finish caffeine by <strong>' + fmt(eightBefore) + '</strong>.');
    }
    if (c.rows.length && c.rows.some(function (r) { return r.late; })) {
      acts.push('Drinking after your cutoff? Half-caff, decaf (2–15 mg a cup) or a smaller serving keeps the ritual without the load. Decaf is not zero — an 8 fl oz cup can hold 2–15 mg.');
    }
    acts.push('Half-life varies widely (about 1.5–9.5 hours). Some medications, oral contraceptives and slower CYP1A2 metabolism push it longer — try the <strong>Slow · 7 h</strong> setting if you are sensitive. This calculator is not suited to pregnancy, when caffeine can take far longer to clear; follow your clinician\u2019s advice.');
    body += '<div class="section-block"><h3>What to do tonight</h3><ul class="action-list">';
    for (var a = 0; a < acts.length; a++) body += '<li>' + acts[a] + '</li>';
    body += '</ul></div>';

    body += '<p class="result-ref"><strong>Sources:</strong> FDA, “Spilling the Beans” (400 mg/day guide) · Mayo Clinic caffeine content chart (Feb 2025) · Drake et al., J Clin Sleep Med 2013 (400 mg caffeine 6 h before bed cut total sleep by 1.1–1.2 h) · Sleep Foundation caffeine &amp; sleep guide. A half-life model is an estimate, not a blood test, and this is general information — not medical advice.</p>';
    body += '</div>';

    resultEl.className = 'panel result-panel';
    resultEl.innerHTML = head + body;
  }

  /* ---------- Events ---------- */
  picker.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-add]') : null;
    if (!btn) return;
    var id = btn.getAttribute('data-add');
    /* default time: 08:00 for first drink, otherwise keep a sensible morning slot */
    state.items.push({ id: id, time: state.items.length ? '09:00' : '08:00', qty: 1 });
    renderList(); renderResults();
  });

  listEl.addEventListener('input', function (e) {
    if (e.target && e.target.matches && e.target.matches('input[type="time"]')) {
      var idx = parseInt(e.target.getAttribute('data-time'), 10);
      if (!isNaN(idx) && state.items[idx]) { state.items[idx].time = e.target.value; renderResults(); }
    }
  });
  listEl.addEventListener('change', function (e) {
    if (e.target && e.target.matches && e.target.matches('input[type="time"]')) {
      var idx = parseInt(e.target.getAttribute('data-time'), 10);
      if (!isNaN(idx) && state.items[idx]) { state.items[idx].time = e.target.value; renderResults(); }
    }
  });
  listEl.addEventListener('click', function (e) {
    var t = e.target;
    if (!t.closest) return;
    var q = t.closest('[data-qty]');
    if (q) {
      var qi = parseInt(q.getAttribute('data-idx'), 10);
      if (state.items[qi]) {
        state.items[qi].qty = Math.max(1, Math.min(12, state.items[qi].qty + parseInt(q.getAttribute('data-qty'), 10)));
        renderList(); renderResults();
      }
      return;
    }
    var rm = t.closest('[data-remove]');
    if (rm) {
      var ri = parseInt(rm.getAttribute('data-remove'), 10);
      if (!isNaN(ri)) { state.items.splice(ri, 1); renderList(); renderResults(); }
    }
  });

  bedInput.addEventListener('input', function () { state.bed = bedInput.value || '23:00'; renderResults(); });
  bedInput.addEventListener('change', function () { state.bed = bedInput.value || '23:00'; renderResults(); });

  hlSeg.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-hl]') : null;
    if (!b) return;
    state.hl = parseInt(b.getAttribute('data-hl'), 10);
    var all = hlSeg.querySelectorAll('[data-hl]');
    for (var i = 0; i < all.length; i++) all[i].setAttribute('aria-pressed', all[i] === b ? 'true' : 'false');
    renderResults();
  });

  renderPicker();
  renderList();
  renderResults();
})();
