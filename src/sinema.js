const YAZI_SURESI = 9000; // ms; altyazının ekranda kalma süresi
const GIZLENME = 3000;    // ms; fare durunca düğmeler kaybolur
const PENTATONIK = [0, 3, 5, 7, 10];

// Her varan yay için kısa, yumuşak bir nota. Kuzey tiz, güney pes; doğu ve batı hoparlöre dağılır.
class Ses {
  ac() {
    this.ctx ??= new AudioContext();
    this.ctx.resume();
    if (!this.cikis) {
      this.cikis = this.ctx.createGain();
      const yanki = this.ctx.createDelay(1), donus = this.ctx.createGain(), suzgec = this.ctx.createBiquadFilter();
      yanki.delayTime.value = 0.38;
      donus.gain.value = 0.35;
      suzgec.type = 'lowpass';
      suzgec.frequency.value = 2200;
      this.cikis.connect(suzgec);
      suzgec.connect(this.ctx.destination);
      suzgec.connect(yanki);
      yanki.connect(donus);
      donus.connect(yanki);
      donus.connect(this.ctx.destination);
    }
    this.acik = true;
  }

  kapat() {
    this.acik = false;
    this.ctx?.suspend();
  }

  cal(ulke, guc) {
    const t = this.ctx.currentTime;
    if (!this.acik || t - (this.son ?? -1) < 0.09) return; // üst üste binmesin
    this.son = t;
    const adim = Math.round(((ulke.lat + 60) / 130) * 14);
    const yari = PENTATONIK[((adim % 5) + 5) % 5] + 12 * Math.floor(adim / 5);
    const osc = this.ctx.createOscillator(), zarf = this.ctx.createGain(), yer = this.ctx.createStereoPanner();
    osc.type = 'sine';
    osc.frequency.value = 146.8 * 2 ** (yari / 12);
    yer.pan.value = Math.max(-0.8, Math.min(0.8, ulke.lng / 180));
    zarf.gain.setValueAtTime(0, t);
    zarf.gain.linearRampToValueAtTime(0.05 + 0.09 * guc, t + 0.02);
    zarf.gain.exponentialRampToValueAtTime(0.0005, t + 1.8);
    osc.connect(zarf).connect(yer).connect(this.cikis);
    osc.start(t);
    osc.stop(t + 1.9);
  }
}

// kap: sinema katmanı · yazilar(): [{ metin, alt, ulke }] · git(ulke): kamerayı ülkeye çevirir · kapaninca()
export class Sinema {
  constructor({ kap, yazilar, git, kapaninca }) {
    Object.assign(this, { kap, yazilar, git, kapaninca });
    this.ses = new Ses();
    this.metin = kap.querySelector('.sinema-metin');
    this.alt = kap.querySelector('.sinema-alt');
    this.sesDugme = kap.querySelector('.sinema-ses');
    this.sesDugme.addEventListener('click', () => this.sesDegistir());
    kap.querySelector('.sinema-cik').addEventListener('click', () => this.kapat());
    this.uyan = this.uyan.bind(this);
    this.ekranDegisti = () => { if (!document.fullscreenElement && this.tamEkran) this.kapat(); };
    // Sekme değişince tarayıcı ekran kilidini bırakır.
    this.gorunur = () => { if (this.acik && !document.hidden) this.kilitle(); };
  }

  async kilitle() {
    try { this.kilit = await navigator.wakeLock?.request('screen'); } catch { /* desteklenmiyorsa ekran kararabilir */ }
  }

  async ac() {
    this.acik = true;
    this.sira = 0;
    this.kap.hidden = false;
    document.body.classList.add('sinemada');
    this.yaz();
    this.zamanlayici = setInterval(() => this.yaz(), YAZI_SURESI);
    for (const t of ['pointermove', 'pointerdown', 'keydown']) addEventListener(t, this.uyan);
    document.addEventListener('fullscreenchange', this.ekranDegisti);
    document.addEventListener('visibilitychange', this.gorunur);
    this.uyan();
    this.kilitle();
    try {
      await document.documentElement.requestFullscreen();
      this.tamEkran = true;
    } catch { this.tamEkran = false; } // iPhone tam ekrana izin vermiyor; sade görünüm yine çalışır
  }

  kapat() {
    if (!this.acik) return;
    this.acik = false;
    clearInterval(this.zamanlayici);
    clearTimeout(this.gizle);
    for (const t of ['pointermove', 'pointerdown', 'keydown']) removeEventListener(t, this.uyan);
    document.removeEventListener('fullscreenchange', this.ekranDegisti);
    document.removeEventListener('visibilitychange', this.gorunur);
    this.ses.kapat();
    this.sesDugme.textContent = 'Sesi aç';
    this.kilit?.release();
    this.tamEkran = false;
    if (document.fullscreenElement) document.exitFullscreen();
    this.kap.hidden = true;
    document.body.classList.remove('sinemada', 'uyanik');
    this.kapaninca();
  }

  uyan() {
    document.body.classList.add('uyanik');
    clearTimeout(this.gizle);
    this.gizle = setTimeout(() => {
      if (!this.kap.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) document.body.classList.remove('uyanik');
    }, GIZLENME);
  }

  sesDegistir() {
    if (this.ses.acik) this.ses.kapat();
    else this.ses.ac();
    this.sesDugme.textContent = this.ses.acik ? 'Sesi kapat' : 'Sesi aç';
  }

  yaz() {
    const liste = this.yazilar();
    clearTimeout(this.tekrar);
    if (!liste.length) { // veri henüz gelmedi
      this.tekrar = setTimeout(() => { if (this.acik) this.yaz(); }, 800);
      return;
    }
    const y = liste[this.sira++ % liste.length];
    this.metin.textContent = y.metin;
    this.alt.textContent = y.alt ?? '';
    for (const e of [this.metin, this.alt]) e.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }], { duration: YAZI_SURESI, fill: 'both' });
    if (y.ulke) this.git(y.ulke);
  }

  vurdu(ulke, guc) {
    if (this.acik && this.ses.acik) this.ses.cal(ulke, guc);
  }
}
