const ADIM = 650; // ms; oynatırken bir günün ekranda kalma süresi
const tamTarih = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const gunMetni = (g) => tamTarih.format(new Date(`${g}T00:00:00Z`));

let bekleyen;
// Büyük dosya; ilk gerektiğinde bir kez istenir.
export function gecmisAl() {
  bekleyen ??= fetch('gecmis.json', { cache: 'no-cache' })
    .then((y) => (y.ok ? y.json() : null))
    .then((v) => (v?.gunler?.length ? v.gunler : null))
    .catch(() => null)
    .then((g) => { if (!g) bekleyen = null; return g; });
  return bekleyen;
}

// O gün, önceki 7 günün ortalamasından en çok yükselen pay: { yon, kod, kat, pay }
export function gununYukselisi(gunler, i, gecerli) {
  const once = gunler.slice(Math.max(0, i - 7), i);
  if (once.length < 4) return null;
  let enIyi = null;
  for (const yon of ['hedef', 'kaynak']) {
    for (const [kod, pay] of Object.entries(gunler[i][yon])) {
      const degerler = once.map((g) => g[yon][kod]).filter((v) => v != null);
      if (pay < 0.8 || degerler.length < 4 || !gecerli(kod)) continue;
      const kat = pay / (degerler.reduce((a, b) => a + b) / degerler.length);
      const puan = Math.log(kat) * Math.sqrt(pay);
      if (kat >= 1.5 && (!enIyi || puan > enIyi.puan)) enIyi = { yon, kod, kat, pay, puan };
    }
  }
  return enIyi;
}

// Kaydırıcı ve oynatma. goster(gün, sıra) her değişimde çağrılır.
export class ZamanMakinesi {
  constructor({ gunler, surgu, oynat, goster }) {
    Object.assign(this, { gunler, surgu, oynat, goster });
    surgu.max = gunler.length - 1;
    surgu.oninput = () => { this.dur(); this.git(+surgu.value); };
    oynat.onclick = () => (this.zamanlayici ? this.dur() : this.basla());
  }

  git(i) {
    this.sira = i;
    this.surgu.value = i;
    this.surgu.setAttribute('aria-valuetext', gunMetni(this.gunler[i].gun));
    this.goster(this.gunler[i], i);
  }

  basla() {
    if (this.sira >= this.gunler.length - 1) this.git(0);
    this.oynat.textContent = 'Durdur';
    this.zamanlayici = setInterval(() => {
      if (this.sira >= this.gunler.length - 1) this.dur();
      else this.git(this.sira + 1);
    }, ADIM);
  }

  dur() {
    clearInterval(this.zamanlayici);
    this.zamanlayici = null;
    this.oynat.textContent = 'Oynat';
  }
}
