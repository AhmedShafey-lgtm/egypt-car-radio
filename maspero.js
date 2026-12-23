/* ذاكرة ماسبيرو — تشغيل قوائم الإذاعة المصرية وماسبيرو زمان الرسمية داخل التطبيق عبر مشغّل YouTube المضمّن
 * (لا يُفتح أي متصفح خارجي). شروط YouTube: يعمل والشاشة مفتوحة فقط. */
(function () {
  'use strict';
  const DATA = window.MASPERO_DATA || [];
  const $ = id => document.getElementById(id);
  const store = {
    get(k, f) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch (e) { return f; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };
  const AR = n => Number(n).toLocaleString('ar-EG', { useGrouping: false });

  // ---------- Catalog ----------
  const ZAMAN = window.MASPERO_ZAMAN || [];
  const CATS = [
    ['alf', 'ألف ليلة وليلة'], ['sahrat', 'سهرات درامية'], ['drama', 'مسلسلات إذاعية'], ['saa', 'ساعة لقلبك'], ['programs', 'برامج إذاعية'],
    ['fawazir', 'فوازير ومسحراتي'], ['ramadan', 'رمضانيات'], ['deen', 'ديني'], ['stars', 'سهرات ونجوم'],
    ['music', 'غنائي وأطفال'], ['tv', 'تلفزيون زمان'],
  ];
  function catOf(t) {
    if (/^ألف ليلة|^ليالي ألف ليلة/.test(t)) return 'alf';
    if (/ساعة لقلبك/.test(t)) return 'saa';
    if (/رمضان|صائم|الفطار|تسابيح|الرمضانية/.test(t)) return 'ramadan';
    if (/الصالحين|الخُلق العظيم|أحسن القصص|نزل فيهم قرآن|أولياء الله|فقهاء الإسلام|حياة الرسول|الذاكرين|أبواب السماء|سلطان العلماء|راويات الأحاديث|لماذا أسلم|عدالة السماء|ينابيع الخير/.test(t)) return 'deen';
    if (/الغنائية|غنوة وحدوتة|السمسمية|حروف وأغنيات|عبد الحليم|جدو سامح|توتة|نوادر وجحا|خالتي بمبة/.test(t)) return 'music';
    if (/^المسلسل الإذاعي|المسلسلات المجمعة|^الحادثة|حكايات حارتنا|رحمة ونور|موهوب وسلامة|أنا وهي وبس|هزار في منتهى|جَمِّد قلبك|أبطال من أرض مصر/.test(t)) return 'drama';
    return 'programs';
  }
  const FEATURED = ['ألف ليلة وليلة الإذاعية كاملة', 'ألف ليلة وليلة .. المقدمة واللقاء الأول', 'قال الفيلسوف', 'قل ولا تقل', 'كلمتين وبس', 'ما يعجبنيش', 'شاهد على العصر', 'زيارة لمكتبة فلان', 'ساعة لقلبك | فقرات منوعة', 'ساعة لقلبك | مدبولي وفؤاد'];
  function clean(t) {
    const parts = t.split(/\s*[׀|]\s*/);
    let name = parts[0], sub = parts.slice(1).join(' – ');
    if (/^ساعة لقلبك$/.test(name.trim()) && parts[1]) { name = parts[1]; sub = 'ساعة لقلبك' + (parts[2] ? ' – ' + parts[2] : ''); }
    name = name.replace(/^المسلسل الإذاعي\s*/, '').replace(/[״"]/g, '').replace(/^ألف ليلة وليلة\s*(\.\.|:)\s*/, '').trim();
    return { name, sub };
  }
  const epWord = n => (n === 1 ? 'حلقة واحدة' : n === 2 ? 'حلقتان' : n <= 10 ? `${AR(n)} حلقات` : `${AR(n)} حلقة`);
  const ITEMS = DATA.filter(([, t]) => !/^(Shorts|بدون عنوان)$/.test(t)).map(([pid, title, count]) => {
    const c = catOf(title);
    const { name, sub } = clean(title);
    return {
      id: 'yt-' + pid, pid, kind: 'video', isLive: false, category: 'maspero', mcat: c, count, source: 'الإذاعة المصرية',
      name: c === 'alf' && name === 'ألف ليلة وليلة الإذاعية كاملة' ? 'ألف ليلة وليلة — الحلقات كاملة' : name,
      subtitle: [sub, epWord(count), 'الإذاعة المصرية'].filter(Boolean).join(' • '),
      featured: FEATURED.indexOf(title),
    };
  });
  ITEMS.sort((a, b) => {
    const fa = a.featured < 0 ? 999 : a.featured, fb = b.featured < 0 ? 999 : b.featured;
    return fa - fb;
  });
  // قوائم مختارة من قناة "ماسبيرو زمان" الرسمية (بترتيبها المختار في ملف البيانات)
  ZAMAN.forEach(([pid, name, sub, count, c, src]) => {
    const source = src || 'ماسبيرو زمان';
    ITEMS.push({
      id: 'yt-' + pid, pid, kind: 'video', isLive: false, category: 'maspero', mcat: c, count, source,
      name, subtitle: [sub, epWord(count), source].filter(Boolean).join(' • '), featured: -1,
    });
  });
  const BY_ID = new Map(ITEMS.map(x => [x.id, x]));

  let mcat = store.get('car_maspero_cat', 'alf');
  if (!CATS.some(c => c[0] === mcat)) mcat = 'alf';
  const list = () => ITEMS.filter(x => x.mcat === mcat);

  // ---------- YouTube IFrame player ----------
  let apiReady = null, player = null, current = null, saveTimer = null, errStreak = 0;
  const progress = () => store.get('car_maspero_progress', {});
  function loadApi() {
    if (apiReady) return apiReady;
    apiReady = new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) { resolve(); return; }
      window.onYouTubeIframeAPIReady = () => resolve();
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => { apiReady = null; reject(new Error('yt')); };
      document.head.appendChild(s);
    });
    return apiReady;
  }
  function notify(playing, loading) {
    if (window.CarApp && window.CarApp._videoState) window.CarApp._videoState({ playing, loading, episode: playing ? episodeTitle() : '' });
    try { document.dispatchEvent(new CustomEvent('maspero:state', { detail: { playing, loading } })); } catch (e) { /* ignore */ }
  }
  function episodeTitle() {
    try { const d = player && player.getVideoData && player.getVideoData(); return d && d.title ? d.title : ''; } catch (e) { return ''; }
  }
  function saveProgress() {
    if (!player || !current || !player.getPlaylistIndex) return;
    try {
      const p = progress();
      p[current.pid] = { i: player.getPlaylistIndex(), t: Math.floor(player.getCurrentTime() || 0), at: Date.now() };
      const keys = Object.keys(p);
      if (keys.length > 120) keys.sort((a, b) => (p[a].at || 0) - (p[b].at || 0)).slice(0, keys.length - 120).forEach(k => delete p[k]);
      store.set('car_maspero_progress', p);
    } catch (e) { /* ignore */ }
  }
  async function play(item) {
    current = item; errStreak = 0;
    $('videoDock').classList.remove('hidden');
    $('videoNow').textContent = `${item.name} • جاري التحميل...`;
    document.body.classList.add('video-on');
    syncCarClass();
    notify(false, true);
    if (!navigator.onLine) { $('videoNow').textContent = 'تحتاج اتصالاً بالإنترنت لتشغيل أرشيف ماسبيرو'; notify(false, false); return; }
    try { await loadApi(); } catch (e) { $('videoNow').textContent = 'تعذر تحميل مشغّل YouTube'; notify(false, false); return; }
    const saved = progress()[item.pid] || { i: 0, t: 0 };
    const vars = { listType: 'playlist', list: item.pid, index: saved.i || 0, playsinline: 1, rel: 0, modestbranding: 1, autoplay: 1, hl: 'ar', cc_load_policy: 0 };
    // مشغّل جديد لكل برنامج: أضمن من تحميل قائمة جديدة في المشغّل نفسه
    if (player) { try { player.destroy(); } catch (e) { /* ignore */ } player = null; }
    {
      $('ytHost').innerHTML = '<div id="ytPlayer"></div>';
      player = new YT.Player('ytPlayer', {
        host: 'https://www.youtube-nocookie.com',
        playerVars: vars,
        events: {
          onReady: (e) => { try { if (saved.t) e.target.seekTo(saved.t, true); e.target.playVideo(); } catch (err) { /* ignore */ } },
          onStateChange: (e) => {
            const S = YT.PlayerState;
            if (e.data === S.PLAYING) {
              errStreak = 0;
              $('videoNow').textContent = episodeTitle() || current.name;
              notify(true, false);
              clearInterval(saveTimer); saveTimer = setInterval(saveProgress, 10000);
            } else if (e.data === S.PAUSED || e.data === S.ENDED) {
              saveProgress(); clearInterval(saveTimer); notify(false, false);
            } else if (e.data === S.BUFFERING) {
              notify(false, true);
            }
          },
          onError: () => {
            // حلقة غير متاحة: ننتقل تلقائياً للتالية (حتى 3 محاولات متتالية) كي لا ينشغل السائق بالشاشة
            errStreak++;
            notify(false, false);
            if (errStreak <= 3) { $('videoNow').textContent = 'حلقة غير متاحة — الانتقال للتالية...'; setTimeout(() => { try { player.nextVideo(); } catch (e) { /* ignore */ } }, 1500); }
            else $('videoNow').textContent = 'تعذر تشغيل هذا البرنامج الآن، جرّب برنامجاً آخر';
          },
        },
      });
    }
    if (window.CarApp && window.CarApp.refreshArt) window.CarApp.refreshArt();
  }
  function stop() {
    saveProgress();
    clearInterval(saveTimer);
    try { if (player && player.stopVideo) player.stopVideo(); } catch (e) { /* ignore */ }
    current = null;
    $('videoDock').classList.add('hidden');
    document.body.classList.remove('video-on');
    syncCarClass();
  }
  function isPlaying() { try { return !!(player && player.getPlayerState && player.getPlayerState() === YT.PlayerState.PLAYING); } catch (e) { return false; } }
  function toggle() { if (!player || !player.getPlayerState) return; if (isPlaying()) player.pauseVideo(); else player.playVideo(); }
  function pause() { try { if (player && player.pauseVideo) player.pauseVideo(); } catch (e) { /* ignore */ } }
  function next() { try { player.nextVideo(); } catch (e) { /* ignore */ } }
  function prev() { try { player.previousVideo(); } catch (e) { /* ignore */ } }
  function seekBy(s) { try { player.seekTo(Math.max(0, (player.getCurrentTime() || 0) + s), true); } catch (e) { /* ignore */ } }
  function syncCarClass() {
    const carOpen = !$('carModeOverlay').classList.contains('hidden');
    document.body.classList.toggle('car-video', carOpen && !!current);
  }

  // ---------- Tab UI ----------
  function renderChips() {
    const box = $('masperoChips');
    if (!box) return;
    box.innerHTML = CATS.map(([k, label]) => {
      const n = ITEMS.filter(x => x.mcat === k).length;
      return `<button type="button" data-mcat="${k}" class="mcat-chip ${k === mcat ? 'active' : ''}">${label} <span class="opacity-70">${AR(n)}</span></button>`;
    }).join('');
    box.querySelectorAll('[data-mcat]').forEach(b => b.addEventListener('click', () => {
      mcat = b.getAttribute('data-mcat'); store.set('car_maspero_cat', mcat);
      renderChips();
      if (window.CarApp && window.CarApp.rerender) window.CarApp.rerender();
    }));
  }

  function renderContinue() {
    const box = $('masperoContinue'), row = $('masperoContinueRow');
    if (!box || !row) return;
    const p = progress();
    const rec = ITEMS.filter(x => p[x.pid] && (p[x.pid].i || p[x.pid].t > 30)).sort((a, b) => (p[b.pid].at || 0) - (p[a.pid].at || 0)).slice(0, 8);
    box.classList.toggle('hidden', rec.length === 0);
    row.innerHTML = rec.map(x => `<button type="button" data-mcont="${x.id}" class="h-card" aria-label="متابعة ${x.name.replace(/"/g, '')}">
        <span class="h-ico"><i data-lucide="play" class="w-4 h-4 fill-current"></i></span>
        <span class="min-w-0 flex-1"><span class="block text-xs font-bold text-white truncate">${x.name}</span>
        <span class="block text-[11px] text-slate-400 truncate">الحلقة ${AR((p[x.pid].i || 0) + 1)} من ${AR(x.count)}</span></span>
        <span class="h-bar" style="width:${Math.min(100, Math.round(((p[x.pid].i || 0) + 1) / Math.max(1, x.count) * 100))}%"></span></button>`).join('');
    row.querySelectorAll('[data-mcont]').forEach(b => b.addEventListener('click', () => { if (window.CarApp) window.CarApp.playById(b.getAttribute('data-mcont')); }));
    if (window.lucide) lucide.createIcons();
  }

  window.Maspero = {
    items: () => ITEMS,
    list,
    itemById: id => BY_ID.get(id) || null,
    play, stop, toggle, pause, next, prev, seekBy, isPlaying, syncCarClass,
    current: () => current,
    progressText(item) { const p = progress()[item.pid]; return p && (p.i || p.t > 30) ? `وصلت للحلقة ${AR(p.i + 1)}` : ''; },
    progressOf(item) { const p = progress()[item.pid]; return p && (p.i || p.t > 30) ? { index: p.i || 0, at: p.at || 0, pct: Math.min(100, Math.round(((p.i || 0) + 1) / Math.max(1, item.count) * 100)) } : null; },
    recent() { const p = progress(); return ITEMS.filter(x => p[x.pid] && (p[x.pid].i || p[x.pid].t > 30)).sort((a, b) => (p[b.pid].at || 0) - (p[a.pid].at || 0)); },
    openCat(k) { if (CATS.some(c => c[0] === k)) { mcat = k; store.set('car_maspero_cat', mcat); renderChips(); } },
    cat: () => mcat,
    // لوضع التلفزيون: قائمة حلقات القائمة الحالية (معرّفات الفيديو كما يعيدها مشغّل YouTube) والتنقل بينها
    playlist() { try { return (player && player.getPlaylist && player.getPlaylist()) || []; } catch (e) { return []; } },
    index() { try { return player && player.getPlaylistIndex ? player.getPlaylistIndex() : -1; } catch (e) { return -1; } },
    playAt(i) { try { player.playVideoAt(i); } catch (e) { /* ignore */ } },
    episodeTitle,
    cats: () => CATS,
    renderChips, renderContinue,
  };

  function init() {
    renderChips();
    renderContinue();
    document.addEventListener('carapp:change', renderContinue);
    $('videoCloseBtn').addEventListener('click', () => { stop(); if (window.CarApp && window.CarApp._videoClosed) window.CarApp._videoClosed(); });
    window.addEventListener('pagehide', saveProgress);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveProgress(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
