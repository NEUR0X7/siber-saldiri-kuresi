// Haberleri ülkelere ayırır. Önce başlıkta adı geçen ülkeye bakılır (başlığın kendi dilinde);
// başlıkta ülke yoksa haber, yayının ülkesine "basından" işaretiyle yazılır: konusu başka bir ülke olabilir. Büyük/küçük harf ayrılır: "US" ülkedir, "us" değildir.
const EN = {
  US: ['US', 'U.S.', 'USA', 'America', 'American', 'Americans'], GB: ['UK', 'U.K.', 'Britain', 'British', 'England', 'Scotland', 'Scottish', 'Wales'],
  TR: ['Turkey', 'Türkiye', 'Turkish'], DE: ['German', 'Germans'], FR: ['French'], NL: ['Dutch', 'Holland'], ES: ['Spanish'], IT: ['Italian'],
  PT: ['Portuguese'], BE: ['Belgian'], CH: ['Swiss'], AT: ['Austrian'], PL: ['Polish'], CZ: ['Czech', 'Czechia'], SK: ['Slovak'], HU: ['Hungarian'],
  RO: ['Romanian'], BG: ['Bulgarian'], GR: ['Greek'], CY: ['Cypriot'], SE: ['Swedish'], NO: ['Norwegian'], DK: ['Danish'], FI: ['Finnish'],
  IS: ['Icelandic'], IE: ['Irish'], EE: ['Estonian'], LV: ['Latvian'], LT: ['Lithuanian'], UA: ['Ukrainian'], RU: ['Russian', 'Russians'],
  BY: ['Belarusian'], MD: ['Moldovan'], RS: ['Serbian'], HR: ['Croatian'], SI: ['Slovenian'], AL: ['Albanian'], BA: ['Bosnia', 'Bosnian'],
  AM: ['Armenian'], AZ: ['Azerbaijani'], KZ: ['Kazakh'], CN: ['Chinese'], TW: ['Taiwanese'], HK: ['Hong Kong'], JP: ['Japanese'],
  KR: ['South Korea', 'South Korean'], KP: ['North Korea', 'North Korean', 'North Koreans', 'DPRK'], IN: ['Indian'], PK: ['Pakistani'],
  BD: ['Bangladeshi'], LK: ['Sri Lankan'], NP: ['Nepali', 'Nepalese'], AF: ['Afghan'], VN: ['Vietnamese'], TH: ['Thai'], ID: ['Indonesian'],
  MY: ['Malaysian'], SG: ['Singaporean'], PH: ['Filipino', 'Philippine'], MM: ['Myanmar', 'Burmese'], KH: ['Cambodian'], AU: ['Australian', 'Melbourne', 'Sydney'],
  NZ: ['New Zealander'], IR: ['Iranian', 'Iranians'], IQ: ['Iraqi'], IL: ['Israeli'], PS: ['Palestine', 'Palestinian', 'Gaza'], SY: ['Syrian'],
  LB: ['Lebanese'], JO: ['Jordanian'], SA: ['Saudi'], AE: ['UAE', 'Emirati', 'Dubai'], QA: ['Qatari'], KW: ['Kuwaiti'], YE: ['Yemeni'],
  EG: ['Egyptian'], LY: ['Libyan'], TN: ['Tunisian'], DZ: ['Algerian'], MA: ['Moroccan'], NG: ['Nigerian'], GH: ['Ghanaian'], KE: ['Kenyan'],
  ET: ['Ethiopian'], ZA: ['South African'], CI: ['Ivory Coast'], CD: ['DR Congo', 'DRC'], CA: ['Canadian'], MX: ['Mexican'], BR: ['Brazilian'],
  AR: ['Argentine', 'Argentinian'], CL: ['Chilean'], CO: ['Colombian'], PE: ['Peruvian'], VE: ['Venezuelan'], CU: ['Cuban'], GE: ['Georgian'],
};
// Her ülkede bulunan kurumlar: başlıkta başka bir ülke varsa Türkiye sayılmaz ("Fransa'da İçişleri Bakanlığı'na siber saldırı").
const GENEL_KURUM = ['Emniyet', 'Jandarma', 'İçişleri Bakanı', 'İçişleri Bakanlığı'];
const TR = {
  // Yerli haberler çoğu zaman "Türkiye" demez; kurum, marka ve büyükşehir adları da Türkiye sayılır.
  TR: ['Türk', 'USOM', 'Siber Güvenlik Başkanlığı', 'BTK', 'KVKK', 'TÜBİTAK', 'BDDK', 'TCMB', 'MASAK', 'TBMM', 'EGM', 'MEB', 'SGK', 'PTT', 'THY', 'ASELSAN',
    'HAVELSAN', 'ROKETSAN', 'Baykar', 'AFAD', 'ÖSYM', 'YÖK', 'TCDD', 'TRT', 'İBB', 'e-Devlet', 'e-Nabız', 'Yargıtay', 'Danıştay',
    'Ekşi Sözlük', 'Trendyol', 'Hepsiburada', 'Yemeksepeti', 'Sahibinden', 'Turkcell', 'TurkNet', 'Paribu', 'BtcTurk', 'Papara', 'Akbank', 'İş Bankası',
    'Ziraat Bankası', 'Halkbank', 'VakıfBank', 'Yapı Kredi', 'Garanti BBVA', 'Pegasus Hava', 'Arçelik', 'Vestel', 'Tüpraş', 'Togg',
    'İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Adana', 'Konya', 'Gaziantep', 'Kocaeli', 'Mersin', 'Diyarbakır', 'Kayseri', 'Samsun', 'Eskişehir',
    'Trabzon', 'Sakarya', ...GENEL_KURUM],
  US: ['ABD', 'Amerika', 'Amerikan'], GB: ['İngiltere', 'İngiliz'], RU: ['Rus'], DE: ['Alman'], FR: ['Fransız'], GR: ['Yunan'], UA: ['Ukrayna'],
  JP: ['Japon'], IT: ['İtalyan'], ES: ['İspanyol'], NL: ['Hollanda'], AE: ['BAE'], KR: ['Güney Kore'], KP: ['Kuzey Kore'], CN: ['Çin'],
};
// Adı kişi, eyalet, sıradan bir sözcük ya da başka bir ülkenin parçası olabilenler.
const BELIRSIZ = new Set(['GE', 'JO', 'TD', 'JE', 'GN', 'DM', 'CG', 'MF', 'NU', 'ML', 'IM', 'NF']);
const EKLI = new Set(['pl', 'cs', 'sk', 'hu', 'ru', 'uk', 'bg', 'hr', 'el', 'fi', 'ro', 'sv', 'no', 'da']); // ülke adı çekim eki alır
const BITISIK = new Set(['ja', 'ko', 'zh-TW', 'th', 'fa', 'vi']);

