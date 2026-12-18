/* The Sleep Almanac — 1-Second Sleep Cycle Bedtime & Wake-Up Calculator */
(function () {
  var root = document.getElementById('sleepCalc');
  if (!root) return;

  var modeBtns = root.querySelectorAll('[data-mode]');
  var timeInput = document.getElementById('calcTime');
  var timeLabel = document.getElementById('calcTimeLabel');
  var ageSel = document.getElementById('calcAge');
  var resultsLabel = document.getElementById('calcResultsLabel');
  var resultsEl = document.getElementById('calcResults');
  var ageNote = document.getElementById('calcAgeNote');

  /* Nightly sleep targets from CDC / AASM / Sleep Foundation recommendations.
     target = a reasonable mid-point used only to pick the "best match" cycle. */
  var AGES = {
    adult:    { name: 'Adult (18–60)',   target: 8.0,  rec: '7+ hours',   note: 'Adults need 7 or more hours a night. Five cycles gives 7 h 30 min — a good fit.' },
    older:    { name: 'Adult (61+)',     target: 7.5,  rec: '7–9 hours',  note: 'Adults 65+ need 7–8 hours and 61–64 need 7–9 hours. Five cycles gives 7 h 30 min.' },
    teen:     { name: 'Teen (13–17)',    target: 9.0,  rec: '8–10 hours', note: 'Teens need 8–10 hours. Six cycles gives 9 hours — the best fit.' },
    school:   { name: 'Child (6–12)',    target: 10.5, rec: '9–12 hours', note: 'School-age children need 9–12 hours. Six cycles gives 9 hours — aim for the earliest bedtime or add a nap.' },
    preschool:{ name: 'Preschool (3–5)', target: 11.5, rec: '10–13 hours',note: 'Preschoolers need 10–13 hours including naps. Six cycles gives 9 hours, so pair it with a daytime nap or an earlier bedtime.' }
  };

  var mode = 'wake'; /* 'wake' = I want to wake up at…, 'bed' = I want to go to bed at… */
  var CYCLE = 90;    /* minutes */
  var BUFFER = 15;   /* average sleep onset latency, minutes */

  function parseTime(v) {
    if (!v || v.indexOf(':') < 0) return null;
    var p = v.split(':');
    var h = parseInt(p[0], 10), m = parseInt(p[1], 10);
    if (isNaN(h) || isNaN(m)) return null;
    return h * 60 + m;
  }

  function fmt(mins) {
    mins = ((Math.round(mins) % 1440) + 1440) % 1440;
    var h = Math.floor(mins / 60), m = mins % 60;
    var ampm = h >= 12 ? 'PM' : 'AM';
    var hh = h % 12; if (hh === 0) hh = 12;
    return hh + ':' + (m < 10 ? '0' + m : m) + ' ' + ampm;
  }

  function fmtDur(mins) {
    var h = Math.floor(mins / 60), m = Math.round(mins % 60);
    if (m === 60) { h += 1; m = 0; }
    return h + ' h' + (m ? ' ' + m + ' m' : '');
  }

  function render() {
    var t = parseTime(timeInput.value);
    var age = AGES[ageSel.value] || AGES.adult;
    if (ageNote) ageNote.textContent = age.note;
    if (t === null) {
      resultsEl.innerHTML = '<div class="empty-note">Pick a time above to see your sleep-cycle schedule.</div>';
      return;
    }

    var best = Math.round(age.target / 1.5);
    if (best < 4) best = 4;
    if (best > 6) best = 6;

    var cycles = [6, 5, 4];
    if (mode === 'wake') {
      resultsLabel.textContent = 'Go to bed at — for a ' + fmt(t) + ' wake-up';
    } else {
      resultsLabel.textContent = 'Wake up at — after a ' + fmt(t) + ' bedtime';
    }

    var html = '<div class="cycle-list">';
    for (var i = 0; i < cycles.length; i++) {
      var n = cycles[i];
      var total = n * CYCLE + BUFFER;
      var clock;
      if (mode === 'wake') {
        clock = fmt(t - total);
      } else {
        clock = fmt(t + total);
      }
      var isBest = n === best;
      var sub = n + ' cycles &middot; ' + fmtDur(n * CYCLE) + ' asleep' +
        (mode === 'wake' ? ' &middot; in bed the night before' : ' &middot; in bed the next morning');
      html += '<div class="cycle-row' + (isBest ? ' best' : '') + '">' +
        '<div class="cycle-num" aria-hidden="true">' + n + '</div>' +
        '<div><div class="cycle-time">' + clock + '</div><div class="cycle-sub">' + sub + '</div></div>' +
        (isBest ? '<span class="cycle-badge">Best fit</span>' : '<span class="cycle-badge plain">' + n + ' cycles</span>') +
        '</div>';
    }
    html += '</div>';
    resultsEl.innerHTML = html;
  }

  function setMode(m) {
    mode = m;
    for (var i = 0; i < modeBtns.length; i++) {
      modeBtns[i].setAttribute('aria-pressed', modeBtns[i].getAttribute('data-mode') === m ? 'true' : 'false');
    }
    timeLabel.textContent = (m === 'wake') ? 'Wake-up time' : 'Bedtime';
    render();
  }

  for (var i = 0; i < modeBtns.length; i++) {
    modeBtns[i].addEventListener('click', function () { setMode(this.getAttribute('data-mode')); });
  }
  timeInput.addEventListener('input', render);
  timeInput.addEventListener('change', render);
  ageSel.addEventListener('change', render);

  setMode('wake');
})();
