/* The Sleep Almanac — Weekly Sleep Debt & Recovery Planner
   Debt = sum of nightly shortfalls below your goal (extra sleep is shown separately, not subtracted).
   Recovery pacing is informed by Kitamura et al. 2016 (1 h of sleep debt took ~4 days to recover)
   and the NIH-funded 2019 weekend catch-up study. Educational estimate only. */
(function () {
  var root = document.getElementById('sleepDebtCalc');
  if (!root) return;

  var targetEl = document.getElementById('ddTarget');
  var wBed = document.getElementById('ddWeekBed');
  var wWake = document.getElementById('ddWeekWake');
  var eBed = document.getElementById('ddEndBed');
  var eWake = document.getElementById('ddEndWake');
  var extraSeg = document.getElementById('ddExtra');
  var resultEl = document.getElementById('ddResult');

  var extra = 60;

  function parseTime(v) {
    if (!v || v.indexOf(':') < 0) return null;
    var p = v.split(':');
    var h = parseInt(p[0], 10), m = parseInt(p[1], 10);
    if (isNaN(h) || isNaN(m)) return null;
    return h * 60 + m;
  }
  function durHours(bedV, wakeV) {
    var b = parseTime(bedV), w = parseTime(wakeV);
    if (b === null || w === null) return 0;
    var d = w - b;
    if (d === 0) return 0;
    if (d < 0) d += 1440;
    return d / 60;
  }
  function fmt(mins) {
    mins = ((Math.round(mins) % 1440) + 1440) % 1440;
    var h = Math.floor(mins / 60), m = Math.round(mins % 60);
    if (m === 60) { h += 1; m = 0; }
    var ampm = h >= 12 ? 'PM' : 'AM';
    var hh = h % 12; if (hh === 0) hh = 12;
    return hh + ':' + (m < 10 ? '0' + m : m) + ' ' + ampm;
  }
  function fh(x) { /* one-decimal hours */
    var r = Math.round(x * 10) / 10;
    return (Math.abs(r - Math.round(r)) < 0.05 ? String(Math.round(r)) : r.toFixed(1)) + ' h';
  }
  function fhSigned(x) {
    if (Math.abs(x) < 0.05) return 'on target';
    return (x > 0 ? '+' : '−') + fh(Math.abs(x));
  }
  function fmtDur(minutes) {
    var h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
    return (h ? h + ' h ' : '') + (m ? m + ' min' : (h ? '' : '0 min'));
  }

  function render() {
    var target = parseFloat(targetEl.value);
    if (isNaN(target) || target < 4) target = 4;
    if (target > 12) target = 12;

    var wd = durHours(wBed.value, wWake.value);
    var we = durHours(eBed.value, eWake.value);
    var wdShort = Math.max(0, target - wd);
    var weShort = Math.max(0, target - we);
    var weOver = Math.max(0, we - target);
    var debt = wdShort * 5 + weShort * 2;
    if (debt < 0.25) debt = 0;
    var weeklyActual = wd * 5 + we * 2;
    var weeklyGoal = target * 7;
    var avgDeficit = Math.max(0, debt / 7);

    var cls, ico, title, sub;
    if (debt === 0) {
      cls = 'safe'; ico = '✓';
      title = 'No sleep debt this week';
      sub = 'You met your ' + fh(target) + ' goal on every night — ' + fh(weeklyActual) + ' in total. Keeping a steady rhythm is the best protection for your body clock.';
    } else if (debt < 3) {
      cls = 'caution'; ico = '~';
      title = 'Your weekly sleep debt is ' + fh(debt);
      sub = 'A small debt — a few slightly earlier nights will close it. You are averaging ' + fmtDur(Math.round(avgDeficit * 60)) + ' short a night against your ' + fh(target) + ' goal.';
    } else if (debt < 6) {
      cls = 'caution'; ico = '~';
      title = 'Your weekly sleep debt is ' + fh(debt);
      sub = 'A moderate debt — about ' + fmtDur(Math.round(avgDeficit * 60)) + ' short every night. At this pace, sleepiness and slower reactions can build up even if you feel adapted.';
    } else {
      cls = 'high'; ico = '!';
      title = 'Your weekly sleep debt is ' + fh(debt);
      sub = 'A large debt — about ' + fmtDur(Math.round(avgDeficit * 60)) + ' short every night. Plan several recovery nights; a single weekend lie-in will not repay it.';
    }

    var head = '<div class="result-head ' + cls + '">' +
      '<div class="result-top"><div class="result-ico" aria-hidden="true">' + ico + '</div>' +
      '<div><h2 class="result-title">' + title + '</h2><p class="result-sub">' + sub + '</p></div></div></div>';

    var body = '<div class="result-body">';

    /* metric cards */
    body += '<div class="metric-grid">' +
      '<div class="metric-card"><div class="metric-label">Weekday night</div><div class="metric-main">' + fh(wd) + '</div>' +
        '<div class="metric-sub">' + (wdShort > 0 ? fh(wdShort) + ' short of ' + fh(target) + ' &middot; × 5 nights' : 'Goal met &middot; × 5 nights') + '</div></div>' +
      '<div class="metric-card"><div class="metric-label">Weekend night</div><div class="metric-main">' + fh(we) + '</div>' +
        '<div class="metric-sub">' + (weShort > 0 ? fh(weShort) + ' short of ' + fh(target) + ' &middot; × 2 nights' : (weOver > 0 ? '+' + fh(weOver) + ' above goal &middot; × 2 nights' : 'Goal met &middot; × 2 nights')) + '</div></div>' +
      '<div class="metric-card"><div class="metric-label">Weekly total</div><div class="metric-main">' + fh(weeklyActual) + '</div>' +
        '<div class="metric-sub">of ' + fh(weeklyGoal) + ' goal' + (debt > 0 ? ' &middot; ' + fh(debt) + ' short' : ' &middot; goal met') + '</div></div>' +
      '</div>';

    /* week bars */
    var vals = [wd, wd, wd, wd, wd, we, we];
    var names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    var hMax = Math.max(target, wd, we) * 1.2;
    if (hMax <= 0) hMax = 10;
    var bars = '<div class="week-bars" role="img" aria-label="Sleep hours for Monday to Sunday compared with your nightly goal of ' + fh(target) + '">';
    for (var i = 0; i < 7; i++) {
      var v = vals[i];
      var pct = Math.max(2, Math.min(100, v / hMax * 100));
      var goalPct = Math.max(0, Math.min(100, target / hMax * 100));
      var met = v >= target - 0.01;
      bars += '<div class="week-col ' + (met ? 'met' : 'short') + '">' +
        '<span class="hv">' + (Math.round(v * 10) / 10) + 'h</span>' +
        '<div class="bar-area"><div class="bar-fill" style="height:' + pct.toFixed(1) + '%"></div>' +
        '<div class="goal-line" style="bottom:' + goalPct.toFixed(1) + '%"></div></div>' +
        '<span class="wk">' + names[i] + '</span></div>';
    }
    bars += '</div>';
    body += '<div class="chart-wrap"><p class="chart-title">Your week against your ' + fh(target) + ' nightly goal</p>' + bars +
      '<div class="chart-legend"><span><i style="background:#8FA98F"></i>Goal met</span><span><i style="background:#D97742"></i>Short night</span><span><i style="background:#1B263B"></i>Dashed line = your goal</span></div></div>';

    /* recovery plan */
    var wb = parseTime(wBed.value); if (wb === null) wb = 23 * 60;
    var ww = parseTime(wWake.value); if (ww === null) ww = 6 * 60 + 30;
    var nights = debt > 0 ? Math.ceil(debt * 60 / extra) : 0;
    var weekends = debt > 0 ? Math.ceil(debt * 60 / (2 * 90)) : 0;
    var newBed = wb - extra;

    body += '<div class="section-block"><h3>Your practical recovery plan</h3><div class="plan-grid">';
    if (debt > 0) {
      body += '<div class="plan-card highlight"><div class="pc-label">Plan A · steady payback</div>' +
        '<div class="pc-main">Lights out at ' + fmt(newBed) + ' for ' + nights + ' night' + (nights === 1 ? '' : 's') + '</div>' +
        '<div class="pc-sub">Go to bed ' + extra + ' minutes earlier than usual (' + fmt(wb) + ' → ' + fmt(newBed) + ') and keep your ' + fmt(ww) + ' wake-up time. An earlier night, not a later morning, is what protects your body clock.' +
        (nights > 14 ? ' That is a multi-week payoff — even a consistent ' + extra + ' minutes a night adds up, and a clinician can help check for causes like sleep apnea.' : '') + '</div></div>';
      body += '<div class="plan-card"><div class="pc-label">Plan B · weekend top-up</div>' +
        '<div class="pc-main">+90 min on Saturday &amp; Sunday for ' + weekends + ' weekend' + (weekends === 1 ? '' : 's') + '</div>' +
        '<div class="pc-sub">Sleep in to ' + fmt((parseTime(eWake.value) === null ? 8 * 60 + 30 : parseTime(eWake.value)) + 90) + ' on weekend mornings (or nap 30–45 min in the early afternoon). This softens the debt, but research shows catch-up sleep alone does not fully undo a week of short nights.</div></div>';
    } else {
      body += '<div class="plan-card highlight"><div class="pc-label">Keep your rhythm</div>' +
        '<div class="pc-main">Lights out at ' + fmt(wb) + ' · wake at ' + fmt(ww) + '</div>' +
        '<div class="pc-sub">You are meeting your goal every night. Staying within about an hour of this schedule — weekends included — keeps your circadian clock in sync.</div></div>';
      body += '<div class="plan-card"><div class="pc-label">Preview a short week</div>' +
        '<div class="pc-main">' + extra + ' min earlier closes each short night</div>' +
        '<div class="pc-sub">If a late night shows up, pay it back the next night with ' + extra + ' extra minutes in bed rather than sleeping in on Sunday.</div></div>';
    }
    body += '</div>';

    if (weOver > 0 && debt > 0) {
      body += '<p class="field-hint" style="margin-top:10px">Your weekend lie-in adds about ' + fh(weOver * 2) + ' above your goal. That bonus is not subtracted from your debt, because recovery sleep is not one-for-one: in a small 2016 lab study of 15 young men, 1 hour of sleep debt took about 4 days of longer sleep to repay, and a 2019 NIH-funded study found a weekend sleep-in did not reverse metabolic effects of the short week.</p>';
    }
    if (weOver > 0 && debt === 0) {
      body += '<p class="field-hint" style="margin-top:10px">Your weekend sleep adds about ' + fh(weOver * 2) + ' above your goal — a small surplus is fine. Sleeping more than 1–2 hours later than your weekday wake time can nudge your body clock, so keep weekends close.</p>';
    }
    body += '</div>';

    /* action list */
    body += '<div class="section-block"><h3>Four things that help</h3><ul class="action-list">' +
      '<li><strong>Anchor your wake time.</strong> Getting up at the same time every day (give or take an hour) sets your circadian rhythm more powerfully than bedtime does.</li>' +
      '<li><strong>Get bright light within an hour of waking.</strong> Morning daylight tells your brain the night is over and helps you feel sleepy at the right time that evening.</li>' +
      '<li><strong>Finish caffeine 8 hours before bed.</strong> Even 400 mg of caffeine taken 6 hours before bed reduced total sleep by more than an hour in a controlled study.</li>' +
      '<li><strong>If you are already sleeping ' + fh(target) + '+ and still exhausted,</strong> that is not a debt problem. Loud snoring, gasping at night, morning headaches or daytime sleepiness are worth a conversation with a clinician.</li>' +
      '</ul></div>';

    body += '<p class="result-ref"><strong>References:</strong> CDC / AASM sleep duration recommendations · Kitamura et al., Scientific Reports 2016 (sleep debt recovery) · Depner et al., Current Biology 2019 / NIH Research Matters 2019 (weekend catch-up sleep) · Sleep Foundation, sleep debt &amp; catch-up sleep. This is an educational estimate, not a diagnosis or medical advice.</p>';
    body += '</div>';

    resultEl.className = 'panel result-panel';
    resultEl.innerHTML = head + body;
  }

  targetEl.addEventListener('input', render);
  targetEl.addEventListener('change', render);
  [wBed, wWake, eBed, eWake].forEach(function (el) {
    el.addEventListener('input', render);
    el.addEventListener('change', render);
  });
  extraSeg.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-extra]') : null;
    if (!b) return;
    extra = parseInt(b.getAttribute('data-extra'), 10);
    var all = extraSeg.querySelectorAll('[data-extra]');
    for (var i = 0; i < all.length; i++) all[i].setAttribute('aria-pressed', all[i] === b ? 'true' : 'false');
    render();
  });

  render();
})();
