(() => {
  'use strict';

  // ---------- helpers ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);
  const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const CATS = {
    work: { label: 'Work', pts: 10, cls: 'work' },
    personal: { label: 'Personal', pts: 6, cls: 'personal' },
    side: { label: 'Side quest', pts: 15, cls: 'side-q' }
  };
  const RANKS = ['Tadpole', 'Shell Collector', 'Tide Walker', 'Reef Ranger', 'Wave Rider', 'Deep Diver'];

  // ---------- storage ----------
  const KEY = 'tidelist.v1';
  let S = { tasks: [], crossed: {}, sessions: 0, nextId: 1, clientId: '' };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* ignore */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };

  // ---------- ui state (not saved) ----------
  const U = { filter: 'all', view: 'week', anchor: new Date(), toastT: null };
  const todayKey = () => ymd(new Date());

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(U.toastT);
    U.toastT = setTimeout(() => { el.hidden = true; }, 2600);
  }

  // ---------- points ----------
  function stats() {
    const projects = {};
    S.tasks.forEach((t) => {
      if (!t.proj) return;
      const p = projects[t.proj] || (projects[t.proj] = { name: t.proj, done: 0, total: 0 });
      p.total++; if (t.done) p.done++;
    });
    const list = Object.values(projects);
    const bonus = list.filter((p) => p.done === p.total).length * 50;
    let xp = bonus + S.sessions * 5;
    S.tasks.forEach((t) => { if (t.done) xp += CATS[t.cat].pts; });
    return { xp, projects: list };
  }

  function renderLevel() {
    const { xp } = stats();
    const level = Math.floor(xp / 100) + 1;
    const into = xp % 100;
    const done = S.tasks.filter((t) => t.done).length;
    $('#level').innerHTML =
      '<div class="lvl-top"><b>Lv ' + level + ' · ' + RANKS[Math.min(level - 1, RANKS.length - 1)] + '</b><span>' + xp + ' XP</span></div>' +
      '<div class="bar"><div style="width:' + into + '%"></div></div>' +
      '<span class="small muted">' + (100 - into) + ' XP to next level · ' + done + ' of ' + S.tasks.length + ' tasks done</span>';
  }

  function renderQuests() {
    const { projects } = stats();
    $('#quests').innerHTML = projects.length ? projects.map((p) => {
      const full = p.done === p.total;
      return '<div class="quest"><div class="quest-top"><span>' + esc(p.name) + '</span><span>' + (full ? 'Complete +50 XP' : p.done + ' / ' + p.total) + '</span></div>' +
        '<div class="bar"><div style="width:' + Math.round(p.done / p.total * 100) + '%;background:' + (full ? '#E07A5F' : '#2F7A94') + '"></div></div></div>';
    }).join('') : '<p class="muted small">Give tasks a project name to start a quest.</p>';
    $('#projects').innerHTML = projects.map((p) => '<option value="' + esc(p.name) + '">').join('');
  }

  // ---------- tasks ----------
  function dueLabel(due) {
    if (!due) return 'No date';
    const n = diffDays(due, todayKey());
    if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday';
    const d = parse(due); return DN[d.getDay()] + ', ' + MN[d.getMonth()].slice(0, 3) + ' ' + d.getDate();
  }

  function taskRow(t) {
    const c = CATS[t.cat];
    return '<li class="task' + (t.done ? ' done' : '') + '">' +
      '<input type="checkbox" data-act="toggle" data-id="' + t.id + '"' + (t.done ? ' checked' : '') + ' aria-label="Mark done: ' + esc(t.title) + '">' +
      '<span class="t-main"><span class="t-title">' + esc(t.title) + '</span><span class="t-meta">' + (t.proj ? esc(t.proj) + ' · ' : '') + dueLabel(t.due) + '</span></span>' +
      '<span class="tag ' + c.cls + '">' + c.label + '</span><span class="xp">+' + c.pts + ' XP</span>' +
      '<button class="del" type="button" data-act="del" data-id="' + t.id + '" aria-label="Delete ' + esc(t.title) + '">×</button></li>';
  }

  function renderTasks() {
    const chips = [['all', 'All'], ['work', 'Work'], ['personal', 'Personal'], ['side', 'Side quest']];
    $('#chips').innerHTML = chips.map((c) => '<button class="pill" type="button" data-act="filter" data-v="' + c[0] + '" aria-pressed="' + (U.filter === c[0]) + '">' + c[1] + '</button>').join('');
    const t0 = todayKey();
    const shown = S.tasks.filter((t) => U.filter === 'all' || t.cat === U.filter);
    const open = shown.filter((t) => !t.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
    const done = shown.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 10);
    const defs = [
      ['Overdue', (t) => t.due && diffDays(t.due, t0) < 0, 'over'],
      ['Today', (t) => t.due && diffDays(t.due, t0) === 0],
      ['Tomorrow', (t) => t.due && diffDays(t.due, t0) === 1],
      ['This week', (t) => t.due && diffDays(t.due, t0) >= 2 && diffDays(t.due, t0) <= 6],
      ['Later', (t) => t.due && diffDays(t.due, t0) >= 7],
      ['No date', (t) => !t.due]
    ];
    let html = '';
    defs.forEach((g) => {
      const ts = open.filter(g[1]);
      if (ts.length) html += '<div class="group"><h3 class="gh ' + (g[2] || '') + '">' + g[0] + ' · ' + ts.length + '</h3><ul class="list" style="list-style:none;margin:0;padding:0">' + ts.map(taskRow).join('') + '</ul></div>';
    });
    if (done.length) html += '<div class="group"><h3 class="gh">Done · ' + done.length + '</h3><ul class="list" style="list-style:none;margin:0;padding:0">' + done.map(taskRow).join('') + '</ul></div>';
    $('#groups').innerHTML = html || '<p class="empty">No tasks yet. Add your first one below.</p>';
  }

  // ---------- Google Calendar ----------
  const G = { token: null, events: {}, loaded: {}, error: '' };

  function renderGcal() {
    const on = !!G.token;
    $('#gcal-btn').textContent = on ? 'Disconnect' : 'Connect Google Calendar';
    $('#gcal-id').value = S.clientId || '';
    $('#gcal-text').textContent = G.error ||
      (on ? 'Connected. Your events appear in the calendar in dark blue.'
        : S.clientId ? 'Connect to see your meetings next to your tasks.' : 'Add your Google Client ID in the setup below, then connect.');
  }

  function loadGis() {
    return new Promise((resolve, reject) => {
      if (window.google && google.accounts && google.accounts.oauth2) return resolve();
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => resolve(); s.onerror = () => reject(new Error('Could not load Google sign-in.'));
      document.head.appendChild(s);
    });
  }

  async function connectGcal() {
    if (G.token) { G.token = null; G.events = {}; G.loaded = {}; G.error = ''; renderGcal(); renderCal(); return; }
    if (!S.clientId) { G.error = 'Save your Google Client ID first (see setup).'; $('.setup').open = true; renderGcal(); return; }
    try {
      await loadGis();
      const client = google.accounts.oauth2.initTokenClient({
        client_id: S.clientId,
        scope: 'https://www.googleapis.com/auth/calendar.readonly',
        callback: (resp) => {
          if (resp.error) { G.error = 'Google sign-in failed: ' + resp.error; renderGcal(); return; }
          G.token = resp.access_token; G.error = ''; G.events = {}; G.loaded = {};
          renderGcal(); renderCal(); toast('Google Calendar connected');
        }
      });
      client.requestAccessToken();
    } catch (e) { G.error = e.message; renderGcal(); }
  }

  async function ensureEvents(from, to) {
    if (!G.token) return;
    const key = ymd(from) + '_' + ymd(to);
    if (G.loaded[key]) return;
    G.loaded[key] = true;
    try {
      const q = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', maxResults: '250', timeMin: from.toISOString(), timeMax: addDays(to, 1).toISOString() });
      const r = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?' + q, { headers: { Authorization: 'Bearer ' + G.token } });
      if (r.status === 401) { G.token = null; G.error = 'Google session expired. Connect again.'; renderGcal(); renderCal(); return; }
      if (!r.ok) throw new Error('Calendar request failed (' + r.status + ')');
      const data = await r.json();
      (data.items || []).forEach((ev) => {
        const st = ev.start && (ev.start.dateTime || ev.start.date); if (!st) return;
        const k = st.slice(0, 10);
        const time = ev.start.dateTime ? pad(new Date(ev.start.dateTime).getHours()) + ':' + pad(new Date(ev.start.dateTime).getMinutes()) + ' ' : '';
        (G.events[k] || (G.events[k] = [])).push({ id: ev.id, title: time + (ev.summary || '(No title)') });
      });
      renderCal();
    } catch (e) { G.loaded[key] = false; G.error = e.message; renderGcal(); }
  }

  // ---------- calendar ----------
  function renderCal() {
    $('#v-week').setAttribute('aria-pressed', U.view === 'week');
    $('#v-month').setAttribute('aria-pressed', U.view === 'month');
    const t0 = todayKey();
    const tasksOn = (k) => S.tasks.filter((t) => t.due === k);
    if (U.view === 'week') {
      const a = U.anchor; const mon = addDays(a, -((a.getDay() + 6) % 7)); const sun = addDays(mon, 6);
      $('#cal-title').textContent = 'Week of ' + MN[mon.getMonth()].slice(0, 3) + ' ' + mon.getDate() + ' – ' + MN[sun.getMonth()].slice(0, 3) + ' ' + sun.getDate();
      let h = '<div class="weekscroll"><div class="week">';
      for (let i = 0; i < 7; i++) {
        const d = addDays(mon, i); const k = ymd(d); const cr = !!S.crossed[k];
        h += '<div class="day' + (k === t0 ? ' today' : '') + (cr ? ' crossed' : '') + '">' +
          '<button class="dayhead" type="button" data-act="cross" data-k="' + k + '" aria-pressed="' + cr + '" aria-label="' + (cr ? 'Uncross ' : 'Cross off ') + DN[d.getDay()] + ' ' + d.getDate() + '"><small>' + DN[d.getDay()] + '</small><span>' + d.getDate() + '</span></button>' +
          (G.events[k] || []).map((e) => '<div class="chip ev">' + esc(e.title) + '</div>').join('') +
          tasksOn(k).map((t) => '<div class="chip ' + CATS[t.cat].cls + (t.done ? ' dn' : '') + '">' + esc(t.title) + '</div>').join('') + '</div>';
      }
      $('#cal').innerHTML = h + '</div></div>';
      ensureEvents(mon, sun);
    } else {
      const y = U.anchor.getFullYear(), m = U.anchor.getMonth();
      $('#cal-title').textContent = MN[m] + ' ' + y;
      const lead = (new Date(y, m, 1).getDay() + 6) % 7; const dim = new Date(y, m + 1, 0).getDate();
      let h = '<div class="mhead">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((n) => '<div>' + n + '</div>').join('') + '</div><div class="month">';
      for (let i = 0; i < lead; i++) h += '<div></div>';
      for (let n = 1; n <= dim; n++) {
        const k = ymd(new Date(y, m, n)); const cr = !!S.crossed[k];
        const nt = tasksOn(k).length; const ne = (G.events[k] || []).length;
        const info = [nt ? nt + (nt === 1 ? ' task' : ' tasks') : '', ne ? ne + (ne === 1 ? ' event' : ' events') : ''].filter(Boolean).join(' · ') || '\u00a0';
        h += '<button class="cell' + (k === t0 ? ' today' : '') + (cr ? ' crossed' : '') + '" type="button" data-act="cross" data-k="' + k + '" aria-pressed="' + cr + '" aria-label="' + (cr ? 'Uncross ' : 'Cross off ') + MN[m] + ' ' + n + '"><b>' + n + '</b><small>' + info + '</small>' +
          (cr ? '<svg aria-hidden="true" viewBox="0 0 40 40" preserveAspectRatio="none"><path d="M4 4L36 36M36 4L4 36" stroke="#E07A5F" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>' : '') + '</button>';
      }
      $('#cal').innerHTML = h + '</div>';
      ensureEvents(new Date(y, m, 1), new Date(y, m, dim));
    }
  }

  // ---------- pomodoro ----------
  const DUR = { focus: 1500, break: 300, long: 900 };
  const P = { mode: 'focus', left: 1500, running: false, endAt: 0 };

  function beep() {
    try {
      const ac = getAudio(); const o = ac.createOscillator(); const g = ac.createGain();
      o.type = 'sine'; o.frequency.value = 880; g.gain.setValueAtTime(0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.2, ac.currentTime + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.9);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 1);
    } catch (e) { /* ignore */ }
  }

  function renderPomo() {
    const labels = { focus: 'Focus 25', break: 'Break 5', long: 'Long 15' };
    $('#pomo-modes').innerHTML = Object.keys(labels).map((k) => '<button class="pill" type="button" data-act="pmode" data-v="' + k + '" aria-pressed="' + (P.mode === k) + '">' + labels[k] + '</button>').join('');
    $('#clock').textContent = pad(Math.floor(P.left / 60)) + ':' + pad(P.left % 60);
    $('#modelabel').textContent = P.mode === 'focus' ? 'Time to focus' : 'Rest your eyes';
    $('#ring').setAttribute('stroke-dashoffset', String(326.7 * (1 - P.left / DUR[P.mode])));
    $('#pomo-toggle').textContent = P.running ? 'Pause' : 'Start';
    $('#pomo-count').textContent = 'Focus rounds so far: ' + S.sessions + ' · each one earns +5 XP';
    document.title = P.running ? pad(Math.floor(P.left / 60)) + ':' + pad(P.left % 60) + ' · Tide List' : 'Tide List';
  }

  setInterval(() => {
    if (!P.running) return;
    P.left = Math.max(0, Math.ceil((P.endAt - Date.now()) / 1000));
    if (P.left === 0) {
      P.running = false; beep();
      if (P.mode === 'focus') { S.sessions++; save(); toast('Focus round done! +5 XP'); P.mode = 'break'; renderLevel(); }
      else { toast('Break over. Ready for the next round?'); P.mode = 'focus'; }
      P.left = DUR[P.mode];
    }
    renderPomo();
  }, 250);

  // ---------- lo-fi ----------
  const TRACKS = [
    { name: 'Rainy window', sub: 'Slow jazzy chords', bar: 3800, chords: [[130.81, 164.81, 196.0, 246.94], [110.0, 164.81, 196.0, 261.63], [146.83, 174.61, 220.0, 261.63], [98.0, 174.61, 196.0, 246.94]] },
    { name: 'Sunday tide', sub: 'Warm and floaty', bar: 3200, chords: [[130.81, 164.81, 220.0, 261.63], [123.47, 164.81, 196.0, 293.66], [146.83, 174.61, 220.0, 261.63], [130.81, 164.81, 196.0, 246.94]] },
    { name: 'Night bus', sub: 'Dreamy and low', bar: 4400, chords: [[110.0, 164.81, 196.0, 261.63], [174.61, 220.0, 261.63, 329.63], [130.81, 164.81, 196.0, 246.94], [98.0, 146.83, 196.0, 246.94]] }
  ];
  const M = { on: false, track: 0, vol: 50, timer: null, bar: 0 };
  let ac = null, master = null, lp = null;

  function getAudio() {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1100;
      lp.connect(master); master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  const volGain = () => M.vol / 100 * 0.3;

  function playBar() {
    const tr = TRACKS[M.track]; const t = ac.currentTime; const dur = tr.bar / 1000;
    master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(volGain(), t);
    const note = (f, type, peak, start, len) => {
      const o = ac.createOscillator(); const g = ac.createGain();
      o.type = type; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 12;
      g.gain.setValueAtTime(0, t + start);
      g.gain.linearRampToValueAtTime(peak, t + start + 0.4);
      g.gain.linearRampToValueAtTime(0, t + start + len);
      o.connect(g); g.connect(lp); o.start(t + start); o.stop(t + start + len + 0.1);
    };
    const chord = tr.chords[M.bar % tr.chords.length];
    chord.forEach((f) => note(f, 'triangle', 0.16, 0, dur));
    note(chord[0] / 2, 'sine', 0.3, 0, dur * 0.9);
    const pent = [523.25, 587.33, 659.25, 783.99, 880.0];
    note(pent[Math.floor(Math.random() * pent.length)], 'sine', 0.1, dur * 0.35, 1.6);
    M.bar++;
  }
  function startMusic() { getAudio(); M.bar = 0; playBar(); M.timer = setInterval(playBar, TRACKS[M.track].bar); M.on = true; }
  function stopMusic() {
    clearInterval(M.timer); M.timer = null; M.on = false;
    if (master) master.gain.setTargetAtTime(0, ac.currentTime, 0.25);
  }
  function renderMusic() {
    $('#tracks').innerHTML = TRACKS.map((t, i) => '<button class="track" type="button" data-act="track" data-v="' + i + '" aria-pressed="' + (M.track === i) + '">' + t.name + '<small>' + t.sub + '</small></button>').join('');
    const b = $('#music-toggle');
    b.setAttribute('aria-label', M.on ? 'Pause music' : 'Play music');
    b.innerHTML = M.on
      ? '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>'
      : '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>';
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act;
    if (act === 'toggle') {
      const t = S.tasks.find((x) => x.id === Number(el.dataset.id)); if (!t) return;
      t.done = el.checked; t.doneAt = t.done ? Date.now() : 0; save();
      if (t.done) toast('+' + CATS[t.cat].pts + ' XP · ' + t.title);
      renderTasks(); renderLevel(); renderQuests(); renderCal();
    } else if (act === 'del') {
      S.tasks = S.tasks.filter((x) => x.id !== Number(el.dataset.id)); save();
      renderTasks(); renderLevel(); renderQuests(); renderCal();
    } else if (act === 'filter') { U.filter = el.dataset.v; renderTasks();
    } else if (act === 'cross') {
      const k = el.dataset.k; if (S.crossed[k]) delete S.crossed[k]; else S.crossed[k] = true;
      save(); renderCal();
    } else if (act === 'pmode') {
      P.mode = el.dataset.v; P.left = DUR[P.mode]; P.running = false; renderPomo();
    } else if (act === 'track') {
      const was = M.on; if (was) stopMusic(); M.track = Number(el.dataset.v); if (was) startMusic(); renderMusic();
    }
  });

  $('#add').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = $('#f-title').value.trim(); if (!title) return;
    S.tasks.push({ id: S.nextId++, title, cat: $('#f-cat').value, proj: $('#f-proj').value.trim(), due: $('#f-due').value || '', done: false, doneAt: 0 });
    save(); $('#f-title').value = ''; $('#f-title').focus();
    renderTasks(); renderLevel(); renderQuests(); renderCal();
  });

  $('#pomo-toggle').addEventListener('click', () => {
    if (P.running) { P.running = false; } else { P.running = true; P.endAt = Date.now() + P.left * 1000; getAudio(); }
    renderPomo();
  });
  $('#pomo-reset').addEventListener('click', () => { P.running = false; P.left = DUR[P.mode]; renderPomo(); });
  $('#music-toggle').addEventListener('click', () => { if (M.on) stopMusic(); else startMusic(); renderMusic(); });
  $('#vol').addEventListener('input', (e) => { M.vol = Number(e.target.value); if (master) master.gain.setValueAtTime(volGain(), ac.currentTime); });

  const shift = (n) => {
    const a = U.anchor;
    U.anchor = U.view === 'week' ? addDays(a, 7 * n) : new Date(a.getFullYear(), a.getMonth() + n, 1);
    renderCal();
  };
  $('#cal-prev').addEventListener('click', () => shift(-1));
  $('#cal-next').addEventListener('click', () => shift(1));
  $('#cal-today').addEventListener('click', () => { U.anchor = new Date(); renderCal(); });
  $('#v-week').addEventListener('click', () => { U.view = 'week'; renderCal(); });
  $('#v-month').addEventListener('click', () => { U.view = 'month'; renderCal(); });

  $('#gcal-btn').addEventListener('click', connectGcal);
  $('#gcal-save').addEventListener('click', () => {
    S.clientId = $('#gcal-id').value.trim(); save(); G.error = ''; renderGcal(); toast('Client ID saved');
  });

  // ---------- init ----------
  $('#f-due').value = todayKey();
  renderLevel(); renderTasks(); renderQuests(); renderPomo(); renderMusic(); renderGcal(); renderCal();
})();
