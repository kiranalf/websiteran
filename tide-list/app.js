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
    side: { label: 'Side Quest', pts: 15, cls: 'side-q' }
  };
  const RANKS = ['Tadpole', 'Shell Collector', 'Tide Walker', 'Reef Ranger', 'Wave Rider', 'Deep Diver'];
  const HABIT_XP = 3;
  const JAR_MAX = 30;
  const BOOK_XP = 20;
  const baseXp = (cat, rating) => Math.max(1, Math.round(CATS[cat].pts * Number(rating) / 3));
  const taskXp = (t) => (t.xp != null ? t.xp : CATS[t.cat].pts);
  const stars = (n) => '★'.repeat(n || 3);
  const RLABEL = ['Lowest', 'Low', 'Normal', 'High', 'Highest'];
  const rateOpts = (cur) => RLABEL.map((l, i) => '<option value="' + (i + 1) + '"' + (i + 1 === cur ? ' selected' : '') + '>' + l + '</option>').join('');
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
    pdata: {},      // project name -> { desc, notes, due, priority }
    books: [],      // { id, title, author, genre, pages, page, year, publisher, link, status, rating, started, finished, about, quote, color }
    notes: [],      // { id, title, body, updated }
    holidays: {},   // your own special days: 'YYYY-MM-DD' -> name
    flowers: 0,
    jarNames: {},   // jar number -> your own name
    jarThemes: {},  // jar number -> theme number you picked
    jar: []         // { id, text, date, t (shell type), c (colour), dx, dy, r }
  };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* ignore */ }
  S.jar.forEach((g, i) => { if (g.jarNo == null) g.jarNo = Math.floor(i / JAR_MAX); });
  let saveWarned = false;
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(S)); saveWarned = false; } catch (e) {
      if (!saveWarned && e && e.name && /quota/i.test(e.name + ' ' + e.message)) { saveWarned = true; toast('Browser storage is full. Download a backup and remove big pictures.'); }
    }
  };

  // ---------- ui state (not saved) ----------
  const U = { nwide: false, range: null, viewNo: 0, ntab: 'notes', pcat: 'all', bexp: {}, nf: { folder: '', cat: '', tag: '', proj: '' }, jarSel: null, jarNew: null, jarView: null, evId: null, editId: null, filter: 'all', mode: 'list', sort: 'deadline', view: 'week', anchor: new Date(), toastT: null, page: 'home', proj: '', bookId: null, noteId: null, nsearch: '' };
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

  // Ticking a project task also ticks today's box in that project's daily tracker.
  // The first tick starts the count: day 1 becomes that day.
  function syncTracker(t) {
    const hb = t.proj && habitByName(t.proj); if (!hb || !hb.target) return;
    const tk = todayKey();
    const sameDay = (x) => x.proj === t.proj && x.done && x.doneAt && ymd(new Date(x.doneAt)) === tk;
    if (t.done) {
      if (trackerDone(hb) === 0 && hb.start !== tk) hb.start = tk;
      const off = diffDays(tk, hb.start);
      if (off < 0 || off >= hb.target) return;
      const arr = S.habitLog[tk] || [];
      if (arr.indexOf(hb.id) === -1) { arr.push(hb.id); S.habitLog[tk] = arr; }
    } else if (!S.tasks.some(sameDay)) {
      const arr = S.habitLog[tk] || []; const i = arr.indexOf(hb.id);
      if (i !== -1) { arr.splice(i, 1); if (arr.length) S.habitLog[tk] = arr; else delete S.habitLog[tk]; }
    }
  }

  // ---------- points ----------
  function stats() {
    const projects = {};
    S.tasks.forEach((t) => {
      if (!t.proj) return;
      const p = projects[t.proj] || (projects[t.proj] = { name: t.proj, done: 0, total: 0 });
      p.cc = p.cc || {}; p.cc[t.cat] = (p.cc[t.cat] || 0) + 1;
      p.total++; if (t.done) p.done++; else p.maxOpen = Math.max(p.maxOpen || 0, t.rating || 3);
    });
    Object.keys(S.pdata).forEach((n) => { if (!projects[n]) projects[n] = { name: n, done: 0, total: 0 }; });
    S.habits.forEach((h) => {
      if (!h.target) return;
      const p = projects[h.name] || (projects[h.name] = { name: h.name, done: 0, total: 0 });
      p.total += h.target; p.done += trackerDone(h); p.tracker = true;
    });
    const list = Object.values(projects);
    list.forEach((p) => { p.prio = (S.pdata[p.name] || {}).priority || p.maxOpen || 3; p.complete = p.total > 0 && p.done === p.total; const cc = p.cc || {}; p.cat = (S.pdata[p.name] || {}).cat || Object.keys(cc).sort((a, b) => cc[b] - cc[a])[0] || 'work'; p.due = (S.pdata[p.name] || {}).due || ''; });
    const bonus = list.filter((p) => p.total > 0 && p.done === p.total).length * 50;
    const byId = {}; S.habits.forEach((h) => { byId[h.id] = h; });
    let habitXp = 0;
    Object.keys(S.habitLog).forEach((k) => { S.habitLog[k].forEach((id) => { if (byId[id]) habitXp += hxp(byId[id]); }); });
    let xp = bonus + S.sessions * 5 + habitXp + S.books.filter((b) => b.status === 'done').length * BOOK_XP;
    S.tasks.forEach((t) => { if (t.done) xp += taskXp(t); });
    return { xp, projects: list };
  }

  // ---------- ship: grows with your rank ----------
  function shipSvg(t) {
    const o = ' stroke="#2F5D6B" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
    const sail = (d) => '<path d="' + d + '" fill="#FFFDF8"' + o + '/>';
    const mast = (x, y) => '<path d="M' + x + ' 38 V' + y + '" fill="none"' + o + '/>';
    const flag = (x, y, c) => '<path d="M' + x + ' ' + y + ' l9 3 -9 3z" fill="' + (c || '#E07A5F') + '"' + o.replace('stroke-width="2"', 'stroke-width="1.5"') + '/>';
    let b = '';
    if (t === 0) b = '<path d="M16 36 H64 L54 47 H26z" fill="#FFFDF8"' + o + '/><path d="M40 36 V20 L56 36" fill="#F7B6A4"' + o + '/>';
    else if (t === 1) b = '<path d="M8 36 Q40 52 72 36 Q40 43 8 36z" fill="#E07A5F"' + o + '/><path d="M44 28 L58 45" fill="none"' + o + '/><circle cx="34" cy="30" r="5" fill="#FFE7C2"' + o + '/>';
    else if (t === 2) b = '<path d="M12 36 H68 L60 48 H20z" fill="#D9B48A"' + o + '/>' + mast(40, 14) + flag(40, 14) + '<path d="M18 40 L8 50" fill="none"' + o + '/>';
    else if (t === 3) b = '<path d="M12 38 H68 L60 49 H20z" fill="#D9B48A"' + o + '/>' + mast(40, 8) + sail('M43 11 L62 36 H43z') + sail('M37 15 L22 36 H37z') + flag(40, 5, '#E07A5F');
    else if (t === 4) b = '<path d="M10 38 H70 L62 49 H18z" fill="#C98F5B"' + o + '/>' + mast(29, 10) + mast(52, 6) + sail('M32 13 L45 36 H32z') + sail('M26 18 L14 36 H26z') + sail('M55 9 L67 36 H55z') + sail('M49 13 L36 36 H49z') + flag(52, 3, '#2F7A94');
    else b = '<path d="M8 38 H72 L64 50 H16z" fill="#C98F5B"' + o + '/><path d="M10 42 H70" fill="none" stroke="#F4C95D" stroke-width="2.5"/>' + mast(24, 12) + mast(40, 6) + mast(56, 12) + sail('M27 15 L37 36 H27z') + sail('M21 19 L12 36 H21z') + sail('M43 9 L55 36 H43z') + sail('M37 13 L27 36 H37z') + sail('M59 15 L68 36 H59z') + flag(40, 2, '#F4C95D') + '<path d="M70 12 l1.5 3.5 3.5.5 -2.6 2.4.7 3.6 -3.1-1.9 -3.1 1.9.7-3.6 -2.6-2.4 3.5-.5z" fill="#F4C95D" stroke="none"/>';
    return '<svg class="ship" viewBox="0 0 80 62" aria-hidden="true">' + b + '<path d="M0 52 Q10 46 20 52 T40 52 T60 52 T80 52 V62 H0z" fill="#9CCDDD" opacity=".9"/><path d="M0 57 Q10 52 20 57 T40 57 T60 57 T80 57 V62 H0z" fill="#6FB2C9" opacity=".9"/></svg>';
  }
  const rankOf = (level) => Math.min(level - 1, RANKS.length - 1);

  function renderLevel(announce) {
    const { xp } = stats();
    const level = Math.floor(xp / 100) + 1;
    const into = xp % 100;
    const done = S.tasks.filter((t) => t.done).length;
    $('#level').innerHTML = '<a class="lvlink" href="#/profile" aria-label="Open your profile">' + shipSvg(rankOf(level)) + '<div class="lvtxt">' +
      '<div class="lvl-top"><b>Lv ' + level + ' · ' + RANKS[rankOf(level)] + '</b><span>' + xp + ' XP</span></div>' +
      '<div class="bar"><div style="width:' + into + '%"></div></div>' +
      '<span class="small muted">' + (100 - into) + ' XP to next level · ' + done + ' of ' + S.tasks.length + ' tasks done</span></div></a>';
    if (U.page === 'profile') renderProfile();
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

  // ---------- site title ----------
  const siteName = () => S.title || "Ran's Room";
  function renderSiteTitle() { $('#site-link').textContent = siteName(); document.title = siteName(); }
  const siteInput = $('#site-input');
  function endSiteEdit(saveIt) {
    if (siteInput.hidden) return;
    if (saveIt) { const v = siteInput.value.trim(); S.title = v && v !== "Ran's Room" ? v : ''; save(); }
    siteInput.hidden = true; $('#site-link').hidden = false; renderSiteTitle(); if (saveIt) $('#site-link').focus();
  }
  const startSiteEdit = () => { siteInput.value = siteName(); $('#site-link').hidden = true; siteInput.hidden = false; siteInput.focus(); siteInput.select(); };
  $('#site-link').addEventListener('dblclick', (e) => { e.preventDefault(); startSiteEdit(); });
  $('#site-link').addEventListener('keydown', (e) => { if (e.key === 'F2') { e.preventDefault(); startSiteEdit(); } });
  siteInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); endSiteEdit(true); } else if (e.key === 'Escape') endSiteEdit(false); });
  siteInput.addEventListener('blur', () => endSiteEdit(true));

  // ---------- profile ----------
  function renderProfile() {
    const { xp, projects } = stats(); const level = Math.floor(xp / 100) + 1; const into = xp % 100; const rk = rankOf(level);
    const byId = {}; S.habits.forEach((h) => { byId[h.id] = h; });
    let tdays = 0; Object.keys(S.habitLog).forEach((k) => { S.habitLog[k].forEach((id) => { if (byId[id]) tdays++; }); });
    const taskXpSum = S.tasks.filter((t) => t.done).reduce((n, t) => n + taskXp(t), 0);
    const trophies = projects.filter((p) => p.complete).length;
    const booksDone = S.books.filter((b) => b.status === 'done').length;
    const doneTasks = S.tasks.filter((t) => t.done).length;
    const nextRankLevel = rk < RANKS.length - 1 ? rk + 2 : null;
    const stat = (n, l) => '<div class="pstat"><b>' + n + '</b><small>' + l + '</small></div>';
    $('#page-profile').innerHTML = '<div class="card profile"><div class="pf-top">' + shipSvg(rk) +
      '<div class="pf-main"><p class="gh">Profile</p><h2>' + esc(siteName()) + '</h2><p class="pf-rank">Lv ' + level + ' · ' + RANKS[rk] + '</p>' +
      '<div class="bar"><div style="width:' + into + '%"></div></div><p class="small muted">' + xp + ' XP in total · ' + (100 - into) + ' XP to Lv ' + (level + 1) + (nextRankLevel ? ' · ' + RANKS[rk + 1] + ' rank at Lv ' + nextRankLevel : ' · top rank reached') + '</p></div></div>' +
      '<h3 class="gh">Right Now</h3><div class="pstats">' + stat(doneTasks + ' / ' + S.tasks.length, 'Tasks done') + stat(trophies, 'Projects completed') + stat(booksDone, 'Books finished') + stat(S.sessions, 'Focus rounds') + stat(tdays, 'Tracker days ticked') + stat(S.goals.filter((g) => g.done).length + ' / ' + S.goals.length, 'Goals reached') + stat(S.jar.length, 'Gratitude messages') + stat(S.flowers, 'Flowers grown') + '</div>' +
      '<h3 class="gh">Where Your XP Came From</h3><ul class="pxp"><li><span>Tasks</span><b>' + taskXpSum + '</b></li><li><span>Project trophies</span><b>' + trophies * 50 + '</b></li><li><span>Focus rounds</span><b>' + S.sessions * 5 + '</b></li><li><span>Books</span><b>' + booksDone * BOOK_XP + '</b></li><li><span>Daily trackers</span><b>' + Math.max(0, xp - taskXpSum - trophies * 50 - S.sessions * 5 - booksDone * BOOK_XP) + '</b></li></ul>' +
      '<h3 class="gh">Your Ship Through the Ranks</h3><div class="pladder">' + RANKS.map((n, i) => '<div class="prank' + (i === rk ? ' now' : '') + (i > rk ? ' locked' : '') + '">' + shipSvg(i) + '<b>' + n + '</b><small>' + (i === 0 ? 'Lv 1' : 'Lv ' + (i + 1) + (i === RANKS.length - 1 ? '+' : '')) + '</small></div>').join('') + '</div></div>';
  }

  // ---------- goals + quote ----------
  const GOAL_HOME = 4;
  const goalRow = (g) => '<li class="goal' + (g.done ? ' done' : '') + '"><input type="checkbox" data-act="goaldone" data-id="' + g.id + '"' + (g.done ? ' checked' : '') + ' aria-label="Goal reached">' +
    '<input class="plain" type="text" data-bind="goaltext" data-id="' + g.id + '" value="' + esc(g.text) + '" maxlength="120" aria-label="Goal text">' +
    '<button class="del" type="button" data-act="goaldel" data-id="' + g.id + '" aria-label="Delete goal">×</button></li>';
  function renderGoals() {
    if (document.activeElement !== $('#goal-year')) $('#goal-year').value = S.goalYear || new Date().getFullYear();
    const done = S.goals.filter((g) => g.done).length;
    const sum = S.goals.length ? done + ' of ' + S.goals.length + ' goals reached. Edit any goal by typing in it.' : 'No goals yet. What do you want to reach this year?';
    $('#goal-sum').textContent = sum;
    const pct = (S.goals.length ? Math.round(done / S.goals.length * 100) : 0) + '%';
    $('#goal-bar').style.width = pct;
    $('#goals').innerHTML = S.goals.slice(0, GOAL_HOME).map(goalRow).join('');
    const more = $('#goals-more'); const extra = S.goals.length - GOAL_HOME;
    more.hidden = extra <= 0; if (extra > 0) more.textContent = 'See all ' + S.goals.length + ' goals (+' + extra + ' more) →';
    if ($('#page-goals') && !$('#page-goals').hidden) renderGoalsPage();
  }
  function renderGoalsPage() {
    const done = S.goals.filter((g) => g.done).length; const yr = S.goalYear || new Date().getFullYear();
    $('#page-goals').innerHTML = '<div class="card goalspage"><h2>Goals for ' + yr + '</h2><p class="muted small">' + (S.goals.length ? done + ' of ' + S.goals.length + ' goals reached. Edit any goal by typing in it.' : 'No goals yet. What do you want to reach this year?') + '</p>' +
      '<div class="bar thin"><div style="width:' + (S.goals.length ? Math.round(done / S.goals.length * 100) : 0) + '%"></div></div>' +
      '<ul class="goals">' + S.goals.map(goalRow).join('') + '</ul>' +
      '<form class="addform" data-form="goal"><label class="grow"><span class="sr">New yearly goal</span><input name="gnew" type="text" placeholder="Add a goal for this year…" maxlength="120" required></label><button class="btn" type="submit">Add Goal</button></form></div>';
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
  const byPrio = (a, b) => (b.prio - a.prio) || (a.due || '9999').localeCompare(b.due || '9999') || a.name.localeCompare(b.name);
  function questBar(p) {
    return '<div class="bar"><div style="width:' + (p.total ? Math.round(p.done / p.total * 100) : 0) + '%;background:' + (p.complete ? '#E07A5F' : '#2F7A94') + '"></div></div>';
  }
  function renderQuests() {
    const { projects } = stats();
    const active = projects.filter((p) => !p.complete).sort(byPrio);
    const doneN = projects.length - active.length;
    $('#quests').innerHTML = active.length ? active.slice(0, 3).map((p) =>
      '<div class="quest"><div class="quest-top"><a href="' + projLink(p.name) + '">' + esc(p.name) + '</a><span>' + (p.total ? p.done + ' / ' + p.total : 'No tasks') + ' <span class="stars" title="Priority: ' + RLABEL[p.prio - 1] + '">' + stars(p.prio) + '</span></span></div>' + questBar(p) + '</div>'
    ).join('') : '<p class="muted small">' + (projects.length ? 'All Projects are complete. 🏆' : 'Give tasks a project name to start a quest.') + '</p>';
    $('#quest-more').innerHTML = projects.length > Math.min(3, active.length) ? '<a href="#/projects">See All ' + projects.length + ' project' + (projects.length === 1 ? '' : 's') + (doneN ? ' · ' + doneN + ' 🏆 completed' : '') + ' →</a>' : '';
    $('#projects').innerHTML = projects.map((p) => '<option value="' + esc(p.name) + '">').join('');
  }

  const trophySvg = () => '<svg class="trophy" viewBox="0 0 48 52" aria-hidden="true"><path d="M14 6h20v14a10 10 0 0 1-20 0z" fill="#F7C948" stroke="#B8902F" stroke-width="2" stroke-linejoin="round"/><path d="M14 10H6c0 8 3 12 9 13M34 10h8c0 8-3 12-9 13" fill="none" stroke="#B8902F" stroke-width="2.5" stroke-linecap="round"/><path d="M24 30v8M16 46h16l-2-8H18z" fill="#F7C948" stroke="#B8902F" stroke-width="2" stroke-linejoin="round"/><path d="M19 10v8" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".7"/><circle cx="21" cy="20" r="1.3" fill="#17414F"/><circle cx="27" cy="20" r="1.3" fill="#17414F"/><path d="M22 23q2 2 4 0" fill="none" stroke="#17414F" stroke-width="1.2" stroke-linecap="round"/></svg>';
  const newProjForm = () => '<form class="addform" data-form="newproj"><label class="grow"><span class="sr">New project name</span><input name="pname" type="text" placeholder="New project…" maxlength="40" required></label>' +
    '<label><span class="sr">Project type</span><select name="pcat"><option value="work">Work</option><option value="personal">Personal</option><option value="side">Side Quest</option></select></label>' +
    '<label class="numin"><span class="sr">Daily tracker days (optional)</span><input name="pdays" type="number" min="0" max="365" placeholder="Days" title="Optional daily tracker, e.g. 30 days"></label><button class="btn" type="submit">Create</button></form>';

  function renderQuestsPage() {
    const { projects } = stats();
    const f = U.pcat;
    const done = projects.filter((p) => p.complete).sort((a, b) => a.name.localeCompare(b.name));
    const card = (p) => '<a class="qcard' + (p.complete ? ' won' : '') + '" href="' + projLink(p.name) + '">' + (p.complete ? trophySvg() : '') +
      '<b>' + esc(p.name) + '</b><span class="stars" title="Priority: ' + RLABEL[p.prio - 1] + '">' + stars(p.prio) + '</span>' + questBar(p) +
      '<small>' + (p.complete ? 'Complete · +50 XP' : p.total ? p.done + ' of ' + p.total + ' steps' : 'No steps yet') + (p.due ? ' · due ' + fmtDate(p.due) : '') + '</small></a>';
    const pills = [['all', 'All']].concat(['work', 'personal', 'side'].map((k) => [k, CATS[k].label])).map((x) => '<button class="pill" type="button" data-act="pfilter" data-v="' + x[0] + '" aria-pressed="' + (f === x[0]) + '">' + x[1] + '</button>').join('');
    const sections = ['work', 'personal', 'side'].filter((k) => f === 'all' || f === k).map((k) => {
      const list = projects.filter((p) => p.cat === k).sort((a, b) => (a.complete - b.complete) || byPrio(a, b));
      return '<section class="psec"><h3 class="gh ' + CATS[k].cls + 'h">' + CATS[k].label + ' · ' + list.length + '</h3>' + (list.length ? '<div class="qgrid">' + list.map(card).join('') + '</div>' : '<p class="empty">No ' + CATS[k].label + ' projects yet.</p>') + '</section>';
    }).join('');
    $('#page-quests').innerHTML =
      '<div class="card"><h2>Projects</h2><p class="muted small">' + projects.length + ' project' + (projects.length === 1 ? '' : 's') + ' · ' + done.length + ' completed. Finish every step of a project to win a trophy and +50 XP.</p>' +
      '<div class="cabinet" aria-label="Trophy cabinet">' + (done.length ? done.map((p) => '<a class="tro" href="' + projLink(p.name) + '">' + trophySvg() + '<small>' + esc(p.name) + '</small></a>').join('') : '<p class="muted small">No trophies yet. Complete a project to place the first one here.</p>') + '</div>' +
      '<div class="chips" role="group" aria-label="Project type">' + pills + '</div>' + sections +
      '<div style="margin-top:22px"><h3 class="gh">New Project</h3>' + newProjForm() + '</div></div>';
  }

  // ---------- books ----------
  const BSTAT = { reading: 'Reading', want: 'Want to Read', paused: 'Paused', done: 'Finished' };
  const SPINES = [['#E07A5F', '#fff'], ['#2F7A94', '#fff'], ['#F2C14E', '#3A2A05'], ['#8FC9A9', '#0F3A26'], ['#B79BE0', '#2A1550'], ['#F4A6C0', '#5A1233'], ['#17414F', '#fff'], ['#BFE3EE', '#17414F']];
  const bookById = (id) => S.books.find((b) => b.id === Number(id));
  const coverSrc = (b) => (b.cover && /^(https:\/\/|data:image\/)/.test(b.cover) ? b.cover : '');
  const isbnNorm = (raw) => (raw || '').replace(/[^0-9Xx]/g, '').toUpperCase();
  const plain = (html) => new DOMParser().parseFromString('<body>' + (html || ''), 'text/html').body.textContent.trim();

  // looks a book up by ISBN on the internet (Google Books, then Open Library). Only the ISBN is sent.
  async function fetchIsbn(raw) {
    const isbn = isbnNorm(raw);
    if (isbn.length !== 10 && isbn.length !== 13) { const e = new Error('bad'); e.code = 'bad'; throw e; }
    const meta = { isbn: isbn }; let reached = false;
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 6000);
      const r = await fetch('https://www.googleapis.com/books/v1/volumes?q=isbn:' + isbn, { signal: ctl.signal });
      if (r.ok) {
        reached = true; const j = await r.json(); const v = j.items && j.items[0] && j.items[0].volumeInfo;
        if (v) {
          meta.title = v.title + (v.subtitle ? ': ' + v.subtitle : ''); meta.author = (v.authors || []).join(', '); meta.pages = v.pageCount || 0;
          meta.genre = (v.categories || []).join(', '); meta.publisher = v.publisher || ''; meta.year = parseInt(v.publishedDate, 10) || 0; meta.about = plain(v.description);
          meta.cover = ((v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail)) || '').replace(/^http:/, 'https:');
        }
      }
    } catch (e) { /* try the next source */ }
    if (!meta.title) {
      try {
        const r = await fetch('https://openlibrary.org/api/books?bibkeys=ISBN:' + isbn + '&format=json&jscmd=data');
        if (r.ok) {
          reached = true; const j = await r.json(); const v = j['ISBN:' + isbn];
          if (v) {
            meta.title = v.title + (v.subtitle ? ': ' + v.subtitle : ''); meta.author = (v.authors || []).map((a) => a.name).join(', '); meta.pages = v.number_of_pages || 0;
            meta.genre = (v.subjects || []).slice(0, 2).map((x) => x.name).join(', '); meta.publisher = ((v.publishers || [])[0] || {}).name || ''; meta.year = parseInt(v.publish_date, 10) || 0;
            meta.cover = (v.cover && (v.cover.medium || v.cover.large)) || '';
          }
        }
      } catch (e) { /* offline */ }
    }
    if (meta.title && !meta.cover) meta.cover = 'https://covers.openlibrary.org/b/isbn/' + isbn + '-M.jpg?default=false';
    if (!meta.title) { const e = new Error(reached ? 'none' : 'net'); e.code = reached ? 'none' : 'net'; throw e; }
    return meta;
  }
  const isbnError = (e) => e.code === 'bad' ? 'Enter a 10 or 13 digit ISBN.' : e.code === 'none' ? 'No Book found for this ISBN. You can fill the form by hand.' : 'Could not reach the book database. Check your internet connection.';
  const bW = (b) => Math.round(26 + Math.min(Math.max(b.pages || 200, 60), 700) / 700 * 22);
  const bH = (b) => Math.round(84 + Math.min(Math.max(b.pages || 200, 60), 700) / 700 * 40 + (b.id % 3) * 4);

  function shelfSvg(books, maxRows, minRows) {
    const RH = 150; const rows = [[]]; let x = 0;
    books.forEach((b) => { const w = bW(b); if (x + w > 400 && rows[rows.length - 1].length) { rows.push([]); x = 0; } rows[rows.length - 1].push(b); x += w + 3; });
    const shown = rows.slice(0, maxRows); const hidden = books.length - shown.reduce((n, r) => n + r.length, 0);
    while (shown.length < minRows) shown.push([]);
    const H = shown.length * RH + 28;
    let g = '<rect x="6" y="6" width="508" height="' + (H - 8) + '" rx="10" fill="#E9D3B4" stroke="#A37A4B" stroke-width="4"/><rect x="16" y="14" width="488" height="' + (H - 24) + '" fill="#F6E8D0"/>';
    shown.forEach((row, i) => {
      const base = 14 + (i + 1) * RH - 14; let bx = 34;
      row.forEach((b) => {
        const w = bW(b); const hh = bH(b); const c = SPINES[(b.color || 0) % SPINES.length];
        const max = Math.max(4, Math.floor((hh - 26) / 6.4)); const t = b.title.length > max ? b.title.slice(0, max - 1) + '…' : b.title;
        g += '<a class="bk" href="#/book/' + b.id + '" aria-label="' + esc(b.title) + (b.author ? ' by ' + esc(b.author) : '') + ', ' + BSTAT[b.status] + '"><g opacity="' + (b.status === 'want' ? '.62' : '1') + '">' +
          '<rect x="' + bx + '" y="' + (base - hh) + '" width="' + w + '" height="' + hh + '" rx="3" fill="' + c[0] + '" stroke="rgba(23,65,79,.45)" stroke-width="1.5"/>' +
          '<rect x="' + bx + '" y="' + (base - hh + 7) + '" width="' + w + '" height="2.5" fill="rgba(255,255,255,.55)"/><rect x="' + bx + '" y="' + (base - 11) + '" width="' + w + '" height="2.5" fill="rgba(255,255,255,.55)"/>' +
          '<text transform="translate(' + (bx + w / 2 + 4) + ' ' + (base - 16) + ') rotate(-90)" font-size="11.5" font-family="DM Sans,sans-serif" font-weight="700" fill="' + c[1] + '">' + esc(t) + '</text>' +
          (b.status === 'reading' ? '<path d="M' + (bx + w - 9) + ' ' + (base - hh) + 'v14l4-3 4 3v-14z" fill="#E5533D" stroke="#8A3C22" stroke-width="1"/>' : '') +
          (b.status === 'paused' ? '<g fill="#5C727B" stroke="#17414F" stroke-width="1"><rect x="' + (bx + w / 2 - 6) + '" y="' + (base - hh - 10) + '" width="4" height="9" rx="1"/><rect x="' + (bx + w / 2 + 2) + '" y="' + (base - hh - 10) + '" width="4" height="9" rx="1"/></g>' : '') + (b.status === 'done' ? '<polygon transform="translate(' + (bx + w / 2) + ' ' + (base - hh - 7) + ') scale(.42)" points="0,-9 3,-3 9,-3 4,1 6,8 0,4 -6,8 -4,1 -9,-3 -3,-3" fill="#F7C948" stroke="#B8902F" stroke-width="2"/>' : '') + '</g></a>';
        bx += w + 3;
      });
      g += '<rect x="14" y="' + base + '" width="492" height="14" rx="3" fill="#B98B58" stroke="#8A6236" stroke-width="2"/>';
      if (i === 0) g += '<g transform="translate(458 ' + base + ')"><path d="M-14 0h28l-4-24h-20z" fill="#E07A5F" stroke="#8A3C22" stroke-width="2" stroke-linejoin="round"/><path d="M0 -24c-18 -4 -16 -26 0 -30c16 4 18 26 0 30zM0 -24c-9 -10 -10 -20 -2 -28" fill="#8FC9A9" stroke="#3F8C7C" stroke-width="2" stroke-linejoin="round"/></g>';
    });
    return { svg: '<svg class="shelf" viewBox="0 0 520 ' + H + '" role="group" aria-label="Bookshelf with ' + books.length + ' book' + (books.length === 1 ? '' : 's') + '">' + g + '</svg>', hidden: hidden };
  }
  const bookCounts = () => ({ reading: S.books.filter((b) => b.status === 'reading').length, done: S.books.filter((b) => b.status === 'done').length, want: S.books.filter((b) => b.status === 'want').length, paused: S.books.filter((b) => b.status === 'paused').length });
  const SORTK = { reading: 0, want: 1, paused: 2, done: 3 };
  const shelfOrder = () => S.books.slice().sort((a, b) => (SORTK[a.status] - SORTK[b.status]) || a.id - b.id);

  function renderHomeShelf() {
    const c = bookCounts();
    $('#bookc-sum').textContent = S.books.length ? c.reading + ' reading · ' + c.want + ' to read · ' + c.paused + ' paused · ' + c.done + ' finished (+' + BOOK_XP + ' XP each). Tap a book to open it.' : 'Your shelf is empty. Add the first book you read or want to read.';
    const r = shelfSvg(shelfOrder(), 2, 2);
    $('#home-shelf').innerHTML = r.svg + (r.hidden ? '<p class="small muted">+' + r.hidden + ' more on the full shelf.</p>' : '');
  }

  const BOOK_SHOW = 3;
  function renderBooksPage() {
    const c = bookCounts(); const r = shelfSvg(shelfOrder(), 99, 3);
    const row = (b) => '<li>' + (coverSrc(b) ? '<img class="cover thumb" src="' + esc(coverSrc(b)) + '" alt="">' : '') + '<a href="#/book/' + b.id + '"><b>' + esc(b.title) + '</b><small>' + esc(b.author || 'Unknown author') + '</small>' + (b.genre ? '<span class="gtag">' + esc(b.genre.split(',')[0].trim()) + '</span>' : '') + '</a><span class="stars" aria-label="' + (b.rating || 0) + ' of 5 stars">' + (b.rating ? stars(b.rating) : '') + '</span>' +
      (b.status === 'reading' && b.pages ? '<small class="muted">p. ' + (b.page || 0) + '/' + b.pages + '</small>' : '') + '</li>';
    const grp = (k) => {
      const l = S.books.filter((b) => b.status === k); const open = !!U.bexp[k]; const shown = open ? l : l.slice(0, BOOK_SHOW);
      return '<div class="group"><h3 class="gh">' + BSTAT[k] + ' · ' + l.length + '</h3>' + (l.length ? '<ul class="blist">' + shown.map(row).join('') + '</ul>' : '<p class="small muted">Nothing here yet.</p>') +
        (l.length > BOOK_SHOW ? '<button type="button" class="linkbtn" data-act="bkmore" data-v="' + k + '" aria-expanded="' + open + '">' + (open ? 'See Less' : 'See More (' + (l.length - BOOK_SHOW) + ')') + '</button>' : '') + '</div>';
    };
    $('#page-books').innerHTML = '<div class="booksgrid"><div class="card"><h2>Bookshelf</h2><p class="muted small">' + S.books.length + ' book' + (S.books.length === 1 ? '' : 's') + ' · ' + c.reading + ' reading · ' + c.paused + ' paused · ' + c.done + ' finished. A coral ribbon marks what you are reading, grey bars mark a paused book, a star marks a finished book, and faded spines are still on your wish list. Tap a book to open its page.</p><div class="shelfwrap">' + r.svg + '</div></div>' +
      '<div class="card"><h2>Add a Book</h2><form class="stackform" data-form="book">' +
      '<div class="isbnrow"><label class="grow"><span class="fl">ISBN (Optional)</span><input name="bisbn" type="text" inputmode="numeric" maxlength="20" placeholder="e.g. 9780735211292"></label><button type="button" class="btn ghost" data-act="isbnfind">Look Up</button></div>' +
      '<p class="small muted" id="isbn-msg-add" role="status">Type an ISBN and press Look Up to fill in the title, author, pages and cover from the internet.</p>' +
      '<label><span class="fl">Title</span><input name="btitle" type="text" maxlength="120" required placeholder="Book title"></label>' +
      '<label><span class="fl">Author</span><input name="bauthor" type="text" maxlength="80" placeholder="Author"></label>' +
      '<label><span class="fl">Genre</span><input name="bgenre" type="text" maxlength="40" placeholder="e.g. Fantasy, Self-help"></label>' +
      '<div class="row pagesrow"><label class="numin"><span class="fl">Pages</span><input name="bpages" type="number" min="0" max="5000" placeholder="e.g. 320"></label>' +
      '<label class="grow"><span class="fl">Status</span><select name="bstatus">' + Object.keys(BSTAT).map((k) => '<option value="' + k + '"' + (k === 'want' ? ' selected' : '') + '>' + (k === 'reading' ? 'Reading Now' : BSTAT[k]) + '</option>').join('') + '</select></label></div>' +
      '<button class="btn" type="submit">Put on the Shelf</button></form></div></div>' +
      '<div class="booksbottom"><div class="card booklists"><h2>My Books</h2><div class="bgroups">' + ['reading', 'want', 'paused', 'done'].map(grp).join('') + '</div></div>' +
      '<div class="sidecards">' +
        '<div class="card" id="sc-focus"><h2>Focus Corner</h2><div class="scrow"><div class="scinfo"><b id="sc-clock"></b><small id="sc-mode"></small></div><button class="btn" type="button" data-act="scpomo" id="sc-pbtn"></button></div>' +
          '<div class="scrow"><div class="scinfo"><b>Lo-Fi Radio</b><small id="sc-track"></small></div><button class="btn ghost" type="button" data-act="scmusic" id="sc-mbtn"></button></div></div>' +
      '</div></div>';
    renderShortcuts();
  }
  function renderShortcuts() {
    if (!$('#sc-focus')) return;
    $('#sc-clock').textContent = pad(Math.floor(P.left / 60)) + ':' + pad(P.left % 60);
    $('#sc-mode').textContent = isFocus() ? 'Pomodoro · time to focus' : 'Pomodoro · rest your eyes';
    $('#sc-pbtn').textContent = P.running ? 'Pause' : 'Start';
    $('#sc-track').textContent = M.on ? 'Playing · ' + TRACKS[M.track].name : 'Paused · ' + TRACKS[M.track].name;
    $('#sc-mbtn').textContent = M.on ? 'Pause' : 'Play';
  }

  function bookProgHtml(b) {
    const pct = b.status === 'done' ? 100 : (b.pages ? Math.min(100, Math.round((b.page || 0) / b.pages * 100)) : 0);
    return '<div class="bar"><div style="width:' + pct + '%;background:' + (b.status === 'done' ? '#E07A5F' : '#2F7A94') + '"></div></div><p class="small muted">' + (b.status === 'done' ? 'Finished' + (b.finished ? ' on ' + fmtDate(b.finished) : '') + ' · +' + BOOK_XP + ' XP earned' : b.pages ? 'Page ' + (b.page || 0) + ' of ' + b.pages + ' (' + pct + '%)' : 'Add the number of pages to see your progress.') + '</p>';
  }

  function renderBook() {
    const b = bookById(U.bookId);
    if (!b) { $('#page-book').innerHTML = '<div class="card"><h2>Book Not Found</h2><p><a href="#/books">Go to the bookshelf</a></p></div>'; return; }
    const bind = (f, type, extra) => 'data-bind="bk" data-f="' + f + '" type="' + type + '" value="' + esc(b[f] == null ? '' : b[f]) + '" ' + (extra || '');
    const fld = (label, f, type, extra) => '<label class="small muted">' + label + '<input ' + bind(f, type, extra) + '></label>';
    const notes = S.notes.filter((n) => n.book === b.id);
    const c = SPINES[(b.color || 0) % SPINES.length];
    $('#page-book').innerHTML = '<div class="card book">' +
      '<div class="bkhead"><div class="coverbox">' + (coverSrc(b) ? '<img class="cover" src="' + esc(coverSrc(b)) + '" alt="Cover of ' + esc(b.title) + '">' : '<div class="spine" style="background:' + c[0] + ';color:' + c[1] + '" aria-hidden="true"><span>' + esc(b.title.slice(0, 14)) + '</span></div>') +
      '<label class="btn ghost filebtn">' + (coverSrc(b) ? 'Change cover' : 'Upload cover') + '<input type="file" accept="image/*" data-bind="bkcover"></label>' + (b.cover ? '<button type="button" class="linkbtn" data-act="bkcoverdel">Remove cover</button>' : '') + '</div>' +
      '<div class="grow"><p class="gh">Book</p><label class="sr" for="bk-title">Title</label><input id="bk-title" class="ptitle-in" ' + bind('title', 'text', 'maxlength="120"') + '>' +
      '<div class="swatches" role="group" aria-label="Spine colour">' + SPINES.map((s2, i) => '<button type="button" class="sw" data-act="bkcolor" data-v="' + i + '" style="background:' + s2[0] + '" aria-pressed="' + ((b.color || 0) === i) + '" aria-label="Colour ' + (i + 1) + '"></button>').join('') + '</div></div></div>' +
      '<div class="bkprog" id="bk-prog">' + bookProgHtml(b) + '</div>' +
      '<div class="rate" role="group" aria-label="Your rating"><span class="small muted">Your rating</span>' + [1, 2, 3, 4, 5].map((n) => '<button type="button" class="star' + (n <= (b.rating || 0) ? ' on' : '') + '" data-act="bkrate" data-v="' + n + '" aria-pressed="' + (n <= (b.rating || 0)) + '" aria-label="' + n + ' star' + (n === 1 ? '' : 's') + '">★</button>').join('') +
      (b.rating ? '<button type="button" class="linkbtn" data-act="bkrate" data-v="0">Clear</button>' : '') + '</div>' +
      '<div class="pgrid"><div>' +
        '<h3 class="gh">Book Info</h3><div class="isbnrow"><label class="small muted grow">ISBN<input ' + bind('isbn', 'text', 'inputmode="numeric" maxlength="20" placeholder="e.g. 9780735211292"') + '></label><button type="button" class="btn ghost" data-act="bkfill">Fill from internet</button></div><p class="small muted" id="isbn-msg-bk" role="status"></p><div class="bkgrid">' +
        fld('Author', 'author', 'text', 'maxlength="80"') + fld('Genre', 'genre', 'text', 'maxlength="40"') + fld('Pages', 'pages', 'number', 'min="0" max="5000"') + fld('Current page', 'page', 'number', 'min="0" max="5000"') +
        fld('Year', 'year', 'number', 'min="0" max="2100"') + fld('Publisher', 'publisher', 'text', 'maxlength="60"') +
        '<label class="small muted">Status<select data-bind="bk" data-f="status">' + Object.keys(BSTAT).map((k) => '<option value="' + k + '"' + (b.status === k ? ' selected' : '') + '>' + BSTAT[k] + '</option>').join('') + '</select></label>' +
        fld('Started', 'started', 'date') + fld('Finished', 'finished', 'date') + '</div>' +
        '<label class="small muted">Link (shop, Goodreads, PDF in Drive…)<input ' + bind('link', 'text', 'maxlength="300" placeholder="https://"') + '></label>' +
        (normUrl(b.link) ? '<p class="small"><a href="' + esc(normUrl(b.link)) + '" target="_blank" rel="noopener noreferrer">Open link ↗</a></p>' : '') +
        '<label class="small muted">About this book<textarea data-bind="bk" data-f="about" rows="4" placeholder="What is it about? Why do you want to read it?">' + esc(b.about || '') + '</textarea></label>' +
        '<label class="small muted">Favourite quote<textarea data-bind="bk" data-f="quote" rows="3" placeholder="A line you want to remember">' + esc(b.quote || '') + '</textarea></label>' +
      '</div><div>' +
        '<h3 class="gh">Notes About This Book</h3>' +
        (notes.length ? '<ul class="plist">' + notes.map((n) => '<li><button class="linkbtn" type="button" data-act="gonote" data-id="' + n.id + '">' + esc(n.title || 'Untitled') + '</button></li>').join('') + '</ul>' : '<p class="small muted">No notes yet. They live in the Notes tab too, filed in the Books folder.</p>') +
        '<button class="btn" type="button" data-act="bknewnote">New Note for This Book</button>' +
      '</div></div>' +
      '<div class="row between"><span></span><button class="btn ghost" type="button" data-act="bkdel">Remove Book</button></div></div>';
  }

  // ---------- tasks ----------
  function dueLabel(due) {
    if (!due) return 'No Date';
    const n = diffDays(due, todayKey());
    if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday';
    const d = parse(due); return DN[d.getDay()] + ', ' + MN[d.getMonth()].slice(0, 3) + ' ' + d.getDate();
  }

  function editRow(t) {
    const opts = (cur) => ['work', 'personal', 'side'].map((k) => '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + CATS[k].label + '</option>').join('');
    const ro = rateOpts(t.rating || 3);
    return '<li class="task editing"><form class="tedit" data-form="tedit" data-id="' + t.id + '">' +
      '<label class="grow"><span class="sr">Title</span><input name="title" type="text" value="' + esc(t.title) + '" maxlength="140" required></label>' +
      '<label><span class="fl">Category</span><select name="cat" data-xpsync="1">' + opts(t.cat) + '</select></label>' +
      '<label><span class="fl">Priority</span><select name="rate" data-xpsync="1">' + ro + '</select></label>' +
      '<label class="xpin"><span class="fl">XP Points</span><input name="xp" type="number" min="0" max="500" value="' + taskXp(t) + '" aria-label="XP"></label>' +
      '<label><span class="fl">Due Date</span><input name="due" type="date" value="' + esc(t.due || '') + '"></label>' +
      '<button class="btn" type="submit">Save</button><button class="btn ghost" type="button" data-act="tcancel">Cancel</button></form></li>';
  }

  function taskRow(t) {
    if (U.editId === t.id) return editRow(t);
    const c = CATS[t.cat];
    return '<li class="task' + (t.done ? ' done' : '') + '">' +
      '<input type="checkbox" data-act="toggle" data-id="' + t.id + '"' + (t.done ? ' checked' : '') + ' aria-label="Mark done: ' + esc(t.title) + '">' +
      '<span class="t-main"><span class="t-title">' + esc(t.title) + '</span><span class="t-meta">' + (t.proj ? '<a href="' + projLink(t.proj) + '">' + esc(t.proj) + '</a> · ' : '') + dueLabel(t.due) + '</span></span>' +
      '<span class="tag ' + c.cls + '">' + c.label + '</span><span class="stars" role="img" aria-label="Priority ' + (t.rating || 3) + ' of 5" title="' + RLABEL[(t.rating || 3) - 1] + ' (' + (t.rating || 3) + ' of 5)">' + stars(t.rating) + '</span><span class="xp">+' + taskXp(t) + ' XP</span>' +
      '<button class="edit" type="button" data-act="tedit" data-id="' + t.id + '" aria-label="Edit ' + esc(t.title) + '">✎</button>' +
      '<button class="del" type="button" data-act="del" data-id="' + t.id + '" aria-label="Delete ' + esc(t.title) + '">×</button></li>';
  }

  function renderTasks() {
    const chips = [['all', 'All'], ['work', 'Work'], ['personal', 'Personal'], ['side', 'Side Quest']];
    $('#chips').innerHTML = chips.map((c) => '<button class="pill" type="button" data-act="filter" data-v="' + c[0] + '" aria-pressed="' + (U.filter === c[0]) + '">' + c[1] + '</button>').join('');
    $('#v-list').setAttribute('aria-pressed', String(U.mode === 'list'));
    $('#v-week').setAttribute('aria-pressed', String(U.mode === 'cal' && U.view === 'week'));
    $('#v-month').setAttribute('aria-pressed', String(U.mode === 'cal' && U.view === 'month'));
    $('#list-pane').hidden = U.mode !== 'list'; $('#cal-pane').hidden = U.mode !== 'cal';
    $('#tasks-card').closest('.cols').classList.toggle('calmode', U.mode === 'cal');
    $('#s-deadline').setAttribute('aria-pressed', String(U.sort === 'deadline')); $('#s-priority').setAttribute('aria-pressed', String(U.sort === 'priority'));
    const t0 = todayKey();
    const shown = S.tasks.filter((t) => U.filter === 'all' || t.cat === U.filter);
    const open = shown.filter((t) => !t.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
    const hidden = shown.length - open.length;
    const defs = U.sort === 'priority'
      ? [5, 4, 3, 2, 1].map((r) => ['Priority: ' + RLABEL[r - 1] + ' ' + stars(r), (t) => (t.rating || 3) === r])
      : [
        ['Overdue', (t) => t.due && diffDays(t.due, t0) < 0, 'over'],
        ['Today', (t) => t.due && diffDays(t.due, t0) === 0],
        ['Tomorrow', (t) => t.due && diffDays(t.due, t0) === 1],
        ['This Week', (t) => t.due && diffDays(t.due, t0) >= 2 && diffDays(t.due, t0) <= 6],
        ['Later', (t) => t.due && diffDays(t.due, t0) >= 7],
        ['No Date', (t) => !t.due]
      ];
    let html = '';
    defs.forEach((g) => {
      const ts = open.filter(g[1]);
      if (ts.length) html += '<div class="group"><h3 class="gh ' + (g[2] || '') + '">' + g[0] + ' · ' + ts.length + '</h3><ul class="list" style="list-style:none;margin:0;padding:0">' + ts.map(taskRow).join('') + '</ul></div>';
    });
    if (!html) html = '<p class="empty">' + (hidden ? 'Everything here is done. 🎉' : 'No tasks yet. Add your first one below.') + '</p>';
    if (hidden) html += '<p class="muted small">' + hidden + ' finished task' + (hidden === 1 ? ' is' : 's are') + ' hidden here. See them in the Week or Month view.</p>';
    $('#groups').innerHTML = html;
  }

  // ---------- project sub-page ----------
  function renameProject(oldN, newN) {
    S.tasks.forEach((t) => { if (t.proj === oldN) t.proj = newN; });
    S.pdata[newN] = S.pdata[oldN] || {}; delete S.pdata[oldN];
    S.habits.forEach((hb) => { if (hb.name === oldN) hb.name = newN; });
    S.notes.forEach((n) => { if (n.proj === oldN) n.proj = newN; });
    U.proj = newN; save();
  }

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
      track = '<div class="trackbox"><h3 class="gh">Daily Tracker · ' + trackerDone(hb) + ' of ' + hb.target + ' days · +' + hxp(hb) + ' XP per day</h3><div class="tgrid">' + cells + '</div>' +
        '<div class="row wrapc"><label class="small muted">Start date<input type="date" data-change="hstart" value="' + esc(hb.start) + '"></label>' +
        '<label class="small muted">Days<input type="number" min="1" max="365" data-change="hdays" value="' + hb.target + '"></label>' +
        '<button class="btn ghost" type="button" data-act="trackdel">Remove Tracker</button></div></div>';
    } else {
      track = '<form class="trackbox" data-form="ptrack"><h3 class="gh">Daily Tracker</h3><p class="small muted">Turn this project into a daily challenge, like a 30-day walking streak. A box appears for each day.</p>' +
        '<div class="row wrapc"><label class="numin"><span class="fl">Days</span><input id="ptr-days" type="number" min="1" max="365" value="30" aria-label="Days"></label>' +
        '<label class="numin"><span class="fl">XP per Day</span><input id="ptr-xp" type="number" min="0" max="100" value="3" aria-label="XP per day"></label>' +
        '<button class="btn" type="submit">Start Tracker</button></div></form>';
    }
    const left = pd.due ? diffDays(pd.due, todayKey()) : null;
    const dueNote = left === null ? '' : left < 0 ? 'Past deadline by ' + (-left) + ' day' + (left === -1 ? '' : 's') : left === 0 ? 'Due today' : left + ' day' + (left === 1 ? '' : 's') + ' left';
    $('#page-project').innerHTML =
      
      '<div class="card proj">' +
        '<p class="gh">Project</p>' +
        '<label class="sr" for="p-name">Project name</label><input id="p-name" class="ptitle-in" type="text" data-bind="pname" value="' + esc(name) + '" maxlength="40">' +
        '<p class="small muted">Tap the name to rename this project.</p>' +
        '<div class="bar"><div style="width:' + (ptotal ? Math.round(pdone / ptotal * 100) : 0) + '%;background:' + (pfull ? '#E07A5F' : '#2F7A94') + '"></div></div>' +
        '<p class="small muted">' + (ptotal ? pdone + ' of ' + ptotal + ' steps done' + (hb && hb.target ? ' (tasks + tracker days)' : '') + (pfull ? ' · quest complete, +50 XP earned' : ' · finish all of them for +50 XP') : 'No steps yet. Add a task or start a tracker.') + '</p>' + track +
        '<div class="pgrid">' +
          '<div>' +
            '<label class="small muted">Type<select data-bind="pcat">' + ['work', 'personal', 'side'].map((k) => '<option value="' + k + '"' + (k === (stats().projects.find((p) => p.name === name) || {}).cat ? ' selected' : '') + '>' + CATS[k].label + '</option>').join('') + '</select></label>' +
            '<label class="small muted">Priority<select data-bind="ppri"><option value="0">Auto (highest open task)</option>' + RLABEL.map((l, i) => '<option value="' + (i + 1) + '"' + (pd.priority === i + 1 ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
            '<label class="small muted">Deadline<input type="date" data-bind="pdue" value="' + esc(pd.due || '') + '"></label>' +
            '<p class="small ' + (left !== null && left < 0 ? 'over' : 'muted') + '">' + dueNote + '</p>' +
            '<label class="small muted">What is this project about?<textarea data-bind="pdesc" rows="4" placeholder="Goal, scope, why it matters…">' + esc(pd.desc || '') + '</textarea></label>' +
            '<label class="small muted">Project notes<textarea data-bind="pnotes" rows="9" placeholder="Links, ideas, meeting notes, next steps…">' + esc(pd.notes || '') + '</textarea></label>' +
          '</div>' +
          '<div>' +
            '<h3 class="gh">Tasks in This Project</h3>' +
            (ts.length ? '<ul class="list" style="list-style:none;margin:0 0 14px;padding:0">' + ts.map(taskRow).join('') + '</ul>' : '') +
            '<form class="addform ptform" data-form="ptask">' +
              '<label class="full"><span class="fl">Task</span><input id="pt-title" type="text" placeholder="Add a step…" maxlength="140" required></label>' +
              '<label><span class="fl">Due Date</span><input id="pt-due" type="date"></label>' +
              '<label><span class="fl">Category</span><select id="pt-cat" name="cat" data-xpsync="1"><option value="work">Work</option><option value="personal">Personal</option><option value="side">Side Quest</option></select></label>' +
              '<div class="addrow2"><label><span class="fl">Priority</span><select id="pt-rate" name="rate" data-xpsync="1">' + rateOpts(3) + '</select></label>' +
              '<label class="xpin"><span class="fl">XP Points</span><input id="pt-xp" name="xp" type="number" min="0" max="500" value="' + baseXp('work', 3) + '" aria-label="XP for this task"></label>' +
              '<button class="btn" type="submit">Add Task</button></div>' +
            '</form>' +
            '<h3 class="gh" style="margin-top:20px">Notes</h3>' +
            (S.notes.filter((n) => n.proj === name).length ? '<ul class="plist">' + S.notes.filter((n) => n.proj === name).map((n) => '<li><button class="linkbtn" type="button" data-act="gonote" data-id="' + n.id + '">' + esc(n.title || 'Untitled') + '</button></li>').join('') + '</ul>' : '<p class="small muted">No notes linked to this project yet.</p>') +
            '<button class="btn ghost" type="button" data-act="pnewnote">New Note for This Project</button>' +
            '<div class="row wrapc pactions"><button class="btn" type="button" data-act="psave">Save</button><button class="btn ghost" type="button" data-act="pdel">Delete</button></div>' +
          '</div>' +
        '</div>' +
              '</div>';
  }

  // ---------- notes sub-page ----------
  const NOTE_CATS = ['General', 'Work', 'Personal', 'Study', 'Idea', 'Journal'];
  const uniq = (a) => Array.from(new Set(a)).sort((x, y) => x.localeCompare(y));
  const noteCat = (n) => n.cat || 'General';
  const curNote = () => S.notes.find((n) => n.id === U.noteId);
  const parseTags = (v) => uniq(v.split(',').map((x) => x.trim().replace(/^#+/, '').toLowerCase()).filter(Boolean));

  function fillSelect(sel, key, first, items, extra) {
    const el = $(sel);
    if (U.nf[key] && U.nf[key] !== '__none' && items.indexOf(U.nf[key]) === -1) U.nf[key] = '';
    el.innerHTML = '<option value="">' + first + '</option>' + (extra || '') + items.map((x) => '<option value="' + esc(x) + '">' + esc(x) + '</option>').join('');
    el.value = U.nf[key];
  }

  function renderNotes() {
    const folders = uniq(S.notes.map((n) => n.folder || '').filter(Boolean));
    fillSelect('#nf-folder', 'folder', 'All Folders', folders, '<option value="__none">No Folder</option>');
    fillSelect('#nf-cat', 'cat', 'All Categories', NOTE_CATS);
    fillSelect('#nf-tag', 'tag', 'All Tags', uniq([].concat.apply([], S.notes.map((n) => n.tags || []))));
    fillSelect('#nf-proj', 'proj', 'All Projects', uniq(S.notes.map((n) => n.proj || '').filter(Boolean)));
    $('#folders').innerHTML = folders.map((f) => '<option value="' + esc(f) + '">').join('');
    const q = U.nsearch.trim().toLowerCase(); const f = U.nf;
    const list = S.notes.filter((n) =>
      (!q || [n.title, n.body, n.folder, n.proj, (n.tags || []).join(' ')].join(' ').toLowerCase().indexOf(q) !== -1) &&
      (!f.folder || (f.folder === '__none' ? !n.folder : n.folder === f.folder)) &&
      (!f.cat || noteCat(n) === f.cat) && (!f.tag || (n.tags || []).indexOf(f.tag) !== -1) && (!f.proj || n.proj === f.proj)
    ).sort((a, b) => ((a.folder ? 0 : 1) - (b.folder ? 0 : 1)) || (a.folder || '').localeCompare(b.folder || '') || b.updated - a.updated);
    const grouped = list.some((n) => n.folder);
    let html = ''; let last = null;
    list.forEach((n) => {
      const key = n.folder || '';
      if (grouped && key !== last) html += '<li class="nfh">' + (key ? '📁 ' + esc(key) : 'No Folder') + '</li>';
      last = key;
      const chips = '<span class="ntag cat">' + esc(noteCat(n)) + '</span>' + (n.proj ? '<span class="ntag pj">' + esc(n.proj) + '</span>' : '') + (n.book && bookById(n.book) ? '<span class="ntag pj">📖 ' + esc(bookById(n.book).title) + '</span>' : '') + (n.tags || []).map((t) => '<span class="ntag">#' + esc(t) + '</span>').join('');
      html += '<li><button type="button" class="nitem" data-act="nopen" data-id="' + n.id + '" aria-pressed="' + (n.id === U.noteId) + '"><b>' + esc(n.title || 'Untitled') + '</b><small>' + esc((n.body || '').replace(/\s+/g, ' ').slice(0, 60) || 'Empty note') + '</small><span class="ntags">' + chips + '</span></button></li>';
    });
    $('#n-list').innerHTML = html || '<li class="empty">' + (S.notes.length ? 'No notes match these filters.' : 'No notes yet. Press New note.') + '</li>';
    const n = curNote();
    $('#n-editor').hidden = false; $('#n-empty').hidden = true; $('#n-del').hidden = !n;
    if (!$('#n-editor').contains(document.activeElement)) { if (n) loadEditor(n); else clearEditor(); }
    if (n) noteMeta(n); else $('#n-meta').textContent = 'New note. It is saved as you type.';
  }
  const bookOptions = () => '<option value="">No Book</option>' + S.books.map((b) => '<option value="' + b.id + '">' + esc(b.title) + '</option>').join('');
  function clearEditor() {
    $('#n-title').value = ''; $('#n-body').innerHTML = ''; $('#n-folder').value = ''; $('#n-cat').value = 'General'; $('#n-proj').value = '';
    $('#n-book').innerHTML = bookOptions(); $('#n-book').value = ''; $('#n-tags').value = '';
  }
  // the editor can be blank; the note is created on the first thing you type
  function startNote() {
    const n = newNote();
    n.title = $('#n-title').value; n.folder = $('#n-folder').value.trim(); n.cat = $('#n-cat').value; n.proj = $('#n-proj').value.trim();
    n.book = Number($('#n-book').value) || ''; n.tags = parseTags($('#n-tags').value);
    return n;
  }
  function loadEditor(n) {
    $('#n-title').value = n.title; $('#n-body').innerHTML = noteHtml(n); $('#n-folder').value = n.folder || '';
    $('#n-cat').value = noteCat(n); $('#n-proj').value = n.proj || ''; $('#n-book').innerHTML = bookOptions(); $('#n-book').value = n.book || ''; $('#n-tags').value = (n.tags || []).join(', ');
  }
  function noteMeta(n) {
    const d = new Date(n.updated);
    $('#n-meta').textContent = 'Saved ' + d.getDate() + ' ' + MN[d.getMonth()].slice(0, 3) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function newNote(extra) {
    const n = Object.assign({ id: S.nextId++, title: '', body: '', folder: '', cat: 'General', proj: '', tags: [], updated: Date.now() }, extra || {});
    S.notes.push(n); U.noteId = n.id; save(); return n;
  }
  // ----- rich text editor -----
  const normUrl = (u) => {
    u = (u || '').trim(); if (!u) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
    return /^(https?:|mailto:)/i.test(u) ? u : '';
  };
  const BAD = ['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'LINK', 'META'];
  const KEEP = ['b', 'strong', 'i', 'em', 'u', 's', 'strike', 'p', 'div', 'ul', 'ol', 'li', 'h2', 'h3', 'blockquote', 'span'];
  function cleanNode(n) {
    if (n.nodeType === 3) return esc(n.nodeValue);
    if (n.nodeType !== 1 || BAD.indexOf(n.tagName) !== -1) return '';
    const inner = Array.prototype.map.call(n.childNodes, cleanNode).join(''); const t = n.tagName.toLowerCase();
    if (KEEP.indexOf(t) !== -1) return '<' + t + '>' + inner + '</' + t + '>';
    if (t === 'br') return '<br>';
    if (t === 'a') { const u = normUrl(n.getAttribute('href')); return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + inner + '</a>' : inner; }
    if (t === 'img') { const src = n.getAttribute('src') || ''; return /^(https?:|data:image\/(png|jpe?g|gif|webp);base64,)/i.test(src) ? '<img src="' + esc(src) + '" alt="' + esc(n.getAttribute('alt') || '') + '">' : ''; }
    return inner;
  }
  const cleanHtml = (html) => Array.prototype.map.call(new DOMParser().parseFromString('<body>' + html, 'text/html').body.childNodes, cleanNode).join('');
  const noteHtml = (n) => (n.html != null ? cleanHtml(n.html) : esc(n.body || '').replace(/\n/g, '<br>'));

  function syncBody() {
    const ed = $('#n-body'); const blank = !ed.textContent.trim() && !ed.querySelector('img');
    let n = curNote(); if (!n) { if (blank) return; n = startNote(); }
    if (blank) ed.innerHTML = '';
    n.html = ed.innerHTML; n.body = (ed.innerText || ed.textContent || '').trim();
    n.updated = Date.now(); save(); noteMeta(n); renderNotes();
  }
  function restoreRange() {
    const ed = $('#n-body'); ed.focus(); const sel = window.getSelection();
    if (U.range && ed.contains(U.range.commonAncestorContainer)) { sel.removeAllRanges(); sel.addRange(U.range); }
    else { const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
  }
  function fmt(cmd) {
    const ed = $('#n-body'); ed.focus();
    if (cmd === 'h3' || cmd === 'quote') {
      const want = cmd === 'h3' ? 'h3' : 'blockquote';
      const cur = String(document.queryCommandValue('formatBlock')).toLowerCase();
      document.execCommand('formatBlock', false, cur === want ? 'p' : want);
    } else document.execCommand(cmd, false, null);
    syncBody(); updateBar();
  }
  function updateBar() {
    const ed = $('#n-body'); const sel = window.getSelection();
    if (!sel.rangeCount || !ed.contains(sel.anchorNode)) return;
    U.range = sel.getRangeAt(0).cloneRange();
    ['bold', 'italic', 'underline', 'strikeThrough'].forEach((c) => {
      const b = document.querySelector('.rtebar [data-cmd="' + c + '"]'); if (b) b.setAttribute('aria-pressed', String(document.queryCommandState(c)));
    });
  }
  function readImage(file, cb, max) {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, (max || 900) / Math.max(img.width, img.height)); const w = Math.round(img.width * k); const h = Math.round(img.height * k);
        const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h); cb(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => toast('Could not read that picture');
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  function insertImage(src) { restoreRange(); document.execCommand('insertHTML', false, '<img src="' + esc(src) + '" alt="">'); syncBody(); }
  function insertLink(url, text) {
    restoreRange(); const sel = window.getSelection();
    if (sel && !sel.isCollapsed) document.execCommand('createLink', false, url);
    else document.execCommand('insertHTML', false, '<a href="' + esc(url) + '">' + esc(text || url) + '</a>&nbsp;');
    $('#n-body').querySelectorAll('a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
    syncBody();
  }
  function openIns(mode) {
    const f = $('#ins-form'); f.reset(); f.dataset.mode = mode;
    $('#ins-h').textContent = mode === 'link' ? 'Insert link' : 'Insert picture';
    $('#ins-ul').textContent = mode === 'link' ? 'Link address (web page, Google Drive file, …)' : 'Picture address (optional if you choose a file)';
    $('#ins-text').hidden = mode !== 'link'; $('#ins-file').hidden = mode !== 'image';
    $('#ins-hint').textContent = mode === 'link' ? 'For PDF or Word files, upload them to Google Drive first and paste the share link here.' : 'Pictures are shrunk and saved inside this browser, so many big pictures can fill the storage.';
    const dlg = $('#ins-dlg'); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    f.elements.url.focus();
  }

  function renderNotesPage() {
    $('#notes-pane').classList.toggle('wide', U.nwide);
    $('#n-expand').setAttribute('aria-pressed', String(U.nwide)); $('#n-expand').textContent = U.nwide ? '⤡ Collapse' : '⤢ Expand';
    renderNotes(); loadCurrent();
  }

  // ---------- gratitude jar ----------
  // Each jar holds 30 messages. A full jar moves to the collection and the next jar uses the next theme.
  const PALETTE = [['#F9C7B8', '#C9735C'], ['#F7A8C0', '#B8527A'], ['#CDBDF2', '#7660B8'], ['#FFE7A8', '#B8902F'], ['#A8E0D4', '#3F8C7C'], ['#FFD0A0', '#C07A2E'], ['#BFE3EE', '#2F7A94']];
  const A = (f, s) => 'fill="' + f + '" stroke="' + s + '" stroke-width="1.5" stroke-linejoin="round"';
  const rot = (n, fn) => Array.from({ length: n }, (_, i) => fn(i * 360 / n)).join('');
  const HEART = 'M20 35 C4 24 3 10 13 8 C17 7 20 10 20 13 C20 10 23 7 27 8 C37 10 36 24 20 35Z';
  const THEMES = [
    { name: 'Seashells', noun: 'shell', lid: ['#D9B48A', '#8A6A45'], rib: '#E07A5F', face: [22, 22, 21, 31, 22, 19, 22, 21], items: [
      (f, s) => '<path d="M20 36 L5 21 Q3 8 20 5 Q37 8 35 21Z" ' + A(f, s) + '/><path d="M20 36 L9 13 M20 36 L15 8 M20 36 L25 8 M20 36 L31 13" stroke="' + s + '" stroke-width="1" opacity=".4" fill="none"/><path d="M15 36 H25 L23 39 H17Z" fill="' + s + '"/>',
      (f, s) => '<circle cx="20" cy="21" r="14" ' + A(f, s) + '/><path d="M20 21 m-1 0 a3 3 0 1 1 3 3 a6.5 6.5 0 1 1 -8 -6 a10 10 0 1 1 13 11" fill="none" stroke="' + s + '" stroke-width="1.3" stroke-linecap="round" opacity=".3"/>',
      (f, s) => '<polygon points="20,3 25,15 38,15 28,23 32,36 20,28 8,36 12,23 2,15 15,15" ' + A(f, s) + '/>',
      (f, s) => '<path d="M20 3 L27 14 L13 14Z M13 14 L28 14 L31 25 L10 25Z M10 25 L31 25 L35 37 L6 37Z" ' + A(f, s) + '/>',
      (f, s) => '<path d="M4 24 Q4 8 20 8 Q36 8 36 24 Q36 34 20 34 Q4 34 4 24Z" ' + A(f, s) + '/><path d="M20 9 V33 M12 11 Q9 22 13 33 M28 11 Q31 22 27 33" fill="none" stroke="' + s + '" stroke-width="1" opacity=".3"/>',
      (f, s) => '<path d="' + HEART + '" ' + A(f, s) + '/>',
      (f, s) => '<path d="M5 24 Q5 6 22 6 Q35 8 35 24 Q35 34 20 36 Q8 34 5 24Z" ' + A(f, s) + '/><path d="M12 10 Q8 22 14 34 M20 7 Q16 22 22 36 M28 8 Q26 22 30 33" fill="none" stroke="' + s + '" stroke-width="1" opacity=".3"/>',
      (f, s) => '<circle cx="20" cy="20" r="16" ' + A(f, s) + '/>' + rot(5, (r) => '<path d="M20 6 Q23 13 20 18 Q17 13 20 6Z" fill="' + s + '" opacity=".25" transform="rotate(' + r + ' 20 20)"/>')
    ] },
    { name: 'Flowers', noun: 'flower', lid: ['#9CCB8F', '#4E7F45'], rib: '#F7A8C0', face: [20, 24, 20, 20, 20, 20, 13, 21], items: [
      (f, s) => rot(8, (a) => '<ellipse cx="20" cy="9" rx="4.5" ry="8" ' + A(f, s) + ' transform="rotate(' + a + ' 20 20)"/>') + '<circle cx="20" cy="20" r="10" fill="#FFE9A8" stroke="' + s + '" stroke-width="1.2"/>',
      (f, s) => '<path d="M20 32 V39" stroke="#4E9A63" stroke-width="2.5" stroke-linecap="round"/><path d="M9 13 Q8 29 20 33 Q32 29 31 13 L25.5 19 L20 10 L14.5 19Z" ' + A(f, s) + '/>',
      (f, s) => rot(12, (a) => '<ellipse cx="20" cy="7.5" rx="3" ry="6.5" ' + A(f, s) + ' transform="rotate(' + a + ' 20 20)"/>') + '<circle cx="20" cy="20" r="11" fill="#D9A06A" stroke="' + s + '" stroke-width="1.2"/>',
      (f, s) => rot(5, (a) => '<circle cx="20" cy="10.5" r="7.5" ' + A(f, s) + ' transform="rotate(' + a + ' 20 21)"/>') + '<circle cx="20" cy="21" r="8" fill="#FFE9A8" stroke="' + s + '" stroke-width="1.2"/>',
      (f, s) => rot(6, (a) => '<ellipse cx="20" cy="9" rx="4" ry="9" ' + A(f, s) + ' transform="rotate(' + a + ' 20 20)"/>') + '<circle cx="20" cy="20" r="8" fill="#FFE9A8" stroke="' + s + '" stroke-width="1.2"/>',
      (f, s) => [[12, 12], [28, 12], [12, 28], [28, 28]].map((p) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="9.5" ' + A(f, s) + '/>').join('') + '<circle cx="20" cy="20" r="7" fill="#FFE9A8" stroke="' + s + '" stroke-width="1.2"/>',
      (f, s) => '<path d="M20 20 V28" stroke="#4E9A63" stroke-width="2.5"/>' + rot(6, (a) => '<circle cx="20" cy="6.5" r="4" ' + A(f, s) + ' transform="rotate(' + a + ' 20 14)"/>') + '<circle cx="20" cy="14" r="6.5" fill="#FFE9A8" stroke="' + s + '" stroke-width="1.2"/><path d="M12 28 H28 L25 38 H15Z" fill="#D9A06A" stroke="#B9824F" stroke-width="1.5" stroke-linejoin="round"/>',
      (f, s) => [0, 90, 180, 270].map((a) => '<path d="M0 0 C-8 -9 -10 -15 -5 -16 C-2 -16.5 0 -14 0 -11.5 C0 -14 2 -16.5 5 -16 C10 -15 8 -9 0 0Z" ' + A(f, s) + ' transform="translate(20 21) rotate(' + a + ')"/>').join('')
    ] },
    { name: 'Candys', noun: 'candy', lid: ['#F7A8C0', '#B8527A'], rib: '#FFE27A', face: [20, 15, 15, 26, 13, 24, 19, 12], items: [
      (f, s) => '<path d="M10 20 L1.5 11 V29Z M30 20 L38.5 11 V29Z" fill="' + s + '" opacity=".55"/><ellipse cx="20" cy="20" rx="12" ry="10" ' + A(f, s) + '/>',
      (f, s) => '<path d="M20 28 V39" stroke="#C9A27A" stroke-width="3" stroke-linecap="round"/><circle cx="20" cy="15.5" r="13" ' + A(f, s) + '/><path d="M20 15.5 m0 0 a3 3 0 1 1 3 3 a6 6 0 1 1 -9 -5" fill="none" stroke="' + s + '" stroke-width="1.3" opacity=".35" stroke-linecap="round"/>',
      (f, s) => '<path d="M9 22 H31 L28 37 H12Z" fill="#E6B98A" stroke="#B9824F" stroke-width="1.5" stroke-linejoin="round"/><path d="M7 23 Q4 14 13 13.5 Q14 5 21 6.5 Q29 5 29.5 13.5 Q36 14 33 23Z" ' + A(f, s) + '/><circle cx="21" cy="4.5" r="2.6" fill="#E5533D"/>',
      (f, s) => '<circle cx="20" cy="20" r="16" ' + A(f, s) + '/><circle cx="20" cy="20" r="5" fill="#FFFDF8" stroke="' + s + '" stroke-width="1.2"/><path d="M9 14 l3 -2 M29 11 l3 3 M31 26 l-3 2 M8 27 l3 1 M24 8 l1 3" stroke="#FFFDF8" stroke-width="1.6" stroke-linecap="round"/>',
      (f, s) => '<path d="M11 19 L20 38 L29 19Z" fill="#E6B98A" stroke="#B9824F" stroke-width="1.5" stroke-linejoin="round"/><circle cx="20" cy="14" r="11.5" ' + A(f, s) + '/>',
      (f, s) => '<path d="M7 35 Q7 8 20 8 Q33 8 33 35Z" ' + A(f, s) + '/><path d="M12 14 l2 2 M26 12 l2 2 M29 22 l2 1 M11 26 l2 1" stroke="#FFFDF8" stroke-width="1.5" stroke-linecap="round" opacity=".8"/>',
      (f, s) => '<path d="' + HEART + '" ' + A(f, s) + '/><path d="M10 14 l2 2 M28 14 l2 2" stroke="#FFFDF8" stroke-width="1.5" stroke-linecap="round" opacity=".8"/>',
      (f, s) => '<path d="M6 18 Q6 6 20 6 Q34 6 34 18Z" ' + A(f, s) + '/><rect x="7" y="18" width="26" height="5" rx="2" fill="#FFFDF8" stroke="' + s + '" stroke-width="1.5"/><path d="M6 23 H34 Q34 35 20 35 Q6 35 6 23Z" ' + A(f, s) + '/>'
    ] },
    { name: 'Stars', noun: 'star', lid: ['#6F7FB8', '#3F4C80'], rib: '#FFE27A', face: [21, 20, 19, 21, 20, 20, 25, 20], items: [
      (f, s) => '<polygon points="20,3 24.5,14.5 37,15 27.5,23 30.5,35 20,28 9.5,35 12.5,23 3,15 15.5,14.5" ' + A(f, s) + '/>',
      (f, s) => '<circle cx="20" cy="20" r="16" ' + A(f, s) + '/><circle cx="10" cy="27" r="2.6" fill="' + s + '" opacity=".25"/><circle cx="30" cy="12" r="2" fill="' + s + '" opacity=".25"/><circle cx="29" cy="29" r="1.6" fill="' + s + '" opacity=".25"/>',
      (f, s) => '<path d="' + HEART + '" ' + A(f, s) + '/>',
      (f, s) => '<path d="M10 31 Q3 31 4 25 Q5 19 11 20 Q12 11 21 12 Q29 11 31 19 Q38 19 36 26 Q35 31 30 31Z" ' + A(f, s) + '/>',
      (f, s) => '<path d="M20 2 Q23 17 38 20 Q23 23 20 38 Q17 23 2 20 Q17 17 20 2Z" ' + A(f, s) + '/>',
      (f, s) => '<ellipse cx="20" cy="21" rx="18" ry="5.5" fill="none" stroke="' + s + '" stroke-width="3" opacity=".55" transform="rotate(-20 20 21)"/><circle cx="20" cy="20" r="12.5" ' + A(f, s) + '/>',
      (f, s) => '<path d="M20 3 Q33 20 33 26 A13 13 0 0 1 7 26 Q7 20 20 3Z" ' + A(f, s) + '/>',
      (f, s) => rot(8, (a) => '<path d="M20 2 V6.5" stroke="' + s + '" stroke-width="2.5" stroke-linecap="round" transform="rotate(' + a + ' 20 20)"/>') + '<circle cx="20" cy="20" r="12" ' + A(f, s) + '/>'
    ] },
    { name: 'Leafs', noun: 'leaf', lid: ['#B7D99A', '#5C8F3E'], rib: '#FFE27A', face: [22, 20, 27, 28, 22, 24, 21, 28], items: [
      (f, s) => '<path d="M20 4 Q36 12 33 28 Q28 36 20 37 Q12 36 7 28 Q4 12 20 4Z" ' + A(f, s) + '/><path d="M20 8 V36" stroke="' + s + '" stroke-width="1.2" opacity=".3" fill="none"/>',
      (f, s) => '<path d="M20 26 V38" stroke="#4E9A63" stroke-width="2.5" stroke-linecap="round"/>' + [[13, 13], [27, 13], [13, 27], [27, 27]].map((p) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="8" ' + A(f, s) + '/>').join(''),
      (f, s) => '<path d="M10 18 Q10 36 20 37 Q30 36 30 18Z" ' + A(f, s) + '/><path d="M8 18 Q8 6 20 6 Q32 6 32 18Z" fill="#B9824F" stroke="#8A5A2B" stroke-width="1.5" stroke-linejoin="round"/>',
      (f, s) => '<circle cx="20" cy="27" r="11" ' + A(f, s) + '/><path d="M20 17 V11" stroke="#4E9A63" stroke-width="2.2" stroke-linecap="round"/><path d="M20 12 Q8 12 6 3 Q18 3 20 12Z M20 11 Q32 11 34 2 Q22 2 20 11Z" fill="#8FC9A9" stroke="#3F8C7C" stroke-width="1.3" stroke-linejoin="round"/>',
      (f, s) => '<path d="M6 34 Q4 10 22 5 Q36 5 35 20 Q34 34 6 34Z" ' + A(f, s) + '/><path d="M8 33 Q20 22 31 10" stroke="' + s + '" stroke-width="1.2" opacity=".3" fill="none"/>',
      (f, s) => '<circle cx="12" cy="24" r="9" ' + A(f, s) + '/><circle cx="28" cy="24" r="9" ' + A(f, s) + '/><circle cx="20" cy="15" r="10" ' + A(f, s) + '/>',
      (f, s) => '<ellipse cx="20" cy="21" rx="16" ry="11" transform="rotate(-20 20 21)" ' + A(f, s) + '/><path d="M6 28 Q20 20 34 13" stroke="' + s + '" stroke-width="1.2" opacity=".3" fill="none"/>',
      (f, s) => '<path d="M20 3 L30 15 H10Z M20 10 L33 25 H7Z M20 18 L36 35 H4Z" ' + A(f, s) + '/><rect x="17.5" y="35" width="5" height="4" fill="#B9824F"/>'
    ] },
    { name: 'Loves', noun: 'love', lid: ['#F4B3C8', '#C2527E'], rib: '#FFFDF8', face: [20, 20, 24, 20, 20, 19, 20, 27], items: [
      (f, s) => '<path d="' + HEART + '" ' + A(f, s) + '/>',
      (f, s) => '<g transform="translate(14 -1) scale(.6)"><path d="' + HEART + '" fill="#FFFDF8" stroke="' + s + '" stroke-width="2" stroke-linejoin="round" opacity=".85"/></g><g transform="translate(-1 6) scale(.9)"><path d="' + HEART + '" ' + A(f, s) + '/></g>',
      (f, s) => '<path d="M5 11 H35 V31 H5Z" ' + A(f, s) + '/><path d="M5 11 L20 23 L35 11" fill="none" stroke="' + s + '" stroke-width="1.5" stroke-linejoin="round"/>',
      (f, s) => '<path d="' + HEART + '" ' + A(f, s) + '/><path d="M32 4 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z" fill="#FFE27A" stroke="none"/>',
      (f, s) => '<circle cx="20" cy="20" r="16" ' + A(f, s) + '/><path d="' + HEART + '" transform="translate(10 12) scale(.5)" fill="#FFFDF8" opacity=".75"/>',
      (f, s) => '<path d="M20 30 Q14 36 20 39" fill="none" stroke="' + s + '" stroke-width="1.5" stroke-linecap="round"/><path d="' + HEART + '" transform="translate(0 -6)" ' + A(f, s) + '/>',
      (f, s) => '<path d="M20 20 L5 10 V30Z M20 20 L35 10 V30Z" ' + A(f, s) + '/><circle cx="20" cy="20" r="5" fill="#FFFDF8" stroke="' + s + '" stroke-width="1.5"/>',
      (f, s) => '<path d="M6 16 H34 V36 H6Z" ' + A(f, s) + '/><path d="M4 11 H36 V17 H4Z" ' + A(f, s) + '/><path d="M20 11 V36" stroke="#FFFDF8" stroke-width="3"/><path d="M20 11 Q10 2 12 9 Q14 12 20 11 Q26 12 28 9 Q30 2 20 11Z" fill="#FFFDF8" stroke="' + s + '" stroke-width="1.3"/>'
    ] }
  ];

  function itemG(th, t, c) {
    const col = PALETTE[c % PALETTE.length]; const y = th.face[t % 8];
    return th.items[t % 8](col[0], col[1]) +
      '<circle cx="13" cy="' + (y + 3) + '" r="2.2" fill="#F4A6A0" opacity=".75"/><circle cx="27" cy="' + (y + 3) + '" r="2.2" fill="#F4A6A0" opacity=".75"/>' +
      '<circle cx="16" cy="' + y + '" r="1.7" fill="#17414F"/><circle cx="24" cy="' + y + '" r="1.7" fill="#17414F"/>' +
      '<path d="M17.5 ' + (y + 3.2) + ' Q20 ' + (y + 5.8) + ' 22.5 ' + (y + 3.2) + '" fill="none" stroke="#17414F" stroke-width="1.4" stroke-linecap="round"/>';
  }

  const themeIdx = (n) => { const v = (S.jarThemes || {})[n]; return v != null && THEMES[v] ? v : n % THEMES.length; };
  const themeOf = (n) => THEMES[themeIdx(n)];
  const THEME_ORDER = [0, 1, 2, 4, 5, 3]; // Seashells, Flowers, Candys, Leafs, Loves, Stars
  const defaultJarName = (n) => 'Jar ' + (n + 1) + ' · ' + themeOf(n).name;
  const jarName = (n) => S.jarNames[n] || defaultJarName(n);
  const jarCount = (n) => S.jar.filter((g) => g.jarNo === n).length;
  function curJarNo() {
    if (!S.jar.length) return 0;
    const mx = Math.max.apply(null, S.jar.map((g) => g.jarNo));
    return jarCount(mx) >= JAR_MAX ? mx + 1 : mx;
  }

  function jarSvg(items, th, mini) {
    const body = 'M64 58 H196 C196 58 232 80 232 120 V270 Q232 304 198 304 H62 Q28 304 28 270 V120 C28 80 64 58 64 58Z';
    const shells = items.map((g, i) => {
      const row = Math.floor(i / 5); const col = i % 5;
      const x = 40 + (col + 0.5) * 36 + (row % 2 ? 4.5 : -4.5) + g.dx; const y = 277 - row * 29.2 + g.dy;
      const tr = 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + g.r + ') scale(0.85) translate(-20 -20)';
      if (mini) return '<g transform="' + tr + '">' + itemG(th, g.t, g.c) + '</g>';
      return '<g class="shell' + (g.id === U.jarSel ? ' sel' : '') + (g.id === U.jarNew ? ' new' : '') + '" role="button" tabindex="0" data-act="shellopen" data-id="' + g.id + '" aria-label="Gratitude: ' + esc(g.text) + '" transform="' + tr + '">' +
        '<g class="drop"><circle class="hit" cx="20" cy="20" r="21" fill="transparent"/>' + itemG(th, g.t, g.c) + '</g></g>';
    }).join('');
    return '<svg class="jar' + (mini ? ' mini' : '') + '" viewBox="0 0 260 320" ' + (mini ? 'aria-hidden="true"' : 'role="group" aria-label="Gratitude jar, ' + th.name + ', ' + items.length + ' of ' + JAR_MAX + ' items"') + '>' +
      '<path d="' + body + '" fill="rgba(255,253,248,.6)"/>' + shells +
      '<path d="' + body + '" fill="none" stroke="#2F7A94" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M46 112 V252" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".6"/>' +
      '<rect x="76" y="40" width="108" height="20" rx="6" fill="#EAF6FA" stroke="#2F7A94" stroke-width="4"/>' +
      '<rect x="66" y="50" width="128" height="9" rx="4" fill="' + th.rib + '"/>' +
      '<rect x="70" y="10" width="120" height="32" rx="10" fill="' + th.lid[0] + '" stroke="' + th.lid[1] + '" stroke-width="3"/>' +
      '<path d="M92 14 V38 M112 14 V38 M132 14 V38 M152 14 V38 M172 14 V38" stroke="' + th.lid[1] + '" stroke-width="2" opacity=".35"/></svg>';
  }

  function renderJar() { renderJarPage(); renderHomeJar(); }
  function renderHomeJar() {
    const no = curJarNo(); const items = S.jar.filter((g) => g.jarNo === no); const th = themeOf(no);
    let past = 0; for (let k = 0; k < no; k++) if (jarCount(k)) past++;
    $('#home-jar').innerHTML = jarSvg(items, th, true);
    $('#home-jar-sum').textContent = jarName(no) + ': ' + items.length + ' of ' + JAR_MAX + ' ' + th.noun + 's' + (past ? ' · ' + past + ' in your collection' : '') + '.';
  }
  // ---------- Miso the cat: a different kind word each day ----------
  const CAT_MSGS = [
    'You are doing better than you think.', 'Small steps still move you forward.', 'Today is a good day to be gentle with yourself.',
    'Your effort matters, even when nobody sees it.', 'Rest is part of the work too.', 'You are allowed to be proud of yourself.',
    'One kind thought can change your whole afternoon.', 'You have already survived every hard day so far.', 'Be the calm in your own little room.',
    'Something good is on its way to you.', 'It is okay to go slowly. The tide still arrives.', 'You are more capable than yesterday.',
    'Drink some water and stretch. I will wait here, purring.', 'Your feelings are welcome here.', 'Done is better than perfect.',
    'A tiny win is still a win.', 'You bring warmth to the people around you.', 'Breathe in, breathe out. You have got this.',
    'Today you only need to do the next small thing.', 'Mistakes mean you are trying. Keep going.', 'You deserve the same kindness you give others.',
    'Look at how far you have come.', 'Soft days are still good days.', 'Believe in the version of you that keeps showing up.',
    'Your ideas are worth sharing.', 'Even cats nap before big adventures. Rest, then shine.', 'Plant one good habit today and let it grow.',
    'You are enough, exactly as you are.', 'Joy is hiding in small things. Go find some.', 'Meow! I am proud of you today.', 'Keep the streak going. Small tides move big boats.'
  ];
  function renderCat() {
    const el = $('#cat-msg'); if (!el) return;
    const d = new Date(); const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    el.textContent = '“' + CAT_MSGS[day % CAT_MSGS.length] + '”';
  }

  function renderJarPage() {
    const cur = curJarNo();
    let view = U.jarView == null ? cur : U.jarView;
    if (view !== cur && !jarCount(view)) view = cur;
    const items = S.jar.filter((g) => g.jarNo === view);
    const th = themeOf(view);
    U.viewNo = view; $('#jar-h').textContent = jarName(view);
    const jn = $('#jar-name'); if (document.activeElement !== jn) jn.value = jarName(view);
    const EMO = ['🐚', '🌸', '🍬', '⭐', '🍃', '💗'];
    $('#jar-theme').innerHTML = '<label class="fl" for="jar-theme-sel">Jar Theme</label><select id="jar-theme-sel" data-bind="jartheme">' + THEME_ORDER.map((i) => '<option value="' + i + '"' + (i === themeIdx(view) ? ' selected' : '') + '>' + EMO[i] + '  ' + THEMES[i].name + '</option>').join('') + '</select>';
    renderCat();
    $('#jar').innerHTML = jarSvg(items, th, false);
    const n = items.length;
    $('#jar-sum').textContent = n ? n + ' of ' + JAR_MAX + ' ' + th.noun + 's. Tap one to read its message.' : 'This jar is empty. Add the first thing you are grateful for.';
    const sel = items.find((g) => g.id === U.jarSel);
    $('#jar-read').textContent = sel ? '“' + sel.text + '” · ' + fmtDate(sel.date) : '';
    $('#jar-full').innerHTML = (n >= JAR_MAX ? '<p class="jarfull">This jar is full and now lives in your collection. 🎉</p>' : '') +
      (view !== cur ? '<button class="btn" type="button" data-act="jarview" data-n="' + cur + '">Go to the Current Jar (Jar ' + (cur + 1) + ')</button>' : '');
    $('#glist').innerHTML = items.slice().reverse().map((g) =>
      '<li class="gitem' + (g.id === U.jarSel ? ' sel' : '') + '"><svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true" style="flex:none">' + itemG(th, g.t, g.c) + '</svg>' +
      '<button class="gtxt" type="button" data-act="shellopen" data-id="' + g.id + '"><span>' + esc(g.text) + '</span><small class="muted">' + fmtDate(g.date) + '</small></button>' +
      '<button class="del" type="button" data-act="jardel" data-id="' + g.id + '" aria-label="Delete this message">×</button></li>').join('');
    // collection: every earlier jar
    const past = []; for (let k = 0; k <= cur; k++) if (k === cur || jarCount(k)) past.push(k);
    $('#collection').hidden = false;
    $('#jarcards').innerHTML = past.map((k) => {
      const its = S.jar.filter((g) => g.jarNo === k); const t = themeOf(k);
      return '<button class="jarcard" type="button" data-act="jarview" data-n="' + k + '" aria-pressed="' + (k === view) + '" aria-label="Open ' + esc(jarName(k)) + ', ' + its.length + ' of ' + JAR_MAX + '">' +
        jarSvg(its, t, true) + '<b>' + esc(jarName(k)) + '</b><small>' + (its.length ? its.length + ' / ' + JAR_MAX + (k === cur ? ' · filling now' : ' · ' + fmtDate(its[its.length - 1].date)) : 'Empty · filling now') + '</small></button>';
    }).join('');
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
  const chipBtn = (t) => '<div class="chip chiprow ' + CATS[t.cat].cls + (t.done ? ' dn' : '') + '"><input type="checkbox" data-act="toggle" data-id="' + t.id + '"' + (t.done ? ' checked' : '') + ' aria-label="Mark done: ' + esc(t.title) + '">' +
    '<button class="chiptitle" type="button" data-act="evedit" data-id="' + t.id + '" aria-label="Edit task: ' + esc(t.title) + '">' + esc(t.title) + '</button></div>';

  // popup to add or edit a task from the calendar (like an event in Google Calendar)
  function openEv(t, k) {
    const f = $('#ev-form').elements; const dlg = $('#ev-dlg');
    U.evId = t ? t.id : null;
    $('#ev-h').textContent = t ? 'Edit task' : 'New agenda item';
    f.title.value = t ? t.title : ''; f.date.value = t ? t.due : (k || '');
    f.cat.value = t ? t.cat : 'work'; f.rate.value = t ? (t.rating || 3) : 3;
    f.xp.value = t ? taskXp(t) : baseXp('work', 3);
    f.proj.value = t ? t.proj : ''; f.done.checked = t ? !!t.done : false;
    $('#ev-del').hidden = !t;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    f.title.focus();
  }

  function renderCal() {
    if (U.mode !== 'cal') return;
    const t0 = todayKey();
    const H = holidayMap();
    const tasksOn = (k) => S.tasks.filter((t) => t.due === k && (U.filter === 'all' || t.cat === U.filter));
    if (U.view === 'week') {
      const a = U.anchor; const mon = addDays(a, -((a.getDay() + 6) % 7)); const sun = addDays(mon, 6);
      $('#cal-title').textContent = 'Week of ' + MN[mon.getMonth()].slice(0, 3) + ' ' + mon.getDate() + ' – ' + MN[sun.getMonth()].slice(0, 3) + ' ' + sun.getDate();
      let h = '<div class="weekscroll"><div class="week">';
      for (let i = 0; i < 7; i++) {
        const d = addDays(mon, i); const k = ymd(d);
        h += '<div class="day' + (k === t0 ? ' today' : '') + '">' +
          '<div class="dayhead"><small>' + DN[d.getDay()] + '</small><span>' + d.getDate() + '</span></div>' +
          (H[k] ? '<div class="chip hol">' + esc(H[k]) + '</div>' : '') +
          (G.events[k] || []).map((e) => '<div class="chip ev">' + esc(e.title) + '</div>').join('') +
          tasksOn(k).map(chipBtn).join('') +
          '<button class="addbtn" type="button" data-act="evnew" data-k="' + k + '" aria-label="Add a task on ' + DN[d.getDay()] + ' ' + d.getDate() + '">+ Add</button></div>';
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
        const k = ymd(new Date(y, m, n));
        const tl = tasksOn(k); const evs = G.events[k] || [];
        const info = [tl.length ? tl.length + (tl.length === 1 ? ' task' : ' tasks') : '', evs.length ? evs.length + (evs.length === 1 ? ' event' : ' events') : ''].filter(Boolean).join(' · ');
        h += '<div class="cell' + (k === t0 ? ' today' : '') + (H[k] ? ' hol' : '') + '">' +
          '<b>' + n + '</b><button class="cadd" type="button" data-act="evnew" data-k="' + k + '" aria-label="Add a task on ' + MN[m] + ' ' + n + '">+</button>' +
          (H[k] ? '<em>' + esc(H[k]) + '</em>' : '') +
          evs.map((e) => '<span class="chip ev">' + esc(e.title) + '</span>').join('') + tl.map(chipBtn).join('') +
          (info ? '<small class="cnt">' + info + '</small>' : '') +
          '</div>';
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
  const DUR = { focus: 1500, break: 300, long: 900, custom: 1500 };
  const isFocus = () => P.mode === 'focus' || P.mode === 'custom';
  const P = { mode: 'focus', left: 1500, running: false, endAt: 0 };
  if (S.customMin) DUR.custom = S.customMin * 60;

  function beep() {
    try {
      const ac = getAudio(); const o = ac.createOscillator(); const g = ac.createGain();
      o.type = 'sine'; o.frequency.value = 880; g.gain.setValueAtTime(0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.2, ac.currentTime + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.9);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 1);
    } catch (e) { /* ignore */ }
  }

  function renderPomo() {
    const labels = { focus: 'Focus 25', break: 'Break 5', long: 'Long 15', custom: 'Custom' };
    $('#pomo-custom').hidden = P.mode !== 'custom';
    if (document.activeElement !== $('#pomo-min')) $('#pomo-min').value = DUR.custom / 60;
    $('#pomo-modes').innerHTML = Object.keys(labels).map((k) => '<button class="pill" type="button" data-act="pmode" data-v="' + k + '" aria-pressed="' + (P.mode === k) + '">' + labels[k] + '</button>').join('');
    $('#clock').textContent = pad(Math.floor(P.left / 60)) + ':' + pad(P.left % 60);
    $('#modelabel').textContent = isFocus() ? 'Time to focus' : 'Rest your eyes';
    $('#ring').setAttribute('stroke-dashoffset', String(326.7 * (1 - P.left / DUR[P.mode])));
    $('#pomo-toggle').textContent = P.running ? 'Pause' : 'Start';
    $('#pomo-count').textContent = 'Focus rounds so far: ' + S.sessions + ' · each one earns +5 XP';
    renderShortcuts();
    document.title = P.running ? pad(Math.floor(P.left / 60)) + ':' + pad(P.left % 60) + ' · ' + siteName() : siteName();
  }

  setInterval(() => {
    if (!P.running) return;
    P.left = Math.max(0, Math.ceil((P.endAt - Date.now()) / 1000));
    if (P.left === 0) {
      P.running = false; beep();
      if (isFocus()) { S.sessions++; save(); toast('Focus round done! +5 XP'); P.mode = 'break'; renderLevel(true); }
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
    $('#tracks').innerHTML = TRACKS.map((t, i) => '<button class="pill" type="button" data-act="track" data-v="' + i + '" aria-pressed="' + (M.track === i) + '" title="' + t.sub + '">' + t.name + '</button>').join('');
    const b = $('#music-toggle');
    b.setAttribute('aria-label', M.on ? 'Pause music' : 'Play music');
    b.innerHTML = M.on
      ? '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>'
      : '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>';
    renderShortcuts();
  }

  // ---------- routing ----------
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    let page = 'home';
    if (h.indexOf('project/') === 0) {
      page = 'project';
      try { U.proj = decodeURIComponent(h.slice(8)); } catch (e) { U.proj = h.slice(8); }
    } else if (h === 'notes') page = 'notes';
    else if (h === 'quests' || h === 'projects') page = 'quests';
    else if (h === 'goals') page = 'goals';
    else if (h === 'profile') page = 'profile';
    else if (h === 'jar') page = 'jar';
    else if (h === 'books') page = 'books';
    else if (h.indexOf('book/') === 0) { page = 'book'; U.bookId = Number(h.slice(5)); }
    U.page = page;
    ['home', 'project', 'notes', 'quests', 'goals', 'profile', 'books', 'book', 'jar'].forEach((p) => { $('#page-' + p).hidden = p !== page; });
    const navOf = { home: 'home', project: 'projects', notes: 'notes', quests: 'projects', goals: 'goals', profile: 'profile', books: 'books', book: 'books', jar: 'jar' }[page];
    ['home', 'goals', 'projects', 'books', 'notes', 'jar', 'profile'].forEach((n) => $('#nav-' + n).setAttribute('aria-current', n === navOf ? 'page' : 'false'));
    if (page === 'project') renderProject();
    if (page === 'quests') renderQuestsPage();
    if (page === 'goals') renderGoalsPage();
    if (page === 'profile') renderProfile();
    if (page === 'jar') renderJar();
    if (page === 'books') renderBooksPage();
    if (page === 'book') renderBook();
    if (page === 'notes') renderNotesPage();
    window.scrollTo(0, 0);
  }
  function loadCurrent() { const n = curNote(); if (n) loadEditor(n); }

  // ---------- refresh ----------
  function refresh(announce) {
    renderTasks(); renderLevel(announce); renderQuests(); renderCal(); renderHabits(); renderHomeShelf();
    if (U.page === 'project') renderProject();
    if (U.page === 'quests') renderQuestsPage();
  }

  // ---------- events ----------
  document.addEventListener('keydown', (e) => { const t = e.target; if (t && t.tagName === 'TEXTAREA' && t.name === 'gmsg' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); t.form.requestSubmit(); } });
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act; const id = Number(el.dataset.id);
    if (act === 'toggle') {
      const t = S.tasks.find((x) => x.id === id); if (!t) return;
      t.done = el.checked; t.doneAt = t.done ? Date.now() : 0; syncTracker(t); save();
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
    } else if (act === 'filter') { U.filter = el.dataset.v; renderTasks(); renderCal();
    } else if (act === 'bkcoverdel') { const b = bookById(U.bookId); if (b) { b.cover = ''; save(); renderBook(); }
    } else if (act === 'isbnfind') {
      const f = el.closest('form'); const msg = $('#isbn-msg-add'); msg.textContent = 'Looking it up…'; el.disabled = true;
      fetchIsbn(f.elements.bisbn.value).then((m) => {
        U.isbnMeta = m; f.elements.btitle.value = m.title; if (m.author) f.elements.bauthor.value = m.author; if (m.pages) f.elements.bpages.value = m.pages; if (m.genre && !f.elements.bgenre.value) f.elements.bgenre.value = m.genre;
        msg.textContent = 'Found: ' + m.title + (m.author ? ' by ' + m.author : '') + '. Check it and press Put it on the shelf.';
      }).catch((e) => { msg.textContent = isbnError(e); }).then(() => { el.disabled = false; });
    } else if (act === 'bkfill') {
      const b = bookById(U.bookId); if (!b) return; const msg = $('#isbn-msg-bk');
      msg.textContent = 'Looking it up…'; el.disabled = true;
      fetchIsbn(b.isbn).then((m) => {
        const got = [];
        [['title', 'title'], ['author', 'author'], ['genre', 'genre'], ['pages', 'pages'], ['publisher', 'publisher'], ['year', 'year'], ['about', 'about'], ['cover', 'cover']].forEach((p) => {
          if (m[p[0]] && !b[p[1]]) { b[p[1]] = m[p[0]]; got.push(p[0]); }
        });
        b.isbn = m.isbn; save(); renderBook();
        $('#isbn-msg-bk').textContent = got.length ? 'Filled in: ' + got.join(', ') + '. Fields you already filled were kept.' : 'Everything was already filled in.';
      }).catch((e) => { msg.textContent = isbnError(e); el.disabled = false; });
    } else if (act === 'bkcolor') { const b = bookById(U.bookId); if (b) { b.color = Number(el.dataset.v); save(); renderBook(); }
    } else if (act === 'bkrate') { const b = bookById(U.bookId); if (b) { b.rating = Number(el.dataset.v); save(); renderBook(); }
    } else if (act === 'bknewnote') {
      const b = bookById(U.bookId); if (!b) return;
      newNote({ book: b.id, folder: 'Books', cat: 'Study', title: 'Notes: ' + b.title, tags: ['book'] }); U.ntab = 'notes'; U.nf = { folder: '', cat: '', tag: '', proj: '' }; location.hash = '#/notes'; if (U.page === 'notes') renderNotesPage();
    } else if (act === 'bkdel') {
      const b = bookById(U.bookId);
      if (b && confirm('Remove "' + b.title + '" from your shelf? Notes about it are kept.')) { S.books = S.books.filter((x) => x.id !== b.id); S.notes.forEach((n) => { if (n.book === b.id) n.book = ''; }); save(); location.hash = '#/books'; refresh(); }
    } else if (act === 'pfilter') { U.pcat = el.dataset.v; renderQuestsPage();
    } else if (act === 'bkmore') { U.bexp[el.dataset.v] = !U.bexp[el.dataset.v]; renderBooksPage();
    } else if (act === 'tsort') { U.sort = el.dataset.v; renderTasks();
    } else if (act === 'evnew') { openEv(null, el.dataset.k);
    } else if (act === 'evedit') { const t = S.tasks.find((x) => x.id === id); if (t) openEv(t);
    } else if (act === 'evcancel') { $('#ev-dlg').close();
    } else if (act === 'evdel') {
      S.tasks = S.tasks.filter((x) => x.id !== U.evId); save(); $('#ev-dlg').close(); refresh();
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
    } else if (act === 'scpomo') { $('#pomo-toggle').click(); renderShortcuts();
    } else if (act === 'scmusic') { $('#music-toggle').click(); renderShortcuts();
    } else if (act === 'psave') {
      save(); toast('Project saved'); location.hash = '#/projects';
    } else if (act === 'pdel') {
      const n = S.tasks.filter((t) => t.proj === U.proj).length;
      if (confirm('Delete project "' + U.proj + '", its ' + n + ' task' + (n === 1 ? '' : 's') + ' and any daily tracker with the same name? This cannot be undone.')) {
        S.tasks = S.tasks.filter((t) => t.proj !== U.proj); delete S.pdata[U.proj]; S.habits = S.habits.filter((h) => h.name !== U.proj); save(); location.hash = '#/'; refresh();
      }
    } else if (act === 'nnew') {
      const f = U.nf;
      U.noteId = null; U.nsearch = ''; $('#n-search').value = ''; clearEditor();
      if (f.folder && f.folder !== '__none') $('#n-folder').value = f.folder;
      if (f.cat) $('#n-cat').value = f.cat; if (f.proj) $('#n-proj').value = f.proj; if (f.tag) $('#n-tags').value = f.tag;
      renderNotes(); $('#n-title').focus();
    } else if (act === 'fmt') { fmt(el.dataset.cmd);
    } else if (act === 'ins') { openIns(el.dataset.v);
    } else if (act === 'inscancel') { $('#ins-dlg').close();
    } else if (act === 'nexpand') { U.nwide = !U.nwide; renderNotesPage();
    } else if (act === 'gonote') { U.noteId = id; U.ntab = 'notes'; location.hash = '#/notes'; if (U.page === 'notes') renderNotesPage();
    } else if (act === 'pnewnote') { newNote({ proj: U.proj }); U.ntab = 'notes'; U.nf = { folder: '', cat: '', tag: '', proj: '' }; location.hash = '#/notes'; if (U.page === 'notes') renderNotesPage();
    } else if (act === 'shellopen') {
      U.jarSel = id; U.jarNew = null; renderJar();
      const g = document.querySelector('.shell[data-id="' + id + '"]'); if (g && g.focus && el.classList.contains('shell')) g.focus();
    } else if (act === 'jartheme') {
      if (!S.jarThemes) S.jarThemes = {}; S.jarThemes[U.viewNo] = Number(el.dataset.v);
      save(); renderJar();
    } else if (act === 'jarview') {
      const n = Number(el.dataset.n); U.jarView = n === curJarNo() ? null : n; U.jarSel = null; renderJar();
      const jh = $('#jar-h'); if (jh && jh.scrollIntoView) jh.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else if (act === 'jardel') {
      if (confirm('Remove this gratitude message?')) { S.jar = S.jar.filter((x) => x.id !== id); if (U.jarSel === id) U.jarSel = null; save(); renderJar(); }
    } else if (act === 'nopen') {
      U.noteId = id; renderNotes(); loadCurrent();
    } else if (act === 'nsave') {
      const n = curNote();
      if (!n) { toast('Write something first, then press Save'); return; }
      const empty = !n.title.trim() && !(n.body || '').trim() && !/<img/.test(n.html || '');
      if (empty) { S.notes = S.notes.filter((x) => x.id !== n.id); toast('Empty note not saved'); } else toast('Note saved');
      U.noteId = null; save(); clearEditor(); renderNotes(); $('#n-title').focus();
    } else if (act === 'ndel') {
      const n = curNote();
      if (n && confirm('Delete the note "' + (n.title || 'Untitled') + '"? This cannot be undone.')) {
        S.notes = S.notes.filter((x) => x.id !== n.id); U.noteId = null; save(); clearEditor(); renderNotes();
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
    else if (b === 'ntitle' || b === 'nbody' || b === 'nfolder' || b === 'ncat' || b === 'nproj' || b === 'ntags') {
      if (b === 'nbody') { syncBody(); return; }
      const n = curNote() || startNote();
      if (b === 'ntitle') n.title = v; else if (b === 'nfolder') n.folder = v.trim();
      else if (b === 'ncat') n.cat = v; else if (b === 'nproj') n.proj = v.trim(); else n.tags = parseTags(v);
      n.updated = Date.now(); save(); noteMeta(n); renderNotes();
    }
    else if (b === 'goalyear') { const n = Number(v); if (n >= 2000 && n <= 2100) { S.goalYear = n; save(); } }
    else if (b === 'pcat') { const pd = S.pdata[U.proj] || (S.pdata[U.proj] = {}); pd.cat = v; save(); renderQuests(); }
    else if (b === 'ppri') { const pd = S.pdata[U.proj] || (S.pdata[U.proj] = {}); pd.priority = Number(v) || 0; if (!pd.priority) delete pd.priority; save(); renderQuests(); }
    else if (b === 'nbook') { const n = curNote() || startNote(); n.book = Number(v) || ''; n.updated = Date.now(); save(); noteMeta(n); renderNotes(); }
    else if (b === 'bk') {
      const bk = bookById(U.bookId); if (!bk) return; const f = e.target.dataset.f;
      if (f === 'status') {
        const was = bk.status; bk.status = v; const td = todayKey();
        if (v === 'reading' && !bk.started) bk.started = td;
        if (v === 'done') { if (!bk.finished) bk.finished = td; if (bk.pages) bk.page = bk.pages; if (!bk.started) bk.started = td; if (was !== 'done') toast('Book finished! +' + BOOK_XP + ' XP'); }
        save(); renderBook(); renderLevel(was !== 'done' && v === 'done'); renderHomeShelf(); return;
      }
      bk[f] = (f === 'pages' || f === 'page' || f === 'year') ? Math.max(0, Number(v) || 0) : v;
      save(); if (f === 'pages' || f === 'page') $('#bk-prog').innerHTML = bookProgHtml(bk); if (f === 'title') renderHomeShelf();
    }
    else if (b === 'nsearch') { U.nsearch = v; renderNotes(); }
    else if (b === 'jarname') {
      if (!v.trim() || v.trim() === defaultJarName(U.viewNo)) delete S.jarNames[U.viewNo]; else S.jarNames[U.viewNo] = v.trim();
      save(); renderJar();
    }
  });

  // rich text editor: keep the selection while using the toolbar, plain paste, Ctrl/Cmd+click opens links
  document.addEventListener('error', (e) => { if (e.target.classList && e.target.classList.contains('cover')) e.target.remove(); }, true);
  document.addEventListener('mousedown', (e) => { if (e.target.closest && e.target.closest('.rtebar')) e.preventDefault(); });
  document.addEventListener('selectionchange', () => { if (U.page === 'notes') updateBar(); });
  document.addEventListener('paste', (e) => {
    if (!e.target.closest || !e.target.closest('#n-body')) return;
    const items = (e.clipboardData && e.clipboardData.items) || [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image/') === 0) { e.preventDefault(); const f = items[i].getAsFile(); if (f) readImage(f, insertImage); return; }
    }
    e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('#n-body a');
    if (a) { e.preventDefault(); if (e.ctrlKey || e.metaKey) window.open(a.href, '_blank', 'noopener'); }
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('shell')) {
      e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  });

  // rating or category changed: suggest XP. Date/days of a tracker: save.
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.xpsync) {
      const fe = t.closest('form').elements;
      fe.xp.value = baseXp(fe.cat.value, fe.rate.value);
    } else if (t.dataset && t.dataset.bind === 'pname') {
      const nn = t.value.trim().replace(/\s+/g, ' '); const old = U.proj;
      if (!nn || nn === old) { t.value = old; return; }
      if (stats().projects.some((p) => p.name === nn)) { toast('A project called "' + nn + '" already exists'); t.value = old; return; }
      renameProject(old, nn); location.hash = projLink(nn); toast('Renamed to ' + nn);
    } else if (t.dataset && t.dataset.bind === 'bkcover') {
      const file = t.files && t.files[0]; const bk = bookById(U.bookId); if (!file || !bk) return;
      readImage(file, (url) => { bk.cover = url; save(); renderBook(); toast('Cover saved'); }, 420);
    } else if (t.dataset && t.dataset.bind === 'jartheme') {
      if (!S.jarThemes) S.jarThemes = {}; S.jarThemes[U.viewNo] = Number(t.value); save(); renderJar(); toast('Jar theme: ' + themeOf(U.viewNo).name);
    } else if (t.dataset && t.dataset.bind === 'jarname') {
      t.value = jarName(U.viewNo);
    } else if (t.dataset && t.dataset.nf) {
      U.nf[t.dataset.nf] = t.value; renderNotes();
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
      const gi = e.target.elements.gnew; const v = gi.value.trim(); if (!v) return;
      S.goals.push({ id: S.nextId++, text: v, done: false }); save(); gi.value = ''; renderGoals(); gi.focus();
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
      const fe = e.target.elements; const v = fe.pname.value.trim(); if (!v) return;
      if (!S.pdata[v]) S.pdata[v] = {};
      S.pdata[v].cat = fe.pcat.value;
      const nd = Number(fe.pdays.value) || 0;
      if (nd > 0) addTracker(v, nd, HABIT_XP);
      save(); location.hash = projLink(v);
    } else if (f === 'book') {
      const fe = e.target.elements; const title = fe.btitle.value.trim(); if (!title) return;
      const st = fe.bstatus.value; const pages = Math.max(0, Number(fe.bpages.value) || 0); const td = todayKey();
      const bk = { id: S.nextId++, title, author: fe.bauthor.value.trim(), genre: fe.bgenre.value.trim(), pages, page: st === 'done' ? pages : 0, year: 0, publisher: '', link: '', status: st, rating: 0, started: st === 'want' ? '' : td, finished: st === 'done' ? td : '', about: '', quote: '', isbn: '', cover: '', color: S.books.length % SPINES.length };
      const m = U.isbnMeta; if (m && m.isbn === isbnNorm(fe.bisbn.value)) { bk.isbn = m.isbn; bk.genre = bk.genre || m.genre || ''; bk.publisher = m.publisher || ''; bk.year = m.year || 0; bk.about = m.about || ''; bk.cover = m.cover || ''; } else if (isbnNorm(fe.bisbn.value)) bk.isbn = isbnNorm(fe.bisbn.value);
      U.isbnMeta = null;
      S.books.push(bk); save(); if (st === 'done') toast('Finished book! +' + BOOK_XP + ' XP');
      renderBooksPage(); renderHomeShelf(); renderLevel(st === 'done');
    } else if (f === 'ptask') {
      const title = $('#pt-title').value.trim(); if (!title) return;
      S.tasks.push({ id: S.nextId++, title, cat: $('#pt-cat').value, rating: Number($('#pt-rate').value), xp: Math.max(0, Number($('#pt-xp').value) || 0), proj: U.proj, due: $('#pt-due').value || '', done: false, doneAt: 0 });
      save(); refresh();
    } else if (f === 'ev') {
      const fe = e.target.elements; const title = fe.title.value.trim(); if (!title) return;
      const data = { title, cat: fe.cat.value, rating: Number(fe.rate.value), xp: Math.max(0, Number(fe.xp.value) || 0), proj: fe.proj.value.trim(), due: fe.date.value || '' };
      const t = U.evId ? S.tasks.find((x) => x.id === U.evId) : null;
      if (t) {
        const was = t.done; Object.assign(t, data); t.done = fe.done.checked; t.doneAt = t.done ? (was ? t.doneAt : Date.now()) : 0;
        if (t.done && !was) toast('+' + taskXp(t) + ' XP · ' + t.title);
      } else {
        S.tasks.push(Object.assign({ id: S.nextId++, done: fe.done.checked, doneAt: fe.done.checked ? Date.now() : 0 }, data));
      }
      $('#ev-dlg').close(); save(); refresh(true);
    } else if (f === 'ins') {
      const fe = e.target.elements; const mode = e.target.dataset.mode; const dlg = $('#ins-dlg');
      if (mode === 'link') {
        const u = normUrl(fe.url.value); if (!u) { toast('Please enter a web address like https://example.com'); return; }
        dlg.close(); insertLink(u, fe.text.value.trim());
      } else if (fe.file.files && fe.file.files[0]) {
        const file = fe.file.files[0]; dlg.close(); readImage(file, insertImage);
      } else {
        const raw = fe.url.value.trim();
        if (!/^(https?:\/\/|data:image\/)/i.test(raw)) { toast('Enter a picture address starting with https://, or choose a file'); return; }
        dlg.close(); insertImage(raw);
      }
    } else if (f === 'jar') {
      const gf = e.target.elements.gmsg; const v = gf.value.trim(); if (!v) return;
      const no = curJarNo(); const th = themeOf(no);
      const g = { id: S.nextId++, text: v, date: todayKey(), jarNo: no, t: Math.floor(Math.random() * 8), c: Math.floor(Math.random() * 7), dx: Math.round((Math.random() - 0.5) * 6), dy: Math.round((Math.random() - 0.5) * 4), r: Math.round((Math.random() - 0.5) * 40) };
      S.jar.push(g); U.jarNew = g.id; U.jarSel = g.id; U.jarView = no; save(); gf.value = '';
      renderJar();
      toast(jarCount(no) >= JAR_MAX ? 'Jar full! It joins your collection. Your next message starts a new jar.' : 'A new ' + th.noun + ' joined your jar');
      gf.focus();
      setTimeout(() => { U.jarNew = null; }, 1200);
    } else if (f === 'ptrack') {
      const d = Math.max(1, Number($('#ptr-days').value) || 30);
      const hb = addTracker(U.proj, d, Math.max(0, Number($('#ptr-xp').value)));
      hb.target = d; save(); refresh(true);
    } else if (f === 'tedit') {
      const t = S.tasks.find((x) => x.id === Number(e.target.dataset.id)); if (!t) return;
      const fe = e.target.elements;
      const title = fe.title.value.trim(); if (!title) return;
      t.title = title; t.cat = fe.cat.value; t.rating = Number(fe.rate.value);
      t.xp = Math.max(0, Number(fe.xp.value) || 0); t.due = fe.due.value || '';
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
  $('#pomo-min').addEventListener('change', (e) => {
    const m = Math.max(1, Math.min(180, Math.round(Number(e.target.value)) || 25));
    S.customMin = m; DUR.custom = m * 60; save();
    if (P.mode === 'custom' && !P.running) P.left = DUR.custom;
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
  $('#v-list').addEventListener('click', () => { U.mode = 'list'; renderTasks(); });
  $('#v-week').addEventListener('click', () => { U.mode = 'cal'; U.view = 'week'; renderTasks(); renderCal(); });
  $('#v-month').addEventListener('click', () => { U.mode = 'cal'; U.view = 'month'; renderTasks(); renderCal(); });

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
      } catch (err) { toast('That file is not a backup of this app'); }
    };
    r.readAsText(file); e.target.value = '';
  });

  // ---------- init ----------
  $('#f-due').value = todayKey();
  $('#f-xp').value = baseXp($('#f-cat').value, $('#f-rate').value);
  $('#quote').value = S.quote;
  renderGoals(); renderLevel(false); renderTasks(); renderQuests(); renderHomeShelf(); renderJar(); renderSiteTitle(); renderHabits(); renderPomo(); renderMusic(); renderGcal(); renderCal();
  window.addEventListener('hashchange', route);
  route();
})();
