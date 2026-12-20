/* الأوامر الصوتية بالعربية المصرية — مثال: "شغّل إذاعة القرآن"، "سورة الكهف"، "التالي"، "وقّف"، "الصلاة الجاية" */
(function () {
  'use strict';
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const $ = id => document.getElementById(id);
  const buttons = () => document.querySelectorAll('[data-voice-btn]');
  if (!SR) { document.addEventListener('DOMContentLoaded', () => buttons().forEach(b => b.classList.add('hidden'))); buttons().forEach(b => b.classList.add('hidden')); return; }

  // توحيد الكتابة العربية للمطابقة
  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[^\u0621-\u064A a-z0-9]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  const STOP = new Set(['شغل', 'شغلي', 'شغللي', 'افتح', 'افتحلي', 'عايز', 'عاوز', 'اسمع', 'اذاعه', 'راديو', 'محطه', 'من', 'على', 'علي', 'لو', 'سمحت', 'يا', 'ال', 'الشيخ', 'fm', 'اف', 'ام']);
  const tokens = s => norm(s).split(' ').map(w => w.replace(/^ال/, '')).filter(w => w && !STOP.has(w));

  function bestMatch(query, items) {
    const q = tokens(query);
    if (!q.length) return null;
    let best = null, bestScore = 0;
    for (const it of items) {
      const t = tokens(it.name + ' ' + (it.subtitle || ''));
      let score = 0;
      for (const w of q) {
        if (t.includes(w)) score += 2;
        else if (w.length > 2 && t.some(x => x.startsWith(w) || (w.startsWith(x) && x.length > 2))) score += 1;
      }
      const s = score / q.length;
      if (s > bestScore) { bestScore = s; best = it; }
    }
    return bestScore >= 1 ? best : null;
  }

  function say(text) {
    try {
      if (!('speechSynthesis' in window)) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ar-EG';
      const v = speechSynthesis.getVoices().find(x => /^ar/i.test(x.lang));
      if (v) u.voice = v;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { /* ignore */ }
  }
  function feedback(text, speak) {
    const el = $('voiceStatus');
    if (el) { el.textContent = text; el.classList.remove('hidden'); clearTimeout(feedback.t); feedback.t = setTimeout(() => el.classList.add('hidden'), 4000); }
    if (speak) say(text);
  }

  function handle(alternatives) {
    const App = window.CarApp;
    if (!App) return;
    const heard = alternatives[0] || '';
    const n = norm(heard);
    const has = (...w) => w.some(x => n.includes(norm(x)));

    if (has('التالي', 'اللي بعده', 'بعدها', 'بعده', 'غير')) { App.next(); return feedback('التالي'); }
    if (has('السابق', 'اللي قبله', 'قبلها', 'قبله', 'ارجع')) { App.prev(); return feedback('السابق'); }
    if (has('وقف', 'اوقف', 'ايقاف', 'استوب', 'اسكت', 'كفايه')) { App.pause(); return feedback('تم الإيقاف'); }
    if (has('الصلاه الجايه', 'الاذان', 'الصلاه', 'مواقيت', 'الفطار', 'الافطار')) {
      const P = window.PrayerTimesApp && window.PrayerTimesApp.next();
      return feedback(P ? `${P.name} ${P.until}، الساعة ${P.time}` : 'المواقيت غير متاحة', true);
    }
    if (has('اذكار الصباح')) { App.playById('adh-sabah'); return feedback('أذكار الصباح'); }
    if (has('اذكار المسا')) { App.playById('adh-masa'); return feedback('أذكار المساء'); }

    // سورة ...
    for (const alt of alternatives) {
      const a = norm(alt);
      const m = a.match(/سوره\s+(.+)/);
      if (!m) continue;
      const target = m[1].replace(/^ال/, '').trim();
      const names = App.surahNames.map(x => norm(x).replace(/^ال/, ''));
      let idx = names.findIndex(x => x === target);
      if (idx < 0) idx = names.findIndex(x => target.startsWith(x) || x.startsWith(target));
      if (idx >= 0) { App.playSurah(idx + 1); return feedback(`سورة ${App.surahNames[idx]}`); }
    }
    if (has('شغل', 'كمل', 'تشغيل') && tokens(heard).length === 0) { App.resume(); return feedback('تشغيل'); }

    // اسم محطة أو ملف
    for (const alt of alternatives) {
      const it = bestMatch(alt, App.allItems());
      if (it) { App.playById(it.id); return feedback(`تشغيل: ${it.name}`); }
    }
    feedback(`لم أفهم: "${heard}" — جرّب: شغّل إذاعة القرآن، سورة يس، التالي، وقّف`);
  }

  let rec = null, listening = false;
  function start() {
    if (listening) { try { rec.stop(); } catch (e) { /* ignore */ } return; }
    rec = new SR();
    rec.lang = 'ar-EG';
    rec.interimResults = false;
    rec.maxAlternatives = 4;
    rec.onstart = () => { listening = true; buttons().forEach(b => b.classList.add('listening')); feedback('أنا سامعك... قل اسم الإذاعة أو السورة'); };
    rec.onend = () => { listening = false; buttons().forEach(b => b.classList.remove('listening')); };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') feedback('اسمح للتطبيق باستخدام الميكروفون من إعدادات المتصفح');
      else if (e.error === 'no-speech') feedback('لم أسمع شيئاً، حاول مرة أخرى');
      else if (e.error === 'network') feedback('الأوامر الصوتية تحتاج اتصالاً بالإنترنت');
    };
    rec.onresult = (e) => {
      const r = e.results[0];
      const alts = []; for (let i = 0; i < r.length; i++) alts.push(r[i].transcript);
      handle(alts);
    };
    try { rec.start(); } catch (e) { feedback('تعذر تشغيل الميكروفون'); }
  }

  function init() { buttons().forEach(b => { b.classList.remove('hidden'); b.addEventListener('click', start); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.VoiceCommands = { handle, norm, bestMatch };
})();
