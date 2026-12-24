const YENILE = 5 * 60_000;        // sunucu kaynakları zaten 15 dakikada bir okur
const ANAHTAR_BEKLE = 10_000;     // anahtar dosyası kaydedilince sayfa kendiliğinden açılsın
const CEVIRI_BEKLE = 20_000;       // yerelde çeviri arka planda bitince başlıklar yenilensin
const YAY_ARALIGI = 0.75;         // saniye; yayların sıklığı canlandırmadır, toplam saldırı hızı değildir

const ESKIME = 3 * 3600_000;      // yayındaki veri bundan eskiyse güncellenemiyor sayılır

// Gerçek veriyi okur ve değiştikçe bildirir. Yerelde sunucu, yayında hazır dosya yanıt verir.
export function veriIzle(bildir) {
  let zamanlayici;
  async function oku() {
    let veri;
    try {
      const y = await fetch('veri.json', { cache: 'no-cache' });
      if (!y.ok) throw new Error(y.status);
      veri = await y.json();
      if (veri.hazirlandi && Date.now() - new Date(veri.hazirlandi) > ESKIME) {
        for (const k of [veri.radar, veri.fidye, veri.haber]) if (k?.durum === 'tamam') k.durum = 'eski';
      }
    } catch {
      veri = null; // sunucu kapalı ya da veri dosyası yok
    }
    bildir(veri);
    const bekliyor = !veri || veri.radar.durum.startsWith('anahtar');
    const cevriliyor = veri?.haber?.haberler && !veri.haber.ceviri;
    zamanlayici = setTimeout(oku, bekliyor ? ANAHTAR_BEKLE : cevriliyor ? CEVIRI_BEKLE : YENILE);
  }
  oku();
  return () => clearTimeout(zamanlayici);
}

// Ülke çiftlerini gerçek paylarıyla orantılı sıklıkta seçer.
export class YayAkisi {
  constructor() {
    this.ciftler = [];
    this.toplam = 0;
    this.bekle = 0.3;
  }

  // ciftler: [{ kaynak, hedef, pay }]
  ayarla(ciftler) {
    this.ciftler = ciftler;
    this.toplam = ciftler.reduce((t, c) => t + c.pay, 0);
    this.enBuyuk = Math.max(0, ...ciftler.map((c) => c.pay));
  }

  sec() {
    let r = Math.random() * this.toplam;
    return this.ciftler.find((c) => (r -= c.pay) < 0) ?? this.ciftler[0];
  }

  ilerle(dt) {
    const cikan = [];
    if (!this.toplam) return cikan;
    this.bekle -= dt;
    while (this.bekle <= 0) {
      const c = this.sec();
      cikan.push({ ...c, guc: Math.sqrt(c.pay / this.enBuyuk) });
      this.bekle += YAY_ARALIGI * (0.5 + Math.random());
    }
    return cikan;
  }
}
