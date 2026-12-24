const $ = (id) => document.getElementById(id);
const yuzde = new Intl.NumberFormat('tr-TR', { style: 'percent', maximumSignificantDigits: 2 });
const sayi = new Intl.NumberFormat('tr-TR');
const gunSaat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const bolgeAdi = new Intl.DisplayNames('tr', { type: 'region', fallback: 'none' });
const GUN = 24 * 3600_000;
const yerel = ['localhost', '127.0.0.1'].includes(location.hostname);

const oran = (v) => (v == null ? 'Veri yok' : v < 0.01 ? `<${yuzde.format(0.0001)}` : yuzde.format(v / 100));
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
const sektorAdi = (s) => SEKTOR[s] ?? (!s || /^(other|not found)$/i.test(s) ? 'Sektör belirsiz' : s);

function el(etiket, sinif, metin) {
  const e = document.createElement(etiket);
  if (sinif) e.className = sinif;
  if (metin != null) e.textContent = metin;
  return e;
}

export class Arayuz {
  constructor({ sakin, ulkeSec }) {
    this.sakin = sakin;
    this.ulkeSec = ulkeSec;
    this.satirlar = new Map();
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
      const son = olaylar.filter((o) => Date.now() - new Date(o.zaman) < GUN).length;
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
    const ulke = ulkeler.get(olay.ulke);
    const kutu = el(ulke ? 'button' : 'div', 'satir');
    if (ulke) {
      kutu.type = 'button';
      kutu.addEventListener('click', (e) => this.ulkeSec(ulke, e.detail === 0));
    }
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

  ozet(ulke, { veri, ciftler, olaylar, ulkeler }) {
    $('ozet').hidden = false;
    $('ozet-ad').textContent = ulke.ad;
    const radarVar = !!veri?.radar.ciftler;
    $('ozet-not').textContent = !ulke.aktif
      ? 'Bu bölge için kaynaklarda ayrı veri yok.'
      : radarVar ? 'Dünyadaki uygulama saldırıları içindeki pay, son 24 saat' : 'Saldırı oranları şu an yok; nedeni yukarıda yazıyor.';
    $('ozet-oran').hidden = !radarVar || !ulke.aktif;
    $('ozet-hedef').textContent = oran(veri?.radar.hedef?.[ulke.kod]);
    $('ozet-kaynak').textContent = oran(veri?.radar.kaynak?.[ulke.kod]);

    const yonler = (bolum, liste, uc) => {
      const ilk = liste.sort((a, b) => b.pay - a.pay).slice(0, 3);
      $(bolum).hidden = !ilk.length;
      $(bolum).querySelector('ol').replaceChildren(...ilk.map((c) => {
        const li = el('li', 'pay');
        li.append(el('span', null, c[uc] === ulke ? 'Kendi içinden' : c[uc].ad), el('span', 'deger', oran(c.pay)));
        return li;
      }));
    };
    yonler('ozet-nereden', ciftler.filter((c) => c.hedef === ulke), 'kaynak');
    yonler('ozet-nereye', ciftler.filter((c) => c.kaynak === ulke && c.hedef !== ulke), 'hedef');

    const kendi = olaylar.filter((o) => o.ulke && o.ulke === ulke.kod);
    $('ozet-fidye').hidden = !ulke.aktif;
    $('ozet-son').replaceChildren(...(kendi.length
      ? kendi.slice(0, 3).map((o) => {
        const li = el('li', 'olay');
        li.append(el('time', null, tarih(o.zaman)), el('span', null, [sektorAdi(o.sektor), o.grup].filter(Boolean).join(', ')));
        return li;
      })
      : [el('li', 'yok', `Son ${sayi.format(olaylar.length)} duyuruda yok`)]));
  }

  ozetiKapat() { $('ozet').hidden = true; }
}
