import { cizgi } from './cizgi.js';
import { tekilOlaylar } from './haber-ulke.js';
import { ilgililer, sakla, secilenler, URUNLER } from './urunler.js';

const $ = (id) => document.getElementById(id);
const yuzde = new Intl.NumberFormat('tr-TR', { style: 'percent', maximumSignificantDigits: 2 });
const sayi = new Intl.NumberFormat('tr-TR');
const gunSaat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const bolgeAdi = new Intl.DisplayNames('tr', { type: 'region', fallback: 'none' });
const gun = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const gecen = new Intl.RelativeTimeFormat('tr', { numeric: 'auto' });
const GUN = 24 * 3600_000;
const OZET_SINIRI = 6;    // ülke özetinde bölüm başına satır
const URUN_SINIRI = 4;    // ürün başına uyarı
const BASIN_SINIRI = 4;   // bunlardan sonra ülke basınından satır
const HABER_SINIRI = 40; // haber sekmesindeki satır
const yerel = ['localhost', '127.0.0.1'].includes(location.hostname);

export const oran = (v) => (v == null ? 'Veri yok' : v < 0.01 ? `<${yuzde.format(0.0001)}` : yuzde.format(v / 100));
const gunAdi = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
const kat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

// [yön, ülke, ortalama, şimdi]
export function degisimMetni([yon, , once, simdi]) {
  const ad = `${yon} payı`;
  if (simdi > once) return `${ad} ${kat.format(simdi / once)} katına çıktı`;
  return `${ad} %${Math.round((1 - simdi / once) * 100)} azaldı`;
}
export const uzunTarih = (z) => gun.format(new Date(z));
const tarih = (z) => gunSaat.format(new Date(z));

const KORUMA = {
  DDOS: 'DDoS koruması', WAF: 'Güvenlik duvarı', IP_REPUTATION: 'IP itibarı', ACCESS_RULES: 'Erişim kuralı',
  BOT_MANAGEMENT: 'Bot yönetimi', API_SHIELD: 'API koruması', DATA_LOSS_PREVENTION: 'Veri sızıntısı',
};
const SEKTOR = {
  'Professional Services': 'Profesyonel hizmetler', 'Business Services': 'İş hizmetleri', Healthcare: 'Sağlık',
  Manufacturing: 'İmalat', 'Financial Services': 'Finans', Technology: 'Teknoloji', Transportation: 'Ulaşım',
  'Transportation/Logistics': 'Ulaşım ve lojistik', 'Government & Defense': 'Kamu ve savunma', 'Public Sector': 'Kamu',
  'Retail & E-Commerce': 'Perakende', 'Consumer Services': 'Tüketici hizmetleri', 'Agriculture and Food Production': 'Tarım ve gıda',
  Hospitality: 'Turizm ve konaklama', 'Hospitality and Tourism': 'Turizm ve konaklama', 'Energy & Utilities': 'Enerji',
  Energy: 'Enerji', Education: 'Eğitim', Construction: 'İnşaat', Telecommunication: 'Telekom', Telecommunications: 'Telekom',
};
// MITRE ATT&CK taktikleri
const TAKTIK = {
  TA0043: 'keşif', TA0042: 'altyapı hazırlama', TA0001: 'ilk erişim', TA0002: 'kod çalıştırma', TA0003: 'kalıcılık',
  TA0004: 'yetki yükseltme', TA0005: 'savunmadan kaçınma', TA0006: 'parola ele geçirme', TA0007: 'ağı keşfetme',
  TA0008: 'ağda yayılma', TA0009: 'veri toplama', TA0011: 'uzaktan komuta', TA0010: 'veri sızdırma', TA0040: 'şifreleme ve zarar verme',
};
const sektorAdi = (s) => SEKTOR[s] ?? (!s || /^(other|not found)$/i.test(s) ? 'Sektör belirsiz' : s);

function el(etiket, sinif, metin) {
  const e = document.createElement(etiket);
  if (sinif) e.className = sinif;
  if (metin != null) e.textContent = metin;
  return e;
}

