/* ذاكرة ماسبيرو — تشغيل قوائم الإذاعة المصرية الرسمية داخل التطبيق عبر مشغّل YouTube المضمّن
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
  const CATS = [
    ['alf', 'ألف ليلة وليلة'], ['drama', 'مسلسلات إذاعية'], ['saa', 'ساعة لقلبك'], ['programs', 'برامج إذاعية'],
    ['ramadan', 'رمضانيات'], ['deen', 'ديني'], ['music', 'غنائي وأطفال'], ['tv', 'تلفزيون زمان'],
  ];
  function catOf(t) {
    if (/^ألف ليلة|^ليالي ألف ليلة/.test(t)) return 'alf';
    if (/حكاوي القهاوي/.test(t)) return 'tv';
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
  const ITEMS = DATA.filter(([, t]) => !/^(Shorts|بدون عنوان)$/.test(t)).map(([pid, title, count]) => {
    const c = catOf(title);
    const { name, sub } = clean(title);
    const kindLabel = c === 'tv' ? 'ماسبيرو زمان' : 'الإذاعة المصرية';
    return {
      id: 'yt-' + pid, pid, kind: 'video', isLive: false, category: 'maspero', mcat: c, count,
      name: c === 'alf' && name === 'ألف ليلة وليلة الإذاعية كاملة' ? 'ألف ليلة وليلة — الحلقات كاملة' : name,
      subtitle: [sub, `${AR(count)} ${count === 1 ? 'حلقة' : 'حلقة'}`, kindLabel].filter(Boolean).join(' • '),
      featured: FEATURED.indexOf(title),
    };
  });
  ITEMS.sort((a, b) => {
    const fa = a.featured < 0 ? 999 : a.featured, fb = b.featured < 0 ? 999 : b.featured;
    return fa - fb;
  });

  let mcat = store.get('car_maspero_cat', 'alf');
  const list = () => ITEMS.filter(x => x.mcat === mcat);

  // ---------- YouTube IFrame player ----------
  let apiReady = null, player = null, current = null, saveTimer = null;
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
  }
  function episodeTitle() {
    try { const d = player && player.getVideoData && player.getVideoData(); return d && d.title ? d.title : ''; } catch (e) { return ''; }
  }
  function saveProgress() {
    if (!player || !current || !player.getPlaylistIndex) return;
    try {
      const p = progress();
      p[current.pid] = { i: player.getPlaylistIndex(), t: Math.floor(player.getCurrentTime() || 0), at: Date.now() };
      store.set('car_maspero_progress', p);
    } catch (e) { /* ignore */ }
  }
  async function play(item) {
    current = item;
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
              $('videoNow').textContent = episodeTitle() || current.name;
              notify(true, false);
              clearInterval(saveTimer); saveTimer = setInterval(saveProgress, 10000);
            } else if (e.data === S.PAUSED || e.data === S.ENDED) {
              saveProgress(); clearInterval(saveTimer); notify(false, false);
            } else if (e.data === S.BUFFERING) {
              notify(false, true);
            }
          },
          onError: () => { $('videoNow').textContent = 'تعذر تشغيل هذه الحلقة، جرّب التالية'; notify(false, false); },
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

  window.Maspero = {
    items: () => ITEMS,
    list,
    itemById: id => ITEMS.find(x => x.id === id) || null,
    play, stop, toggle, pause, next, prev, seekBy, isPlaying, syncCarClass,
    current: () => current,
    progressText(item) { const p = progress()[item.pid]; return p && p.i ? `وصلت للحلقة ${AR(p.i + 1)}` : ''; },
    renderChips,
  };

  function init() {
    renderChips();
    $('videoCloseBtn').addEventListener('click', () => { stop(); if (window.CarApp && window.CarApp._videoClosed) window.CarApp._videoClosed(); });
    window.addEventListener('pagehide', saveProgress);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveProgress(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
