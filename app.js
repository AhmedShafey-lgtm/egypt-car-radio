/* راديو ومشغل السيارة — الإصدار 4.1.2
 * كل التشغيل يتم داخل التطبيق: لا روابط تفتح متصفحاً خارجياً. */
(function () {
  'use strict';

  // ---------- Storage helpers ----------
  function safeGet(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function safeSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* quota / private mode */ }
  }

  // ---------- IndexedDB (local files + downloaded surahs) ----------
  const DB = (() => {
    let dbp = null;
    function open() {
      if (dbp) return dbp;
      dbp = new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) { reject(new Error('no-idb')); return; }
        const req = indexedDB.open('car-radio-db', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('tracks')) db.createObjectStore('tracks', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('offline')) db.createObjectStore('offline', { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return dbp;
    }
    function run(store, mode, fn) {
      return open().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const st = tx.objectStore(store);
        const req = fn(st);
        tx.oncomplete = () => resolve(req && req.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }));
    }
    return {
      put: (store, val) => run(store, 'readwrite', st => st.put(val)),
      get: (store, id) => run(store, 'readonly', st => st.get(id)),
      del: (store, id) => run(store, 'readwrite', st => st.delete(id)),
      all: (store) => run(store, 'readonly', st => st.getAll()),
    };
  })();

  // ---------- Stream URL filter ----------
  // يقبل فقط بثاً صوتياً مباشراً عبر HTTPS يشغّله عنصر الصوت داخل التطبيق
  function isDirectStreamUrl(rawUrl) {
    if (!rawUrl || !rawUrl.startsWith('https://')) return false;
    let u;
    try { u = new URL(rawUrl); } catch (e) { return false; }
    const path = u.pathname.toLowerCase();
    if (/\.(m3u8?|pls|asx|xspf|ram|html?|php|aspx?)$/.test(path)) return false;
    if (/(youtube\.com|youtu\.be|facebook\.com|tunein\.com|play\.google\.com|apps\.apple\.com|tinyurl\.com|bit\.ly)$/i.test(u.hostname)) return false;
    return true;
  }

  // ---------- Built-in stations (روابط مجرّبة) ----------
  const S = (id, name, subtitle, category, url, backup) => ({ id, name, subtitle, category, url, backup, isLive: true, kind: 'station' });
  const BUILTIN_STATIONS = [
    // القرآن الكريم
    S('quran-cairo', 'إذاعة القرآن الكريم - القاهرة', 'بث مباشر 24 ساعة • 98.2 FM', 'quran', 'https://stream.radiojar.com/8s5u5tpdtwzuv', 'https://radio.xecod.com/station/quran-cairo'),
    S('quran-abdulbasit', 'الشيخ عبد الباسط عبد الصمد', 'إذاعة متواصلة • مجود', 'quran', 'https://radio.xecod.com/station/abdulbasit'),
    S('quran-minshawi', 'الشيخ محمد صديق المنشاوي', 'إذاعة متواصلة', 'quran', 'https://radio.xecod.com/station/alminshawi'),
    S('quran-mustafa-ismail', 'الشيخ مصطفى إسماعيل', 'إذاعة متواصلة', 'quran', 'https://qurango.net/radio/mustafa_ismail'),
    S('quran-hussary', 'الشيخ محمود خليل الحصري', 'حفص عن عاصم • مرتل', 'quran', 'https://qurango.net/radio/mahmoud_khalil_alhussary', 'https://backup.qurango.net/radio/mahmoud_khalil_alhussary'),
    S('quran-banna', 'الشيخ محمود علي البنا (مجود)', 'إذاعة قرآنية متواصلة', 'quran', 'https://qurango.net/radio/mahmoud_ali__albanna_mojawwad', 'https://radio.xecod.com/station/albanna'),
    S('quran-afasy', 'الشيخ مشاري العفاسي', 'تلاوات على مدار الساعة', 'quran', 'https://qurango.net/radio/mishary_alafasi'),
    S('quran-tablawi', 'الشيخ محمد محمود الطبلاوي', 'إذاعة متواصلة', 'quran', 'https://backup.qurango.net/radio/mohammad_altablaway', 'https://qurango.net/radio/mohammad_altablaway'),
    S('quran-abdulbasit-murattal', 'الشيخ عبد الباسط عبد الصمد (مرتل)', 'إذاعة متواصلة • مرتل', 'quran', 'https://backup.qurango.net/radio/abdulbasit_abdulsamad'),
    S('quran-minshawi-mujawwad', 'الشيخ محمد صديق المنشاوي (مجود)', 'إذاعة متواصلة • المصحف المجود', 'quran', 'https://backup.qurango.net/radio/mohammed_siddiq_alminshawi_mojawwad'),
    S('quran-hussary-mujawwad', 'الشيخ محمود خليل الحصري (مجود)', 'إذاعة متواصلة • المصحف المجود', 'quran', 'https://backup.qurango.net/radio/mahmoud_khalil_alhussary_mojawwad'),
    S('quran-naina', 'الشيخ أحمد نعينع', 'إذاعة متواصلة', 'quran', 'https://backup.qurango.net/radio/ahmad_nauina'),
    S('quran-jibreel', 'الشيخ محمد جبريل', 'إذاعة متواصلة', 'quran', 'https://backup.qurango.net/radio/mohammed_jibreel'),
    S('quran-hajjaj', 'الشيخ علي حجاج السويسي', 'إذاعة متواصلة', 'quran', 'https://backup.qurango.net/radio/ali_hajjaj_alsouasi'),
    S('quran-tarabulsi', 'الشيخ أحمد خضر الطرابلسي', 'بث قرآني مباشر', 'quran', 'https://backup.qurango.net/radio/ahmad_khader_altarabulsi'),
    S('quran-mix', 'تلاوات متنوعة لمختلف القراء', 'إذاعة عامة على مدار الساعة', 'quran', 'https://backup.qurango.net/radio/mix', 'https://qurango.net/radio/mix'),
    S('quran-khashea', 'تلاوات خاشعة', 'مختارات مؤثرة', 'quran', 'https://backup.qurango.net/radio/salma'),
    S('quran-baqarah', 'سورة البقرة', 'تلاوة متواصلة لعدد من القراء', 'quran', 'https://backup.qurango.net/radio/albaqarah'),
    S('quran-sakeenah', 'آيات السكينة', 'تلاوة متواصلة', 'quran', 'https://backup.qurango.net/radio/sakeenah'),
    S('quran-saudi', 'إذاعة القرآن الكريم - السعودية', 'بث مباشر من الرياض', 'quran', 'https://stream.radiojar.com/0tpy1h0kxtzuv'),
    // أذكار وروحانيات
    S('adh-sabah', 'أذكار الصباح', 'تُتلى بعد الفجر حتى الضحى', 'adhkar', 'https://backup.qurango.net/radio/athkar_sabah', 'https://qurango.net/radio/athkar_sabah'),
    S('adh-masa', 'أذكار المساء', 'تُتلى بعد العصر حتى العشاء', 'adhkar', 'https://backup.qurango.net/radio/athkar_masa', 'https://qurango.net/radio/athkar_masa'),
    S('adh-roqiah', 'الرقية الشرعية', 'آيات وأدعية متواصلة', 'adhkar', 'https://backup.qurango.net/radio/roqiah'),
    S('adh-eid', 'تكبيرات العيد', 'الله أكبر الله أكبر ولله الحمد', 'adhkar', 'https://backup.qurango.net/radio/eid'),
    S('adh-sira', 'في ظلال السيرة النبوية', 'حلقات متواصلة عن سيرة النبي ﷺ', 'adhkar', 'https://backup.qurango.net/radio/fi_zilal_alsiyra'),
    S('adh-tabari', 'تفسير القرآن الكريم', 'الخلاصة من تفسير الطبري', 'adhkar', 'https://backup.qurango.net/radio/tabri'),
    S('adh-anbiya', 'قصص الأنبياء', 'حلقات متواصلة', 'adhkar', 'https://backup.qurango.net/radio/alanbiya', 'https://qurango.net/radio/alanbiya'),
    S('adh-sahabah', 'صور من حياة الصحابة', 'سير الصحابة والتابعين', 'adhkar', 'https://backup.qurango.net/radio/sahabah'),
    S('adh-riyad', 'رياض الصالحين', 'أحاديث نبوية مشروحة', 'adhkar', 'https://backup.qurango.net/radio/riyad'),
    S('adh-shamael', 'الشمائل المحمدية', 'صفات النبي ﷺ وأخلاقه', 'adhkar', 'https://backup.qurango.net/radio/shmaeel'),
    S('adh-sira-short', 'المختصر في السيرة النبوية', 'حلقات متواصلة', 'adhkar', 'https://backup.qurango.net/radio/almukhtasar_fi_alsiyra'),
    S('adh-ramadan', 'فضل شهر رمضان', 'دروس ومواعظ رمضانية', 'adhkar', 'https://backup.qurango.net/radio/ramadan'),
    // إذاعات مصر
    S('eg-nogoum', 'نجوم إف إم - القاهرة', 'Nogoum FM • 100.6', 'radio', 'https://stream.zeno.fm/z803g250uchvv'),
    S('eg-nogoum-mix', 'نجوم ميكس', 'أغاني مصرية متواصلة', 'radio', 'https://stream.zeno.fm/0ms1g2tgr18uv'),
    S('eg-9090', 'راديو 9090', 'إف إم مصر', 'radio', 'https://9090streaming.mobtada.com/9090FMEGYPT'),
    S('eg-mix', 'ميكس إف إم 87.8', 'Mix FM', 'radio', 'https://stream-29.zeno.fm/na3vpvn10qruv', 'https://stream.zeno.fm/na3vpvn10qruv'),
    S('eg-hits', 'راديو هيتس 88.2', 'Radio Hits • القاهرة', 'radio', 'https://radiohits882.radioca.st/;'),
    S('eg-wayak', 'راديو وياك', 'Radiowayak', 'radio', 'https://work.radiowayak.org/listen/live/live.mp3'),
    S('eg-gowaya', 'راديو جوّايا', 'Gowaya Radio', 'radio', 'https://radio.gowayaband.com/live.mp3'),
    S('eg-sotak', 'راديو صوتك', 'Radio Sotak', 'radio', 'https://radio.radiosotak.com/sotak_128'),
    S('eg-onsport', 'أون سبورت إف إم', 'On Sport FM • رياضة', 'radio', 'https://carina.streamerr.co:2020/stream/OnSportFM'),
    S('eg-90s', 'ناينتيز إف إم', '90s FM • أغاني التسعينات', 'radio', 'https://eu1.fastcast4u.com/proxy/prontofm?mp=/1'),
    S('ar-bbc', 'بي بي سي عربي', 'BBC Arabic • أخبار', 'radio', 'https://stream.live.vc.bbcmedia.co.uk/bbc_arabic_radio'),
    // تراث وطرب
    S('her-omkalthoum', 'إذاعة أم كلثوم', 'كوكب الشرق • حفلات وأغانٍ متواصلة', 'heritage', 'https://stream.zeno.fm/zsgrfxg71s8uv'),
    S('her-fairuz', 'إذاعة فيروز', 'أغاني فيروز والرحابنة', 'heritage', 'https://stream.zeno.fm/xkhnk4vee18uv'),
    S('her-tarab', 'إذاعة طرب', 'Tarab Radio • الطرب العربي الأصيل', 'heritage', 'https://stream.zeno.fm/fy8achbq97zuv'),
    S('her-medina-tarab', 'مدينة إف إم - طرب', 'Medina FM Tarab', 'heritage', 'https://medinatarab.ice.infomaniak.ch/medinatarab-128.mp3'),
    S('her-medi1-tarab', 'ميدي 1 - طرب', 'Medi1 Tarab', 'heritage', 'https://cdn.live.easybroadcast.io/medi1radio/Tarab'),
    S('her-sawt-tarab', 'صوت الغد - طرب', 'Sawt El Ghad Tarab', 'heritage', 'https://sawtelghad.org:7007/;'),
    S('her-mosaique-tarab', 'موزاييك إف إم - طرب', 'Mosaïque FM Tarab', 'heritage', 'https://radio.mosaiquefm.net/mosatarab'),
    S('her-zaman', 'زمان إف إم', 'أغاني الزمن الجميل • الإذاعة الجزائرية', 'heritage', 'https://webradio2.tda.dz:8001/Zamen_64K.mp3'),
    S('her-drama', 'دراما إذاعية', 'مسلسلات وتمثيليات إذاعية', 'heritage', 'https://stream.zeno.fm/egynebf171zuv.acc', 'https://stream.zeno.fm/opiql9xeo7etv'),
    S('her-quran-mustafa', 'تلاوات الشيخ مصطفى إسماعيل', 'من كنوز دولة التلاوة المصرية', 'heritage', 'https://qurango.net/radio/mustafa_ismail'),
    // كلاسيكيات أجنبية
    S('cl-vinyl', 'Classic Vinyl HD', 'Crooners & standards • Sinatra, Nat King Cole', 'classics', 'https://icecast.walmradio.com:8443/classic'),
    S('cl-crooner', 'Crooner Radio', 'Aznavour, Dean Martin, Matt Monro', 'classics', 'https://direct.croonerradio.fr/croonerradio-midfi.mp3'),
    S('cl-60s', '60s Hits', 'أغاني الستينات', 'classics', 'https://0n-60s.radionetz.de/0n-60s.mp3'),
    S('cl-70s', '70s Hits', 'أغاني السبعينات', 'classics', 'https://0n-70s.radionetz.de/0n-70s.mp3'),
    S('cl-181-70s', '181.FM Super 70s', 'Classic 70s', 'classics', 'https://listen.181fm.com/181-70s_128k.mp3'),
    S('cl-oldies', 'Oldies Radio', 'Golden oldies', 'classics', 'https://0n-oldies.radionetz.de/0n-oldies.mp3', 'https://1a-oldies.radionetz.de/1a-oldies.mp3'),
    S('cl-love', 'LOVE Radio 70s-90s', 'Only love songs', 'classics', 'https://loveradio.streamingmedia.it/england'),
    S('cl-heart', '181.FM The Heart', 'Love songs & ballads', 'classics', 'https://listen.181fm.com/181-heart_128k.mp3'),
    S('cl-gold', 'Gold UK', 'Greatest hits of all time', 'classics', 'https://media-ssl.musicradio.com/GoldMP3'),
    S('cl-classic21-60s', 'Classic 21 - 60s', 'RTBF • Sixties', 'classics', 'https://radios.rtbf.be/wr-c21-60-128.mp3'),
    S('cl-soul', 'Soul Radio Classics', 'Classic soul', 'classics', 'https://listen.soulradio.uk/uk'),
    S('cl-sinatra', 'Ella Radio - Sinatra Style', 'Swing & crooners', 'classics', 'https://stream.ella-radio.de/ella-sinatra-style/mp3-192/'),
    S('cl-50s', '50s Hits', 'أغاني الخمسينات', 'classics', 'https://0n-50s.radionetz.de/0n-50s.mp3'),
    S('cl-80s', '80s Hits', 'أغاني الثمانينات', 'classics', 'https://0n-80s.radionetz.de/0n-80s.mp3'),
    S('cl-goodtime', '181.FM Good Time Oldies', '50s, 60s & 70s', 'classics', 'https://listen.181fm.com/181-goodtime_128k.mp3'),
    S('cl-beatles', '181.FM Beatles', 'The Beatles 24/7', 'classics', 'https://listen.181fm.com/181-beatles_128k.mp3'),
    S('cl-mellow', '181.FM Mellow Gold', 'Soft 70s & 80s', 'classics', 'https://listen.181fm.com/181-mellow_128k.mp3'),
    S('cl-181-80s', '181.FM Awesome 80s', 'Classic 80s', 'classics', 'https://listen.181fm.com/181-awesome80s_128k.mp3'),
    S('cl-heart70s', 'Heart 70s', 'Non-stop 70s feel good', 'classics', 'https://media-ssl.musicradio.com/Heart70s'),
    S('cl-heart80s', 'Heart 80s', 'Non-stop 80s feel good', 'classics', 'https://media-ssl.musicradio.com/Heart80s'),
    S('cl-smooth', 'Smooth Radio', 'Relaxing classics', 'classics', 'https://media-ssl.musicradio.com/SmoothUK'),
    S('cl-classic21-70s', 'Classic 21 - 70s', 'RTBF • Seventies', 'classics', 'https://radios.rtbf.be/wr-c21-70-128.mp3'),
    S('cl-classic21-80s', 'Classic 21 - 80s', 'RTBF • Eighties', 'classics', 'https://radios.rtbf.be/wr-c21-80-128.mp3'),
    S('cl-chanson', 'Nostalgie Chansons Françaises', 'Aznavour, Piaf, Dalida', 'classics', 'https://streaming.nrjaudio.fm/ou3ci9uizv6i'),
    S('cl-paradise-mellow', 'Radio Paradise - Mellow', 'Eclectic mellow mix', 'classics', 'https://stream.radioparadise.com/mellow-128'),
    S('cl-swissjazz', 'Radio Swiss Jazz', 'Jazz, soul & blues', 'classics', 'https://stream.srg-ssr.ch/m/rsj/mp3_128'),
    S('cl-swissclassic', 'Radio Swiss Classic', 'موسيقى كلاسيكية', 'classics', 'https://stream.srg-ssr.ch/m/rsc_de/mp3_128'),
    S('cl-classicfm', 'Classic FM', 'موسيقى كلاسيكية • UK', 'classics', 'https://media-ssl.musicradio.com/ClassicFM'),
  ];

  // ---------- Quran (mp3quran.net) ----------
  const SURAH_NAMES = 'الفاتحة,البقرة,آل عمران,النساء,المائدة,الأنعام,الأعراف,الأنفال,التوبة,يونس,هود,يوسف,الرعد,إبراهيم,الحجر,النحل,الإسراء,الكهف,مريم,طه,الأنبياء,الحج,المؤمنون,النور,الفرقان,الشعراء,النمل,القصص,العنكبوت,الروم,لقمان,السجدة,الأحزاب,سبأ,فاطر,يس,الصافات,ص,الزمر,غافر,فصلت,الشورى,الزخرف,الدخان,الجاثية,الأحقاف,محمد,الفتح,الحجرات,ق,الذاريات,الطور,النجم,القمر,الرحمن,الواقعة,الحديد,المجادلة,الحشر,الممتحنة,الصف,الجمعة,المنافقون,التغابن,الطلاق,التحريم,الملك,القلم,الحاقة,المعارج,نوح,الجن,المزمل,المدثر,القيامة,الإنسان,المرسلات,النبأ,النازعات,عبس,التكوير,الانفطار,المطففين,الانشقاق,البروج,الطارق,الأعلى,الغاشية,الفجر,البلد,الشمس,الليل,الضحى,الشرح,التين,العلق,القدر,البينة,الزلزلة,العاديات,القارعة,التكاثر,العصر,الهمزة,الفيل,قريش,الماعون,الكوثر,الكافرون,النصر,المسد,الإخلاص,الفلق,الناس'.split(',');
  const ALL = null;
  const C = 'https://cdn.mp3quran.net/audio/';
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const MOSHAFS = [
    { id: 118, reciter: 'محمود خليل الحصري', name: 'مرتل', server: C + 'mahmoud-husary/r1/', list: ALL },
    { id: 119, reciter: 'محمود خليل الحصري', name: 'المصحف المجود', server: C + 'mahmoud-husary/r2/', list: ALL },
    { id: 332, reciter: 'محمود خليل الحصري', name: 'المصحف المعلم', server: C + 'mahmoud-husary/r6/', list: ALL },
    { id: 120, reciter: 'محمود خليل الحصري', name: 'ورش عن نافع', server: C + 'mahmoud-husary/r3/', list: ALL },
    { id: 270, reciter: 'محمود خليل الحصري', name: 'قالون عن نافع', server: C + 'mahmoud-husary/r5/', list: ALL },
    { id: 269, reciter: 'محمود خليل الحصري', name: 'الدوري عن أبي عمرو', server: C + 'mahmoud-husary/r4/', list: ALL },
    { id: 51, reciter: 'عبد الباسط عبد الصمد', name: 'المصحف المجود', server: C + 'abdulbasit-abdulsamad/r1/', list: ALL },
    { id: 53, reciter: 'عبد الباسط عبد الصمد', name: 'مرتل', server: C + 'abdulbasit-abdulsamad/r3/', list: ALL },
    { id: 52, reciter: 'عبد الباسط عبد الصمد', name: 'ورش عن نافع', server: C + 'abdulbasit-abdulsamad/r2/', list: ALL },
    { id: 112, reciter: 'محمد صديق المنشاوي', name: 'مرتل', server: C + 'muhammad-minshawi/r1/', list: ALL },
    { id: 113, reciter: 'محمد صديق المنشاوي', name: 'المصحف المجود', server: C + 'muhammad-minshawi/r2/', list: ALL },
    { id: 114, reciter: 'محمد صديق المنشاوي', name: 'المصحف المعلم', server: C + 'muhammad-minshawi/r3/', list: ALL },
    { id: 10924, reciter: 'محمد صديق المنشاوي', name: 'تسجيل 1967م', server: C + 'muhammad-minshawi/r4/', list: ALL },
    { id: 125, reciter: 'مصطفى إسماعيل', name: 'مرتل', server: C + 'mustafa-ismail/r1/', list: ALL },
    { id: 288, reciter: 'مصطفى إسماعيل', name: 'المصحف المجود', server: C + 'mustafa-ismail/r2/', list: ALL },
    { id: 121, reciter: 'محمود علي البنا', name: 'مرتل', server: C + 'mahmoud-banna/r1/', list: ALL },
    { id: 122, reciter: 'محمود علي البنا', name: 'المصحف المجود', server: C + 'mahmoud-banna/r2/', list: ALL },
    { id: 106, reciter: 'محمد محمود الطبلاوي', name: 'مرتل', server: C + 'muhammad-tablawi/r1/', list: ALL },
    { id: 10912, reciter: 'محمد محمود الطبلاوي', name: 'المصحف المجود', server: C + 'muhammad-tablawi/r2/', list: ALL },
    { id: 241, reciter: 'محمد رفعت', name: 'تسجيلات نادرة (31 سورة)', server: C + 'muhammad-refaat/r1/', list: [1,10,11,12,17,18,19,20,48,54,55,56,69,72,73,75,76,77,78,79,81,82,83,85,86,87,88,89,96,98,100] },
    { id: 37, reciter: 'شعبان الصياد', name: 'مرتل (65 سورة)', server: C + 'shaban-sayyad/r1/', list: [2,3,4,5,6,7,9,10,11,12,13,16,17,19,20,21,22,24,26,27,28,29,32,33,35,38,40,41,42,43,45,46,47,52,53,54,59,60,67,68,69,77,78,79,80,81,82,87,88,89,90,91,92,94,95,96,97,98,99,100,101,102,103,104,105] },
    { id: 9, reciter: 'أحمد نعينع', name: 'مرتل', server: C + 'ahmad-naina/r1/', list: ALL },
    { id: 111, reciter: 'محمد جبريل', name: 'مرتل', server: C + 'muhammad-jibreel/r1/', list: ALL },
    { id: 77, reciter: 'علي حجاج السويسي', name: 'مرتل', server: C + 'ali-souissi/r1/', list: ALL },
    { id: 277, reciter: 'محمود عبد الحكم', name: 'مرتل', server: C + 'mahmoud-abdulhakam/r1/', list: ALL },
    { id: 15, reciter: 'العشري عمران', name: 'مرتل', server: C + 'ashri-omran/r1/', list: range(1, 64).concat(range(66, 114)) },
    { id: 289, reciter: 'أحمد عيسى المعصراوي', name: 'مرتل', server: C + 'ahmad-masarawi/r1/', list: ALL },
    { id: 203, reciter: 'أحمد عامر', name: 'مرتل', server: C + 'ahmad-amer/r1/', list: ALL },
    { id: 11, reciter: 'الحسيني العزازي', name: 'المصحف المعلم (من المجادلة إلى الناس)', server: C + 'husayni-azazi/r1/', list: range(58, 114) },
    { id: 302, reciter: 'عبد الرحمن الشحات', name: 'مرتل', server: C + 'abdulrahman-shahat/r1/', list: ALL },
    { id: 267, reciter: 'عبد الله كامل', name: 'مرتل', server: C + 'abdullah-kamel/r1/', list: ALL },
    { id: 253, reciter: 'إسلام صبحي', name: 'مرتل', server: C + 'islam-sobhi/r1/', list: range(1, 36).concat([38], range(41, 44), range(46, 64), range(66, 114)) },
    { id: 123, reciter: 'مشاري العفاسي', name: 'مرتل', server: C + 'mishary-alafasy/r1/', list: ALL },
  ];
  const moshafById = id => MOSHAFS.find(m => m.id === Number(id)) || null;
  function makeSurahItem(moshafId, n) {
    const m = moshafById(moshafId);
    if (!m || n < 1 || n > 114) return null;
    return {
      id: `q-${m.id}-${n}`, kind: 'surah', category: 'surah', isLive: false,
      surahNo: n, moshafId: m.id,
      name: `سورة ${SURAH_NAMES[n - 1]}`,
      subtitle: `${m.reciter} • ${m.name}`,
      url: m.server + String(n).padStart(3, '0') + '.mp3',
    };
  }
  function surahListFor(moshafId) {
    const m = moshafById(moshafId);
    if (!m) return [];
    const nums = m.list || Array.from({ length: 114 }, (_, i) => i + 1);
    return nums.map(n => makeSurahItem(m.id, n));
  }

  // ---------- State ----------
  const state = {
    activeTab: safeGet('car_audio_tab', 'quran'),
    quranMode: safeGet('car_audio_qmode', 'surah'),
    moshafId: safeGet('car_audio_moshaf', 118),
    searchQuery: '',
    customStations: safeGet('car_audio_custom_stations', []).filter(s => s && isDirectStreamUrl(s.url)),
    fetchedStations: safeGet('car_audio_fetched_eg', []).filter(s => s && isDirectStreamUrl(s.url)),
    favorites: safeGet('car_audio_favorites', ['quran-cairo', 'her-omkalthoum', 'cl-vinyl']),
    resume: safeGet('car_audio_resume', {}),
    recent: safeGet('car_audio_recent', []).filter(r => r && r.id),   // آخر ما استُمع إليه (سور وملفات) لصف «تابع الاستماع»
    localTracks: [],
    offline: new Map(),     // surah id -> object URL
    blobUrls: new Map(),    // local track id -> object URL
    currentItem: null,
    currentQueue: [],
    currentIndex: -1,
    isPlaying: false,
    isLoading: false,
    playbackRate: 1,
    repeatMode: 'all',
    retry: 0,
    usingBackup: false,
    resumeApplied: false,
    lyrics: null,           // { lines:[{t,text}], synced:bool, tr:[...] }
    showTr: true,
    lyricsOpen: false,
    activeLyric: -1,
    sleepTimeoutId: null,
    sleepIntervalId: null,
    sleepEndAt: null,
    wakeLock: null,
  };
  if (!moshafById(state.moshafId)) state.moshafId = 118;
  const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

  // ---------- DOM ----------
  const $ = id => document.getElementById(id);
  const audio = $('audioEl');
  const els = {
    toast: $('toast'), itemsList: $('itemsList'), emptyState: $('emptyState'), emptyTitle: $('emptyTitle'), emptyDesc: $('emptyDesc'),
    quickPresetsRow: $('quickPresetsRow'), carPresetsGrid: $('carPresetsGrid'), localCountBadge: $('localCountBadge'),
    searchSection: $('searchSection'), searchInput: $('searchInput'), onlineActions: $('onlineActions'),
    localPanelHeader: $('localPanelHeader'), networkStatusBadge: $('networkStatusBadge'), apiHintBar: $('apiHintBar'), apiHintText: $('apiHintText'),
    quranPanel: $('quranPanel'), surahControls: $('surahControls'), moshafSelect: $('moshafSelect'), offlineInfoText: $('offlineInfoText'), tabNote: $('tabNote'),
    nowCategory: $('nowCategory'), nowTitle: $('nowTitle'), nowSubtitle: $('nowSubtitle'), liveBadge: $('liveBadge'),
    eqContainer: $('eqContainer'), progressSection: $('progressSection'), seekBar: $('seekBar'), currentTimeLabel: $('currentTimeLabel'), durationLabel: $('durationLabel'),
    playerMessage: $('playerMessage'), miniTitle: $('miniTitle'), miniSubtitle: $('miniSubtitle'), 
    speedBtn: $('speedBtn'), volumeBar: $('volumeBar'), 
    lyricsBtn: $('lyricsBtn'), lyricsPanel: $('lyricsPanel'), lyricsBody: $('lyricsBody'), toggleTrBtn: $('toggleTrBtn'), lrcInput: $('lrcInput'), fileInput: $('fileInput'),
    carModeOverlay: $('carModeOverlay'), carCategory: $('carCategory'), carTitle: $('carTitle'), carSubtitle: $('carSubtitle'), carSeekButtons: $('carSeekButtons'), wakeBadge: $('wakeBadge'),
    addStreamModal: $('addStreamModal'), sleepModal: $('sleepModal'), sleepTimerLabel: $('sleepTimerLabel'),
  };

  // ---------- Helpers ----------
  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2800);
  }
  function showApiHint(msg) { els.apiHintText.textContent = msg; els.apiHintBar.classList.remove('hidden'); }
  function showPlayerMessage(msg) {
    els.playerMessage.textContent = msg || '';
    els.playerMessage.classList.toggle('hidden', !msg);
  }
  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60), h = Math.floor(m / 60);
    return h > 0 ? `${h}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  }
  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function refreshIcons() { if (window.lucide) lucide.createIcons(); }
  // إشعار بقية الوحدات (الصفحة الرئيسية) بتغيّر الحالة
  let changeTimer = null;
  function emitChange() {
    clearTimeout(changeTimer);
    changeTimer = setTimeout(() => { try { document.dispatchEvent(new CustomEvent('carapp:change')); } catch (e) { /* ignore */ } }, 60);
  }
  function touchRecent(item) {
    if (!item || item.isLive || item.kind === 'video') return;
    state.recent = state.recent.filter(r => r.id !== item.id);
    state.recent.unshift({ id: item.id, at: Date.now() });
    state.recent = state.recent.slice(0, 12);
    safeSet('car_audio_recent', state.recent);
  }
  // lucide يستبدل العنصر بعد الرسم، لذلك نبحث عنه بالمعرّف في كل مرة
  function setIcon(id, name) { const el = $(id); if (el) el.setAttribute('data-lucide', name); }
  function iconEl(id) { return $(id) || document.createElement('i'); }

  function getAllStations() {
    const map = new Map();
    state.customStations.forEach(s => map.set(s.id, s));
    BUILTIN_STATIONS.forEach(s => { if (!map.has(s.id)) map.set(s.id, s); });
    state.fetchedStations.forEach(s => { if (!map.has(s.id)) map.set(s.id, s); });
    return Array.from(map.values());
  }
  function findItemById(id) {
    if (!id) return null;
    const m = /^q-(\d+)-(\d+)$/.exec(id);
    if (m) return makeSurahItem(Number(m[1]), Number(m[2]));
    if (id.startsWith('yt-') && window.Maspero) return window.Maspero.itemById(id);
    return getAllStations().find(i => i.id === id) || state.localTracks.find(t => t.id === id) || null;
  }
  const isFav = id => state.favorites.includes(id);

  function toggleFavorite(id) {
    if (!id) return;
    const idx = state.favorites.indexOf(id);
    if (idx >= 0) { state.favorites.splice(idx, 1); showToast('تمت الإزالة من المفضلة'); }
    else { state.favorites.unshift(id); showToast('تمت الإضافة إلى المفضلة'); }
    safeSet('car_audio_favorites', state.favorites);
    updateFavIcon(); renderQuickPresets(); renderList(); emitChange();
  }
  function updateFavIcon() {
    const active = state.currentItem && isFav(state.currentItem.id);
    iconEl('favCurrentIcon').classList.toggle('text-rose-500', Boolean(active));
    iconEl('favCurrentIcon').classList.toggle('fill-rose-500', Boolean(active));
    iconEl('favCurrentIcon').classList.toggle('text-slate-300', !active);
  }

  // ---------- Radio Browser ----------
  const RB_MIRRORS = ['https://de1.api.radio-browser.info', 'https://nl1.api.radio-browser.info', 'https://at1.api.radio-browser.info'];
  async function fetchRadioBrowser(path) {
    let lastErr = null;
    for (const base of RB_MIRRORS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        const res = await fetch(base + path, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) continue;
        return await res.json();
      } catch (err) { lastErr = err; }
    }
    throw lastErr || new Error('تعذر الاتصال بخادم الإذاعات');
  }
  const isQuranName = name => /قرآن|قران|quran|قارئ|شيخ|سورة|تفسير|islam|إسلام|اسلام/i.test(name || '');
  function normalizeRadioBrowserStation(st) {
    const rawUrl = (st.url_resolved || st.url || '').trim();
    if (!isDirectStreamUrl(rawUrl)) return null;
    if (/[?&](zt|rj-tok|token)=/i.test(rawUrl)) return null; // روابط مؤقتة تنتهي صلاحيتها
    const name = (st.name || 'إذاعة غير مسماة').trim();
    return {
      id: 'rb-' + st.stationuuid, kind: 'station', name,
      subtitle: [st.country || 'مصر', st.codec || 'بث مباشر', st.bitrate ? `${st.bitrate} kbps` : ''].filter(Boolean).join(' • '),
      category: isQuranName(name + ' ' + (st.tags || '')) ? 'quran' : 'radio',
      url: rawUrl, isLive: true,
    };
  }
  async function loadEgyptStations(showFeedback) {
    const refreshIcon = $('refreshIcon');
    refreshIcon.classList.add('animate-spin');
    try {
      const data = await fetchRadioBrowser('/json/stations/bycountrycodeexact/EG?hidebroken=true&order=clickcount&reverse=true&limit=150');
      const seen = new Set(BUILTIN_STATIONS.flatMap(s => [s.url, s.backup]).filter(Boolean));
      const list = [];
      for (const raw of (Array.isArray(data) ? data : [])) {
        const item = normalizeRadioBrowserStation(raw);
        if (item && !seen.has(item.url)) { seen.add(item.url); list.push(item); }
      }
      state.fetchedStations = list;
      safeSet('car_audio_fetched_eg', list.slice(0, 60));
      updateNetworkBadge();
      if (showFeedback) showToast(`تم تحديث ${list.length} محطة إضافية`);
      renderList();
    } catch (err) {
      if (showFeedback) showApiHint('تعذر جلب القائمة الحية الآن، والمحطات الأساسية تعمل بشكل طبيعي.');
    } finally {
      refreshIcon.classList.remove('animate-spin');
    }
  }
  async function searchOnlineStations() {
    const q = els.searchInput.value.trim();
    if (!q) { showToast('اكتب اسم الإذاعة أولاً للبحث المباشر'); return; }
    els.networkStatusBadge.textContent = 'جاري البحث...';
    try {
      const data = await fetchRadioBrowser(`/json/stations/search?name=${encodeURIComponent(q)}&hidebroken=true&order=clickcount&reverse=true&limit=40`);
      const existing = new Set(state.fetchedStations.map(s => s.id));
      let added = 0;
      for (const raw of (Array.isArray(data) ? data : [])) {
        const item = normalizeRadioBrowserStation(raw);
        if (item && !existing.has(item.id)) {
          if (state.activeTab === 'radio' || state.activeTab === 'quran') item.category = state.activeTab === 'quran' ? 'quran' : item.category;
          state.fetchedStations.unshift(item); existing.add(item.id); added++;
        }
      }
      safeSet('car_audio_fetched_eg', state.fetchedStations.slice(0, 80));
      updateNetworkBadge();
      showToast(added > 0 ? `تم العثور على ${added} محطة جديدة` : 'لا توجد نتائج جديدة تعمل داخل التطبيق');
      renderList();
    } catch (err) {
      updateNetworkBadge();
      showApiHint('تعذر البحث الآن. يمكنك إضافة رابط أي إذاعة يدوياً من زر "إضافة رابط".');
    }
  }
  function updateNetworkBadge() {
    els.networkStatusBadge.textContent = navigator.onLine === false ? 'دون اتصال' : `${getAllStations().length} محطة`;
  }

  // ---------- Lists ----------
  function scoreRadio(x) {
    let sc = 0;
    if (x.custom) sc += 100;
    if (x.id === 'quran-cairo') sc += 90;
    if (BUILTIN_STATIONS.includes(x)) sc += 50;
    if (isFav(x.id)) sc += 20;
    return sc;
  }
  function getCurrentFilteredList() {
    const q = state.searchQuery.trim().toLowerCase();
    let items = [];
    const tab = state.activeTab;
    if (tab === 'radio') {
      items = getAllStations().filter(s => s.category === 'radio' || s.id === 'quran-cairo').sort((a, b) => scoreRadio(b) - scoreRadio(a));
    } else if (tab === 'quran') {
      items = state.quranMode === 'surah' ? surahListFor(state.moshafId)
        : state.quranMode === 'adhkar' ? getAllStations().filter(s => s.category === 'adhkar')
        : getAllStations().filter(s => s.category === 'quran');
    } else if (tab === 'heritage' || tab === 'classics') {
      items = getAllStations().filter(s => s.category === tab);
    } else if (tab === 'maspero') {
      items = window.Maspero ? (q ? window.Maspero.items() : window.Maspero.list()) : [];
    } else if (tab === 'local') {
      items = state.localTracks;
    } else if (tab === 'favorites') {
      items = state.favorites.map(findItemById).filter(Boolean);
    }
    if (q) {
      items = items.filter(it => (it.name || '').toLowerCase().includes(q) || (it.subtitle || '').toLowerCase().includes(q) || String(it.surahNo || '') === q);
    }
    return items;
  }

  // ---------- Playback ----------
  function resolveSrc(item) {
    if (item.kind === 'surah' && state.offline.has(item.id)) return state.offline.get(item.id);
    if (item.kind === 'local') return state.blobUrls.get(item.id) || '';
    return item.url;
  }

  function playItem(item, queue) {
    if (!item) return;
    showPlayerMessage('');
    if (item.kind === 'video') {
      audio.pause();
      state.currentItem = item; state.currentQueue = [item]; state.currentIndex = 0;
      state.isPlaying = false; state.isLoading = true; state.episode = '';
      loadLyricsFor(item);
      if (window.Maspero) window.Maspero.play(item);
      updatePlayerUI(); renderList(); renderQuickPresets(); emitChange();
      return;
    }
    if (window.Maspero && window.Maspero.current()) window.Maspero.stop();
    state.currentItem = item;
    state.retry = 0;
    state.usingBackup = false;
    state.resumeApplied = false;
    if (Array.isArray(queue) && queue.length > 0) {
      state.currentQueue = queue;
      state.currentIndex = queue.findIndex(x => x.id === item.id);
    } else {
      const idx = state.currentQueue.findIndex(x => x.id === item.id);
      if (idx >= 0) state.currentIndex = idx; else { state.currentQueue = [item]; state.currentIndex = 0; }
    }
    loadLyricsFor(item);
    touchRecent(item);
    startSource(resolveSrc(item));
    renderList();
    renderQuickPresets();
    emitChange();
  }

  function startSource(src) {
    const item = state.currentItem;
    if (!item || !src) { showPlayerMessage('تعذر العثور على الملف. أعد إضافته من تبويب ملفاتي.'); return; }
    try {
      audio.pause();
      audio.src = src;
      audio.playbackRate = item.isLive ? 1 : state.playbackRate;
      state.isLoading = true;
      updatePlayerUI();
      const p = audio.play();
      if (p && p.catch) {
        p.catch((err) => {
          if (err && err.name === 'AbortError') return;
          state.isPlaying = false; state.isLoading = false;
          if (err && err.name === 'NotAllowedError') showPlayerMessage('اضغط زر التشغيل للبدء.');
          updatePlayerUI();
        });
      }
    } catch (err) {
      state.isPlaying = false; state.isLoading = false;
      showPlayerMessage('حدث خطأ أثناء التشغيل.');
      updatePlayerUI();
    }
  }

  // إعادة الاتصال التلقائي للبث المباشر عند الانقطاع
  let reconnectTimer = null;
  function handleStreamFailure() {
    const item = state.currentItem;
    if (!item) return;
    if (!item.isLive) {
      state.isPlaying = false; state.isLoading = false;
      showPlayerMessage(item.kind === 'surah' ? 'تعذر تحميل السورة. تحقق من الاتصال أو نزّلها للاستماع دون إنترنت.' : 'تعذر تشغيل هذا الملف.');
      updatePlayerUI();
      return;
    }
    if (item.backup && !state.usingBackup) {
      state.usingBackup = true;
      showPlayerMessage('جاري التحويل إلى رابط احتياطي...');
      startSource(item.backup);
      return;
    }
    if (state.retry < 3) {
      state.retry++;
      const wait = 2000 * Math.pow(2, state.retry - 1);
      state.isLoading = true;
      showPlayerMessage(`انقطع البث، إعادة الاتصال (${state.retry}/3)...`);
      updatePlayerUI();
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        if (state.currentItem !== item) return;
        startSource(state.usingBackup ? item.backup : item.url);
      }, wait);
      return;
    }
    state.isPlaying = false; state.isLoading = false;
    showPlayerMessage('هذه المحطة لا تستجيب الآن. جرّب محطة أخرى.');
    updatePlayerUI();
  }

  function togglePlayPause() {
    if (state.currentItem && state.currentItem.kind === 'video' && window.Maspero) {
      if (window.Maspero.current()) window.Maspero.toggle(); else playItem(state.currentItem);
      return;
    }
    if (!state.currentItem) {
      const list = getCurrentFilteredList();
      const first = list[0] || BUILTIN_STATIONS[0];
      playItem(first, list.length ? list : [first]);
      return;
    }
    if (audio.paused) {
      showPlayerMessage('');
      if (state.currentItem.isLive) { startSource(state.usingBackup ? state.currentItem.backup : state.currentItem.url); return; }
      const p = audio.play();
      if (p && p.catch) p.catch(() => showPlayerMessage('اضغط على العنصر لإعادة التشغيل.'));
    } else {
      audio.pause();
    }
  }

  function playRelative(step) {
    if (state.currentItem && state.currentItem.kind === 'video' && window.Maspero) { if (step > 0) window.Maspero.next(); else window.Maspero.prev(); return; }
    const list = state.currentQueue.length > 0 ? state.currentQueue : getCurrentFilteredList();
    if (!list.length) { showToast('لا توجد عناصر أخرى'); return; }
    let idx = state.currentIndex;
    if (idx < 0 && state.currentItem) idx = list.findIndex(x => x.id === state.currentItem.id);
    playItem(list[(idx + step + list.length) % list.length], list);
  }

  function seekBy(seconds) {
    if (state.currentItem && state.currentItem.kind === 'video' && window.Maspero) { window.Maspero.seekBy(seconds); return; }
    if (!state.currentItem || state.currentItem.isLive) return;
    if (isFinite(audio.duration)) audio.currentTime = Math.max(0, Math.min(audio.duration, audio.currentTime + seconds));
  }

  // ---------- صورة لكل محطة/سورة (لشاشة القفل وشاشة السيارة) ----------
  const artCache = new Map();
  const CAT_TITLE = { maspero: 'ذاكرة ماسبيرو', quran: 'القرآن الكريم', adhkar: 'أذكار وروحانيات', radio: 'إذاعات مصر', heritage: 'تراث وطرب', classics: 'كلاسيكيات أجنبية', surah: 'المصحف المرتل', local: 'ملفاتي' };
  function artworkFor(item) {
    const cs = getComputedStyle(document.documentElement);
    const themed = document.body.classList.contains('themed');
    const acc = (themed && cs.getPropertyValue('--acc').trim()) || '#059669';
    const acc2 = (themed && cs.getPropertyValue('--acc2').trim()) || '#0f766e';
    const ink = (themed && cs.getPropertyValue('--ink').trim()) || '#6ee7b7';
    const key = item.id + acc + acc2;
    if (artCache.has(key)) return artCache.get(key);
    try {
      const c = document.createElement('canvas'); c.width = c.height = 512;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 512, 512); grd.addColorStop(0, acc); grd.addColorStop(1, '#0b1220');
      g.fillStyle = grd; g.fillRect(0, 0, 512, 512);
      // نجمة ثمانية زخرفية
      g.save(); g.translate(256, 230); g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 10;
      for (let r = 0; r < 2; r++) { g.save(); g.rotate(r * Math.PI / 4); g.strokeRect(-150, -150, 300, 300); g.restore(); }
      g.beginPath(); g.arc(0, 0, 70, 0, Math.PI * 2); g.stroke(); g.restore();
      // شريط خيامية سفلي
      const cols = ['#b91c1c', '#1d4ed8', '#15803d', '#fbbf24'];
      for (let i = 0; i < 16; i++) { g.fillStyle = cols[i % 4]; g.beginPath(); g.moveTo(i * 32, 512); g.lineTo(i * 32 + 16, 486); g.lineTo(i * 32 + 32, 512); g.fill(); }
      g.fillStyle = acc2; g.fillRect(0, 478, 512, 8);
      // النص
      g.direction = 'rtl'; g.textAlign = 'center'; g.fillStyle = '#fff';
      const name = item.name.replace(/^سورة\s+/, '');
      const isSurah = item.kind === 'surah';
      let size = isSurah ? 104 : 64;
      g.font = `800 ${size}px Cairo, sans-serif`;
      const words = name.split(' '); const lines = []; let line = '';
      words.forEach(w => { const test = line ? line + ' ' + w : w; if (g.measureText(test).width > 430 && line) { lines.push(line); line = w; } else line = test; });
      lines.push(line);
      while (lines.length > 3 || lines.some(l => g.measureText(l).width > 460)) { size -= 6; g.font = `800 ${size}px Cairo, sans-serif`; if (size < 30) break; }
      const shown = lines.slice(0, 3);
      const startY = 236 - (shown.length - 1) * size * 0.6;
      if (isSurah) { g.font = '700 40px Cairo, sans-serif'; g.fillStyle = ink; g.fillText('سورة', 256, startY - size * 0.95); g.fillStyle = '#fff'; g.font = `800 ${size}px Cairo, sans-serif`; }
      shown.forEach((l, i) => g.fillText(l, 256, startY + i * size * 1.2 + size * 0.35));
      g.font = '700 30px Cairo, sans-serif'; g.fillStyle = ink;
      g.fillText(CAT_TITLE[item.kind === 'surah' ? 'surah' : item.kind === 'local' ? 'local' : item.category] || 'راديو السيارة', 256, 440);
      const url = c.toDataURL('image/png');
      artCache.set(key, url);
      return url;
    } catch (e) { return './icon-512.png'; }
  }
  if (document.fonts && document.fonts.ready) document.fonts.load('800 64px Cairo').then(() => { artCache.clear(); updateDiscArt(); }).catch(() => {});
  function updateDiscArt() {
    const disc = $('discArt');
    const it = state.currentItem;
    if (!disc) return;
    if (!it) { if (disc.dataset.art !== 'none') { disc.dataset.art = 'none'; disc.innerHTML = '<i id="discIcon" data-lucide="radio" class="w-11 h-11 text-emerald-400"></i>'; refreshIcons(); } return; }
    const url = artworkFor(it);
    if (disc.dataset.art !== url) { disc.dataset.art = url; disc.innerHTML = `<img src="${url}" alt="">`; }
  }

  function updateMediaSession() {
    if (!('mediaSession' in navigator) || !state.currentItem) return;
    const it = state.currentItem;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: it.name,
        artist: it.isLive ? 'بث مباشر' : (it.subtitle || 'ملف صوتي'),
        album: 'راديو ومشغل السيارة',
        artwork: [{ src: artworkFor(it), sizes: '512x512', type: 'image/png' }],
      });
      navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('pause', () => audio.pause());
      navigator.mediaSession.setActionHandler('previoustrack', () => playRelative(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => playRelative(1));
      navigator.mediaSession.setActionHandler('seekbackward', it.isLive ? null : () => seekBy(-15));
      navigator.mediaSession.setActionHandler('seekforward', it.isLive ? null : () => seekBy(15));
    } catch (e) { /* unsupported */ }
  }

  // ---------- Resume position ----------
  let lastResumeSave = 0;
  function saveResume(force) {
    const it = state.currentItem;
    if (!it || it.isLive) return;
    const now = Date.now();
    if (!force && now - lastResumeSave < 5000) return;
    lastResumeSave = now;
    const t = audio.currentTime || 0, d = audio.duration || 0;
    if (d > 60 && t > 15 && t < d - 15) state.resume[it.id] = Math.floor(t);
    else delete state.resume[it.id];
    const keys = Object.keys(state.resume);
    if (keys.length > 200) keys.slice(0, keys.length - 200).forEach(k => delete state.resume[k]);
    safeSet('car_audio_resume', state.resume);
  }

  // ---------- Audio events ----------
  audio.addEventListener('playing', () => {
    state.isPlaying = true; state.isLoading = false; state.retry = 0;
    showPlayerMessage('');
    updatePlayerUI(); updateMediaSession();
  });
  audio.addEventListener('pause', () => { state.isPlaying = false; saveResume(true); updatePlayerUI(); emitChange(); });
  audio.addEventListener('waiting', () => { state.isLoading = true; updatePlayerUI(); });
  audio.addEventListener('loadedmetadata', () => {
    const it = state.currentItem;
    if (!it || it.isLive || state.resumeApplied) return;
    state.resumeApplied = true;
    const t = state.resume[it.id];
    if (t && isFinite(audio.duration) && t < audio.duration - 10) {
      audio.currentTime = t;
      showToast(`متابعة من ${formatTime(t)}`);
    }
  });
  audio.addEventListener('ended', () => {
    const it = state.currentItem;
    if (!it) return;
    if (it.isLive) { handleStreamFailure(); return; }
    delete state.resume[it.id]; safeSet('car_audio_resume', state.resume);
    state.recent = state.recent.filter(r => r.id !== it.id); safeSet('car_audio_recent', state.recent);
    if (it.kind === 'surah' && window.HijriTheme) window.HijriTheme.surahDone(it.surahNo);
    if (state.repeatMode === 'one') { audio.currentTime = 0; audio.play(); }
    else if (state.repeatMode === 'all' || state.currentIndex < state.currentQueue.length - 1) playRelative(1);
    else { state.isPlaying = false; updatePlayerUI(); }
  });
  audio.addEventListener('error', () => { if (audio.getAttribute('src')) handleStreamFailure(); });
  audio.addEventListener('timeupdate', () => {
    const it = state.currentItem;
    if (!it || it.isLive) return;
    const cur = audio.currentTime || 0, dur = audio.duration || 0;
    els.currentTimeLabel.textContent = formatTime(cur);
    els.durationLabel.textContent = formatTime(dur);
    if (dur > 0 && !seeking) els.seekBar.value = Math.round((cur / dur) * 1000);
    saveResume(false);
    syncLyrics(cur);
  });

  // ---------- Lyrics (ملفات LRC يضيفها المستخدم) ----------
  function parseLRC(text) {
    const lines = [];
    let synced = false;
    String(text || '').replace(/\r/g, '').split('\n').forEach(raw => {
      const tags = [...raw.matchAll(/\[(\d{1,2}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
      const body = raw.replace(/\[[^\]]*\]/g, '').trim();
      if (tags.length) {
        synced = true;
        tags.forEach(m => lines.push({ t: Number(m[1]) * 60 + parseFloat(m[2].replace(':', '.')), text: body }));
      } else if (body && !/^\[?(ar|ti|al|by|offset|length|re|ve):/i.test(raw.trim())) {
        lines.push({ t: null, text: body });
      }
    });
    if (synced) {
      const s = lines.filter(l => l.t !== null).sort((a, b) => a.t - b.t);
      return { lines: s, synced: true };
    }
    return { lines, synced: false };
  }
  function buildLyrics(lrcText, trText) {
    if (!lrcText) return null;
    const main = parseLRC(lrcText);
    if (!main.lines.length) return null;
    let tr = null;
    if (trText) {
      const t = parseLRC(trText);
      tr = main.lines.map((l, i) => {
        if (main.synced && t.synced) {
          let best = null, bestD = 1.5;
          t.lines.forEach(x => { const d = Math.abs(x.t - l.t); if (d < bestD) { bestD = d; best = x; } });
          return best ? best.text : '';
        }
        return t.lines[i] ? t.lines[i].text : '';
      });
    }
    return { lines: main.lines, synced: main.synced, tr };
  }
  function loadLyricsFor(item) {
    state.lyrics = item.kind === 'local' ? buildLyrics(item.lrc, item.lrcTr) : null;
    state.activeLyric = -1;
    els.lyricsBtn.classList.toggle('hidden', item.kind !== 'local');
    els.lyricsBtn.classList.toggle('flex', item.kind === 'local');
    if (item.kind !== 'local') { state.lyricsOpen = false; }
    else if (state.lyrics) { state.lyricsOpen = true; }
    renderLyrics();
  }
  function renderLyrics() {
    const it = state.currentItem;
    const open = state.lyricsOpen && it && it.kind === 'local';
    els.lyricsPanel.classList.toggle('hidden', !open);
    if (!open) return;
    const L = state.lyrics;
    els.toggleTrBtn.classList.toggle('hidden', !(L && L.tr));
    els.toggleTrBtn.textContent = state.showTr ? 'إخفاء الترجمة' : 'إظهار الترجمة';
    if (!L) {
      els.lyricsBody.innerHTML = `<p class="text-xs text-slate-400 leading-relaxed">لا توجد كلمات لهذه الأغنية.<br>أضف ملف كلمات <span dir="ltr">.lrc</span> (متزامن مع الوقت) أو <span dir="ltr">.txt</span> تملكه، وملف ترجمة اختياري. تُحفظ الملفات على جهازك فقط.</p>`;
      return;
    }
    els.lyricsBody.innerHTML = L.lines.map((l, i) => `
      <div class="lyric-line text-sm sm:text-base font-bold text-slate-100 leading-relaxed ${L.synced ? 'cursor-pointer' : ''}" data-li="${i}" dir="auto">
        <div>${escapeHtml(l.text) || '♪'}</div>
        ${L.tr && state.showTr && L.tr[i] ? `<div class="lyric-tr" dir="auto">${escapeHtml(L.tr[i])}</div>` : ''}
      </div>`).join('');
    if (!L.synced) els.lyricsBody.querySelectorAll('.lyric-line').forEach(el => el.classList.add('active'));
    els.lyricsBody.querySelectorAll('[data-li]').forEach(el => el.addEventListener('click', () => {
      const l = L.lines[Number(el.dataset.li)];
      if (L.synced && l && l.t !== null) audio.currentTime = l.t;
    }));
    state.activeLyric = -1;
    syncLyrics(audio.currentTime || 0);
  }
  function syncLyrics(cur) {
    const L = state.lyrics;
    if (!L || !L.synced) { if (els.carModeOverlay.classList.contains('hidden') === false && state.currentItem) els.carSubtitle.textContent = state.isPlaying ? 'يعمل الآن' : 'متوقف مؤقتاً'; return; }
    let idx = -1;
    for (let i = 0; i < L.lines.length; i++) { if (L.lines[i].t <= cur + 0.2) idx = i; else break; }
    if (idx === state.activeLyric) return;
    state.activeLyric = idx;
    const line = idx >= 0 ? L.lines[idx] : null;
    els.carSubtitle.textContent = line ? (line.text + (L.tr && state.showTr && L.tr[idx] ? ' — ' + L.tr[idx] : '')) : '♪';
    if (!state.lyricsOpen) return;
    els.lyricsBody.querySelectorAll('.lyric-line.active').forEach(e => e.classList.remove('active'));
    const el = els.lyricsBody.querySelector(`[data-li="${idx}"]`);
    if (el) {
      el.classList.add('active');
      const box = els.lyricsBody;
      box.scrollTo({ top: el.offsetTop - box.offsetTop - box.clientHeight / 2 + el.clientHeight / 2, behavior: 'smooth' });
    }
  }
  let lrcTarget = 'lrc';
  function attachLyricsFile(kind) {
    if (!state.currentItem || state.currentItem.kind !== 'local') return;
    lrcTarget = kind;
    els.lrcInput.click();
  }
  els.lrcInput.addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    els.lrcInput.value = '';
    const it = state.currentItem;
    if (!f || !it || it.kind !== 'local') return;
    const text = await f.text();
    if (lrcTarget === 'tr') it.lrcTr = text; else it.lrc = text;
    await persistTrackMeta(it);
    state.lyricsOpen = true;
    loadLyricsFor(it);
    showToast(lrcTarget === 'tr' ? 'تمت إضافة الترجمة' : 'تمت إضافة الكلمات');
  });

  // ---------- Local files (persisted in IndexedDB) ----------
  const baseName = n => n.replace(/\.[^.]+$/, '').trim().toLowerCase();
  const isLyricsFile = f => /\.(lrc|txt)$/i.test(f.name);
  const isTrFile = f => /[._-](ar|tr|arabic|translation|ترجمة)\.(lrc|txt)$/i.test(f.name);

  async function persistTrackMeta(track) {
    try {
      const rec = await DB.get('tracks', track.id);
      if (rec) { rec.lrc = track.lrc || null; rec.lrcTr = track.lrcTr || null; await DB.put('tracks', rec); }
    } catch (e) { /* ignore */ }
  }

  async function loadPersistedTracks() {
    try {
      const recs = (await DB.all('tracks')) || [];
      recs.sort((a, b) => (a.order || 0) - (b.order || 0));
      recs.forEach(r => {
        state.blobUrls.set(r.id, URL.createObjectURL(r.blob));
        state.localTracks.push(trackFromRecord(r));
      });
    } catch (e) { /* IndexedDB غير متاح: الملفات تعمل في الجلسة فقط */ }
  }
  function trackFromRecord(r) {
    return {
      id: r.id, kind: 'local', category: 'local', isLive: false, name: r.name,
      subtitle: `ملف محفوظ • ${(r.size / (1024 * 1024)).toFixed(1)} ميجابايت${r.lrc ? ' • كلمات' : ''}`,
      lrc: r.lrc || null, lrcTr: r.lrcTr || null,
    };
  }

  els.fileInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    els.fileInput.value = '';
    if (!files.length) return;
    const audioFiles = files.filter(f => !isLyricsFile(f));
    const lyricFiles = files.filter(isLyricsFile);
    showToast('جاري حفظ الملفات...');
    const added = [];
    let order = Date.now();
    for (const [i, file] of audioFiles.entries()) {
      const id = 'local-' + Date.now() + '-' + i;
      const rec = { id, name: file.name.replace(/\.[^.]+$/, ''), size: file.size, type: file.type, blob: file, order: order++, lrc: null, lrcTr: null };
      try { await DB.put('tracks', rec); } catch (err) { /* session only */ }
      state.blobUrls.set(id, URL.createObjectURL(file));
      const t = trackFromRecord(rec);
      state.localTracks.push(t); added.push(t);
    }
    // ربط ملفات الكلمات بالأغاني بنفس الاسم
    let linked = 0;
    for (const lf of lyricFiles) {
      const tr = isTrFile(lf);
      const key = baseName(lf.name).replace(/[._-](ar|tr|arabic|translation|ترجمة)$/i, '');
      const track = state.localTracks.find(t => baseName(t.name) === key);
      if (!track) continue;
      const text = await lf.text();
      if (tr) track.lrcTr = text; else track.lrc = text;
      track.subtitle = track.subtitle.includes('كلمات') ? track.subtitle : track.subtitle + ' • كلمات';
      await persistTrackMeta(track);
      linked++;
    }
    state.activeTab = 'local';
    safeSet('car_audio_tab', 'local');
    renderTabs(); renderList();
    showToast(`تمت إضافة ${added.length} ملف${linked ? ` و${linked} ملف كلمات` : ''}`);
    if (added[0] && !state.isPlaying) playItem(added[0], state.localTracks);
    else if (linked && state.currentItem && state.currentItem.kind === 'local') loadLyricsFor(state.currentItem);
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (err) { /* ignore */ }
  });

  // ---------- Offline surahs ----------
  async function loadOfflineIndex() {
    try {
      const recs = (await DB.all('offline')) || [];
      recs.forEach(r => state.offline.set(r.id, URL.createObjectURL(r.blob)));
    } catch (e) { /* ignore */ }
    updateOfflineInfo();
  }
  function updateOfflineInfo() {
    const n = state.offline.size;
    els.offlineInfoText.textContent = n ? `${n} سورة محفوظة للاستماع دون إنترنت` : 'نزّل السور بزر السحابة لتعمل دون إنترنت';
  }
  const downloading = new Set();
  async function toggleOffline(id) {
    const item = findItemById(id);
    if (!item || item.kind !== 'surah') return;
    if (state.offline.has(id)) {
      if (!confirm(`حذف ${item.name} من التنزيلات؟`)) return;
      try { await DB.del('offline', id); } catch (e) { /* ignore */ }
      try { URL.revokeObjectURL(state.offline.get(id)); } catch (e) { /* ignore */ }
      state.offline.delete(id);
      updateOfflineInfo(); renderList();
      showToast('تم حذف السورة من التنزيلات');
      return;
    }
    if (downloading.has(id)) return;
    downloading.add(id); renderList();
    showToast(`جاري تنزيل ${item.name}...`);
    try {
      const res = await fetch(item.url);
      if (!res.ok) throw new Error('http ' + res.status);
      const blob = await res.blob();
      await DB.put('offline', { id, blob, name: item.name, subtitle: item.subtitle, size: blob.size, at: Date.now() });
      state.offline.set(id, URL.createObjectURL(blob));
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignore */ }
      showToast(`تم تنزيل ${item.name} (${(blob.size / 1048576).toFixed(1)} م.ب)`);
    } catch (e) {
      showToast('تعذر التنزيل. تحقق من الاتصال والمساحة المتاحة.');
    } finally {
      downloading.delete(id);
      updateOfflineInfo(); renderList();
    }
  }

  // ---------- UI ----------
  const CATEGORY_LABEL = { adhkar: 'أذكار وروحانيات • مباشر', quran: 'إذاعة القرآن الكريم • مباشر', radio: 'إذاعة مباشرة', heritage: 'تراث وطرب • مباشر', classics: 'كلاسيكيات أجنبية • مباشر' };
  function updatePlayerUI() {
    const item = state.currentItem;
    const iconName = !item ? 'radio' : item.kind === 'video' ? 'library' : item.kind === 'surah' ? 'book-open' : item.isLive ? 'radio' : 'music';
    updateDiscArt();
    setIcon('miniIcon', iconName);

    if (!item) {
      els.liveBadge.classList.add('hidden');
      els.seekBar.disabled = true;
    } else {
      const catLabel = item.kind === 'video' ? 'ذاكرة ماسبيرو • الإذاعة المصرية' : item.kind === 'surah' ? (state.offline.has(item.id) ? 'المصحف المرتل • محفوظ على الجهاز' : 'المصحف المرتل')
        : item.kind === 'local' ? 'ملف من جهازك' : (CATEGORY_LABEL[item.category] || 'بث مباشر');
      const status = state.isLoading ? 'جاري التحميل...' : (state.isPlaying ? 'يعمل الآن' : 'متوقف مؤقتاً');
      els.nowCategory.textContent = state.isLoading ? 'جاري الاتصال...' : catLabel;
      els.nowTitle.textContent = item.name;
      els.nowSubtitle.textContent = item.kind === 'video' && state.episode ? state.episode : (item.subtitle || '');
      els.miniTitle.textContent = item.name;
      els.miniSubtitle.textContent = status;
      els.carCategory.textContent = state.isLoading ? 'جاري الاتصال...' : catLabel;
      els.carTitle.textContent = item.name;
      if (!(state.lyrics && state.lyrics.synced)) els.carSubtitle.textContent = status;
      els.liveBadge.classList.toggle('hidden', !item.isLive);
      els.progressSection.classList.toggle('hidden', Boolean(item.isLive) || item.kind === 'video');
      els.carSeekButtons.classList.toggle('hidden', Boolean(item.isLive));
      els.seekBar.disabled = Boolean(item.isLive);
    }
    const playIcon = state.isPlaying ? 'pause' : 'play';
    setIcon('playPauseIcon', playIcon);
    setIcon('miniPlayIcon', playIcon);
    setIcon('carPlayPauseIcon', playIcon);
    els.eqContainer.classList.toggle('playing', state.isPlaying);
    updateFavIcon();
    refreshIcons();
  }

  function renderQuickPresets() {
    const favItems = state.favorites.map(findItemById).filter(Boolean).slice(0, 8);
    const presets = favItems.length > 0 ? favItems : BUILTIN_STATIONS.slice(0, 4);
    const btn = (item, idx, car) => {
      const cur = state.currentItem && state.currentItem.id === item.id;
      return car
        ? `<button type="button" data-preset-id="${escapeHtml(item.id)}" class="p-3.5 rounded-2xl border text-right font-bold transition active:scale-95 flex items-center gap-2.5 ${cur ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800'}">
            <span class="w-7 h-7 rounded-xl bg-black/30 text-amber-300 text-xs font-extrabold flex items-center justify-center shrink-0">${idx + 1}</span>
            <span class="text-xs sm:text-sm truncate">${escapeHtml(item.name)}</span></button>`
        : `<button type="button" data-preset-id="${escapeHtml(item.id)}" class="shrink-0 flex items-center gap-2 px-3 py-2 rounded-2xl border text-xs font-bold transition active:scale-95 ${cur ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200' : 'bg-[#131d31] border-slate-700/80 text-slate-200 hover:border-emerald-500/50'}">
            <span class="w-5 h-5 rounded-full bg-slate-800 text-[10px] font-extrabold text-amber-400 flex items-center justify-center">${idx + 1}</span>
            <span class="max-w-[140px] truncate">${escapeHtml(item.name)}</span></button>`;
    };
    els.quickPresetsRow.innerHTML = presets.map((it, i) => btn(it, i, false)).join('');
    els.carPresetsGrid.innerHTML = presets.slice(0, 4).map((it, i) => btn(it, i, true)).join('');
    document.querySelectorAll('[data-preset-id]').forEach(b => b.addEventListener('click', () => {
      const target = findItemById(b.getAttribute('data-preset-id'));
      if (target) playItem(target, presets);
    }));
  }

  const TAB_NOTES = {
    maspero: 'من القنوات الرسمية للإذاعة المصرية وماسبيرو زمان وماسبيرو دراما على YouTube، وتعمل داخل التطبيق. للمشاهدة في البيت استخدم «وضع التلفزيون». شروط YouTube تمنع التشغيل والشاشة مقفلة.',
    heritage: 'أم كلثوم وفيروز والطرب الأصيل والدراما الإذاعية — بث مباشر على مدار الساعة. ولأرشيف الإذاعة المصرية افتح تبويب «ذاكرة ماسبيرو».',
    classics: 'إذاعات للأغاني الأجنبية الكلاسيكية (الستينات والسبعينات والمطربون الكلاسيكيون). هي إذاعات وليست اختياراً لأغنية بعينها؛ أغانيك الخاصة تضعها في تبويب "ملفاتي" مع كلماتها.',
  };
  let tabsScrolled = null;
  function renderTabs() {
    document.querySelectorAll('.tab-btn').forEach(b => {
      const active = b.getAttribute('data-tab') === state.activeTab;
      b.className = 'tab-btn shrink-0 py-2.5 px-3.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition ' +
        (active ? 'bg-emerald-600 text-white shadow-md shadow-emerald-900/40' : 'text-slate-300 hover:bg-slate-800/80');
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active && b.scrollIntoView && tabsScrolled !== state.activeTab) { tabsScrolled = state.activeTab; try { b.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { /* ignore */ } }
    });
    document.querySelectorAll('.qmode-btn').forEach(b => {
      const active = b.getAttribute('data-qmode') === state.quranMode;
      b.classList.toggle('bg-emerald-600', active); b.classList.toggle('text-white', active);
      b.classList.toggle('text-slate-300', !active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const tab = state.activeTab;
    const isLocal = tab === 'local';
    const isQuran = tab === 'quran';
    const mp = $('masperoPanel'); if (mp) mp.classList.toggle('hidden', tab !== 'maspero');
    els.localPanelHeader.classList.toggle('hidden', !isLocal);
    els.quranPanel.classList.toggle('hidden', !isQuran);
    els.surahControls.classList.toggle('hidden', !(isQuran && state.quranMode === 'surah'));
    els.searchSection.classList.toggle('hidden', isLocal && state.localTracks.length === 0);
    els.onlineActions.classList.toggle('hidden', !(tab === 'radio' || (isQuran && state.quranMode === 'radio')));
    els.searchInput.placeholder = isQuran && state.quranMode === 'surah' ? 'ابحث عن سورة (الاسم أو الرقم)...' : tab === 'maspero' ? 'ابحث في ذاكرة ماسبيرو (اسم المسلسل أو الممثل)...' : 'ابحث بالاسم...';
    const needsNet = tab === 'radio' || tab === 'heritage' || tab === 'classics' || tab === 'maspero' || (isQuran && state.quranMode !== 'surah');
    const note = navigator.onLine === false && needsNet ? 'لا يوجد اتصال بالإنترنت الآن — هذا القسم يحتاج اتصالاً. تعمل السور المحفوظة وملفاتك دون إنترنت.' : (TAB_NOTES[tab] || '');
    els.tabNote.textContent = note;
    els.tabNote.classList.toggle('hidden', !note);
    els.localCountBadge.textContent = String(state.localTracks.length);
  }

  function renderMoshafSelect() {
    const groups = {};
    MOSHAFS.forEach(m => { (groups[m.reciter] = groups[m.reciter] || []).push(m); });
    els.moshafSelect.innerHTML = Object.entries(groups).map(([r, list]) =>
      `<optgroup label="${escapeHtml(r)}">${list.map(m => `<option value="${m.id}" ${m.id === state.moshafId ? 'selected' : ''}>${escapeHtml(r)} — ${escapeHtml(m.name)}</option>`).join('')}</optgroup>`).join('');
  }

  const EMPTY = {
    local: ['folder-open', 'لم تُضف ملفات بعد', 'أضف أغانيك وتسجيلاتك من الجهاز، وتبقى محفوظة داخل التطبيق وتعمل دون إنترنت.', 'pick', 'اختيار ملفات'],
    favorites: ['heart', 'المفضلة فارغة', 'اضغط القلب بجانب أي إذاعة أو سورة أو برنامج لتظهر هنا وفي الأزرار السريعة ووضع السيارة.', 'quran', 'تصفّح القرآن الكريم'],
    search: ['search', 'لا توجد نتائج مطابقة', 'جرّب كلمة أخرى أو امسح البحث.', 'clear', 'مسح البحث'],
    radioSearch: ['search', 'لا توجد نتائج في القائمة', 'جرّب «بحث مباشر» للبحث في آلاف الإذاعات، أو أضف رابط البث يدوياً.', 'online', 'بحث مباشر'],
  };
  function renderEmpty() {
    const tab = state.activeTab;
    const q = state.searchQuery.trim();
    const key = q ? (tab === 'radio' ? 'radioSearch' : 'search') : (EMPTY[tab] ? tab : 'search');
    const [icon, title, desc, action, label] = EMPTY[key];
    els.itemsList.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    els.emptyState.innerHTML = `
      <div class="w-14 h-14 mx-auto mb-3 rounded-2xl bg-slate-800 flex items-center justify-center text-slate-300"><i data-lucide="${icon}" class="w-7 h-7"></i></div>
      <h3 class="text-sm font-bold text-slate-100">${title}</h3>
      <p class="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">${desc}</p>
      <button type="button" data-empty-action="${action}" class="mt-4 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition active:scale-95">${label}</button>`;
    refreshIcons();
  }
  els.emptyState.addEventListener('click', (e) => {
    const b = e.target.closest('[data-empty-action]');
    if (!b) return;
    const act = b.getAttribute('data-empty-action');
    if (act === 'pick') els.fileInput.click();
    else if (act === 'quran') openTab('quran');
    else if (act === 'online') searchOnlineStations();
    else { els.searchInput.value = ''; state.searchQuery = ''; renderList(); }
  });

  let shownList = [];
  function cardHtml(item) {
    const cur = state.currentItem && state.currentItem.id === item.id;
    const fav = isFav(item.id);
    const canDelete = Boolean(item.custom) || item.kind === 'local';
    const isSurah = item.kind === 'surah';
    const isVideo = item.kind === 'video';
    const off = isSurah && state.offline.has(item.id);
    const dl = isSurah && downloading.has(item.id);
    const color = cur ? 'bg-emerald-500 text-white'
      : isVideo ? 'bg-amber-900/40 text-amber-300'
      : isSurah ? 'bg-teal-900/60 text-teal-300'
      : item.category === 'quran' || item.category === 'adhkar' ? 'bg-teal-900/60 text-teal-300'
      : item.category === 'heritage' ? 'bg-amber-900/40 text-amber-300'
      : item.category === 'classics' ? 'bg-indigo-900/50 text-indigo-300'
      : item.kind === 'local' ? 'bg-amber-900/40 text-amber-300' : 'bg-slate-800 text-emerald-400';
    const icon = cur && state.isLoading ? 'loader' : cur && state.isPlaying ? 'pause' : isSurah ? '' : isVideo ? '' : item.isLive ? 'radio' : 'music';
    const mp = isVideo && window.Maspero ? window.Maspero.progressOf(item) : null;
    const resumeT = !item.isLive && state.resume[item.id];
    const name = escapeHtml(item.name), id = escapeHtml(item.id);
    const tile = icon ? `<i data-lucide="${icon}" class="w-5 h-5 ${icon === 'loader' ? 'animate-spin' : ''}"></i>`
      : isVideo ? `<span class="flex flex-col items-center leading-none"><span class="text-sm font-extrabold tabular-nums">${item.count}</span><span class="text-[9px] font-bold mt-0.5 opacity-80">حلقة</span></span>`
      : `<span class="text-sm font-extrabold tabular-nums">${item.surahNo}</span>`;
    return `
      <div class="item-card relative overflow-hidden rounded-2xl p-3.5 border transition flex items-center gap-3 ${cur ? 'bg-emerald-950/50 border-emerald-500/70 shadow-lg shadow-emerald-950/40' : 'bg-[#131d31] border-slate-800 hover:border-slate-600'}">
        <button type="button" data-play-id="${id}" aria-label="${cur && state.isPlaying ? 'إيقاف' : 'تشغيل'} ${name}" class="w-12 h-12 rounded-2xl shrink-0 flex items-center justify-center transition active:scale-95 ${color}">${tile}</button>
        <div class="flex-1 min-w-0 cursor-pointer" data-play-id="${id}">
          <div class="flex items-center gap-1.5">
            <h3 class="text-sm font-bold text-white truncate">${name}</h3>
            ${item.custom ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold shrink-0">مضاف</span>' : ''}
            ${off ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold shrink-0">محفوظ</span>' : ''}
          </div>
          <p class="text-[11px] text-slate-400 truncate mt-0.5">${escapeHtml(item.subtitle)}${resumeT ? ` • توقفت عند ${formatTime(resumeT)}` : ''}</p>
          ${mp ? `<p class="text-[11px] font-bold text-amber-300 mt-0.5">تابع من الحلقة ${Number(mp.index + 1).toLocaleString('ar-EG')}</p>` : ''}
        </div>
        <div class="flex items-center gap-1 shrink-0">
          ${isSurah ? `<button type="button" data-dl-id="${id}" title="${off ? 'حذف التنزيل' : 'تنزيل للاستماع دون إنترنت'}" aria-label="${off ? 'حذف تنزيل' : 'تنزيل'} ${name}" class="w-9 h-9 rounded-xl hover:bg-slate-700/70 flex items-center justify-center transition active:scale-90 ${off ? 'text-emerald-400' : 'text-slate-400'}">
              <i data-lucide="${dl ? 'loader' : off ? 'circle-check' : 'cloud-download'}" class="w-4 h-4 ${dl ? 'animate-spin' : ''}"></i></button>` : ''}
          <button type="button" data-fav-id="${id}" title="مفضلة" aria-label="${fav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}: ${name}" aria-pressed="${fav}" class="w-9 h-9 rounded-xl hover:bg-slate-700/70 flex items-center justify-center transition active:scale-90">
            <i data-lucide="heart" class="w-4 h-4 ${fav ? 'text-rose-500 fill-rose-500' : 'text-slate-400'}"></i>
          </button>
          ${canDelete ? `<button type="button" data-del-id="${id}" title="حذف" aria-label="حذف ${name}" class="w-9 h-9 rounded-xl hover:bg-rose-900/50 text-slate-400 hover:text-rose-300 flex items-center justify-center transition active:scale-90"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}
        </div>
        ${mp ? `<span class="absolute bottom-0 right-0 h-[3px] bg-amber-400/80 rounded-full" style="width:${mp.pct}%"></span>` : ''}
      </div>`;
  }
  function renderList() {
    const list = getCurrentFilteredList();
    shownList = list;
    if (list.length === 0) { renderEmpty(); return; }
    els.emptyState.classList.add('hidden');
    els.itemsList.innerHTML = list.map(cardHtml).join('');
    refreshIcons();
  }
  // مستمع واحد للقائمة كلها بدل ربط كل بطاقة عند كل إعادة رسم
  els.itemsList.addEventListener('click', (e) => {
    const t = e.target.closest('[data-fav-id],[data-del-id],[data-dl-id],[data-play-id]');
    if (!t || !els.itemsList.contains(t)) return;
    if (t.hasAttribute('data-fav-id')) { toggleFavorite(t.getAttribute('data-fav-id')); return; }
    if (t.hasAttribute('data-del-id')) { deleteItem(t.getAttribute('data-del-id')); return; }
    if (t.hasAttribute('data-dl-id')) { toggleOffline(t.getAttribute('data-dl-id')); return; }
    const id = t.getAttribute('data-play-id');
    if (state.currentItem && state.currentItem.id === id) togglePlayPause();
    else { const it = shownList.find(x => x.id === id); if (it) playItem(it, shownList); }
  });
  function openTab(tab, opts) {
    state.activeTab = tab;
    safeSet('car_audio_tab', tab);
    if (opts && opts.qmode) { state.quranMode = opts.qmode; safeSet('car_audio_qmode', opts.qmode); }
    if (opts && opts.mcat && window.Maspero) window.Maspero.openCat(opts.mcat);
    els.searchInput.value = ''; state.searchQuery = '';
    renderTabs(); renderList();
    if (opts && opts.scroll) { const nav = document.querySelector('nav[role="tablist"]'); if (nav && nav.scrollIntoView) nav.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }

  async function deleteItem(id) {
    const ci = state.customStations.findIndex(s => s.id === id);
    if (ci >= 0) {
      state.customStations.splice(ci, 1);
      safeSet('car_audio_custom_stations', state.customStations);
      showToast('تم حذف الرابط المضاف');
    }
    const li = state.localTracks.findIndex(t => t.id === id);
    if (li >= 0) {
      if (!confirm(`حذف "${state.localTracks[li].name}" من التطبيق؟`)) return;
      try { URL.revokeObjectURL(state.blobUrls.get(id)); } catch (e) { /* ignore */ }
      state.blobUrls.delete(id);
      state.localTracks.splice(li, 1);
      try { await DB.del('tracks', id); } catch (e) { /* ignore */ }
      showToast('تم حذف الملف');
    }
    state.favorites = state.favorites.filter(f => f !== id);
    safeSet('car_audio_favorites', state.favorites);
    state.recent = state.recent.filter(r => r.id !== id); safeSet('car_audio_recent', state.recent);
    renderTabs(); renderQuickPresets(); renderList(); emitChange();
  }

  // ---------- Sleep timer (with fade-out) ----------
  function setSleepTimer(minutes) {
    clearTimeout(state.sleepTimeoutId);
    clearInterval(state.sleepIntervalId);
    state.sleepEndAt = null;
    if (!minutes || minutes <= 0) { els.sleepTimerLabel.textContent = ''; showToast('تم إلغاء مؤقت النوم'); return; }
    state.sleepEndAt = Date.now() + minutes * 60000;
    const updateLabel = () => { els.sleepTimerLabel.textContent = `${Math.ceil(Math.max(0, state.sleepEndAt - Date.now()) / 60000)} د`; };
    updateLabel();
    state.sleepIntervalId = setInterval(updateLabel, 15000);
    state.sleepTimeoutId = setTimeout(() => {
      clearInterval(state.sleepIntervalId);
      const startVol = audio.volume;
      let step = 0;
      const fade = setInterval(() => {
        step++;
        audio.volume = Math.max(0, startVol * (1 - step / 20));
        if (step >= 20) {
          clearInterval(fade);
          audio.pause();
          if (window.Maspero) window.Maspero.pause();
          audio.volume = startVol;
          els.sleepTimerLabel.textContent = '';
          showToast('توقف الصوت بانتهاء مؤقت النوم');
        }
      }, 400);
    }, minutes * 60000);
    showToast(`سيتوقف الصوت بعد ${minutes} دقيقة`);
  }

  // ---------- Car mode: wake lock + swipe ----------
  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator) {
        state.wakeLock = await navigator.wakeLock.request('screen');
        els.wakeBadge.classList.remove('hidden');
        state.wakeLock.addEventListener('release', () => els.wakeBadge.classList.add('hidden'));
      }
    } catch (e) { /* not allowed */ }
  }
  function releaseWakeLock() {
    try { if (state.wakeLock) state.wakeLock.release(); } catch (e) { /* ignore */ }
    state.wakeLock = null;
    els.wakeBadge.classList.add('hidden');
  }
  const carOpen = () => !els.carModeOverlay.classList.contains('hidden');
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && carOpen()) requestWakeLock();
  });
  let touchX = null, touchY = null;
  els.carModeOverlay.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; touchX = t.clientX; touchY = t.clientY; }, { passive: true });
  els.carModeOverlay.addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchX, dy = t.clientY - touchY;
    touchX = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) playRelative(dx < 0 ? 1 : -1); // RTL: سحب لليسار = التالي
  }, { passive: true });

  // ---------- Event wiring ----------
  document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => {
    state.activeTab = b.getAttribute('data-tab');
    safeSet('car_audio_tab', state.activeTab);
    renderTabs(); renderList();
  }));
  document.querySelectorAll('.qmode-btn').forEach(b => b.addEventListener('click', () => {
    state.quranMode = b.getAttribute('data-qmode');
    safeSet('car_audio_qmode', state.quranMode);
    renderTabs(); renderList();
  }));
  els.moshafSelect.addEventListener('change', () => {
    state.moshafId = Number(els.moshafSelect.value);
    safeSet('car_audio_moshaf', state.moshafId);
    renderList();
  });

  [['playPauseBtn', togglePlayPause], ['miniPlayBtn', togglePlayPause], ['carPlayPauseBtn', togglePlayPause],
   ['prevBtn', () => playRelative(-1)], ['nextBtn', () => playRelative(1)], ['miniPrevBtn', () => playRelative(-1)], ['miniNextBtn', () => playRelative(1)],
   ['carPrevBtn', () => playRelative(-1)], ['carNextBtn', () => playRelative(1)],
   ['rewind15Btn', () => seekBy(-15)], ['forward15Btn', () => seekBy(15)], ['carRew15Btn', () => seekBy(-15)], ['carFwd15Btn', () => seekBy(15)],
  ].forEach(([id, fn]) => $(id).addEventListener('click', fn));

  let seeking = false;
  els.seekBar.addEventListener('input', () => {
    seeking = true;
    if (!state.currentItem || state.currentItem.isLive) return;
    if (isFinite(audio.duration)) els.currentTimeLabel.textContent = formatTime((Number(els.seekBar.value) / 1000) * audio.duration);
  });
  els.seekBar.addEventListener('change', () => {
    seeking = false;
    if (!state.currentItem || state.currentItem.isLive) return;
    if (isFinite(audio.duration)) audio.currentTime = (Number(els.seekBar.value) / 1000) * audio.duration;
  });

  $('favCurrentBtn').addEventListener('click', () => { if (state.currentItem) toggleFavorite(state.currentItem.id); });
  els.lyricsBtn.addEventListener('click', () => { state.lyricsOpen = !state.lyricsOpen; renderLyrics(); });
  $('closeLyricsBtn').addEventListener('click', () => { state.lyricsOpen = false; renderLyrics(); });
  $('addLrcBtn').addEventListener('click', () => attachLyricsFile('lrc'));
  $('addTrBtn').addEventListener('click', () => attachLyricsFile('tr'));
  els.toggleTrBtn.addEventListener('click', () => { state.showTr = !state.showTr; renderLyrics(); });

  els.speedBtn.addEventListener('click', () => {
    const idx = SPEEDS.indexOf(state.playbackRate);
    state.playbackRate = SPEEDS[(idx + 1) % SPEEDS.length];
    els.speedBtn.textContent = state.playbackRate + 'x';
    if (state.currentItem && !state.currentItem.isLive) audio.playbackRate = state.playbackRate;
    showToast(`سرعة التشغيل: ${state.playbackRate}x`);
  });
  $('muteBtn').addEventListener('click', () => {
    audio.muted = !audio.muted;
    setIcon('muteIcon', audio.muted ? 'volume-x' : 'volume-2');
    refreshIcons();
  });
  els.volumeBar.addEventListener('input', () => {
    audio.volume = Number(els.volumeBar.value);
    if (audio.volume > 0 && audio.muted) { audio.muted = false; setIcon('muteIcon', 'volume-2'); refreshIcons(); }
  });
  els.searchInput.addEventListener('input', () => { state.searchQuery = els.searchInput.value; renderList(); });
  $('refreshEgyptBtn').addEventListener('click', () => loadEgyptStations(true));
  $('searchOnlineBtn').addEventListener('click', searchOnlineStations);
  $('dismissHintBtn').addEventListener('click', () => els.apiHintBar.classList.add('hidden'));
  $('pickFilesBtn').addEventListener('click', () => els.fileInput.click());

  $('shuffleLocalBtn').addEventListener('click', () => {
    if (state.localTracks.length < 2) return;
    for (let i = state.localTracks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [state.localTracks[i], state.localTracks[j]] = [state.localTracks[j], state.localTracks[i]];
    }
    renderList();
    showToast('تم خلط الترتيب عشوائياً');
  });
  $('repeatModeBtn').addEventListener('click', () => {
    const order = ['all', 'one', 'off'];
    state.repeatMode = order[(order.indexOf(state.repeatMode) + 1) % order.length];
    setIcon('repeatIcon', state.repeatMode === 'one' ? 'repeat-1' : 'repeat');
    iconEl('repeatIcon').classList.toggle('text-emerald-400', state.repeatMode !== 'off');
    refreshIcons();
    showToast({ all: 'تكرار الكل', one: 'تكرار المقطع', off: 'إيقاف التكرار' }[state.repeatMode]);
  });

  $('carModeToggleBtn').addEventListener('click', () => {
    els.carModeOverlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    renderQuickPresets();
    requestWakeLock();
    if (window.Maspero) window.Maspero.syncCarClass();
  });
  $('exitCarModeBtn').addEventListener('click', () => {
    els.carModeOverlay.classList.add('hidden');
    document.body.style.overflow = '';
    releaseWakeLock();
    if (window.Maspero) window.Maspero.syncCarClass();
  });

  $('addStreamBtn').addEventListener('click', () => els.addStreamModal.classList.remove('hidden'));
  $('closeAddStreamModal').addEventListener('click', () => els.addStreamModal.classList.add('hidden'));
  $('cancelAddStreamBtn').addEventListener('click', () => els.addStreamModal.classList.add('hidden'));
  $('addStreamForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('customNameInput').value.trim();
    const url = $('customUrlInput').value.trim();
    const category = $('customCategoryInput').value;
    if (!name || !url) return;
    if (!isDirectStreamUrl(url)) { showToast('أدخل رابط بث صوتي مباشر يبدأ بـ https (وليس صفحة موقع أو قائمة m3u/pls)'); return; }
    const item = { id: 'custom-' + Date.now(), kind: 'station', name, subtitle: 'رابط مضاف يدوياً • بث مباشر', category, url, isLive: true, custom: true };
    state.customStations.unshift(item);
    safeSet('car_audio_custom_stations', state.customStations);
    els.addStreamModal.classList.add('hidden');
    $('addStreamForm').reset();
    state.activeTab = category;
    if (category === 'quran') state.quranMode = 'radio';
    renderTabs(); renderQuickPresets(); renderList();
    playItem(item, getCurrentFilteredList());
    showToast('تم حفظ وتشغيل المحطة');
  });

  $('sleepTimerBtn').addEventListener('click', () => els.sleepModal.classList.remove('hidden'));
  $('closeSleepModal').addEventListener('click', () => els.sleepModal.classList.add('hidden'));
  document.querySelectorAll('.sleep-opt').forEach(b => b.addEventListener('click', () => {
    setSleepTimer(Number(b.getAttribute('data-sleep')));
    els.sleepModal.classList.add('hidden');
  }));

  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target && e.target.tagName) || '')) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlayPause(); }
    else if (e.code === 'ArrowRight') seekBy(-15);
    else if (e.code === 'ArrowLeft') seekBy(15);
  });
  window.addEventListener('online', () => { updateNetworkBadge(); renderTabs(); showToast('عاد الاتصال بالإنترنت'); if (!state.fetchedStations.length) loadEgyptStations(false); });
  window.addEventListener('offline', () => { updateNetworkBadge(); renderTabs(); showToast('لا يوجد اتصال — تعمل السور المحفوظة وملفاتك فقط'); });
  window.addEventListener('pagehide', () => saveResume(true));

  // منع فتح أي رابط خارجي من داخل التطبيق
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    try { if (new URL(a.href, location.href).origin !== location.origin) e.preventDefault(); } catch (err) { e.preventDefault(); }
  }, true);

  // واجهة يستخدمها ملف الثيمات (متابعة ختمة رمضان)
  let lastVideoPlaying = null;
  window.CarApp = {
    surahNames: SURAH_NAMES,
    current: () => state.currentItem,
    allItems: () => [...getAllStations(), ...state.localTracks, ...(window.Maspero ? window.Maspero.items() : [])],
    isPlaying: () => state.isPlaying,
    rerender: () => renderList(),
    itemById: findItemById,
    openTab,
    toggleFavorite,
    isFav,
    favorites: () => state.favorites.slice(),
    formatTime,
    toast: showToast,
    builtin: () => BUILTIN_STATIONS,
    // آخر ما استُمع إليه ولم يكتمل: سور وملفات (مع موضع التوقف)
    recent: () => state.recent.map(r => { const it = findItemById(r.id); return it ? { item: it, at: r.at, pos: state.resume[r.id] || 0 } : null; }).filter(Boolean),
    openCarMode: () => $('carModeToggleBtn').click(),
    _videoState({ playing, loading, episode }) {
      if (!state.currentItem || state.currentItem.kind !== 'video') return;
      state.isPlaying = playing; state.isLoading = loading;
      if (episode) state.episode = episode;
      updatePlayerUI();
      if (playing !== lastVideoPlaying) { lastVideoPlaying = playing; renderList(); emitChange(); }
    },
    _videoClosed() { state.currentItem = null; state.isPlaying = false; state.isLoading = false; updatePlayerUI(); renderList(); emitChange(); },
    next: () => playRelative(1),
    prev: () => playRelative(-1),
    pause: () => { audio.pause(); if (window.Maspero) window.Maspero.pause(); },
    resume() { if (state.currentItem && audio.paused) togglePlayPause(); else if (!state.currentItem) togglePlayPause(); },
    playById(id) {
      const it = findItemById(id);
      if (!it) return false;
      const list = it.kind === 'local' ? state.localTracks : it.kind === 'video' ? [it] : it.kind === 'surah' ? surahListFor(it.moshafId) : getAllStations().filter(s => s.category === it.category);
      playItem(it, list.length ? list : [it]);
      return true;
    },
    refreshArt() { updateDiscArt(); updateMediaSession(); },
    playSurah(n) {
      state.activeTab = 'quran'; state.quranMode = 'surah';
      safeSet('car_audio_tab', 'quran'); safeSet('car_audio_qmode', 'surah');
      renderTabs(); renderList();
      const item = makeSurahItem(state.moshafId, n) || makeSurahItem(118, n);
      if (item) playItem(item, surahListFor(item.moshafId));
    },
  };

  // ---------- Init ----------
  renderMoshafSelect();
  renderTabs();
  renderQuickPresets();
  renderList();
  updatePlayerUI();
  updateNetworkBadge();
  Promise.all([loadPersistedTracks(), loadOfflineIndex()]).then(() => { renderTabs(); renderQuickPresets(); renderList(); emitChange(); });
  loadEgyptStations(false);

  // اختصارات الشاشة الرئيسية: ?play=quran-cairo أو ?car=1
  (function handleShortcuts() {
    const q = new URLSearchParams(location.search);
    const id = q.get('play');
    if (q.get('car') === '1') $('carModeToggleBtn').click();
    if (id) {
      const it = findItemById(id);
      if (it && (it.kind === 'video' || it.kind === 'surah')) {
        if (it.kind === 'video') openTab('maspero', { mcat: it.mcat });
        playItem(it, it.kind === 'surah' ? surahListFor(it.moshafId) : null);
      } else if (it) {
        state.currentItem = it; state.currentQueue = getAllStations().filter(s => s.category === it.category); state.currentIndex = state.currentQueue.findIndex(x => x.id === it.id);
        updatePlayerUI();
        startSource(resolveSrc(it));
      }
    }
  })();

  // ---------- PWA: service worker + install ----------
  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
    // إصدار جديد استلم التحكم: يُحمَّل عند الفتح القادم دون قطع الاستماع الحالي
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) showToast('تم تنزيل تحديث جديد — يظهر عند فتح التطبيق القادم'); });
  }
  let deferredPrompt = null;
  const installBtn = $('installAppBtn');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferredPrompt = e;
    installBtn.classList.remove('hidden'); installBtn.classList.add('flex');
  });
  installBtn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    installBtn.classList.add('hidden'); installBtn.classList.remove('flex');
  });
  window.addEventListener('appinstalled', () => { installBtn.classList.add('hidden'); installBtn.classList.remove('flex'); });
})();