function once(z) {
  const dk = Math.round((new Date(z) - Date.now()) / 60_000);
  if (dk > -60) return gecen.format(Math.min(dk, -1), 'minute');
  return dk > -36 * 60 ? gecen.format(Math.round(dk / 60), 'hour') : gecen.format(Math.round(dk / 1440), 'day');
}

const sonGun = (z) => Date.now() - new Date(z) < GUN;

// Türkiye köşesinde son iki günün olayları genel haberlerden önce gelir.
const oncelik = (h) => (h.tur === 'olay' && Date.now() - new Date(h.zaman) < 2 * GUN ? 1 : 0);

function haberSatiri(h) {
  const li = el('li');
  const a = el('a', 'haber');
  a.href = h.adres;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  const baslik = el('span', 'baslik-metni', h.tr ?? h.baslik);
  if (h.tr) a.title = `Özgün başlık: ${h.baslik}`;
  else baslik.lang = h.dil;
  const zaman = el('time', null, once(h.zaman));
  zaman.dateTime = h.zaman;
  const alt = el('span', 'tur', `${h.kaynak}${h.resmi ? ' (resmî)' : ''}, `);
  alt.append(zaman);
  a.append(baslik, alt);
  li.append(a);
  return li;
}

function bilgiDoldur(id, satirlar) {
  $(id).replaceChildren(...satirlar.filter(([, deger]) => deger).map(([ad, deger]) => {
    const d = el('div');
    d.append(el('dt', null, ad), el('dd', null, deger));
    return d;
  }));
}

