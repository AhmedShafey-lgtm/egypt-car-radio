/* مواقيت الصلاة والإفطار والسحور وتنبيه الأذان
 * الحساب محلي على الجهاز (مكتبة adhan، رخصة MIT) — طريقة الهيئة المصرية العامة للمساحة لمدن مصر،
 * وأم القرى لمدن السعودية، ورابطة العالم الإسلامي لغيرها. */
(function () {
  'use strict';
  if (!window.adhan) return;
  const A = window.adhan;
  const store = {
    get(k, f) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch (e) { return f; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };
  const $ = id => document.getElementById(id);
  const AR = n => Number(n).toLocaleString('ar-EG', { useGrouping: false });

  const EG = 'Africa/Cairo';
  const CITIES = [
    ['cairo', 'القاهرة', 30.0444, 31.2357, EG], ['giza', 'الجيزة', 30.0131, 31.2089, EG], ['alex', 'الإسكندرية', 31.2001, 29.9187, EG],
    ['mansoura', 'المنصورة', 31.0409, 31.3785, EG], ['tanta', 'طنطا', 30.7865, 31.0004, EG], ['zagazig', 'الزقازيق', 30.5877, 31.502, EG],
    ['damietta', 'دمياط', 31.4165, 31.8133, EG], ['portsaid', 'بورسعيد', 31.2653, 32.3019, EG], ['ismailia', 'الإسماعيلية', 30.5965, 32.2715, EG],
    ['suez', 'السويس', 29.9668, 32.5498, EG], ['benha', 'بنها', 30.4659, 31.1848, EG], ['shebin', 'شبين الكوم', 30.5503, 31.0106, EG],
    ['kafr', 'كفر الشيخ', 31.1107, 30.9388, EG], ['damanhur', 'دمنهور', 31.0341, 30.4682, EG], ['fayoum', 'الفيوم', 29.3084, 30.8428, EG],
    ['benisuef', 'بني سويف', 29.0661, 31.0994, EG], ['minya', 'المنيا', 28.0871, 30.7618, EG], ['assiut', 'أسيوط', 27.181, 31.1837, EG],
    ['sohag', 'سوهاج', 26.5591, 31.6957, EG], ['qena', 'قنا', 26.1551, 32.716, EG], ['luxor', 'الأقصر', 25.6872, 32.6396, EG],
    ['aswan', 'أسوان', 24.0889, 32.8998, EG], ['hurghada', 'الغردقة', 27.2579, 33.8116, EG], ['sharm', 'شرم الشيخ', 27.9158, 34.33, EG],
    ['matrouh', 'مرسى مطروح', 31.3543, 27.2373, EG], ['arish', 'العريش', 31.1316, 33.7984, EG],
    ['riyadh', 'الرياض', 24.7136, 46.6753, 'Asia/Riyadh'], ['jeddah', 'جدة', 21.4858, 39.1925, 'Asia/Riyadh'], ['makkah', 'مكة المكرمة', 21.3891, 39.8579, 'Asia/Riyadh'],
    ['madinah', 'المدينة المنورة', 24.5247, 39.5692, 'Asia/Riyadh'], ['dammam', 'الدمام', 26.4207, 50.0888, 'Asia/Riyadh'],
    ['kuwait', 'الكويت', 29.3759, 47.9774, 'Asia/Kuwait'], ['dubai', 'دبي', 25.2048, 55.2708, 'Asia/Dubai'], ['abudhabi', 'أبوظبي', 24.4539, 54.3773, 'Asia/Dubai'],
    ['doha', 'الدوحة', 25.2854, 51.531, 'Asia/Qatar'], ['muscat', 'مسقط', 23.588, 58.3829, 'Asia/Muscat'],
  ].map(([key, name, lat, lng, tz]) => ({ key, name, lat, lng, tz }));

  const NAMES = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
  const ORDER = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

  function defaultCity() {
    const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '');
    const c = CITIES.find(x => x.tz === tz && tz !== EG);
    return tz === EG ? 'cairo' : (c ? c.key : 'cairo');
  }
  const settings = () => Object.assign({ city: defaultCity(), gps: null, onAdhan: 'duck', notify: false, open: false }, store.get('car_prayer_settings', {}));
  const save = s => store.set('car_prayer_settings', s);

  function place() {
    const s = settings();
    if (s.city === 'gps' && s.gps) {
      return { name: 'موقعي', lat: s.gps.lat, lng: s.gps.lng, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, method: methodFor(s.gps.lat, s.gps.lng, null) };
    }
    const c = CITIES.find(x => x.key === s.city) || CITIES[0];
    return Object.assign({}, c, { method: methodFor(c.lat, c.lng, c.tz) });
  }
  function methodFor(lat, lng, tz) {
    if (tz === EG || (lat > 22 && lat < 31.7 && lng > 24.7 && lng < 36.9)) return 'Egyptian';
    if (tz === 'Asia/Riyadh' || (lat > 16 && lat < 32.2 && lng > 34.5 && lng < 55.7)) return 'UmmAlQura';
    if (tz === 'Asia/Dubai') return 'Dubai';
    if (tz === 'Asia/Qatar') return 'Qatar';
    if (tz === 'Asia/Kuwait') return 'Kuwait';
    return 'MuslimWorldLeague';
  }
  function timesFor(date, p) {
    const params = A.CalculationMethod[p.method] ? A.CalculationMethod[p.method]() : A.CalculationMethod.Egyptian();
    params.madhab = A.Madhab.Shafi;
    return new A.PrayerTimes(new A.Coordinates(p.lat, p.lng), date, params);
  }
  const fmtTime = (d, tz) => d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit', timeZone: tz });
  function untilText(ms) {
    const m = Math.max(0, Math.round(ms / 60000));
    if (m < 1) return 'الآن';
    if (m < 60) return `بعد ${AR(m)} دقيقة`;
    const h = Math.floor(m / 60), r = m % 60;
    return `بعد ${AR(h)} س${r ? ` و${AR(r)} د` : ''}`;
  }

  // ---------- State ----------
  let today = null, tomorrow = null, lastDayKey = '', p = null;
  function compute() {
    p = place();
    const now = new Date();
    const key = now.toDateString() + p.lat + p.lng + p.method;
    if (key !== lastDayKey) {
      today = timesFor(now, p);
      tomorrow = timesFor(new Date(now.getTime() + 864e5), p);
      lastDayKey = key;
    }
  }
  function nextPrayer() {
    const now = Date.now();
    for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) if (today[k].getTime() > now) return { key: k, at: today[k] };
    return { key: 'fajr', at: tomorrow.fajr };
  }
  const isRamadan = () => !!(window.HijriTheme && window.HijriTheme.today && window.HijriTheme.today().m === 9);

  // ---------- Render ----------
  function render() {
    const card = $('prayerCard');
    if (!card) return;
    compute();
    const s = settings();
    const nx = nextPrayer();
    const now = Date.now();
    $('prayerPlace').textContent = `مواقيت الصلاة • ${p.name}`;
    $('prayerNext').innerHTML = `<span>${NAMES[nx.key]}</span> <span class="tabular-nums">${fmtTime(nx.at, p.tz)}</span> <span class="prayer-until">${untilText(nx.at - now)}</span>`;

    // رمضان: الإفطار والسحور
    const rb = $('ramadanTimes');
    if (isRamadan()) {
      const iftar = today.maghrib.getTime() > now ? today.maghrib : tomorrow.maghrib;
      const fajrNext = today.fajr.getTime() > now ? today.fajr : tomorrow.fajr;
      const imsak = new Date(fajrNext.getTime() - 10 * 60000);
      rb.classList.remove('hidden');
      $('iftarTime').textContent = fmtTime(iftar, p.tz);
      $('iftarUntil').textContent = untilText(iftar - now);
      $('suhoorTime').textContent = fmtTime(imsak, p.tz);
      $('suhoorUntil').textContent = `الفجر ${fmtTime(fajrNext, p.tz)}`;
      const cs = $('carIftar');
      if (cs) { cs.textContent = `الإفطار ${untilText(iftar - now)} • الإمساك ${fmtTime(imsak, p.tz)}`; cs.classList.remove('hidden'); }
    } else {
      rb.classList.add('hidden');
      const cs = $('carIftar'); if (cs) cs.classList.add('hidden');
    }

    $('prayerGrid').classList.toggle('hidden', !s.open);
    $('prayerGrid').innerHTML = ORDER.map(k => {
      const active = k === nx.key;
      return `<div class="prayer-cell ${active ? 'active' : ''}"><span class="text-[10px] font-bold">${NAMES[k]}</span><span class="text-xs font-extrabold tabular-nums">${fmtTime(today[k], p.tz)}</span></div>`;
    }).join('');
    const chev = $('prayerExpandIcon'); if (chev) chev.style.transform = s.open ? 'rotate(180deg)' : '';

    // أذكار حسب الوقت
    const chips = [];
    if (now >= today.fajr.getTime() && now < today.sunrise.getTime() + 3 * 3600e3) chips.push(['adh-sabah', 'أذكار الصباح']);
    if (now >= today.asr.getTime() && now < today.isha.getTime() + 2 * 3600e3) chips.push(['adh-masa', 'أذكار المساء']);
    $('adhkarChips').innerHTML = chips.map(([id, t]) => `<button type="button" data-adhkar="${id}" class="adhkar-chip"><i data-lucide="play" class="w-3 h-3"></i>${t}</button>`).join('');
    $('adhkarChips').querySelectorAll('[data-adhkar]').forEach(b => b.addEventListener('click', () => window.CarApp && window.CarApp.playById(b.getAttribute('data-adhkar'))));
    if (window.lucide) lucide.createIcons();
  }

  // ---------- Adhan handling ----------
  const fired = new Set();
  let restoreTimer = null;
  function checkAdhan() {
    compute();
    const now = Date.now();
    for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      const t = today[k].getTime();
      const id = today[k].toISOString() + k;
      if (now >= t && now - t < 90000 && !fired.has(id)) { fired.add(id); onAdhan(k); }
    }
  }
  function onAdhan(k) {
    const s = settings();
    const label = k === 'maghrib' && isRamadan() ? 'حان موعد أذان المغرب — إفطاراً شهياً' : `حان الآن موعد أذان ${NAMES[k]}`;
    $('adhanText').textContent = `${label} • ${p.name}`;
    $('adhanAlert').classList.remove('hidden');
    const audio = document.getElementById('audioEl');
    const playing = audio && !audio.paused;
    const videoPlaying = window.Maspero && window.Maspero.isPlaying();
    if (videoPlaying && s.onAdhan !== 'none') {
      window.Maspero.pause();
      clearTimeout(restoreTimer);
      restoreTimer = setTimeout(() => { if (window.CarApp) window.CarApp.resume(); }, 4 * 60000);
    }
    if (playing && s.onAdhan !== 'none') {
      const cur = window.CarApp && window.CarApp.current();
      const isQuranRadio = cur && cur.id === 'quran-cairo';
      if (!isQuranRadio) {
        const prev = audio.volume;
        audio.volume = 0.15;
        const volumeWorks = Math.abs(audio.volume - 0.15) < 0.01; // آيفون لا يسمح بتغيير مستوى الصوت
        if (s.onAdhan === 'pause' || !volumeWorks) {
          audio.volume = prev;
          audio.pause();
          clearTimeout(restoreTimer);
          restoreTimer = setTimeout(() => { if (window.CarApp) window.CarApp.resume(); }, 4 * 60000);
        } else {
          clearTimeout(restoreTimer);
          restoreTimer = setTimeout(() => { audio.volume = prev; }, 4 * 60000);
        }
      }
    }
    if (s.notify && document.visibilityState !== 'visible' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        navigator.serviceWorker.getRegistration().then(reg => {
          const opts = { body: p.name, icon: './icon-192.png', badge: './icon-192.png', tag: 'adhan-' + k, lang: 'ar', dir: 'rtl' };
          if (reg) reg.showNotification(label, opts); else new Notification(label, opts);
        });
      } catch (e) { /* ignore */ }
    }
    setTimeout(() => $('adhanAlert').classList.add('hidden'), 5 * 60000);
  }

  // ---------- Settings modal ----------
  function renderSettings() {
    const s = settings();
    const sel = $('citySelect');
    const eg = CITIES.filter(c => c.tz === EG), other = CITIES.filter(c => c.tz !== EG);
    sel.innerHTML = `${s.gps ? `<option value="gps" ${s.city === 'gps' ? 'selected' : ''}>موقعي الحالي</option>` : ''}
      <optgroup label="مصر">${eg.map(c => `<option value="${c.key}" ${s.city === c.key ? 'selected' : ''}>${c.name}</option>`).join('')}</optgroup>
      <optgroup label="الخليج">${other.map(c => `<option value="${c.key}" ${s.city === c.key ? 'selected' : ''}>${c.name}</option>`).join('')}</optgroup>`;
    document.querySelectorAll('[data-onadhan]').forEach(b => b.classList.toggle('active', b.getAttribute('data-onadhan') === s.onAdhan));
    $('notifyBtn').textContent = s.notify && 'Notification' in window && Notification.permission === 'granted' ? 'الإشعارات مفعّلة' : 'تفعيل إشعار الأذان';
    compute();
    const methodName = { Egyptian: 'الهيئة المصرية العامة للمساحة', UmmAlQura: 'أم القرى', MuslimWorldLeague: 'رابطة العالم الإسلامي', Dubai: 'دبي', Qatar: 'قطر', Kuwait: 'الكويت' }[p.method] || p.method;
    $('methodInfo').textContent = `طريقة الحساب: ${methodName} • المذهب الشافعي في العصر`;
  }

  function init() {
    if (!$('prayerCard')) return;
    $('prayerCard').classList.remove('hidden');
    render();
    checkAdhan();
    setInterval(() => { render(); checkAdhan(); }, 20000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { render(); checkAdhan(); } });

    $('prayerExpandBtn').addEventListener('click', () => { const s = settings(); s.open = !s.open; save(s); render(); });
    $('prayerSettingsBtn').addEventListener('click', () => { renderSettings(); $('prayerModal').classList.remove('hidden'); });
    $('closePrayerModal').addEventListener('click', () => $('prayerModal').classList.add('hidden'));
    $('citySelect').addEventListener('change', (e) => { const s = settings(); s.city = e.target.value; save(s); lastDayKey = ''; renderSettings(); render(); });
    $('gpsBtn').addEventListener('click', () => {
      if (!navigator.geolocation) return;
      $('gpsBtn').textContent = 'جاري تحديد الموقع...';
      navigator.geolocation.getCurrentPosition((pos) => {
        const s = settings();
        s.gps = { lat: +pos.coords.latitude.toFixed(3), lng: +pos.coords.longitude.toFixed(3) };
        s.city = 'gps'; save(s); lastDayKey = '';
        $('gpsBtn').textContent = 'تم استخدام موقعك';
        renderSettings(); render();
      }, () => { $('gpsBtn').textContent = 'تعذر تحديد الموقع — اختر المدينة'; }, { timeout: 15000, maximumAge: 3600e3 });
    });
    document.querySelectorAll('[data-onadhan]').forEach(b => b.addEventListener('click', () => { const s = settings(); s.onAdhan = b.getAttribute('data-onadhan'); save(s); renderSettings(); }));
    $('notifyBtn').addEventListener('click', async () => {
      if (!('Notification' in window)) { $('notifyBtn').textContent = 'الإشعارات غير مدعومة على هذا الجهاز'; return; }
      const perm = await Notification.requestPermission();
      const s = settings(); s.notify = perm === 'granted'; save(s); renderSettings();
    });
    $('adhanCloseBtn').addEventListener('click', () => $('adhanAlert').classList.add('hidden'));
    $('adhanRadioBtn').addEventListener('click', () => { $('adhanAlert').classList.add('hidden'); if (window.CarApp) window.CarApp.playById('quran-cairo'); });
  }

  window.PrayerTimesApp = {
    cities: () => CITIES.map(c => ({ key: c.key, name: c.name, egypt: c.tz === EG })),
    city: () => settings().city,
    setCity(key) { if (key !== 'gps' && !CITIES.some(c => c.key === key)) return; const s = settings(); s.city = key; save(s); lastDayKey = ''; render(); },
    useGps(done) {
      if (!navigator.geolocation) { if (done) done(false); return; }
      navigator.geolocation.getCurrentPosition((pos) => {
        const s = settings();
        s.gps = { lat: +pos.coords.latitude.toFixed(3), lng: +pos.coords.longitude.toFixed(3) };
        s.city = 'gps'; save(s); lastDayKey = ''; render();
        if (done) done(true);
      }, () => { if (done) done(false); }, { timeout: 15000, maximumAge: 3600e3 });
    },
    openSettings: () => { renderSettings(); $('prayerModal').classList.remove('hidden'); },
    next() { compute(); const n = nextPrayer(); return { name: NAMES[n.key], time: fmtTime(n.at, p.tz), until: untilText(n.at - Date.now()), city: p.name }; },
    refresh: () => render(),
    _testAdhan: (k) => { compute(); onAdhan(k); },
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
