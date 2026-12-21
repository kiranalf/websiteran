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
  const HABIT_XP = 3;
  const baseXp = (cat, rating) => Math.max(1, Math.round(CATS[cat].pts * Number(rating) / 3));
  const taskXp = (t) => (t.xp != null ? t.xp : CATS[t.cat].pts);
  const stars = (n) => '★'.repeat(n || 3);
  const projLink = (name) => '#/project/' + encodeURIComponent(name);
  const fmtDate = (k) => { const d = parse(k); return DN[d.getDay()] + ', ' + d.getDate() + ' ' + MN[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear(); };

  // ---------- storage ----------
  const KEY = 'tidelist.v1';
  let S = {
    tasks: [], crossed: {}, sessions: 0, nextId: 1, clientId: '',
    quote: 'Small tides move big boats.',
    goals: [],
    habits: [{ id: 'h1', name: 'Walk 30 minutes' }, { id: 'h2', name: 'Sleep 8 hours' }, { id: 'h3', name: 'Take medicine' }], // optional: target (days), start, xp
    habitLog: {},   // 'YYYY-MM-DD' -> [habit ids]
    pdata: {},      // project name -> { desc, notes, due }
    notes: [],      // { id, title, body, updated }
    holidays: {},   // your own special days: 'YYYY-MM-DD' -> name
    flowers: 0
  };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* ignore */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };

  // ---------- ui state (not saved) ----------
  const U = { editId: null, filter: 'all', view: 'week', anchor: new Date(), toastT: null, page: 'home', proj: '', noteId: null, nsearch: '' };
  const todayKey = () => ymd(new Date());

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(U.toastT);
    U.toastT = setTimeout(() => { el.hidden = true; }, 3200);
  }

  // ---------- holidays (Indonesia) ----------
  // Fixed dates repeat every year. Islamic, Chinese, Hindu and Buddhist holidays move each year,
  // so they are listed per year. Entries marked ~ for 2027 are estimates: check the official SKB.
  const HOL_FIXED = { '01-01': 'Tahun Baru Masehi', '05-01': 'Hari Buruh', '06-01': 'Hari Lahir Pancasila', '08-17': 'Hari Kemerdekaan RI', '12-25': 'Hari Raya Natal' };
  const HOL_MOVE = {
    '2026-01-16': "Isra Mi'raj", '2026-02-17': 'Tahun Baru Imlek', '2026-03-19': 'Hari Raya Nyepi',
    '2026-03-21': 'Idul Fitri', '2026-03-22': 'Idul Fitri', '2026-04-03': 'Wafat Isa Almasih', '2026-04-05': 'Paskah',
    '2026-05-14': 'Kenaikan Isa Almasih', '2026-05-27': 'Idul Adha', '2026-05-31': 'Hari Raya Waisak',
    '2026-06-16': 'Tahun Baru Islam', '2026-08-25': 'Maulid Nabi',
    '2027-01-05': "Isra Mi'raj ~", '2027-02-06': 'Tahun Baru Imlek ~', '2027-03-09': 'Hari Raya Nyepi ~',
    '2027-03-10': 'Idul Fitri ~', '2027-03-11': 'Idul Fitri ~', '2027-03-26': 'Wafat Isa Almasih ~', '2027-03-28': 'Paskah ~',
    '2027-05-06': 'Kenaikan Isa Almasih ~', '2027-05-17': 'Idul Adha ~', '2027-05-20': 'Hari Raya Waisak ~',
    '2027-06-06': 'Tahun Baru Islam ~', '2027-08-15': 'Maulid Nabi ~'
  };
  function holidayMap() {
    const m = {};
    for (let y = 2025; y <= 2032; y++) Object.keys(HOL_FIXED).forEach((k) => { m[y + '-' + k] = HOL_FIXED[k]; });
    return Object.assign(m, HOL_MOVE, S.holidays);
  }

  // ---------- trackers ----------
  const habitByName = (n) => S.habits.find((h) => h.name === n);
  const hxp = (h) => (h.xp != null ? h.xp : HABIT_XP);
  const logged = (k, id) => (S.habitLog[k] || []).indexOf(id) !== -1;
  function trackerDone(h) {
    if (!h.target) return 0;
    let n = 0;
    for (let i = 0; i < h.target; i++) if (logged(ymd(addDays(parse(h.start), i)), h.id)) n++;
    return n;
  }
  function addTracker(name, days, xp) {
    let h = habitByName(name);
    if (!h) { h = { id: 'h' + S.nextId++, name, xp }; S.habits.push(h); }
    if (days > 0) { h.target = days; h.start = h.start || todayKey(); if (!S.pdata[name]) S.pdata[name] = {}; }
    return h;
  }

  // ---------- points ----------
  function stats() {
    const projects = {};
    S.tasks.forEach((t) => {
      if (!t.proj) return;
      const p = projects[t.proj] || (projects[t.proj] = { name: t.proj, done: 0, total: 0 });
      p.total++; if (t.done) p.done++;
    });
    Object.keys(S.pdata).forEach((n) => { if (!projects[n]) projects[n] = { name: n, done: 0, total: 0 }; });
    S.habits.forEach((h) => {
      if (!h.target) return;
      const p = projects[h.name] || (projects[h.name] = { name: h.name, done: 0, total: 0 });
      p.total += h.target; p.done += trackerDone(h); p.tracker = true;
    });
    const list = Object.values(projects);
    const bonus = list.filter((p) => p.total > 0 && p.done === p.total).length * 50;
    const byId = {}; S.habits.forEach((h) => { byId[h.id] = h; });
    let habitXp = 0;
    Object.keys(S.habitLog).forEach((k) => { S.habitLog[k].forEach((id) => { if (byId[id]) habitXp += hxp(byId[id]); }); });
    let xp = bonus + S.sessions * 5 + habitXp;
    S.tasks.forEach((t) => { if (t.done) xp += taskXp(t); });
    return { xp, projects: list };
  }

  function renderLevel(announce) {
    const { xp } = stats();
    const level = Math.floor(xp / 100) + 1;
    const into = xp % 100;
    const done = S.tasks.filter((t) => t.done).length;
    $('#level').innerHTML =
      '<div class="lvl-top"><b>Lv ' + level + ' · ' + RANKS[Math.min(level - 1, RANKS.length - 1)] + '</b><span>' + xp + ' XP</span></div>' +
      '<div class="bar"><div style="width:' + into + '%"></div></div>' +
      '<span class="small muted">' + (100 - into) + ' XP to next level · ' + done + ' of ' + S.tasks.length + ' tasks done</span>';
    // a finished level earns one flower, and flowers are never taken away
    const earned = Math.floor(xp / 100);
    if (earned > S.flowers) {
      S.flowers = earned; save();
      if (announce) toast('Level up! A new ' + FLOWERS[(earned - 1) % FLOWERS.length].n + ' bloomed in your garden');
    }
    renderGarden(into / 100, level);
  }

  // ---------- garden ----------
  const FLOWERS = [
    { n: 'Daisy', p: '#FFFFFF', c: '#F2B84B', k: 10 },
    { n: 'Tulip', p: '#E8738B', c: '#F7D774', k: 5 },
    { n: 'Sunflower', p: '#F5B82E', c: '#6B3E1E', k: 12 },
    { n: 'Lavender', p: '#9B8AD6', c: '#F3EEFF', k: 6 },
    { n: 'Poppy', p: '#E5533D', c: '#2B1B17', k: 6 },
    { n: 'Forget-me-not', p: '#7FC1E8', c: '#FFE27A', k: 5 },
    { n: 'Cosmos', p: '#F6A5C0', c: '#F2B84B', k: 8 },
    { n: 'Marigold', p: '#F08A24', c: '#8A3C22', k: 9 }
  ];

  // growth 0..1: below 0.5 only the stem grows, then the flower opens
  function flowerSvg(i, g) {
    const f = FLOWERS[i % FLOWERS.length];
    const cy = g >= 1 ? 30 : 76 - (g < 0.5 ? 12 + 34 * (g / 0.5) : 46);
    const s = g < 0.5 ? 0 : 0.25 + 0.75 * ((g - 0.5) / 0.5);
    let petals = '';
    if (s > 0) {
      for (let j = 0; j < f.k; j++) {
        petals += '<ellipse cx="30" cy="' + (cy - 11 * s) + '" rx="' + (f.k > 9 ? 3.6 : 5.2) * s + '" ry="' + 11 * s + '" fill="' + f.p + '" stroke="#17414F" stroke-opacity=".25" stroke-width=".6" transform="rotate(' + (j * 360 / f.k) + ' 30 ' + cy + ')"/>';
      }
      petals += '<circle cx="30" cy="' + cy + '" r="' + 5.5 * Math.max(s, 0.45) + '" fill="' + f.c + '"/>';
    } else {
      petals = '<circle cx="30" cy="' + cy + '" r="3.2" fill="#6BA777"/>';
    }
    const ly = cy + (78 - cy) * 0.6;
    return '<svg viewBox="0 0 60 84" aria-hidden="true">' +
      '<ellipse cx="30" cy="79" rx="20" ry="4" fill="#C9A27A" opacity=".55"/>' +
      '<path d="M30 78 L30 ' + cy + '" stroke="#4E9A63" stroke-width="3" stroke-linecap="round"/>' +
      '<ellipse cx="22" cy="' + ly + '" rx="8" ry="3.4" fill="#6BA777" transform="rotate(-25 22 ' + ly + ')"/>' +
      '<ellipse cx="38" cy="' + (ly + 6) + '" rx="8" ry="3.4" fill="#6BA777" transform="rotate(25 38 ' + (ly + 6) + ')"/>' +
      petals + '</svg>';
  }

  function renderGarden(progress, level) {
    const n = S.flowers;
    $('#garden-sum').textContent = n
      ? n + (n === 1 ? ' flower' : ' flowers') + ' planted. Finish level ' + level + ' to bloom the next one.'
      : 'Finish level 1 (100 XP) to plant your first flower. The sprout grows as you earn XP.';
    let h = '';
    for (let i = 0; i < n; i++) {
      h += '<div class="plot" role="img" aria-label="' + FLOWERS[i % FLOWERS.length].n + ', earned at level ' + (i + 1) + '" title="' + FLOWERS[i % FLOWERS.length].n + ' · level ' + (i + 1) + '">' + flowerSvg(i, 1) + '</div>';
    }
    h += '<div class="plot growing" role="img" aria-label="Growing: ' + Math.round(progress * 100) + ' percent to level ' + level + '" title="Growing ' + Math.round(progress * 100) + '%">' + flowerSvg(n, Math.max(progress, 0.02)) + '</div>';
    const total = Math.max(12, Math.ceil((n + 1) / 6) * 6);
    for (let i = n + 1; i < total; i++) h += '<div class="plot empty" aria-hidden="true"><svg viewBox="0 0 60 84"><ellipse cx="30" cy="79" rx="20" ry="4" fill="#C9A27A" opacity=".35"/></svg></div>';
    $('#plots').innerHTML = h;
  }

  // ---------- goals + quote ----------
  function renderGoals() {
    $('#goal-year').textContent = new Date().getFullYear();
    const done = S.goals.filter((g) => g.done).length;
    $('#goal-sum').textContent = S.goals.length ? done + ' of ' + S.goals.length + ' goals reached. Edit any goal by typing in it.' : 'No goals yet. What do you want to reach this year?';
    $('#goal-bar').style.width = (S.goals.length ? Math.round(done / S.goals.length * 100) : 0) + '%';
    $('#goals').innerHTML = S.goals.map((g) =>
      '<li class="goal' + (g.done ? ' done' : '') + '"><input type="checkbox" data-act="goaldone" data-id="' + g.id + '"' + (g.done ? ' checked' : '') + ' aria-label="Goal reached">' +
      '<input class="plain" type="text" data-bind="goaltext" data-id="' + g.id + '" value="' + esc(g.text) + '" maxlength="120" aria-label="Goal text">' +
      '<button class="del" type="button" data-act="goaldel" data-id="' + g.id + '" aria-label="Delete goal">×</button></li>').join('');
  }

  // ---------- habits ----------
  function renderHabits() {
    const t0 = new Date(); const days = [];
    for (let i = 6; i >= 0; i--) days.push(addDays(t0, -i));
    const tk = ymd(t0);
    const doneToday = (S.habitLog[tk] || []).filter((id) => S.habits.some((h) => h.id === id)).length;
    $('#habit-sum').textContent = S.habits.length
      ? 'Today: ' + doneToday + ' of ' + S.habits.length + ' done. Tap a circle to check it, past days too. Give a habit a target (like 30 days) to turn it into a project quest.'
      : 'Add a daily habit to start tracking.';
    const has = (k, id) => (S.habitLog[k] || []).indexOf(id) !== -1;
    const streak = (id) => {
      let n = 0; let d = t0;
      if (!has(ymd(d), id)) d = addDays(d, -1);
      while (has(ymd(d), id)) { n++; d = addDays(d, -1); }
      return n;
    };
    let h = '<div class="hrow hhead"><span></span>' + days.map((d) => '<span' + (ymd(d) === tk ? ' class="tdy"' : '') + '>' + DN[d.getDay()] + '<b>' + d.getDate() + '</b></span>').join('') + '<span>Streak</span><span></span></div>';
    S.habits.forEach((hb) => {
      h += '<div class="hrow"><span class="hname">' + (hb.target ? '<a href="' + projLink(hb.name) + '">' + esc(hb.name) + '</a><small>' + trackerDone(hb) + ' / ' + hb.target + ' days · +' + hxp(hb) + ' XP</small>' : esc(hb.name) + '<small>+' + hxp(hb) + ' XP each</small>') + '</span>' + days.map((d) => {
        const k = ymd(d); const on = has(k, hb.id);
        return '<button class="dot" type="button" data-act="habit" data-id="' + hb.id + '" data-k="' + k + '" aria-pressed="' + on + '" aria-label="' + esc(hb.name) + ', ' + DN[d.getDay()] + ' ' + d.getDate() + '"><i>' + (on ? '✓' : '') + '</i></button>';
      }).join('') + '<span class="streak">' + streak(hb.id) + ' day' + (streak(hb.id) === 1 ? '' : 's') + '</span>' +
        '<button class="del" type="button" data-act="habitdel" data-id="' + hb.id + '" aria-label="Delete habit ' + esc(hb.name) + '">×</button></div>';
    });
    $('#habits').innerHTML = S.habits.length ? h : '';
  }

  // ---------- project quests ----------
  function renderQuests() {
    const { projects } = stats();
    $('#quests').innerHTML = projects.length ? projects.map((p) => {
      const full = p.total > 0 && p.done === p.total;
      return '<div class="quest"><div class="quest-top"><a href="' + projLink(p.name) + '">' + esc(p.name) + '</a><span>' + (full ? 'Complete +50 XP' : p.total ? p.done + ' / ' + p.total : 'No tasks') + '</span></div>' +
        '<div class="bar"><div style="width:' + (p.total ? Math.round(p.done / p.total * 100) : 0) + '%;background:' + (full ? '#E07A5F' : '#2F7A94') + '"></div></div></div>';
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

  function editRow(t) {
    const opts = (cur) => ['work', 'personal', 'side'].map((k) => '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + CATS[k].label + '</option>').join('');
    const ro = [1, 2, 3, 4, 5].map((i) => '<option value="' + i + '"' + (i === (t.rating || 3) ? ' selected' : '') + '>' + stars(i) + ' ' + i + '</option>').join('');
    return '<li class="task editing"><form class="tedit" data-form="tedit" data-id="' + t.id + '">' +
      '<label class="grow"><span class="sr">Title</span><input id="te-title" type="text" value="' + esc(t.title) + '" maxlength="140" required></label>' +
      '<label><span class="sr">Category</span><select id="te-cat" data-xpsync="te">' + opts(t.cat) + '</select></label>' +
      '<label><span class="sr">Rating</span><select id="te-rate" data-xpsync="te">' + ro + '</select></label>' +
      '<label class="xpin"><span class="sr">XP</span><input id="te-xp" type="number" min="0" max="500" value="' + taskXp(t) + '" aria-label="XP"></label>' +
      '<label><span class="sr">Due date</span><input id="te-due" type="date" value="' + esc(t.due || '') + '"></label>' +
      '<button class="btn" type="submit">Save</button><button class="btn ghost" type="button" data-act="tcancel">Cancel</button></form></li>';
  }

  function taskRow(t) {
    if (U.editId === t.id) return editRow(t);
    const c = CATS[t.cat];
    return '<li class="task' + (t.done ? ' done' : '') + '">' +
      '<input type="checkbox" data-act="toggle" data-id="' + t.id + '"' + (t.done ? ' checked' : '') + ' aria-label="Mark done: ' + esc(t.title) + '">' +
      '<span class="t-main"><span class="t-title">' + esc(t.title) + '</span><span class="t-meta">' + (t.proj ? '<a href="' + projLink(t.proj) + '">' + esc(t.proj) + '</a> · ' : '') + dueLabel(t.due) + '</span></span>' +
      '<span class="tag ' + c.cls + '">' + c.label + '</span><span class="stars" role="img" aria-label="Rating ' + (t.rating || 3) + ' of 5" title="Rating ' + (t.rating || 3) + ' of 5">' + stars(t.rating) + '</span><span class="xp">+' + taskXp(t) + ' XP</span>' +
      '<button class="edit" type="button" data-act="tedit" data-id="' + t.id + '" aria-label="Edit ' + esc(t.title) + '">✎</button>' +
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

  // ---------- project sub-page ----------
  function renderProject() {
    const name = U.proj;
    const pd = S.pdata[name] || {};
    const ts = S.tasks.filter((t) => t.proj === name).sort((a, b) => (a.done - b.done) || (a.due || '9999').localeCompare(b.due || '9999'));
    const done = ts.filter((t) => t.done).length;
    const full = ts.length > 0 && done === ts.length;
    const hb = habitByName(name);
    let ptotal = ts.length, pdone = done;
    if (hb && hb.target) { ptotal += hb.target; pdone += trackerDone(hb); }
    const pfull = ptotal > 0 && pdone === ptotal;
    let track = '';
    if (hb && hb.target) {
      const tk = todayKey(); let cells = '';
      for (let i = 0; i < hb.target; i++) {
        const d = addDays(parse(hb.start), i); const k = ymd(d); const on = logged(k, hb.id);
        cells += '<button class="tday" type="button" data-act="habit" data-id="' + hb.id + '" data-k="' + k + '" aria-pressed="' + on + '"' + (k > tk ? ' disabled' : '') + ' aria-label="Day ' + (i + 1) + ', ' + DN[d.getDay()] + ' ' + d.getDate() + ' ' + MN[d.getMonth()].slice(0, 3) + '"><small>Day</small><b>' + (i + 1) + '</b></button>';
      }
      track = '<div class="trackbox"><h3 class="gh">Daily tracker · ' + trackerDone(hb) + ' of ' + hb.target + ' days · +' + hxp(hb) + ' XP per day</h3><div class="tgrid">' + cells + '</div>' +
        '<div class="row wrapc"><label class="small muted">Start date<input type="date" data-change="hstart" value="' + esc(hb.start) + '"></label>' +
        '<label class="small muted">Days<input type="number" min="1" max="365" data-change="hdays" value="' + hb.target + '"></label>' +
        '<button class="btn ghost" type="button" data-act="trackdel">Remove tracker</button></div></div>';
    } else {
      track = '<form class="trackbox" data-form="ptrack"><h3 class="gh">Daily tracker</h3><p class="small muted">Turn this project into a daily challenge, like a 30-day walking streak. A box appears for each day.</p>' +
        '<div class="row wrapc"><label class="numin"><span class="sr">Days</span><input id="ptr-days" type="number" min="1" max="365" value="30" aria-label="Days"></label>' +
        '<label class="numin"><span class="sr">XP per day</span><input id="ptr-xp" type="number" min="0" max="100" value="3" aria-label="XP per day"></label>' +
        '<button class="btn" type="submit">Start tracker</button></div></form>';
    }
    const left = pd.due ? diffDays(pd.due, todayKey()) : null;
    const dueNote = left === null ? '' : left < 0 ? 'Past deadline by ' + (-left) + ' day' + (left === -1 ? '' : 's') : left === 0 ? 'Due today' : left + ' day' + (left === 1 ? '' : 's') + ' left';
    $('#page-project').innerHTML =
      '<a class="btn ghost back" href="#/">‹ Back to Home</a>' +
      '<div class="card proj">' +
        '<p class="gh">Project quest</p>' +
        '<h2 class="ptitle">' + esc(name) + '</h2>' +
        '<div class="bar"><div style="width:' + (ptotal ? Math.round(pdone / ptotal * 100) : 0) + '%;background:' + (pfull ? '#E07A5F' : '#2F7A94') + '"></div></div>' +
        '<p class="small muted">' + (ptotal ? pdone + ' of ' + ptotal + ' steps done' + (hb && hb.target ? ' (tasks + tracker days)' : '') + (pfull ? ' · quest complete, +50 XP earned' : ' · finish all of them for +50 XP') : 'No steps yet. Add a task or start a tracker.') + '</p>' + track +
        '<div class="pgrid">' +
          '<div>' +
            '<label class="small muted">Deadline<input type="date" data-bind="pdue" value="' + esc(pd.due || '') + '"></label>' +
            '<p class="small ' + (left !== null && left < 0 ? 'over' : 'muted') + '">' + dueNote + '</p>' +
            '<label class="small muted">What is this project about?<textarea data-bind="pdesc" rows="4" placeholder="Goal, scope, why it matters…">' + esc(pd.desc || '') + '</textarea></label>' +
            '<label class="small muted">Project notes<textarea data-bind="pnotes" rows="9" placeholder="Links, ideas, meeting notes, next steps…">' + esc(pd.notes || '') + '</textarea></label>' +
          '</div>' +
          '<div>' +
            '<h3 class="gh">Tasks in this project</h3>' +
            (ts.length ? '<ul class="list" style="list-style:none;margin:0 0 14px;padding:0">' + ts.map(taskRow).join('') + '</ul>' : '') +
            '<form class="addform" data-form="ptask">' +
              '<label class="grow"><span class="sr">New task for this project</span><input id="pt-title" type="text" placeholder="Add a step…" maxlength="140" required></label>' +
              '<label><span class="sr">Category</span><select id="pt-cat" data-xpsync="pt"><option value="work">Work</option><option value="personal">Personal</option><option value="side">Side quest</option></select></label>' +
              '<label><span class="sr">Due date</span><input id="pt-due" type="date"></label>' +
              '<label><span class="sr">Rating</span><select id="pt-rate" data-xpsync="pt">' + [1, 2, 3, 4, 5].map((i) => '<option value="' + i + '"' + (i === 3 ? ' selected' : '') + '>' + stars(i) + ' ' + i + '</option>').join('') + '</select></label>' +
              '<label class="xpin"><span class="sr">XP</span><input id="pt-xp" type="number" min="0" max="500" value="' + baseXp('work', 3) + '" aria-label="XP for this task"></label>' +
              '<button class="btn" type="submit">Add task</button>' +
            '</form>' +
          '</div>' +
        '</div>' +
        '<div class="row between"><span></span><button class="btn ghost" type="button" data-act="pdel">Delete project</button></div>' +
      '</div>';
  }

  // ---------- notes sub-page ----------
  const curNote = () => S.notes.find((n) => n.id === U.noteId);
  function renderNotes() {
    const q = U.nsearch.trim().toLowerCase();
    const list = S.notes.filter((n) => !q || (n.title + ' ' + n.body).toLowerCase().indexOf(q) !== -1).sort((a, b) => b.updated - a.updated);
    $('#n-list').innerHTML = list.length ? list.map((n) =>
      '<li><button type="button" class="nitem" data-act="nopen" data-id="' + n.id + '" aria-pressed="' + (n.id === U.noteId) + '"><b>' + esc(n.title || 'Untitled') + '</b><small>' + esc((n.body || '').replace(/\s+/g, ' ').slice(0, 60) || 'Empty note') + '</small></button></li>').join('')
      : '<li class="empty">' + (S.notes.length ? 'No notes match your search.' : 'No notes yet. Press New note.') + '</li>';
    const n = curNote();
    $('#n-editor').hidden = !n; $('#n-empty').hidden = !!n;
    if (n && document.activeElement !== $('#n-title') && document.activeElement !== $('#n-body')) loadEditor(n);
    if (n) noteMeta(n);
  }
  function loadEditor(n) { $('#n-title').value = n.title; $('#n-body').value = n.body; }
  function noteMeta(n) {
    const d = new Date(n.updated);
    $('#n-meta').textContent = 'Saved ' + d.getDate() + ' ' + MN[d.getMonth()].slice(0, 3) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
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
    const H = holidayMap();
    const tasksOn = (k) => S.tasks.filter((t) => t.due === k);
    if (U.view === 'week') {
      const a = U.anchor; const mon = addDays(a, -((a.getDay() + 6) % 7)); const sun = addDays(mon, 6);
      $('#cal-title').textContent = 'Week of ' + MN[mon.getMonth()].slice(0, 3) + ' ' + mon.getDate() + ' – ' + MN[sun.getMonth()].slice(0, 3) + ' ' + sun.getDate();
      let h = '<div class="weekscroll"><div class="week">';
      for (let i = 0; i < 7; i++) {
        const d = addDays(mon, i); const k = ymd(d); const cr = !!S.crossed[k];
        h += '<div class="day' + (k === t0 ? ' today' : '') + (cr ? ' crossed' : '') + '">' +
          '<button class="dayhead" type="button" data-act="cross" data-k="' + k + '" aria-pressed="' + cr + '" aria-label="' + (cr ? 'Uncross ' : 'Cross off ') + DN[d.getDay()] + ' ' + d.getDate() + (H[k] ? ', holiday: ' + esc(H[k]) : '') + '"><small>' + DN[d.getDay()] + '</small><span>' + d.getDate() + '</span></button>' +
          (H[k] ? '<div class="chip hol">' + esc(H[k]) + '</div>' : '') +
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
        h += '<button class="cell' + (k === t0 ? ' today' : '') + (cr ? ' crossed' : '') + (H[k] ? ' hol' : '') + '" type="button" data-act="cross" data-k="' + k + '" aria-pressed="' + cr + '" aria-label="' + (cr ? 'Uncross ' : 'Cross off ') + MN[m] + ' ' + n + (H[k] ? ', holiday: ' + esc(H[k]) : '') + '"><b>' + n + '</b>' +
          (H[k] ? '<em>' + esc(H[k]) + '</em>' : '') + '<small>' + info + '</small>' +
          (cr ? '<svg aria-hidden="true" viewBox="0 0 40 40" preserveAspectRatio="none"><path d="M4 4L36 36M36 4L4 36" stroke="#E07A5F" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>' : '') + '</button>';
      }
      $('#cal').innerHTML = h + '</div>';
      ensureEvents(new Date(y, m, 1), new Date(y, m, dim));
    }
    const up = Object.keys(H).filter((k) => k >= t0).sort().slice(0, 6);
    $('#hol-list').innerHTML = up.map((k) => {
      const n = diffDays(k, t0);
      return '<li><span class="hd">' + fmtDate(k) + '</span><span class="hn">' + esc(H[k]) + '</span><span class="hl muted">' + (n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days') + '</span>' +
        (S.holidays[k] ? '<button class="del" type="button" data-act="holdel" data-k="' + k + '" aria-label="Remove ' + esc(H[k]) + '">×</button>' : '<span class="delsp"></span>') + '</li>';
    }).join('');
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
      if (P.mode === 'focus') { S.sessions++; save(); toast('Focus round done! +5 XP'); P.mode = 'break'; renderLevel(true); }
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

  // ---------- routing ----------
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    let page = 'home';
    if (h.indexOf('project/') === 0) {
      page = 'project';
      try { U.proj = decodeURIComponent(h.slice(8)); } catch (e) { U.proj = h.slice(8); }
    } else if (h === 'notes') page = 'notes';
    U.page = page;
    ['home', 'project', 'notes'].forEach((p) => { $('#page-' + p).hidden = p !== page; });
    $('#nav-home').setAttribute('aria-current', page === 'notes' ? 'false' : 'page');
    $('#nav-notes').setAttribute('aria-current', page === 'notes' ? 'page' : 'false');
    if (page === 'project') renderProject();
    if (page === 'notes') { if (!curNote() && S.notes.length) U.noteId = S.notes.slice().sort((a, b) => b.updated - a.updated)[0].id; renderNotes(); loadCurrent(); }
    window.scrollTo(0, 0);
  }
  function loadCurrent() { const n = curNote(); if (n) loadEditor(n); }

  // ---------- refresh ----------
  function refresh(announce) {
    renderTasks(); renderLevel(announce); renderQuests(); renderCal(); renderHabits();
    if (U.page === 'project') renderProject();
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act; const id = Number(el.dataset.id);
    if (act === 'toggle') {
      const t = S.tasks.find((x) => x.id === id); if (!t) return;
      t.done = el.checked; t.doneAt = t.done ? Date.now() : 0; save();
      if (t.done) toast('+' + taskXp(t) + ' XP · ' + t.title);
      refresh(true);
    } else if (act === 'tedit') { U.editId = id; refresh();
    } else if (act === 'tcancel') { U.editId = null; refresh();
    } else if (act === 'trackdel') {
      const hb = habitByName(U.proj);
      if (hb && confirm('Remove the daily tracker from "' + U.proj + '"? Its checked days stop counting for XP.')) {
        S.habits = S.habits.filter((x) => x.id !== hb.id); save(); refresh();
      }
    } else if (act === 'del') {
      S.tasks = S.tasks.filter((x) => x.id !== id); save(); refresh();
    } else if (act === 'filter') { U.filter = el.dataset.v; renderTasks();
    } else if (act === 'cross') {
      const k = el.dataset.k; if (S.crossed[k]) delete S.crossed[k]; else S.crossed[k] = true;
      save(); renderCal();
    } else if (act === 'pmode') {
      P.mode = el.dataset.v; P.left = DUR[P.mode]; P.running = false; renderPomo();
    } else if (act === 'track') {
      const was = M.on; if (was) stopMusic(); M.track = Number(el.dataset.v); if (was) startMusic(); renderMusic();
    } else if (act === 'goaldone') {
      const g = S.goals.find((x) => x.id === id); if (!g) return;
      g.done = el.checked; save(); renderGoals(); if (g.done) toast('Goal reached. Well done!');
    } else if (act === 'goaldel') {
      S.goals = S.goals.filter((x) => x.id !== id); save(); renderGoals();
    } else if (act === 'habit') {
      const k = el.dataset.k; const hid = el.dataset.id; const arr = S.habitLog[k] || [];
      const hb = S.habits.find((h) => h.id === hid); if (!hb) return;
      const i = arr.indexOf(hid);
      if (i === -1) { arr.push(hid); S.habitLog[k] = arr; toast('+' + hxp(hb) + ' XP · ' + hb.name); }
      else { arr.splice(i, 1); if (!arr.length) delete S.habitLog[k]; else S.habitLog[k] = arr; }
      save(); refresh(true);
    } else if (act === 'habitdel') {
      const h = S.habits.find((x) => x.id === el.dataset.id);
      if (h && confirm('Delete the habit "' + h.name + '"? Its history will no longer count for XP.')) {
        S.habits = S.habits.filter((x) => x.id !== h.id); save(); refresh();
      }
    } else if (act === 'holdel') {
      delete S.holidays[el.dataset.k]; save(); renderCal();
    } else if (act === 'pdel') {
      const n = S.tasks.filter((t) => t.proj === U.proj).length;
      if (confirm('Delete project "' + U.proj + '", its ' + n + ' task' + (n === 1 ? '' : 's') + ' and any daily tracker with the same name? This cannot be undone.')) {
        S.tasks = S.tasks.filter((t) => t.proj !== U.proj); delete S.pdata[U.proj]; S.habits = S.habits.filter((h) => h.name !== U.proj); save(); location.hash = '#/'; refresh();
      }
    } else if (act === 'nnew') {
      const n = { id: S.nextId++, title: '', body: '', updated: Date.now() };
      S.notes.push(n); U.noteId = n.id; U.nsearch = ''; $('#n-search').value = ''; save(); renderNotes(); loadEditor(n); $('#n-title').focus();
    } else if (act === 'nopen') {
      U.noteId = id; renderNotes(); loadCurrent();
    } else if (act === 'ndel') {
      const n = curNote();
      if (n && confirm('Delete the note "' + (n.title || 'Untitled') + '"? This cannot be undone.')) {
        S.notes = S.notes.filter((x) => x.id !== n.id); U.noteId = null; save(); renderNotes();
      }
    }
  });

  // typing in editable fields saves right away
  document.addEventListener('input', (e) => {
    const b = e.target.dataset && e.target.dataset.bind; if (!b) return;
    const v = e.target.value;
    if (b === 'quote') { S.quote = v; save(); }
    else if (b === 'goaltext') { const g = S.goals.find((x) => x.id === Number(e.target.dataset.id)); if (g) { g.text = v; save(); } }
    else if (b === 'pdue' || b === 'pdesc' || b === 'pnotes') {
      const pd = S.pdata[U.proj] || (S.pdata[U.proj] = {});
      pd[b.slice(1)] = v; save();
      if (b === 'pdue') renderProject();
    }
    else if (b === 'ntitle' || b === 'nbody') {
      const n = curNote(); if (!n) return;
      n[b === 'ntitle' ? 'title' : 'body'] = v; n.updated = Date.now(); save(); noteMeta(n); renderNotes();
    }
    else if (b === 'nsearch') { U.nsearch = v; renderNotes(); }
  });

  // rating or category changed: suggest XP. Date/days of a tracker: save.
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.xpsync) {
      const p = t.dataset.xpsync;
      $('#' + p + '-xp').value = baseXp($('#' + p + '-cat').value, $('#' + p + '-rate').value);
    } else if (t.dataset && t.dataset.change) {
      const hb = habitByName(U.proj); if (!hb) return;
      if (t.dataset.change === 'hstart' && t.value) hb.start = t.value;
      if (t.dataset.change === 'hdays') hb.target = Math.max(1, Math.min(365, Number(t.value) || hb.target));
      save(); refresh(true);
    }
  });

  document.addEventListener('submit', (e) => {
    const f = e.target.dataset && e.target.dataset.form; if (!f) return;
    e.preventDefault();
    if (f === 'goal') {
      const v = $('#goal-new').value.trim(); if (!v) return;
      S.goals.push({ id: S.nextId++, text: v, done: false }); save(); $('#goal-new').value = ''; renderGoals(); $('#goal-new').focus();
    } else if (f === 'habit') {
      const v = $('#habit-new').value.trim(); if (!v) return;
      const days = Number($('#habit-days').value) || 0; const xp = $('#habit-xp').value === '' ? HABIT_XP : Math.max(0, Number($('#habit-xp').value));
      if (habitByName(v)) { toast('You already have a habit with that name'); return; }
      addTracker(v, days, xp); save(); $('#habit-new').value = ''; $('#habit-days').value = '';
      refresh(); $('#habit-new').focus();
      if (days) toast('Tracker started. It also appears in Project quests');
    } else if (f === 'holiday') {
      const k = $('#hol-date').value; const v = $('#hol-name').value.trim(); if (!k || !v) return;
      S.holidays[k] = v; save(); $('#hol-name').value = ''; renderCal(); toast('Added ' + v);
    } else if (f === 'newproj') {
      const v = $('#np-name').value.trim(); if (!v) return;
      if (!S.pdata[v]) S.pdata[v] = {};
      const nd = Number($('#np-days').value) || 0;
      if (nd > 0) addTracker(v, nd, HABIT_XP);
      $('#np-days').value = '';
      save(); $('#np-name').value = ''; location.hash = projLink(v);
    } else if (f === 'ptask') {
      const title = $('#pt-title').value.trim(); if (!title) return;
      S.tasks.push({ id: S.nextId++, title, cat: $('#pt-cat').value, rating: Number($('#pt-rate').value), xp: Math.max(0, Number($('#pt-xp').value) || 0), proj: U.proj, due: $('#pt-due').value || '', done: false, doneAt: 0 });
      save(); refresh();
    } else if (f === 'ptrack') {
      const d = Math.max(1, Number($('#ptr-days').value) || 30);
      const hb = addTracker(U.proj, d, Math.max(0, Number($('#ptr-xp').value)));
      hb.target = d; save(); refresh(true);
    } else if (f === 'tedit') {
      const t = S.tasks.find((x) => x.id === Number(e.target.dataset.id)); if (!t) return;
      const title = $('#te-title').value.trim(); if (!title) return;
      t.title = title; t.cat = $('#te-cat').value; t.rating = Number($('#te-rate').value);
      t.xp = Math.max(0, Number($('#te-xp').value) || 0); t.due = $('#te-due').value || '';
      U.editId = null; save(); refresh(true);
    }
  });

  $('#add').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = $('#f-title').value.trim(); if (!title) return;
    S.tasks.push({ id: S.nextId++, title, cat: $('#f-cat').value, rating: Number($('#f-rate').value), xp: Math.max(0, Number($('#f-xp').value) || 0), proj: $('#f-proj').value.trim(), due: $('#f-due').value || '', done: false, doneAt: 0 });
    save(); $('#f-title').value = ''; $('#f-title').focus(); $('#f-xp').value = baseXp($('#f-cat').value, $('#f-rate').value);
    refresh();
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

  // ---------- backup ----------
  $('#bk-export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'tide-list-backup-' + todayKey() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Backup downloaded');
  });
  $('#bk-import').addEventListener('click', () => $('#bk-file').click());
  $('#bk-file').addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = JSON.parse(r.result);
        if (!data || !Array.isArray(data.tasks)) throw new Error('bad');
        if (!confirm('Replace everything in this browser with this backup?')) return;
        S = Object.assign(S, data); save(); location.reload();
      } catch (err) { toast('That file is not a Tide List backup'); }
    };
    r.readAsText(file); e.target.value = '';
  });

  // ---------- init ----------
  $('#f-due').value = todayKey();
  $('#f-xp').value = baseXp($('#f-cat').value, $('#f-rate').value);
  $('#quote').value = S.quote;
  renderGoals(); renderLevel(false); renderTasks(); renderQuests(); renderHabits(); renderPomo(); renderMusic(); renderGcal(); renderCal();
  window.addEventListener('hashchange', route);
  route();
})();
