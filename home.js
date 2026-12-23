/* الصفحة الرئيسية: قائمة الخيارات، «تابع الاستماع»، «مختارات» حسب الموسم والوقت، والجولة التعريفية.
 * يعتمد على window.CarApp و window.Maspero و window.HijriTheme و window.PrayerTimesApp. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const App = () => window.CarApp;
  const store = {
    get(k, f) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch (e) { return f; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    has(k) { try { return localStorage.getItem(k) !== null; } catch (e) { return false; } },
  };
  const AR = n => Number(n).toLocaleString('ar-EG', { useGrouping: false });
  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const icons = () => { if (window.lucide) window.lucide.createIcons(); };

  // ---------- قائمة الخيارات (⋮) ----------
  function initMenu() {
    const btn = $('menuBtn'), menu = $('appMenu');
    if (!btn || !menu) return;
    const open = (v) => { menu.classList.toggle('hidden', !v); btn.setAttribute('aria-expanded', v ? 'true' : 'false'); };
    btn.addEventListener('click', (e) => { e.stopPropagation(); open(menu.classList.contains('hidden')); });
    menu.addEventListener('click', () => open(false));
    document.addEventListener('click', (e) => { if (!menu.classList.contains('hidden') && !menu.contains(e.target) && e.target !== btn) open(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });

    $('prayerMenuBtn').addEventListener('click', () => { if (window.PrayerTimesApp) window.PrayerTimesApp.openSettings(); });
    $('guideBtn').addEventListener('click', () => startOnboarding(true));
    $('shareBtn').addEventListener('click', async () => {
      const url = location.origin + location.pathname;
      const data = { title: 'راديو ومشغل السيارة', text: 'القرآن الكريم وإذاعات مصر والتراث وذاكرة ماسبيرو — مجاناً وبلا إعلانات', url };
      try {
        if (navigator.share) { await navigator.share(data); return; }
        await navigator.clipboard.writeText(url);
        if (App()) App().toast('تم نسخ رابط التطبيق');
      } catch (e) { /* ألغى المستخدم المشاركة */ }
    });

    // شارة مؤقت النوم في الشريط العلوي تعكس العدّاد الموجود داخل القائمة
    const label = $('sleepTimerLabel'), chip = $('sleepChip'), chipText = $('sleepChipText');
    if (label && chip) {
      const sync = () => {
        const t = label.textContent.trim();
        chipText.textContent = t;
        chip.classList.toggle('hidden', !t); chip.classList.toggle('flex', Boolean(t));
      };
      new MutationObserver(sync).observe(label, { childList: true, characterData: true, subtree: true });
      chip.addEventListener('click', () => $('sleepTimerBtn').click());
      sync();
    }
  }

  // ---------- سلوك موحّد للنوافذ: Escape والضغط خارج النافذة ----------
  function initModals() {
    document.querySelectorAll('[data-modal]').forEach(m => m.addEventListener('click', (e) => { if (e.target === m) m.classList.add('hidden'); }));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = Array.from(document.querySelectorAll('[data-modal]')).filter(m => !m.classList.contains('hidden'));
      if (open.length) { open[open.length - 1].classList.add('hidden'); return; }
      const car = $('carModeOverlay');
      if (car && !car.classList.contains('hidden')) $('exitCarModeBtn').click();
    });
    // تسميات لقارئ الشاشة للأزرار التي تحمل أيقونة فقط
    document.querySelectorAll('button[title]:not([aria-label])').forEach(b => b.setAttribute('aria-label', b.getAttribute('title')));
    [['carPrevBtn', 'السابق'], ['carNextBtn', 'التالي'], ['carPlayPauseBtn', 'تشغيل أو إيقاف مؤقت'], ['closeAddStreamModal', 'إغلاق'], ['closeSleepModal', 'إغلاق'],
     ['closeThemeModal', 'إغلاق'], ['closePrayerModal', 'إغلاق'], ['closeLyricsBtn', 'إغلاق الكلمات'], ['adhanCloseBtn', 'إغلاق التنبيه'], ['offsetMinus', 'يوم أقل'], ['offsetPlus', 'يوم أكثر']]
      .forEach(([id, l]) => { const el = $(id); if (el && !el.getAttribute('aria-label')) el.setAttribute('aria-label', l); });
  }

  // ---------- تابع الاستماع ----------
  function renderContinue() {
    const sec = $('continueSection'), row = $('continueRow');
    if (!sec || !row || !App()) return;
    const cur = App().current();
    const list = [];
    App().recent().forEach(r => {
      if (!r.pos) return; // اكتمل أو لم يبدأ فعلياً
      list.push({ item: r.item, at: r.at, sub: `${r.item.kind === 'local' ? 'ملف' : (r.item.subtitle || '').split(' • ')[0]} • توقفت عند ${App().formatTime(r.pos)}`, pct: 0, icon: r.item.kind === 'surah' ? 'book-open' : 'music' });
    });
    if (window.Maspero) window.Maspero.recent().forEach(it => {
      const p = window.Maspero.progressOf(it);
      if (p) list.push({ item: it, at: p.at, sub: `الحلقة ${AR(p.index + 1)} من ${AR(it.count)}`, pct: p.pct, icon: 'library' });
    });
    list.sort((a, b) => (b.at || 0) - (a.at || 0));
    const shown = list.filter(x => !(cur && cur.id === x.item.id && App().isPlaying())).slice(0, 8);
    sec.classList.toggle('hidden', shown.length === 0);
    row.innerHTML = shown.map(x => `<button type="button" data-cont="${esc(x.item.id)}" class="h-card" aria-label="متابعة ${esc(x.item.name)}">
        <span class="h-ico"><i data-lucide="${x.icon}" class="w-[18px] h-[18px]"></i></span>
        <span class="min-w-0 flex-1"><span class="block text-xs font-bold text-white truncate">${esc(x.item.name)}</span>
        <span class="block text-[11px] text-slate-400 truncate">${esc(x.sub)}</span></span>
        ${x.pct ? `<span class="h-bar" style="width:${x.pct}%"></span>` : ''}</button>`).join('');
    icons();
  }

  // ---------- مختارات حسب الموسم واليوم والوقت ----------
  const YT = pid => 'yt-' + pid;
  const P = {
    alf: YT('PLU-ZPntr7KxZkvwQOXiAunsd5dIZVgYsd'), mesaharati: YT('PLUOtJ4Uut5UJxgrC7M8PlkMNxn2ebkwv-'), nelly: YT('PLUOtJ4Uut5UKpt7khbqFCdXGAOWqZaOmy'),
    sherihan: YT('PLUOtJ4Uut5UJrAuFOX8G7HzlJptb93Yvr'), bahga: YT('PLU-ZPntr7KxZ9Tf3wbQ03tVsBfVa-PGOn'), tasabeeh: YT('PLU-ZPntr7KxbAb5IyhT3hN4fKzSrJaObM'),
    zekrayat: YT('PLUOtJ4Uut5UJuP9cyN8d74fkMiQhYC3u2'), eidNight: YT('PLUOtJ4Uut5UKN09jmX_4X7pc_ud0tkm0V'), plays: YT('PLUOtJ4Uut5UJXjXIv8Yi4tzMM7lsSgLKD'),
    comedy: YT('PLUOtJ4Uut5UJtyJFTSwWksg8Ka9B9VSvZ'), kaaba: YT('PLUOtJ4Uut5ULz-GVwAri-6gz9uHrERtLF'), mohammadiya: YT('PLUOtJ4Uut5ULsEDVFq6OopYpYpnZ6rDNv'),
    hamesh: YT('PLUOtJ4Uut5UIYa1O_LTcYLM4BbR7hdJma'), rasool: YT('PLUOtJ4Uut5UKR2uIqchUiy5p7MPJdLN4_'), qahawi: YT('PLUOtJ4Uut5UKNtjsG_lJ0JHGVBuvvzr7x'),
    omk: YT('PLUOtJ4Uut5UKJIu_VHXCtyHzLmofCGi4o'), kids: YT('PLUOtJ4Uut5UIGV8wfjzLQUQvD1a21KcJ0'),
  };
  function masperoByName(re) {
    if (!window.Maspero) return null;
    const it = window.Maspero.items().find(x => re.test(x.name));
    return it ? it.id : null;
  }
  function picksNow() {
    const h = window.HijriTheme ? window.HijriTheme.today() : null;
    const now = new Date();
    const hour = now.getHours(), day = now.getDay();
    const m = h ? h.m : 0, d = h ? h.d : 0;
    const filo = masperoByName(/^قال الفيلسوف/), kelma = masperoByName(/^كلمتين وبس/), saa = masperoByName(/فقرات منوعة/), qol = masperoByName(/^قل ولا تقل/);
    let title, ids;
    if (m === 9) {
      title = 'مختارات رمضان';
      ids = hour >= 3 && hour < 16 ? ['quran-cairo', 'adh-ramadan', P.tasabeeh, P.alf, P.bahga, P.zekrayat, 'quran-khashea']
        : ['quran-cairo', P.mesaharati, P.alf, P.nelly, P.sherihan, P.bahga, P.zekrayat, 'adh-ramadan'];
    } else if ((m === 10 && d <= 3) || (m === 12 && d >= 10 && d <= 13)) {
      title = 'مختارات العيد';
      ids = ['adh-eid', P.eidNight, P.plays, P.comedy, 'her-omkalthoum', P.nelly, saa, 'eg-nogoum'];
    } else if (m === 12 && d <= 9) {
      title = d === 9 ? 'مختارات يوم عرفة' : 'مختارات العشر من ذي الحجة';
      ids = ['quran-cairo', 'adh-eid', P.kaaba, 'quran-khashea', 'adh-anbiya', 'adh-sira'];
    } else if (m === 3 && d <= 14) {
      title = 'مختارات المولد النبوي';
      ids = [P.mohammadiya, P.hamesh, 'adh-shamael', 'adh-sira', P.rasool, 'quran-cairo'];
    } else if (m === 8) {
      title = 'استعداداً لرمضان';
      ids = ['adh-ramadan', 'quran-cairo', P.mesaharati, P.alf, P.zekrayat, 'quran-mix'];
    } else if ((m === 1 && (d === 1 || d === 10)) || (m === 7 && d === 27)) {
      title = 'مختارات المناسبة';
      ids = ['adh-sira-short', 'adh-sira', P.hamesh, 'quran-cairo', 'adh-anbiya', 'adh-shamael'];
    } else if (hour >= 4 && hour < 11) {
      title = 'مختارات الصباح';
      ids = ['adh-sabah', 'quran-cairo', filo, kelma, 'eg-nogoum', 'quran-mix', qol];
    } else if (hour >= 11 && hour < 17) {
      title = 'مختارات النهار';
      ids = [saa, 'eg-9090', filo, 'her-drama', P.qahawi, 'cl-goodtime', 'eg-nogoum-mix'];
    } else if (hour >= 17 && hour < 22) {
      title = 'مختارات المساء';
      ids = ['adh-masa', P.alf, 'her-omkalthoum', P.qahawi, saa, 'her-tarab', 'cl-vinyl'];
    } else {
      title = 'مختارات السهرة';
      ids = ['her-omkalthoum', P.alf, 'her-tarab', P.omk, 'quran-khashea', 'cl-smooth', 'cl-swissjazz'];
    }
    const picks = [];
    if (day === 5 && hour >= 4 && hour < 19) picks.push({ surah: 18, name: 'سورة الكهف', sub: 'سُنّة يوم الجمعة', icon: 'book-open' });
    ids.filter(Boolean).forEach(id => {
      const it = App().itemById(id);
      if (!it || picks.some(p => p.id === id)) return;
      picks.push({
        id, name: it.name,
        sub: it.kind === 'video' ? `${it.source} • ${AR(it.count)} ${it.count > 2 && it.count <= 10 ? 'حلقات' : 'حلقة'}` : (it.subtitle || '').split(' • ')[0],
        icon: it.kind === 'video' ? 'library' : it.category === 'quran' || it.category === 'adhkar' ? 'book-open' : it.category === 'classics' ? 'disc-3' : it.category === 'heritage' ? 'landmark' : 'radio',
      });
    });
    return { title, picks: picks.slice(0, 8) };
  }
  let picksKey = '';
  function renderPicks(force) {
    const sec = $('picksSection'), row = $('picksRow');
    if (!sec || !row || !App()) return;
    const { title, picks } = picksNow();
    const key = title + picks.map(p => p.id || p.surah).join(',');
    if (!force && key === picksKey) return;
    picksKey = key;
    sec.classList.toggle('hidden', picks.length === 0);
    $('picksTitle').textContent = title;
    row.innerHTML = picks.map(p => `<button type="button" class="pick-card" ${p.surah ? `data-pick-surah="${p.surah}"` : `data-pick="${esc(p.id)}"`} aria-label="تشغيل ${esc(p.name)}">
        <span class="p-ico"><i data-lucide="${p.icon}" class="w-[18px] h-[18px]"></i></span>
        <span class="block text-xs font-extrabold text-white leading-snug line-clamp-2">${esc(p.name)}</span>
        <span class="block text-[10px] text-slate-300/80 truncate">${esc(p.sub)}</span></button>`).join('');
    icons();
  }
  function initRows() {
    const cr = $('continueRow'), pr = $('picksRow');
    if (cr) cr.addEventListener('click', (e) => { const b = e.target.closest('[data-cont]'); if (b) App().playById(b.getAttribute('data-cont')); });
    if (pr) pr.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick],[data-pick-surah]');
      if (!b) return;
      if (b.hasAttribute('data-pick-surah')) App().playSurah(Number(b.getAttribute('data-pick-surah')));
      else App().playById(b.getAttribute('data-pick'));
    });
    document.addEventListener('carapp:change', renderContinue);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { renderContinue(); renderPicks(false); } });
    setInterval(() => renderPicks(false), 10 * 60 * 1000);
    renderContinue(); renderPicks(true);
  }

  // ---------- الجولة التعريفية ----------
  const OB_STATIONS = ['quran-cairo', 'quran-abdulbasit', 'quran-minshawi', 'quran-hussary', 'adh-sabah', 'eg-nogoum', 'eg-9090', 'her-omkalthoum', 'her-tarab', 'her-drama', P.alf, 'cl-vinyl', 'cl-70s'];
  let obStep = 0;
  function obRender() {
    const body = $('onboardBody');
    const PT = window.PrayerTimesApp;
    if (obStep === 0) {
      const cities = PT ? PT.cities() : [];
      const cur = PT ? PT.city() : '';
      body.innerHTML = `
        <p class="text-[11px] font-bold banner-ink" style="color:var(--ink,#6ee7b7)">أهلاً بك</p>
        <h2 class="text-xl font-extrabold text-white mt-0.5">راديو ومشغل السيارة</h2>
        <p class="text-xs text-slate-300 mt-2 leading-relaxed">القرآن الكريم بالسورة، إذاعات مصر، الطرب والتراث، أرشيف ماسبيرو، وملفاتك الصوتية — في مكان واحد، مجاناً وبلا إعلانات.</p>
        ${PT ? `<label for="obCity" class="block text-xs font-bold text-slate-200 mt-4 mb-1.5">مدينتك (لمواقيت الصلاة وتنبيه الأذان)</label>
        <select id="obCity" class="w-full h-12 px-3 rounded-xl bg-[#0b1220] border border-slate-700 text-sm text-white">
          ${cur === 'gps' ? '<option value="gps" selected>موقعي الحالي</option>' : ''}
          <optgroup label="مصر">${cities.filter(c => c.egypt).map(c => `<option value="${c.key}" ${c.key === cur ? 'selected' : ''}>${c.name}</option>`).join('')}</optgroup>
          <optgroup label="الخليج">${cities.filter(c => !c.egypt).map(c => `<option value="${c.key}" ${c.key === cur ? 'selected' : ''}>${c.name}</option>`).join('')}</optgroup>
        </select>
        <button id="obGps" type="button" class="mt-2 w-full h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5"><i data-lucide="map-pin" class="w-4 h-4"></i><span>أو استخدم موقعي الحالي</span></button>
        <p class="text-[10px] text-slate-500 mt-2">تُحسب المواقيت على جهازك ولا يُرسل موقعك لأي جهة. يمكنك تغيير المدينة لاحقاً من القائمة.</p>` : ''}`;
      const sel = $('obCity');
      if (sel) sel.addEventListener('change', () => PT.setCity(sel.value));
      const gps = $('obGps');
      if (gps) gps.addEventListener('click', () => {
        gps.querySelector('span').textContent = 'جاري تحديد الموقع...';
        PT.useGps(ok => { gps.querySelector('span').textContent = ok ? 'تم استخدام موقعك الحالي ✓' : 'تعذر تحديد الموقع — اختر المدينة من القائمة'; });
      });
    } else if (obStep === 1) {
      const favs = App().favorites();
      body.innerHTML = `
        <h2 class="text-lg font-extrabold text-white">اختر ما تحب سماعه</h2>
        <p class="text-xs text-slate-300 mt-1.5 leading-relaxed">اختياراتك تظهر في «الأزرار السريعة» وفي وضع السيارة بأزرار كبيرة. يمكنك تعديلها في أي وقت بزر القلب.</p>
        <div id="obChips" class="flex flex-wrap gap-2 mt-4">
          ${OB_STATIONS.map(id => { const it = App().itemById(id); return it ? `<button type="button" data-ob-fav="${esc(id)}" aria-pressed="${favs.includes(id)}" class="ob-chip ${favs.includes(id) ? 'active' : ''}"><i data-lucide="${favs.includes(id) ? 'check' : 'heart'}" class="w-3.5 h-3.5"></i><span>${esc(it.name.replace(/ - القاهرة$/, ''))}</span></button>` : ''; }).join('')}
        </div>`;
      $('obChips').addEventListener('click', (e) => {
        const b = e.target.closest('[data-ob-fav]');
        if (!b) return;
        App().toggleFavorite(b.getAttribute('data-ob-fav'));
        obRender();
      });
    } else {
      body.innerHTML = `
        <h2 class="text-lg font-extrabold text-white flex items-center gap-2"><i data-lucide="car" class="w-6 h-6" style="color:var(--ink,#6ee7b7)"></i>وضع السيارة</h2>
        <ul class="mt-3 space-y-2.5 text-xs text-slate-200 leading-relaxed">
          <li class="flex gap-2.5"><span class="h-ico shrink-0 w-9 h-9 rounded-xl flex items-center justify-center" style="background:#0f172a;color:var(--ink,#6ee7b7)"><i data-lucide="zap" class="w-4 h-4"></i></span><span>أزرار كبيرة ومحطاتك المفضلة بضغطة واحدة، والشاشة لا تنطفئ أثناء القيادة.</span></li>
          <li class="flex gap-2.5"><span class="h-ico shrink-0 w-9 h-9 rounded-xl flex items-center justify-center" style="background:#0f172a;color:var(--ink,#6ee7b7)"><i data-lucide="skip-back" class="w-4 h-4"></i></span><span>اسحب يميناً أو يساراً للتنقل بين المحطات والسور دون النظر للشاشة.</span></li>
          <li class="flex gap-2.5"><span class="h-ico shrink-0 w-9 h-9 rounded-xl flex items-center justify-center" style="background:#0f172a;color:var(--ink,#6ee7b7)"><i data-lucide="mic" class="w-4 h-4"></i></span><span>قل: «شغّل إذاعة القرآن» أو «أم كلثوم» أو «التالي» بزر الأمر الصوتي (في المتصفحات الداعمة).</span></li>
          <li class="flex gap-2.5"><span class="h-ico shrink-0 w-9 h-9 rounded-xl flex items-center justify-center" style="background:#0f172a;color:var(--ink,#6ee7b7)"><i data-lucide="cloud-download" class="w-4 h-4"></i></span><span>نزّل السور بزر السحابة وأضف ملفاتك لتسمعها دون إنترنت، ويكمل المشغّل من حيث توقفت.</span></li>
          <li class="flex gap-2.5"><span class="h-ico shrink-0 w-9 h-9 rounded-xl flex items-center justify-center" style="background:#0f172a;color:var(--ink,#6ee7b7)"><i data-lucide="download" class="w-4 h-4"></i></span><span>ثبّت التطبيق على الشاشة الرئيسية من زر «تثبيت» أو من قائمة المتصفح «إضافة إلى الشاشة الرئيسية».</span></li>
        </ul>`;
    }
    $('onboardDots').innerHTML = [0, 1, 2].map(i => `<span class="ob-dot ${i === obStep ? 'active' : ''}"></span>`).join('');
    $('onboardNext').textContent = obStep === 2 ? 'ابدأ الاستماع' : 'التالي';
    icons();
  }
  function obClose() {
    store.set('car_onboarded', 1);
    $('onboardModal').classList.add('hidden');
  }
  function startOnboarding(manual) {
    if (!App() || !$('onboardModal')) return;
    obStep = 0;
    obRender();
    $('onboardModal').classList.remove('hidden');
    if (manual) $('onboardNext').focus();
  }
  function initOnboarding() {
    const modal = $('onboardModal');
    if (!modal) return;
    $('onboardNext').addEventListener('click', () => { if (obStep >= 2) obClose(); else { obStep++; obRender(); } });
    $('onboardSkip').addEventListener('click', obClose);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.classList.contains('hidden')) obClose(); });
    if (store.has('car_onboarded')) return;
    const q = new URLSearchParams(location.search);
    // مستخدم قديم لديه إعدادات، أو فتح من اختصار: لا نقاطعه
    const returning = ['car_audio_tab', 'car_prayer_settings', 'car_audio_resume', 'car_theme_settings', 'car_maspero_progress', 'car_audio_recent'].some(store.has);
    if (returning || q.get('play') || q.get('car')) { if (returning) store.set('car_onboarded', 1); return; }
    startOnboarding(false);
  }

  function init() {
    if (!App()) return;
    initMenu();
    initModals();
    initRows();
    initOnboarding();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.HomeUI = { renderContinue, renderPicks, startOnboarding, picksNow };
})();