export class Arayuz {
  constructor({ sakin, ulkeSec, olaySec }) {
    this.sakin = sakin;
    this.ulkeSec = ulkeSec;
    this.olaySec = olaySec;
    this.satirlar = new Map();

    this.urunler = secilenler();
    $('urunler').open = !this.urunler.size;
    $('urun-sec').append(...URUNLER.map((u) => {
      const b = el('button', null, u.ad);
      b.type = 'button';
      b.setAttribute('aria-pressed', this.urunler.has(u.id));
      b.addEventListener('click', () => {
        if (!this.urunler.delete(u.id)) this.urunler.add(u.id);
        b.setAttribute('aria-pressed', this.urunler.has(u.id));
        sakla(this.urunler);
        this.urunUyarilari();
      });
      return b;
    }));

    const sekmeler = [$('sekme-bugun'), $('sekme-kayit'), $('sekme-haber')];
    const ac = (secilen) => {
      for (const s of sekmeler) {
        s.setAttribute('aria-selected', s === secilen);
        s.tabIndex = s === secilen ? 0 : -1;
        $(s.getAttribute('aria-controls')).hidden = s !== secilen;
      }
    };
    for (const s of sekmeler) {
      s.addEventListener('click', () => {
        ac(s);
        const kayit = s.closest('.kayit'); // telefonda uzun listenin ortasından geçiliyorsa
        if (kayit.getBoundingClientRect().top < 0) kayit.scrollIntoView();
      });
      s.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const n = sekmeler.length;
        const diger = sekmeler[(sekmeler.indexOf(s) + (e.key === 'ArrowRight' ? 1 : n - 1)) % n];
        ac(diger);
        diger.focus();
      });
    }
  }

  ulkeAdi(kod, ulkeler) {
    if (!kod) return 'Ülke belirsiz';
    try { return ulkeler.get(kod)?.ad ?? bolgeAdi.of(kod) ?? kod; } catch { return kod; }
  }

  durum(veri) {
    const r = veri?.radar.durum;
    const [baslik, metin] = !veri
      ? yerel
        ? ['Veri sunucusu yanıt vermiyor.', 'Proje klasöründe python3 sunucu.py komutunu çalıştır; sayfa kendiliğinden devam eder.']
        : ['Veri şu an okunamıyor.', 'Sayfa kendiliğinden yeniden deneyecek.']
      : r === 'anahtar-yok'
        ? ['Cloudflare anahtarı bekleniyor.', 'Anahtarı cloudflare-anahtari.txt dosyasına ekleyince yaylar başlar. Fidye yazılımı kaydı şimdiden gerçek.']
        : r === 'anahtar-gecersiz'
          ? ['Cloudflare anahtarı kabul edilmedi.', 'cloudflare-anahtari.txt dosyasındaki anahtarın eksiksiz ve Radar okuma izinli olduğunu kontrol et.']
          : r === 'hata'
            ? ['Cloudflare Radar şu an okunamıyor.', 'Yaylar, bağlantı düzelince başlar.']
            : ['Gerçek veri.', 'Yaylar ülkeler arası saldırı oranlarını canlandırır; her yay tek bir saldırı değildir.'];
    $('veri-baslik').textContent = baslik;
    $('veri-metin').textContent = metin;
    const an = (k) => (k?.guncelleme ? `, ${tarih(k.guncelleme)}${k.durum === 'eski' ? ' (güncellenemiyor)' : ''}` : ', okunamadı');
    $('radar-an').textContent = r?.startsWith('anahtar') ? ', anahtar bekliyor' : an(veri?.radar);
    $('fidye-an').textContent = an(veri?.fidye);
    $('haber-an').textContent = veri?.haber?.kaynakSayisi ? `; ${veri.haber.kaynakSayisi} haber ve resmî uyarı kaynağı${an(veri.haber)}` : '';
  }

  oranlar(veri) {
    const doldur = (id, liste, ad) => {
      const satirlar = (liste ?? []).slice(0, 3).map(([k, v]) => {
        const d = el('div');
        d.append(el('dt', null, ad(k)), el('dd', null, oran(v)));
        return d;
      });
      $(id).replaceChildren(...satirlar);
      $(id).nextElementSibling.hidden = satirlar.length > 0;
    };
    doldur('koruma', veri?.radar.koruma, (k) => KORUMA[k.toUpperCase()] ?? k.replaceAll('_', ' '));
    doldur('yontem', veri?.radar.yontem, (k) => k.replaceAll('_', ' '));

    const olaylar = veri?.fidye.olaylar ?? [];
    const kutular = [];
    if (olaylar.length) {
      const son = olaylar.filter((o) => sonGun(o.zaman)).length;
      const gruplar = new Map();
      for (const o of olaylar) if (o.grup) gruplar.set(o.grup, (gruplar.get(o.grup) ?? 0) + 1);
      const [grup, adet] = [...gruplar].sort((a, b) => b[1] - a[1])[0] ?? [];
      const kutu = (ad, deger) => { const d = el('div'); d.append(el('dt', null, ad), el('dd', null, deger)); kutular.push(d); };
      // Kaynak yalnızca son 100 duyuruyu verir; hepsi son güne sığarsa gerçek sayı daha yüksek olabilir.
      kutu('Son 24 saat', son === olaylar.length ? `${sayi.format(son)}+` : sayi.format(son));
      if (grup) kutu(`${grup}, son ${olaylar.length} duyuruda`, sayi.format(adet));
    }
    $('fidye').replaceChildren(...kutular);
    $('fidye').nextElementSibling.hidden = kutular.length > 0;
  }

  satir(olay, ulkeler) {
    const li = el('li');
    const kutu = el('button', 'satir');
    kutu.type = 'button';
    kutu.addEventListener('click', (e) => this.olaySec(olay, e.detail === 0));
    const zaman = el('time', null, tarih(olay.zaman));
    zaman.dateTime = olay.zaman;
    kutu.append(zaman, el('span', 'yer', this.ulkeAdi(olay.ulke, ulkeler)),
      el('span', 'tur', [sektorAdi(olay.sektor), olay.grup].filter(Boolean).join(', ')));
    li.append(kutu);
    return li;
  }

  kayit(olaylar, ulkeler) {
    const yeni = new Map(olaylar.map((o) => [o.anahtar, this.satirlar.get(o.anahtar) ?? this.satir(o, ulkeler)]));
    this.satirlar = yeni;
    $('akis').replaceChildren(...yeni.values());
    $('akis-bos').hidden = olaylar.length > 0;
  }

  // Seçilen ürünler için son 7 günün başlıkları ve kısa bir önlem
  urunUyarilari() {
    const secili = URUNLER.filter((u) => this.urunler.has(u.id));
    const haberler = this.tumHaberler ?? [];
    const sessiz = [];
    const bolumler = [];
    for (const u of secili) {
      const bulunan = ilgililer(u, haberler);
      if (!bulunan.length) { sessiz.push(u.ad); continue; }
      const s = el('section');
      const liste = el('ol');
      liste.append(...bulunan.slice(0, URUN_SINIRI).map(haberSatiri));
      s.append(el('h3', null, u.ad), el('p', 'oneri', u.oneri), liste);
      bolumler.push(s);
    }
    if (sessiz.length && haberler.length) bolumler.push(el('p', 'yok', `Son 7 günde haber çıkmayanlar: ${sessiz.join(', ')}`));
    $('urun-uyari').replaceChildren(...bolumler);
    $('haber-ayrac').hidden = !secili.length;
  }

  haberler(haber) {
    this.tumHaberler = haber?.haberler ?? [];
    this.urunUyarilari();
    const liste = (haber?.haberler ?? []).filter((h) => !h.ulke); // ülke yayınları ülke özetinde
    $('haberler').replaceChildren(...liste.slice(0, HABER_SINIRI).map(haberSatiri));
    const ceviri = haber?.ceviri;
    for (const n of document.querySelectorAll('.ceviri-notu')) {
      n.textContent = !haber?.haberler ? '' : ceviri === 'tamam' || haber.haberler.some((h) => h.tr)
        ? 'Yabancı başlıklar otomatik çevrilir. Özgünü, başlığın üzerinde bekleyince görünür.'
        : ceviri ? 'Çeviri şu an çalışmıyor, başlıklar özgün dilinde.' : 'Başlıklar Türkçeye çevriliyor.';
    }
    $('haber-bos').hidden = liste.length > 0;
    $('haber-bos').textContent = haber ? 'Haberler şu an okunamıyor' : 'Haberler alınıyor';
  }

  bugun(veri, ulkeler) {
    const { ozet, radar } = veri ?? {};
    $('bugun-tarih').textContent = ozet ? gunAdi.format(new Date(`${ozet.gun}T12:00:00`)) : 'Öne çıkanlar';
    $('bugun-paylas').hidden = !ozet;
    $('bugun-not').textContent = ozet ? 'Olayları yapay zekâ seçer, metinler haberlerin kendi başlıklarıdır. Her sabah yenilenir.' : veri ? 'Günün listesi hazırlanıyor' : 'Günün listesi şu an okunamıyor';
    $('bugun-ozet').replaceChildren(...(ozet?.olaylar ?? []).map((c) => {
      const li = el('li');
      const kaynak = el('span', 'tur');
      c.kaynaklar.forEach((k, i) => {
        const a = el('a', null, k.ad);
        a.href = k.adres;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        kaynak.append(i ? ', ' : '', a);
      });
      li.append(el('p', null, c.metin), kaynak);
      return li;
    }));

    const hareketler = (radar?.degisim ?? []).filter(([, kod]) => ulkeler.has(kod));
    $('bugun-degisim').hidden = !hareketler.length;
    $('bugun-hareket').replaceChildren(...hareketler.map((d) => {
      const li = el('li');
      const kutu = el('button', 'haber');
      const ulke = ulkeler.get(d[1]);
      kutu.type = 'button';
      kutu.append(el('span', 'baslik-metni', `${ulke.ad}: ${degisimMetni(d)}`), el('span', 'tur', `${oran(d[2])} idi, şimdi ${oran(d[3])}`));
      kutu.addEventListener('click', (e) => this.ulkeSec(ulke, e.detail === 0));
      li.append(kutu);
      return li;
    }));
  }

  olay(olay, { veri, olaylar, ulkeler }) {
    const ulke = ulkeler.get(olay.ulke);
    const profil = veri?.fidye.gruplar?.[olay.grup?.toLowerCase()];
    const ayniGrup = olaylar.filter((o) => o.grup && o.grup === olay.grup);
    const sektor = sektorAdi(olay.sektor);
    this.ozetiKapat();
    $('olay').hidden = false;
    $('olay').scrollTop = 0;
    $('olay-ad').textContent = this.ulkeAdi(olay.ulke, ulkeler);
    $('olay-tur').textContent = 'Fidye yazılımı duyurusu';
    bilgiDoldur('olay-bilgi', [
      ['Sektör', sektor === 'Sektör belirsiz' ? 'Belirsiz' : sektor],
      ['Duyuru', tarih(olay.zaman)],
      ['Tahmini saldırı', olay.saldiri && gun.format(new Date(olay.saldiri))],
      ['Çalındığı iddia edilen veri', olay.boyut],
    ]);
    $('olay-grup').hidden = !olay.grup;
    $('olay-grup-ad').textContent = `Saldırıyı üstlenen: ${olay.grup}`;
    const taktikler = (profil?.taktikler ?? []).map((t) => TAKTIK[t]).filter(Boolean);
    bilgiDoldur('olay-grup-bilgi', [
      ['İzlenmeye başlandığı tarih', profil?.ilk && gun.format(new Date(profil.ilk))],
      [`Son ${olaylar.length} duyuruda`, `${sayi.format(ayniGrup.length)} duyuru`],
      ['Bilinen taktikleri', taktikler.join(', ')],
    ]);
    $('olay-tanim').textContent = profil?.tr ?? profil?.aciklama ?? '';
    $('olay-tanim').lang = profil?.tr ? 'tr' : 'en';
    $('olay-tanim').hidden = !profil?.aciklama;
    for (const [id, adres] of [['olay-kayit', olay.kayit], ['olay-profil', profil?.adres]]) {
      $(id).hidden = !adres;
      if (adres) $(id).href = adres;
    }
    $('olay-ulke').hidden = !ulke;
    if (ulke) {
      $('olay-ulke').textContent = `Ülke özeti: ${ulke.ad}`;
      $('olay-ulke').onclick = (e) => this.ulkeSec(ulke, e.detail === 0);
    }
    this.vurgulu?.classList.remove('simdi');
    this.sec(olay);
  }

  // Açık olan olayın satırını işaretler.
  sec(olay) {
    this.secilen?.querySelector('.satir').removeAttribute('aria-current');
    this.secilen = olay && this.satirlar.get(olay.anahtar);
    this.secilen?.querySelector('.satir').setAttribute('aria-current', 'true');
  }

  // Kayıttaki olayı kürede çakan halkayla birlikte vurgular.
  vurgula(olay) {
    this.vurgulu?.classList.remove('simdi');
    this.vurgulu = this.satirlar.get(olay.anahtar);
    if (!this.vurgulu) return;
    this.vurgulu.classList.add('simdi');
    const kap = $('akis').parentElement;
    if (kap.matches(':hover, :focus-within')) return;
    kap.scrollTo({ top: Math.max(0, this.vurgulu.offsetTop - kap.clientHeight * 0.3), behavior: 'smooth' });
  }

  // Ana ekrandaki Türkiye köşesi
  turkiye({ veri, ulkeler, gun: haberler = [], saldiri }) {
    const sayilar = [
      ['Hedef payı', oran(veri?.radar.hedef?.TR)],
      ['Kaynak payı', oran(veri?.radar.kaynak?.TR)],
      ['Zararlı adres', saldiri?.usomAdres == null ? 'Veri yok' : sayi.format(saldiri.usomAdres)],
    ];
    bilgiDoldur('turkiye-sayi', sayilar);
    $('turkiye-nereden').textContent = saldiri?.gelen?.length
      ? `Son 24 saatte en çok ${saldiri.gelen.map(([k, v]) => `${k === 'T1' ? 'Tor ağı' : this.ulkeAdi(k, ulkeler)} (${oran(v)})`).join(', ')} kaynaklı.` : '';
    const sirali = [...haberler].sort((a, b) => new Date(b.zaman) - new Date(a.zaman));
    const yerli = tekilOlaylar(sirali.filter((h) => !h.resmi && !h.basindan).sort((a, b) => oncelik(b) - oncelik(a)));
    const basin = sirali.filter((h) => h.basindan);
    const secilen = [...yerli.slice(0, 2), ...basin.slice(0, Math.max(0, 2 - yerli.length)), ...sirali.filter((h) => h.resmi).slice(0, 1)];
    $('turkiye-liste').replaceChildren(...(secilen.length ? secilen.map(haberSatiri) : [el('li', 'yok', veri?.haber?.haberler ? 'Yeni kayıt yok' : 'Haberler alınıyor')]));
  }

  // gun: ülkenin haberleri · saldiri: ülke dosyası (undefined: alınıyor, null: okunamadı)
  ozet(ulke, { veri, olaylar, ulkeler, gun: haberler = [], saldiri }) {
    this.ozetiKapat();
    $('ozet').hidden = false;
    $('ozet-ad').textContent = ulke.ad;
    $('ozet-not').textContent = ulke.aktif ? 'Son 24 saat' : 'Bu bölge için kaynaklarda ayrı veri yok.';
    $('ozet-govde').hidden = !ulke.aktif;
    if (!ulke.aktif) return;

    const listele = (l) => (l ?? []).map(([k, v]) => `${k === 'T1' ? 'Tor ağı' : k.length === 2 ? this.ulkeAdi(k, ulkeler) : k.replaceAll('_', ' ')}\u00A0${oran(v)}`).join(', ');
    const pay = (l) => (l?.[ulke.kod] == null ? null : oran(l[ulke.kod]));
    const satirlar = [
      ['Dünyadaki payı', [['hedef', pay(veri?.radar.hedef)], ['kaynak', pay(veri?.radar.kaynak)]].filter(([, v]) => v).map(([a, v]) => `${a} olarak ${v}`).join(', ')],
      ['Nereden geliyor', listele(saldiri?.gelen)],
      ['Nereye gidiyor', listele(saldiri?.giden)],
      ['Ağ saldırısı yöntemi', listele(saldiri?.yontem?.filter(([, v]) => v >= 1))],
    ];
    const degisim = (veri?.radar.degisim ?? []).filter(([, k]) => k === ulke.kod).map(degisimMetni).join(', ');
    satirlar.splice(1, 0, ['Haftaya göre', degisim]);
    bilgiDoldur('ozet-saldiri', satirlar);
    $('ozet-saldiri-bos').textContent = saldiri === undefined ? 'Ayrıntılar alınıyor'
      : saldiri === null ? 'Saldırı ayrıntıları şu an okunamıyor'
        : satirlar.some(([, v]) => v) ? '' : 'Son 24 saatte kayıt yok';

    const habersel = (h) => ({ zaman: h.zaman, basindan: h.basindan, satir: () => haberSatiri(h) });
    const fidye = olaylar.filter((o) => o.ulke === ulke.kod);
    this.bolum('ozet-olay', [
      ...fidye.map((o) => ({ zaman: o.zaman, satir: () => this.olaySatiri(o) })),
      ...haberler.filter((h) => h.tur === 'olay').map(habersel),
    ], saldiri?.usomAdres && this.usomSatiri(saldiri.usomAdres));
    this.bolum('ozet-guvenlik', haberler.filter((h) => h.tur === 'guvenlik').map(habersel));
  }

  // Geçmiş gelince ya da ülke değişince çizilir.
  grafik(id, ad, gecmis, yon, kod) {
    const kap = $(id);
    if (gecmis) cizgi(kap, { ad, noktalar: gecmis.map((g) => ({ gun: g.gun, deger: g[yon][kod] ?? null })), bicim: oran });
    else kap.replaceChildren();
  }

  // Paylaşım penceresi: önce görseli gösterir, sonra ne yapılacağını kullanıcı seçer.
  async paylas({ baslik, metin, adres, dosyaAdi, tuval }) {
    const veri = await new Promise((r) => tuval.toBlob(r, 'image/png'));
    const dosya = new File([veri], dosyaAdi, { type: 'image/png' });
    const gorsel = URL.createObjectURL(veri);
    const pencere = $('paylas');
    $('paylas-ad').textContent = baslik;
    $('paylas-gorsel').src = gorsel;
    $('paylas-gorsel').alt = metin;
    $('paylas-kopyala').textContent = 'Bağlantıyı kopyala';
    const gonderilir = navigator.canShare?.({ files: [dosya] });
    $('paylas-gonder').hidden = !gonderilir;
    $('paylas-gonder').onclick = () => navigator.share({ files: [dosya], text: `${metin}\n${adres}` }).catch(() => {}); // vazgeçilirse hata sayılmaz
    $('paylas-indir').onclick = () => Object.assign(document.createElement('a'), { href: gorsel, download: dosyaAdi }).click();
    $('paylas-kopyala').onclick = async () => {
      let sonuc = 'Kopyalandı';
      try { await navigator.clipboard.writeText(adres); } catch { sonuc = adres; }
      $('paylas-kopyala').textContent = sonuc;
    };
    $('paylas-kapat').onclick = () => pencere.close();
    pencere.onclick = (e) => { if (e.target === pencere) pencere.close(); };
    pencere.onclose = () => URL.revokeObjectURL(gorsel);
    pencere.showModal();
  }

  // Son 24 saatin kayıtları; hiç yoksa en son kayıt, tarihiyle birlikte.
  bolum(id, kayitlar, ek) {
    kayitlar.sort((a, b) => new Date(b.zaman) - new Date(a.zaman));
    const bugun = kayitlar.filter((k) => sonGun(k.zaman) && !k.basindan);
    const basindan = kayitlar.filter((k) => sonGun(k.zaman) && k.basindan);
    const satirlar = bugun.slice(0, OZET_SINIRI).map((k) => k.satir());
    if (bugun.length > OZET_SINIRI) satirlar.push(el('li', 'yok', `ve ${sayi.format(bugun.length - OZET_SINIRI)} kayıt daha`));
    if (ek) satirlar.unshift(ek);
    if (basindan.length) {
      satirlar.push(el('li', 'ara', 'Ülke basınından, konusu başka ülke olabilir'), ...basindan.slice(0, BASIN_SINIRI).map((k) => k.satir()));
    }
    if (!satirlar.length) {
      satirlar.push(el('li', 'yok', kayitlar.length ? 'Son 24 saatte kayıt yok. En son:' : 'Son 24 saatte kayıt yok'));
      if (kayitlar.length) satirlar.push(kayitlar[0].satir());
    }
    $(id).replaceChildren(...satirlar);
  }

  olaySatiri(o) {
    const li = el('li');
    const kutu = el('button', 'haber');
    kutu.type = 'button';
    const sektor = sektorAdi(o.sektor);
    kutu.append(el('span', 'baslik-metni', `Fidye yazılımı duyurusu: ${sektor}`), el('span', 'tur', [o.grup, once(o.zaman)].filter(Boolean).join(', ')));
    kutu.addEventListener('click', (e) => this.olaySec(o, e.detail === 0));
    li.append(kutu);
    return li;
  }

  usomSatiri(adet) {
    const li = el('li');
    const a = el('a', 'haber');
    a.href = 'https://siberguvenlik.gov.tr/zararli-baglantilar';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.append(el('span', 'baslik-metni', `${sayi.format(adet)} zararlı adres bildirildi`), el('span', 'tur', 'USOM, son 24 saat'));
    li.append(a);
    return li;
  }

  ozetiKapat() {
    $('ozet').hidden = true;
    $('olay').hidden = true;
    this.sec(null);
  }
}
