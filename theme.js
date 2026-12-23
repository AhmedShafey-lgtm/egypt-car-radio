/* ثيمات الأشهر الهجرية بروح مصرية — فانوس، خيامية، مآذن القاهرة، مشربية
 * التاريخ: تقويم أم القرى مع تعديل يدوي ±2 يوم ليطابق رؤية الهلال في مصر. */
(function () {
  'use strict';

  const store = {
    get(k, f) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch (e) { return f; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };
  const $ = id => document.getElementById(id);
  const AR = n => Number(n).toLocaleString('ar-EG', { useGrouping: false });

  // ---------- Hijri calendar ----------
  let numFmt;
  try { numFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }); }
  catch (e) { numFmt = new Intl.DateTimeFormat('en-u-ca-islamic-civil-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }); }
  let longFmt;
  try { longFmt = new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  catch (e) { longFmt = null; }

  const DAY = 864e5;
  // الثيمات مفاجأة مع دخول كل شهر: لا معاينة يدوية، ومن اختار شهراً سابقاً يعود للوضع التلقائي
  const settings = () => {
    const s = store.get('car_theme_settings', { mode: 'auto', offset: 0 });
    if (s.mode === 'manual') { s.mode = 'auto'; delete s.month; store.set('car_theme_settings', s); }
    return s;
  };
  function shifted(date) { return new Date(date.getTime() + (settings().offset || 0) * DAY); }
  function hijri(date) {
    const p = {};
    numFmt.formatToParts(shifted(date)).forEach(x => { if (x.type !== 'literal') p[x.type] = parseInt(x.value, 10); });
    return { d: p.day, m: p.month, y: p.year };
  }
  let simulated = null; // في المعاينة نحسب العدّ من اليوم المحاكى تقريبياً
  function daysUntil(m, d) {
    if (simulated) {
      const n = Math.round((((m - simulated.m + 12) % 12) * 29.53) + (d - simulated.d));
      return n > 0 ? n : n + 354;
    }
    const now = new Date();
    for (let i = 0; i < 400; i++) {
      const h = hijri(new Date(now.getTime() + i * DAY));
      if (h.m === m && h.d === d) return i;
    }
    return null;
  }
  function daysWord(n) {
    if (n === 1) return 'يوم واحد';
    if (n === 2) return 'يومان';
    if (n >= 3 && n <= 10) return `${AR(n)} أيام`;
    return `${AR(n)} يوماً`;
  }

  const MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];

  // ---------- Original SVG art (Egyptian motifs) ----------
  const svgUrl = s => `url("data:image/svg+xml;utf8,${encodeURIComponent(s)}")`;

  // شريط الخيامية: نقوش هندسية ملونة كأقمشة سرادقات رمضان في القاهرة
  function khayamiya(c) {
    return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="16" viewBox="0 0 48 16">
      <rect width="48" height="16" fill="${c[0]}"/>
      <path d="M0 8 L8 0 L16 8 L8 16Z" fill="${c[1]}"/><path d="M24 8 L32 0 L40 8 L32 16Z" fill="${c[2]}"/>
      <path d="M16 0 L24 8 L16 16 L20 8Z" fill="${c[3]}"/><path d="M40 0 L48 8 L40 16 L44 8Z" fill="${c[3]}"/>
      <circle cx="8" cy="8" r="2.2" fill="${c[3]}"/><circle cx="32" cy="8" r="2.2" fill="${c[1]}"/>
      <path d="M0 0H48M0 16H48" stroke="${c[3]}" stroke-width="1.5"/></svg>`);
  }
  // نجمة ثمانية (الطبق النجمي) — خلفية الصفحة
  function starTile(color) {
    return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none" stroke="${color}" stroke-width="1">
      <rect x="18" y="18" width="28" height="28"/><rect x="18" y="18" width="28" height="28" transform="rotate(45 32 32)"/>
      <circle cx="32" cy="32" r="6"/><path d="M0 0L18 18M64 0L46 18M0 64L18 46M64 64L46 46"/></svg>`);
  }
  // مشربية — شبكة خشبية دائرية
  function mashrabiyaTile(color) {
    return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="${color}" stroke-width="1">
      <circle cx="14" cy="14" r="5"/><path d="M14 0V9M14 19V28M0 14H9M19 14H28"/><circle cx="0" cy="0" r="3"/><circle cx="28" cy="0" r="3"/><circle cx="0" cy="28" r="3"/><circle cx="28" cy="28" r="3"/></svg>`);
  }

  // فانوس رمضان المصري (زجاج ملون وإطار نحاسي)
  function fanous(glass, size, delay) {
    const id = 'g' + Math.random().toString(36).slice(2, 7);
    return `<svg class="fanous" style="width:${size}px;animation-delay:${delay}s" viewBox="0 0 60 130" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs><radialGradient id="${id}" cx="50%" cy="55%" r="60%"><stop offset="0" stop-color="#fff7d6"/><stop offset=".45" stop-color="#ffd166" stop-opacity=".9"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/></radialGradient></defs>
      <line x1="30" y1="0" x2="30" y2="16" stroke="#c99a2e" stroke-width="1.5"/>
      <circle cx="30" cy="19" r="4" fill="none" stroke="#f2c14e" stroke-width="2"/>
      <path d="M17 38 Q30 16 43 38Z" fill="#e0a82e"/><path d="M22 38 Q30 24 38 38Z" fill="#f6d36b"/>
      <rect x="14" y="37" width="32" height="4" rx="1.5" fill="#b9861f"/>
      <path d="M16 41 L44 41 L48 76 L12 76Z" fill="${glass[0]}"/>
      <path d="M24 41 L36 41 L38 76 L22 76Z" fill="${glass[1]}"/>
      <ellipse cx="30" cy="60" rx="17" ry="19" fill="url(#${id})"/>
      <path d="M16 41 L12 76M24 41 L22 76M36 41 L38 76M44 41 L48 76" stroke="#b9861f" stroke-width="1.6"/>
      <path d="M14 52 H46 M13 64 H47" stroke="#b9861f" stroke-width="1" opacity=".7"/>
      <path d="M12 76 L48 76 L41 87 L19 87Z" fill="#d49a26"/>
      <path d="M19 87 L41 87 L30 106Z" fill="#f2c14e"/><path d="M24 87 L36 87 L30 99Z" fill="${glass[2]}"/>
      <circle cx="30" cy="110" r="3" fill="#f2c14e"/></svg>`;
  }
  // هلال ونجمة
  function crescent(color, size) {
    return `<svg style="width:${size}px" viewBox="0 0 64 64" aria-hidden="true"><path d="M40 6a26 26 0 1 0 18 44A22 22 0 1 1 40 6z" fill="${color}"/><path d="M50 14l2 5 5 .5-4 3.5 1.2 5-4.2-2.7-4.2 2.7 1.2-5-4-3.5 5-.5z" fill="${color}"/></svg>`;
  }
  // أفق القاهرة: قباب ومآذن مملوكية
  function cairoSkyline(color) {
    const minaret = (x, h) => `<rect x="${x}" y="${120 - h}" width="9" height="${h}"/><rect x="${x - 2}" y="${120 - h * 0.62}" width="13" height="3"/><rect x="${x - 2}" y="${120 - h * 0.86}" width="13" height="3"/><rect x="${x + 1.5}" y="${120 - h - 14}" width="6" height="14"/><ellipse cx="${x + 4.5}" cy="${120 - h - 16}" rx="5" ry="6"/><rect x="${x + 4}" y="${120 - h - 30}" width="1" height="9"/>`;
    const dome = (cx, r, base) => `<rect x="${cx - r}" y="${120 - base}" width="${r * 2}" height="${base}"/><path d="M${cx - r} ${120 - base} A${r} ${r * 1.1} 0 0 1 ${cx + r} ${120 - base}Z"/><rect x="${cx - 0.6}" y="${120 - base - r * 1.1 - 10}" width="1.2" height="10"/>`;
    return `<svg viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" style="width:100%;height:100%" aria-hidden="true"><g fill="${color}">
      ${minaret(30, 70)}${dome(80, 26, 30)}${minaret(120, 88)}${dome(175, 34, 26)}${minaret(225, 64)}${dome(270, 20, 34)}${minaret(310, 92)}${dome(355, 28, 28)}
      <rect x="0" y="108" width="400" height="12"/></g></svg>`;
  }
  // فلوكة على النيل
  function felucca(color) {
    return `<svg viewBox="0 0 120 90" style="width:100%;height:100%" aria-hidden="true"><g fill="${color}">
      <path d="M58 6 L60 6 L60 66 L58 66Z"/><path d="M60 8 L98 62 L60 62Z"/><path d="M58 14 L30 58 L58 58Z" opacity=".7"/>
      <path d="M22 66 L100 66 L90 76 L32 76Z"/></g>
      <path d="M0 82 Q15 78 30 82 T60 82 T90 82 T120 82" stroke="${color}" stroke-width="2" fill="none" opacity=".6"/></svg>`;
  }
  // عروسة المولد: مروحة ملونة بطراز الحلوى المصرية
  function mawlidDoll() {
    const cols = ['#e11d48', '#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#f43f5e', '#facc15'];
    let fan = '';
    for (let i = 0; i < 7; i++) {
      const a1 = -150 + i * 17, a2 = a1 + 17, r = 46;
      const p = (a) => [60 + r * Math.cos(a * Math.PI / 180), 64 - r * Math.sin(-a * Math.PI / 180)];
      const [x1, y1] = p(a1), [x2, y2] = p(a2);
      fan += `<path d="M60 64 L${x1.toFixed(1)} ${y1.toFixed(1)} A${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}Z" fill="${cols[i]}"/>`;
    }
    return `<svg viewBox="0 0 120 120" style="width:100%;height:100%" aria-hidden="true">${fan}
      <path d="M44 66 L76 66 L84 112 L36 112Z" fill="#f9a8d4"/><path d="M44 80 H76 M42 94 H78" stroke="#fff" stroke-width="3" opacity=".8"/>
      <circle cx="60" cy="46" r="13" fill="#fde68a"/><path d="M47 44 Q60 26 73 44" fill="#e11d48"/>
      <circle cx="55" cy="47" r="1.6" fill="#7c2d12"/><circle cx="65" cy="47" r="1.6" fill="#7c2d12"/></svg>`;
  }
  // كحك العيد
  function kahk() {
    const one = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#f3dfb9"/><circle cx="${cx}" cy="${cy}" r="${r * 0.72}" fill="none" stroke="#d6b27a" stroke-width="2" stroke-dasharray="3 3"/><circle cx="${cx}" cy="${cy}" r="${r * 0.3}" fill="#e8c992"/>`;
    return `<svg viewBox="0 0 120 120" style="width:100%;height:100%" aria-hidden="true">
      <ellipse cx="60" cy="96" rx="54" ry="12" fill="#ffffff" opacity=".15"/>${one(36, 78, 18)}${one(78, 74, 20)}${one(58, 52, 16)}
      <g fill="#fff" opacity=".85"><circle cx="30" cy="70" r="1.4"/><circle cx="82" cy="64" r="1.4"/><circle cx="60" cy="46" r="1.2"/><circle cx="72" cy="84" r="1.2"/></g>
      <g transform="translate(92 6)"><ellipse cx="10" cy="12" rx="9" ry="11" fill="#f472b6"/><path d="M10 23 Q8 34 12 44" stroke="#fff" fill="none"/></g>
      <g transform="translate(6 2)"><ellipse cx="10" cy="12" rx="9" ry="11" fill="#22d3ee"/><path d="M10 23 Q12 34 8 44" stroke="#fff" fill="none"/></g></svg>`;
  }
  // الكعبة المشرفة (رسم بسيط)
  function kaaba() {
    return `<svg viewBox="0 0 120 120" style="width:100%;height:100%" aria-hidden="true">
      <path d="M20 40 L60 26 L100 40 L100 100 L60 112 L20 100Z" fill="#111827"/><path d="M60 26 L60 112" stroke="#000" stroke-width="1"/>
      <path d="M20 52 L60 39 L100 52 L100 60 L60 47 L20 60Z" fill="#d4a53a"/><rect x="66" y="72" width="12" height="22" fill="#d4a53a" opacity=".9"/></svg>`;
  }

  // ---------- Month themes ----------
  // acc: الأزرار، acc2: التدرج، ink: النصوص المميزة، bg: خلفية الصفحة
  const T = (o) => Object.assign({ pattern: 'star', decor: 'skyline', strip: ['#7f1d1d', '#1d4ed8', '#047857', '#fbbf24'] }, o);
  const THEMES = {
    1: T({ key: 'nile', name: 'محرم — نيل وعام جديد', acc: '#0284c7', acc2: '#0d9488', ink: '#7dd3fc', bg: '#07131f', decor: 'felucca', strip: ['#0c4a6e', '#0ea5e9', '#14b8a6', '#fde68a'] }),
    2: T({ key: 'azhar', name: 'صفر — أخضر الأزهر', acc: '#15803d', acc2: '#0f766e', ink: '#86efac', bg: '#08140f', pattern: 'mashrabiya' }),
    3: T({ key: 'mawlid', name: 'ربيع الأول — المولد النبوي', acc: '#db2777', acc2: '#d97706', ink: '#fbcfe8', bg: '#160a14', decor: 'doll', strip: ['#be185d', '#f59e0b', '#10b981', '#fdf2f8'] }),
    4: T({ key: 'turquoise', name: 'ربيع الآخر — فيروز فاطمي', acc: '#0891b2', acc2: '#0e7490', ink: '#67e8f9', bg: '#061417' }),
    5: T({ key: 'mashrabiya', name: 'جمادى الأولى — مشربية', acc: '#b45309', acc2: '#92400e', ink: '#fcd34d', bg: '#140d07', pattern: 'mashrabiya', strip: ['#78350f', '#b45309', '#fbbf24', '#fef3c7'] }),
    6: T({ key: 'copper', name: 'جمادى الآخرة — نحاس خان الخليلي', acc: '#c2410c', acc2: '#9a3412', ink: '#fdba74', bg: '#150c08', pattern: 'mashrabiya' }),
    7: T({ key: 'isra', name: 'رجب — ليلة الإسراء', acc: '#7c3aed', acc2: '#4338ca', ink: '#c4b5fd', bg: '#0c0a1d', decor: 'crescent', strip: ['#312e81', '#7c3aed', '#facc15', '#e0e7ff'] }),
    8: T({ key: 'shaban', name: 'شعبان — استعداد لرمضان', acc: '#0d9488', acc2: '#b45309', ink: '#fcd34d', bg: '#0a1215', decor: 'lantern1' }),
    9: T({ key: 'ramadan', name: 'رمضان — فوانيس وخيامية', acc: '#d97706', acc2: '#b91c1c', ink: '#fcd34d', bg: '#0a0d22', decor: 'lanterns', strip: ['#b91c1c', '#1e40af', '#15803d', '#fbbf24'] }),
    10: T({ key: 'eid', name: 'شوال — كحك العيد', acc: '#0ea5a4', acc2: '#db2777', ink: '#99f6e4', bg: '#071518', decor: 'kahk', strip: ['#0f766e', '#ec4899', '#facc15', '#ecfeff'] }),
    11: T({ key: 'desert', name: 'ذو القعدة — شهر حرام', acc: '#a16207', acc2: '#0f766e', ink: '#fde68a', bg: '#12100a' }),
    12: T({ key: 'hajj', name: 'ذو الحجة — الحج والأضحى', acc: '#b45309', acc2: '#166534', ink: '#fde68a', bg: '#0d0f0b', decor: 'kaaba', strip: ['#111827', '#d4a53a', '#166534', '#fef3c7'] }),
  };

  // ---------- Season messages (التبشير والمناسبات) ----------
  function seasonFor(h, preview) {
    const m = h.m, d = h.d;
    const chips = [];
    let kicker = `${AR(d)} ${MONTHS[m - 1]} ${AR(h.y)} هـ`;
    let title = '', text = '', big = false, khatma = false;
    const count = (mm, dd, label) => { const n = daysUntil(mm, dd); if (n !== null && n > 0) chips.push(`${label} بعد ${daysWord(n)}`); return n; };

    if (m === 9) {
      big = true; khatma = true;
      title = d === 1 ? 'أهلاً بالشهر الكريم' : 'رمضان كريم';
      text = `اليوم ${AR(d)} من رمضان — كل سنة وأنت طيب`;
      if (d >= 21) {
        text = `العشر الأواخر • اليوم ${AR(d)} من رمضان`;
        if (d % 2 === 1) chips.push('ليلة وترية — تحرَّ ليلة القدر');
        if (d === 27) title = 'ليلة السابع والعشرين';
      }
      if (d >= 20) count(10, 1, 'عيد الفطر');
    } else if (m === 8) {
      big = true;
      title = 'رمضان على الأبواب';
      const n = daysUntil(9, 1);
      text = n !== null ? `باقي ${daysWord(n)} على أول أيام الشهر الكريم` : 'استعد لاستقبال الشهر الكريم';
      if (d === 15) chips.push('ليلة النصف من شعبان');
    } else if (m === 7) {
      title = 'رجب شهر الله الحرام';
      if (d === 27) { title = 'ذكرى الإسراء والمعراج'; big = true; }
      else if (d < 27) count(7, 27, 'الإسراء والمعراج');
      const n = daysUntil(9, 1);
      text = n !== null ? `بشرى: رمضان بعد ${daysWord(n)} — بلّغنا اللهم رمضان` : '';
    } else if (m === 10 && d <= 3) {
      big = true; title = 'عيد فطر سعيد'; text = 'كل سنة وأنتم طيبين — تقبّل الله منا ومنكم';
    } else if (m === 10) {
      title = 'شهر شوال'; text = 'صيام ست من شوال';
    } else if (m === 11) {
      title = 'ذو القعدة — شهر حرام';
      const n = daysUntil(12, 10); text = n !== null ? `عيد الأضحى بعد ${daysWord(n)}` : '';
    } else if (m === 12) {
      if (d <= 8) { title = 'العشر من ذي الحجة'; text = 'خير أيام الدنيا'; count(12, 9, 'يوم عرفة'); big = true; }
      else if (d === 9) { title = 'يوم عرفة'; text = 'خير الدعاء دعاء يوم عرفة'; big = true; }
      else if (d <= 13) { title = 'عيد أضحى مبارك'; text = 'كل سنة وأنتم طيبين — أيام التشريق'; big = true; }
      else { title = 'ذو الحجة'; const n = daysUntil(1, 1); text = n !== null ? `العام الهجري الجديد بعد ${daysWord(n)}` : ''; }
    } else if (m === 1) {
      if (d === 1) { title = 'عام هجري سعيد'; text = `أهلاً بعام ${AR(h.y)} هـ`; big = true; }
      else if (d === 10) { title = 'يوم عاشوراء'; text = 'صيام يوم عاشوراء'; big = true; }
      else { title = 'شهر الله المحرم'; if (d < 10) count(1, 10, 'عاشوراء'); }
    } else if (m === 3) {
      if (d === 12) { title = 'المولد النبوي الشريف'; text = 'اللهم صلِّ وسلم على سيدنا محمد'; big = true; }
      else { title = 'ربيع الأول — شهر المولد'; if (d < 12) { const n = daysUntil(3, 12); text = n !== null ? `المولد النبوي بعد ${daysWord(n)}` : ''; } }
    } else if (m === 2) {
      title = 'شهر صفر'; const n = daysUntil(3, 12); text = n !== null ? `المولد النبوي بعد ${daysWord(n)}` : '';
    } else {
      title = `شهر ${MONTHS[m - 1]}`;
      const n = daysUntil(9, 1); if (n !== null) text = `رمضان بعد ${daysWord(n)}`;
    }
    if (preview) kicker = `معاينة ثيم ${MONTHS[m - 1]}`;
    return { kicker, title, text, chips, big, khatma };
  }

  // ---------- Khatma (ختمة رمضان) ----------
  const khatmaKey = y => `car_khatma_${y}`;
  function khatmaList(y) { return store.get(khatmaKey(y), []); }

  // ---------- Apply ----------
  let current = null;
  function contextNow() {
    const s = settings();
    const real = hijri(new Date());
    const qs = new URLSearchParams(location.search).get('hijri'); // للتجربة: ?hijri=9-27
    if (qs && /^\d{1,2}-\d{1,2}$/.test(qs)) { const [mm, dd] = qs.split('-').map(Number); return { h: { m: mm, d: dd, y: real.y }, preview: true }; }
    return { h: real, preview: false, real };
  }

  function apply() {
    const s = settings();
    const body = document.body;
    if (s.mode === 'off') {
      body.classList.remove('themed'); body.removeAttribute('data-theme');
      ['seasonBanner', 'themeStrip'].forEach(id => { const el = $(id); if (el) el.classList.add('hidden'); });
      const cs = $('carSeason'); if (cs) cs.innerHTML = '';
      const hd = $('heroDecor'); if (hd) hd.innerHTML = '';
      updateHeaderDate();
      current = null;
      afterApply();
      return;
    }
    const ctx = contextNow();
    const th = THEMES[ctx.h.m] || THEMES[1];
    current = { th, ctx };
    const root = document.documentElement.style;
    root.setProperty('--acc', th.acc);
    root.setProperty('--acc2', th.acc2);
    root.setProperty('--ink', th.ink);
    root.setProperty('--page-bg', th.bg);
    root.setProperty('--acc-soft', th.acc + '33');
    root.setProperty('--pattern', th.pattern === 'mashrabiya' ? mashrabiyaTile(th.ink) : starTile(th.ink));
    root.setProperty('--khayamiya', khayamiya(th.strip));
    body.classList.add('themed');
    body.setAttribute('data-theme', th.key);
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', th.bg);

    const strip = $('themeStrip'); if (strip) strip.classList.remove('hidden');
    const hd = $('heroDecor'); if (hd) hd.innerHTML = cairoSkyline(th.ink);
    renderBanner(th, ctx);
    updateHeaderDate();
    afterApply();
  }
  function afterApply() {
    if (window.PrayerTimesApp) window.PrayerTimesApp.refresh();
    if (window.CarApp && window.CarApp.refreshArt) window.CarApp.refreshArt();
  }

  function decorFor(th) {
    switch (th.decor) {
      case 'lanterns': {
        const w = window.innerWidth < 640 ? [30, 42, 26] : [44, 60, 38];
        return `<div class="lantern-row">${fanous(['#b91c1c', '#facc15', '#15803d'], w[0], 0)}${fanous(['#1d4ed8', '#fb923c', '#b91c1c'], w[1], .6)}${fanous(['#15803d', '#fde047', '#1d4ed8'], w[2], 1.2)}</div>`;
      }
      case 'lantern1': return `<div class="lantern-row">${fanous(['#0f766e', '#facc15', '#b91c1c'], 58, 0)}</div>`;
      case 'crescent': return `<div class="decor-box">${crescent(th.ink, 72)}</div>`;
      case 'felucca': return `<div class="decor-box">${felucca(th.ink)}</div>`;
      case 'doll': return `<div class="decor-box">${mawlidDoll()}</div>`;
      case 'kahk': return `<div class="decor-box">${kahk()}</div>`;
      case 'kaaba': return `<div class="decor-box">${kaaba()}</div>`;
      default: return `<div class="decor-box skyline-mini">${cairoSkyline(th.ink)}</div>`;
    }
  }

  function renderBanner(th, ctx) {
    const el = $('seasonBanner');
    if (!el) return;
    simulated = ctx.preview ? ctx.h : null;
    const s = seasonFor(ctx.h, ctx.preview);
    simulated = null;
    el.classList.remove('hidden');
    el.classList.toggle('banner-big', s.big);
    $('bannerDecor').innerHTML = decorFor(th);
    $('bannerKicker').textContent = s.kicker;
    $('bannerTitle').textContent = s.title;
    $('bannerText').textContent = s.text;
    $('bannerText').classList.toggle('hidden', !s.text);
    const eidDays = (ctx.h.m === 10 && ctx.h.d <= 3) || (ctx.h.m === 12 && ctx.h.d >= 9 && ctx.h.d <= 13);
    $('bannerChips').innerHTML = s.chips.map(c => `<span class="banner-chip">${c}</span>`).join('') +
      (eidDays ? '<button type="button" data-banner-play="adh-eid" class="banner-chip banner-play">▶ تكبيرات العيد</button>' : '') +
      (ctx.h.m === 9 ? '<button type="button" data-banner-play="quran-cairo" class="banner-chip banner-play">▶ إذاعة القرآن الكريم</button>' : '');
    $('bannerChips').querySelectorAll('[data-banner-play]').forEach(b => b.addEventListener('click', () => window.CarApp && window.CarApp.playById(b.getAttribute('data-banner-play'))));
    const kb = $('khatmaBox');
    if (s.khatma) {
      const done = khatmaList(ctx.h.y);
      const pct = Math.round(done.length / 114 * 100);
      kb.classList.remove('hidden');
      $('khatmaText').textContent = done.length ? `ختمتك في رمضان: ${AR(done.length)} من ${AR(114)} سورة` : 'ابدأ ختمتك: استمع للسور بالترتيب ويُحسب تقدمك تلقائياً';
      $('khatmaBar').style.width = pct + '%';
    } else {
      kb.classList.add('hidden');
    }
    const car = $('carSeason');
    if (car) {
      const lamp = (th.decor === 'lanterns' || th.decor === 'lantern1') ? fanous(['#b91c1c', '#facc15', '#15803d'], 34, 0) : crescent(th.ink, 26);
      car.innerHTML = `${lamp}<span class="car-season-title">${s.title}</span>${th.decor === 'lanterns' ? fanous(['#1d4ed8', '#fb923c', '#b91c1c'], 34, .8) : ''}`;
    }
  }

  function updateHeaderDate() {
    const el = $('headerSub');
    if (!el) return;
    try {
      el.textContent = longFmt ? longFmt.format(shifted(new Date())) : `${AR(hijri(new Date()).d)} ${MONTHS[hijri(new Date()).m - 1]}`;
    } catch (e) { /* keep default */ }
  }

  // ---------- Settings modal ----------
  function renderSettings() {
    const s = settings();
    const grid = $('themeGrid');
    const opt = (val, label, sw) => {
      const active = val === s.mode;
      return `<button type="button" data-theme-opt="${val}" class="theme-opt ${active ? 'active' : ''}">
        ${sw ? `<span class="theme-swatch" style="background:linear-gradient(135deg,${sw[0]},${sw[1]})"></span>` : ''}<span>${label}</span></button>`;
    };
    const cur = THEMES[hijri(new Date()).m] || THEMES[1];
    grid.innerHTML = opt('auto', 'تلقائي — يتغير مع دخول كل شهر هجري', [cur.acc, cur.acc2]) +
      opt('off', 'كلاسيكي بدون ثيم', ['#10b981', '#0d9488']);
    grid.querySelectorAll('[data-theme-opt]').forEach(b => b.addEventListener('click', () => {
      const v = b.getAttribute('data-theme-opt');
      const ns = settings();
      ns.mode = v === 'off' ? 'off' : 'auto';
      store.set('car_theme_settings', ns);
      renderSettings(); apply();
    }));
    $('offsetLabel').textContent = s.offset === 0 ? 'بدون تعديل' : (s.offset > 0 ? `+${AR(s.offset)} يوم` : `${AR(s.offset)} يوم`);
    $('offsetPreview').textContent = longFmt ? longFmt.format(shifted(new Date())) : '';
  }
  function changeOffset(delta) {
    const s = settings();
    s.offset = Math.max(-2, Math.min(2, (s.offset || 0) + delta));
    store.set('car_theme_settings', s);
    renderSettings(); apply();
  }

  // ---------- Public API ----------
  window.HijriTheme = {
    apply,
    today: () => contextNow().h,   // التاريخ الهجري الحالي (يعمل حتى مع الثيم الكلاسيكي)
    current: () => current,
    surahDone(n) {
      const h = hijri(new Date());
      if (h.m !== 9) return;
      const list = khatmaList(h.y);
      if (!list.includes(n)) {
        list.push(n);
        store.set(khatmaKey(h.y), list);
        apply();
        if (list.length === 114) alert('ما شاء الله! أتممت ختمة القرآن الكريم في رمضان. تقبّل الله منك');
      }
    },
    nextKhatmaSurah() {
      const h = hijri(new Date());
      const list = khatmaList(h.y);
      for (let i = 1; i <= 114; i++) if (!list.includes(i)) return i;
      return 1;
    },
  };

  function init() {
    apply();
    const btn = $('themeBtn');
    if (btn) btn.addEventListener('click', () => { renderSettings(); $('themeModal').classList.remove('hidden'); });
    const close = $('closeThemeModal');
    if (close) close.addEventListener('click', () => $('themeModal').classList.add('hidden'));
    const minus = $('offsetMinus'), plus = $('offsetPlus');
    if (minus) minus.addEventListener('click', () => changeOffset(-1));
    if (plus) plus.addEventListener('click', () => changeOffset(1));
    const kbtn = $('khatmaContinue');
    if (kbtn) kbtn.addEventListener('click', () => { if (window.CarApp) window.CarApp.playSurah(window.HijriTheme.nextKhatmaSurah()); });
    // تحديث عند منتصف الليل أو العودة للتطبيق
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') apply(); });
    setInterval(apply, 30 * 60 * 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