const kacir = (a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const diller = new Map();

function dilKalibi(dil, kodlar) {
  if (diller.has(dil)) return diller.get(dil);
  const adlar = new Intl.DisplayNames([dil], { type: 'region' });
  const kod = new Map();
  for (const k of kodlar) {
    if (BELIRSIZ.has(k)) continue;
    const ad = adlar.of(k);
    if (ad && ad !== k) kod.set(EKLI.has(dil) && ad.length > 5 ? ad.slice(0, -1) : ad, k);
  }
  for (const [k, liste] of Object.entries(dil === 'en' ? EN : dil === 'tr' ? TR : {})) for (const a of liste) kod.set(a, k);
  const secenekler = [...kod.keys()].sort((a, b) => b.length - a.length).map(kacir).join('|');
  const son = EKLI.has(dil) ? '\\p{L}{0,4}(?!\\p{L})' : dil === 'tr' ? '(?:l[iıuü](?:l[ae]r)?)?(?!\\p{L})' : '(?![\\p{L}\\p{N}])';
  const kalip = BITISIK.has(dil) ? new RegExp(`(${secenekler})`, 'gu') : new RegExp(`(?<![\\p{L}\\p{N}])(${secenekler})${son}`, 'gu');
  diller.set(dil, { kalip, kod });
  return diller.get(dil);
}

export function haberleriAyir(haberler, kodlar) {
  const ulkeler = new Map();
  for (const h of haberler) {
    const { kalip, kod } = dilKalibi(h.dil, kodlar);
    const adlar = h.resmi ? [] : [...h.baslik.matchAll(kalip)].map((m) => m[1]);
    const belirli = adlar.filter((a) => !GENEL_KURUM.includes(a));
    const gecen = new Set((belirli.length ? belirli : adlar).map((a) => kod.get(a)));
    const ekle = (k, kayit) => ulkeler.set(k, [...(ulkeler.get(k) ?? []), kayit]);
    for (const k of gecen) ekle(k, h);
    if (!gecen.size && h.ulke) ekle(h.ulke, h.resmi ? h : { ...h, basindan: true });
  }
  return ulkeler;
}

// Her siber haberde geçebilen kökler iki haberin aynı olay olduğunu göstermez.
const SIRADAN = new Set(`bir ile için yeni son tüm çok daha olan siber veri veril saldı güven ihlal hacke hackl hack sızdı sızın kişis kişi türki
milyo bin bilgi açığı yazıl zarar fidye şirke uğrad etkil yapay zeka göre karşı sonra olabi parol kulla uyarı`.split(/\s+/));
const kokler = (h) => new Set((h.tr ?? h.baslik).toLocaleLowerCase('tr').match(/[\p{L}\p{N}]{3,}/gu)?.map((s) => s.slice(0, 5)).filter((s) => !SIRADAN.has(s)));

// Aynı olayı anlatan haberlerden yalnızca ilki kalır.
export function tekilOlaylar(haberler) {
  const kalan = [];
  for (const h of haberler) {
    const k = kokler(h);
    if (!kalan.some((b) => [...k].filter((s) => b.k.has(s)).length >= 2)) kalan.push({ h, k });
  }
  return kalan.map((b) => b.h);
}
