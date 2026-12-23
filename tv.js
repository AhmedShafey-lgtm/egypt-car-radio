/* وضع التلفزيون: عرض ذاكرة ماسبيرو على شاشة كبيرة (مشاركة شاشة الجوال Smart View / AirPlay).
 * المشغّل المضمّن من YouTube يبقى ظاهراً ويملأ الشاشة، وبجانبه قائمة الحلقات وأزرار كبيرة.
 * لا يُستخرج أي صوت أو فيديو: كل التشغيل عبر مشغّل YouTube الرسمي نفسه. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const M = () => window.Maspero;
  const App = () => window.CarApp;
  const AR = n => Number(n).toLocaleString('ar-EG', { useGrouping: false });
  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let on = false, view = 'episodes', wake = null, lastKey = '', pushed = false, pollTimer = null, lastCurId = null;

  // ---------- عناوين الحلقات (oEmbed الرسمي من YouTube، تُحفظ مؤقتاً) ----------
  let titles = {};
  try { titles = JSON.parse(sessionStorage.getItem('car_tv_titles') || '{}'); } catch (e) { titles = {}; }
  const pending = new Set();
  let saveT = null;
  function fetchTitle(vid) {
    if (!vid || titles[vid] !== undefined || pending.has(vid) || pending.size > 6) return;
    pending.add(vid);
    fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + vid))
      .then(r => (r.ok ? r.json() : null)).then(j => { titles[vid] = j && j.title ? j.title : ''; })
      .catch(() => { /* دون عنوان: يبقى «الحلقة N» */ })
      .then(() => {
        pending.delete(vid);
        const el = document.querySelector(`[data-tv-title="${vid}"]`);
        if (el && titles[vid]) el.textContent = shortTitle(titles[vid]);
        clearTimeout(saveT);
        saveT = setTimeout(() => { try { const k = Object.keys(titles); if (k.length > 600) k.slice(0, k.length - 600).forEach(x => delete titles[x]); sessionStorage.setItem('car_tv_titles', JSON.stringify(titles)); } catch (e) { /* ignore */ } }, 800);
        lazyTitles();
      });
  }
  // نختصر العنوان بحذف اسم البرنامج المكرر في أوله إن وُجد
  function shortTitle(t) {
    const cur = M() && M().current();
    let s = String(t);
    if (cur) { const parts = s.split(/\s*[׀|]\s*/); if (parts.length > 1 && parts[0].replace(/[״"]/g, '').includes(cur.name.replace(/ —.*$/, '').slice(0, 12))) s = parts.slice(1).join(' • '); }
    return s;
  }
  let io = null;
  function lazyTitles() {
    const box = $('tvList');
    if (!box) return;
    // الحلقة الحالية وما بعدها تُجلب عناوينها مباشرة، والباقي عند ظهوره في القائمة
    const act = box.querySelector('.tv-ep.active[data-tv-vid]');
    for (let el = act || box.querySelector('[data-tv-vid]'), n = 0; el && n < 6; el = el.nextElementSibling, n++) fetchTitle(el.getAttribute('data-tv-vid'));
    if (!('IntersectionObserver' in window)) { box.querySelectorAll('[data-tv-vid]').forEach((el, i) => { if (i < 12) fetchTitle(el.getAttribute('data-tv-vid')); }); return; }
    if (io) io.disconnect();
    io = new IntersectionObserver((ents) => ents.forEach(en => { if (en.isIntersecting) fetchTitle(en.target.getAttribute('data-tv-vid')); }), { root: box, rootMargin: '200px' });
    box.querySelectorAll('[data-tv-vid]').forEach(el => { if (titles[el.getAttribute('data-tv-vid')] === undefined) io.observe(el); });
  }

  // ---------- الرسم ----------
  function renderBar() {
    const cur = M() && M().current();
    const playing = M() && M().isPlaying();
    $('tvTitle').textContent = cur ? cur.name : 'ذاكرة ماسبيرو';
    const ep = cur ? (M().episodeTitle() || '') : '';
    const idx = cur ? M().index() : -1;
    $('tvSub').textContent = cur ? (ep ? shortTitle(ep) : (idx >= 0 ? `الحلقة ${AR(idx + 1)} من ${AR(cur.count)}` : cur.subtitle)) : 'اختر برنامجاً من القائمة';
    const ic = $('tvPlayIcon'); if (ic) ic.setAttribute('data-lucide', playing ? 'pause' : 'play');
    $('tvPlay').setAttribute('aria-label', playing ? 'إيقاف مؤقت' : 'تشغيل');
    ['tvPrev', 'tvPlay', 'tvNext'].forEach(id => { $(id).disabled = !cur; });
    $('tvViewBtn').textContent = view === 'episodes' && cur ? 'كل البرامج' : 'الحلقات';
    $('tvViewBtn').classList.toggle('hidden', !cur);
    if (window.lucide) window.lucide.createIcons();
  }
  function renderEpisodes() {
    const cur = M().current();
    const ids = M().playlist();
    const idx = M().index();
    const key = 'e|' + cur.id + '|' + ids.length + '|' + idx;
    if (key === lastKey) return;
    const sameList = lastKey.split('|').slice(0, 3).join('|') === 'e|' + cur.id + '|' + ids.length;
    lastKey = key;
    const box = $('tvList');
    if (sameList && ids.length) {
      box.querySelectorAll('.tv-ep.active').forEach(e => e.classList.remove('active'));
      const el = box.querySelector(`[data-tv-ep="${idx}"]`);
      if (el) { el.classList.add('active'); el.scrollIntoView({ block: 'nearest' }); }
      lazyTitles();
      return;
    }
    $('tvListTitle').textContent = ids.length ? `الحلقات (${AR(ids.length)}${cur.count > ids.length ? ' من ' + AR(cur.count) : ''})` : 'جاري تحميل الحلقات...';
    box.innerHTML = ids.map((vid, i) => `
      <button type="button" class="tv-ep ${i === idx ? 'active' : ''}" data-tv-ep="${i}" data-tv-vid="${esc(vid)}">
        <span class="tv-thumb"><img loading="lazy" alt="" onerror="this.style.visibility='hidden'" src="https://i.ytimg.com/vi/${esc(vid)}/mqdefault.jpg"><span class="tv-num">${AR(i + 1)}</span></span>
        <span class="tv-ep-text"><span class="tv-ep-title" data-tv-title="${esc(vid)}">${titles[vid] ? esc(shortTitle(titles[vid])) : 'الحلقة ' + AR(i + 1)}</span></span>
      </button>`).join('');
    const act = box.querySelector('.tv-ep.active'); if (act) act.scrollIntoView({ block: 'center' });
    lazyTitles();
  }
  function renderSeries() {
    const key = 's|' + (M().current() ? M().current().id : '');
    if (key === lastKey) return;
    lastKey = key;
    const all = M().items();
    const recent = M().recent().slice(0, 6);
    const groups = [];
    if (recent.length) groups.push(['تابع المشاهدة', recent]);
    const want = ['sahrat', 'fawazir', 'tv', 'stars', 'deen', 'ramadan', 'alf'];
    const names = Object.fromEntries(M().cats());
    want.forEach(c => { const l = all.filter(x => x.mcat === c && x.source !== 'الإذاعة المصرية'); if (l.length) groups.push([names[c], l]); });
    groups.push(['من الإذاعة المصرية (صوت)', all.filter(x => x.source === 'الإذاعة المصرية').slice(0, 14)]);
    $('tvListTitle').textContent = 'اختر ما تشاهده';
    const cur = M().current();
    $('tvList').innerHTML = groups.map(([g, l]) => `<p class="tv-group">${esc(g)}</p>` + l.map(x => {
      const p = M().progressOf(x);
      return `<button type="button" class="tv-ep tv-series ${cur && cur.id === x.id ? 'active' : ''}" data-tv-series="${esc(x.id)}">
        <span class="tv-count"><b>${AR(x.count)}</b><i>حلقة</i></span>
        <span class="tv-ep-text"><span class="tv-ep-title">${esc(x.name)}</span><span class="tv-ep-sub">${p ? `وصلت للحلقة ${AR(p.index + 1)} • ` : ''}${esc(x.subtitle.split(' • ')[0])}</span></span></button>`;
    }).join('')).join('');
  }
  function render() {
    if (!on || !M()) return;
    const cur = M().current();
    document.body.classList.toggle('tv-empty', !cur);
    if (!cur) view = 'series';
    else if (cur.id !== lastCurId) { view = 'episodes'; lastKey = ''; }   // بدأ برنامج جديد: نعرض حلقاته
    lastCurId = cur ? cur.id : null;
    renderBar();
    if (view === 'episodes' && cur) renderEpisodes(); else renderSeries();
  }

  // ---------- الدخول والخروج ----------
  async function requestWake() {
    try { if ('wakeLock' in navigator && document.visibilityState === 'visible') { wake = await navigator.wakeLock.request('screen'); } } catch (e) { /* غير مسموح */ }
  }
  async function goFullscreen() {
    const el = document.documentElement;
    try {
      const fn = el.requestFullscreen || el.webkitRequestFullscreen;
      if (fn && !document.fullscreenElement && !document.webkitFullscreenElement) await fn.call(el, { navigationUI: 'hide' });
    } catch (e) { /* آيفون وبعض المتصفحات: نكمل دون ملء الشاشة */ }
    try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch (e) { /* غير مدعوم: يدير المستخدم الجوال يدوياً */ }
  }
  function leaveFullscreen() {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* ignore */ }
    try { const fn = document.exitFullscreen || document.webkitExitFullscreen; if (fn && (document.fullscreenElement || document.webkitFullscreenElement)) { const p = fn.call(document); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* ignore */ }
  }
  function enter(opts) {
    if (on || !M() || !$('tvShell')) return;
    // لا يجتمع وضع السيارة ووضع التلفزيون
    const car = $('carModeOverlay');
    if (car && !car.classList.contains('hidden')) $('exitCarModeBtn').click();
    document.querySelectorAll('[data-modal]').forEach(m => m.classList.add('hidden'));
    on = true; lastKey = '';
    view = M().current() ? 'episodes' : 'series';
    lastCurId = M().current() ? M().current().id : null;
    document.body.classList.add('tv-mode');
    $('tvShell').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    if (!(opts && opts.noFullscreen)) goFullscreen();
    requestWake();
    try { history.pushState({ tv: 1 }, ''); pushed = true; } catch (e) { pushed = false; }
    clearInterval(pollTimer);
    pollTimer = setInterval(render, 1500);   // قائمة الحلقات تصل من المشغّل بعد بدء التشغيل
    render();
    // لا شيء يعمل: نكمل آخر برنامج شوهد إن وُجد
    if (!M().current() && !(opts && opts.noAuto)) { const r = M().recent()[0]; if (r && App()) { App().playById(r.id); view = 'episodes'; } }
    const x = $('tvExit'); if (x) x.focus();
  }
  function exit(fromPop) {
    if (!on) return;
    on = false;
    clearInterval(pollTimer);
    document.body.classList.remove('tv-mode', 'tv-empty');
    $('tvShell').classList.add('hidden');
    document.body.style.overflow = '';
    leaveFullscreen();
    try { if (wake) wake.release(); } catch (e) { /* ignore */ }
    wake = null;
    if (pushed && !fromPop) { pushed = false; try { history.back(); } catch (e) { /* ignore */ } }
    pushed = false;
    if (M()) M().syncCarClass();
  }

  function init() {
    if (!$('tvShell') || !M()) return;
    $('tvExit').addEventListener('click', () => exit(false));
    $('tvPlay').addEventListener('click', () => { if (M().current()) M().toggle(); });
    $('tvPrev').addEventListener('click', () => M().prev());
    $('tvNext').addEventListener('click', () => M().next());
    $('tvViewBtn').addEventListener('click', () => { view = view === 'episodes' ? 'series' : 'episodes'; lastKey = ''; render(); });
    $('tvList').addEventListener('click', (e) => {
      const ep = e.target.closest('[data-tv-ep]');
      if (ep) { M().playAt(Number(ep.getAttribute('data-tv-ep'))); return; }
      const s = e.target.closest('[data-tv-series]');
      if (s && App()) { view = 'episodes'; lastKey = ''; App().playById(s.getAttribute('data-tv-series')); render(); }
    });
    ['tvDockBtn', 'tvMenuBtn'].forEach(id => { const b = $(id); if (b) b.addEventListener('click', () => enter()); });
    document.addEventListener('maspero:state', () => { if (on) render(); });
    document.addEventListener('carapp:change', () => { if (on) render(); });
    document.addEventListener('keydown', (e) => {
      if (!on) return;
      if (e.key === 'Escape') { e.stopImmediatePropagation(); exit(false); }
      else if (e.key === ' ' && e.target === document.body) { e.preventDefault(); M().toggle(); }
      else if (e.key === 'MediaTrackNext') M().next();
      else if (e.key === 'MediaTrackPrevious') M().prev();
    }, true);
    window.addEventListener('popstate', () => { if (on) { pushed = false; exit(true); } });
    document.addEventListener('visibilitychange', () => { if (on && document.visibilityState === 'visible') requestWake(); });
    // وضع السيارة يُخرج من وضع التلفزيون
    const carBtn = $('carModeToggleBtn');
    if (carBtn) carBtn.addEventListener('click', () => { if (on) exit(false); }, true);
    // اختصار ‎?tv=1‎: ملء الشاشة يحتاج لمسة من المستخدم، فندخل دون طلبه ثم يُطلب عند أول لمسة
    if (new URLSearchParams(location.search).get('tv') === '1') {
      if (App()) App().openTab('maspero');
      enter({ noFullscreen: true });
      const once = () => { document.removeEventListener('click', once, true); if (on) goFullscreen(); };
      document.addEventListener('click', once, true);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.TVMode = { enter, exit, isOn: () => on };
})();
