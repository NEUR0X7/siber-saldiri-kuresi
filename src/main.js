import * as THREE from 'three';
import { veriIzle, YayAkisi } from './veri.js';
import { Yaylar } from './yaylar.js';
import { Arayuz, degisimMetni, oran, uzunTarih } from './arayuz.js';
import { RENK, site, yon } from './ortak.js';
import { gunKarti, ulkeKarti } from './kart.js';
import { sinirCizgisi, halkalar } from './sinirlar.js';
import { ulkeBul } from './secim.js';
import { haberleriAyir } from './haber-ulke.js';
import { gecmisAl, gunMetni, gununYukselisi, ZamanMakinesi } from './zaman.js';
import { Sinema } from './sinema.js';

const $ = (id) => document.getElementById(id);
const ULKE_TAZE = 15 * 60_000;
const GIRIS = 2600; // ms; açılış hareketi
const OLAY_ARALIGI = 4; // saniye; kayıttaki olaylar sırayla kürede gösterilir
const sakin = matchMedia('(prefers-reduced-motion: reduce)').matches;
const darEkran = matchMedia('(max-width: 820px)');

const betik = (src) => new Promise((tamam, hata) => {
  const s = document.createElement('script');
  s.src = src;
  s.onload = tamam;
  s.onerror = () => hata(new Error(`${src} yüklenemedi`));
  document.head.append(s);
});
const json = async (yol) => {
  const y = await fetch(yol);
  if (!y.ok) throw new Error(`${yol}: ${y.status}`);
  return y.json();
};

function enlemBoylam(v) {
  return { lat: 90 - Math.acos(v.y) * 180 / Math.PI, lng: ((90 - Math.atan2(v.z, v.x) * 180 / Math.PI + 540) % 360) - 180 };
}

const EN_KUCUK_PARCA = 2.5e-5; // yaklaşık 500 km²; daha küçük adalar yalnızca sınır çizgisiyle görünür

// Ülkenin en büyük parçasının merkezi ve açısal yarıçapı (uzak adalar merkezi kaydırmasın).
function merkezBul(geometri) {
  const parcalar = geometri.type === 'Polygon' ? [geometri.coordinates] : geometri.coordinates;
  let enIyi = null;
  const buyukler = [];
  for (const parca of parcalar) {
    const [halka] = parca;
    const n = halka.map(yon), alan = new THREE.Vector3(), orta = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 1; i < n.length; i++) {
      alan.add(c.crossVectors(n[i - 1], n[i]));
      orta.add(n[i]);
    }
    const buyukluk = alan.length();
    if (buyukluk > EN_KUCUK_PARCA) buyukler.push(parca);
    if (enIyi && buyukluk <= enIyi.buyukluk) continue;
    if (alan.dot(orta) < 0) alan.negate();
    const merkez = (buyukluk > 1e-9 ? alan : orta).normalize();
    enIyi = { parca, buyukluk, yon: merkez, yaricap: Math.max(...n.map((p) => p.angleTo(merkez))) };
  }
  return { ...enIyi, dolgu: { type: 'MultiPolygon', coordinates: buyukler.length ? buyukler : [enIyi.parca] } };
}

async function baslat() {
  window.THREE = THREE; // globe.gl aynı Three.js kopyasını kullansın
  const [topo, adlar] = await Promise.all([
    json('data/countries-50m.json'), json('data/ulkeler.json'),
    betik('vendor/globe.gl.min.js'), betik('vendor/topojson-client.min.js'), document.fonts.ready,
  ]);

  // Ashmore ve Cartier, Avustralya ile aynı kodu taşıyor; tek Avustralya kalsın.
  const ozellikler = topojson.feature(topo, topo.objects.countries).features
    .filter((f) => !f.properties.name.startsWith('Ashmore'));
  const ulkeler = ozellikler.map((f) => {
    const id = f.id ?? f.properties.name;
    const { yon: y, yaricap, dolgu } = merkezBul(f.geometry);
    return {
      id, ...adlar[id], geometry: f.geometry, dolgu, yon: y, yaricap, ...enlemBoylam(y), isi: 0,
      malzeme: new THREE.MeshLambertMaterial({ color: RENK.kara, emissive: RENK.vurgu, emissiveIntensity: 0 }),
    };
  });
  const aktif = ulkeler.filter((u) => u.aktif);

  const koddan = new Map(aktif.map((u) => [u.kod, u]));
  const turkiye = koddan.get('TR');

  const arayuz = new Arayuz({ sakin, ulkeSec: (u, klavyeden) => sec(u, klavyeden), olaySec: (o, klavyeden) => sec(koddan.get(o.ulke) ?? null, klavyeden, o) });
  const akis = new YayAkisi();
  let veri = null, ciftler = [], olaylar = [], olaySirasi = 0, olayaKalan = 2;

  const kap = $('kure');
  const globe = new Globe(kap, { animateIn: false, waitForGlobeReady: false })
    .backgroundColor(RENK.zemin)
    .showGraticules(false)
    .atmosphereColor('#A79C8C')
    .atmosphereAltitude(0.13)
    .polygonsData(ulkeler)
    .polygonGeoJsonGeometry('dolgu')
    .polygonCapMaterial((u) => u.malzeme)
    .polygonSideColor(() => null)
    .polygonStrokeColor(() => null)
    .polygonAltitude(0.004)
    .polygonsTransitionDuration(0)
    .polygonLabel((u) => `<span class="ipucu">${u.ad}</span>`);

  globe.globeMaterial().color.set(RENK.deniz);
  globe.globeMaterial().shininess = 6;
  const isik = new THREE.DirectionalLight('#FFF6E8', 3.6);
  globe.lights([new THREE.AmbientLight('#C9D2DC', 1.25), isik]);

  // Varsayılan derinlik aralığı çok geniş; uzaktan bakınca kara ile deniz birbirine karışıyor.
  const kamera = globe.camera();
  kamera.near = 5;
  kamera.far = 2000;
  kamera.updateProjectionMatrix();

  const denetim = globe.controls();
  denetim.enablePan = false;
  denetim.minDistance = 135;
  denetim.maxDistance = 800;
  denetim.autoRotateSpeed = 0.32;

  const yaylar = new Yaylar(globe.scene(), RENK.vurgu, sakin);
  let gecmis = null, zaman = null, sinema = null;
  let secili = null, acikOlay = null, uzerinde = null, durdu = false;
  const kaydirma = { x: 0, y: 0 };

  globe.scene().add(sinirCizgisi(topojson.mesh(topo, topo.objects.countries).coordinates, yon, 100.55, RENK.sinir));
  let seciliSinir = null;
  const sinirlar = () => {
    if (seciliSinir) {
      globe.scene().remove(seciliSinir);
      seciliSinir.geometry.dispose();
      seciliSinir.material.dispose();
      seciliSinir = null;
    }
    // Ülke seçili değilken Türkiye belirgin kalır.
    globe.scene().add(seciliSinir = sinirCizgisi(halkalar((secili ?? turkiye).geometry), yon, 100.6, RENK.vurgu));
  };
  const donus = () => {
    denetim.autoRotate = !sakin && !durdu && !secili;
    denetim.autoRotateSpeed = sinema?.acik ? 0.6 : 0.32;
  };
  // Küre, dar düzende başlık ile kayıt arasına, geniş düzende alt bölümün üstüne oturur.
  const yukseklik = () => kap.clientHeight;
  let bosluk = { ust: 0, alt: yukseklik() };
  const boslukOlc = () => {
    if (secili || acikOlay) return; // özet açıkken alt bölüm daralıyor; genel görünümün ölçüsü geçerli kalsın
    bosluk = {
      ust: darEkran.matches ? document.querySelector('.baslik').getBoundingClientRect().bottom + scrollY : 90,
      alt: document.querySelector(darEkran.matches && !zaman ? '.kose' : '.alt').getBoundingClientRect().top + scrollY,
    };
  };
  const kaydirmaHedefi = () => {
    if (sinema?.acik) return { x: 0, y: -yukseklik() * 0.05 };
    const orta = (bosluk.ust + bosluk.alt - yukseklik()) / 2;
    if (darEkran.matches) return { x: 0, y: secili || acikOlay ? -yukseklik() * 0.2 : orta };
    return { x: secili || acikOlay ? 0 : -10, y: secili ? -30 : orta };
  };
  // Kürenin ekrandaki boş alana sığdığı yükseklik.
  const genelYukseklik = () => {
    const cap = sinema?.acik ? Math.min(innerWidth * 0.94, yukseklik() * 0.78) : Math.min(innerWidth - (darEkran.matches ? 40 : 690), bosluk.alt - bosluk.ust - (darEkran.matches ? 20 : 10));
    const yari = Math.atan(Math.tan(25 * Math.PI / 180) * Math.max(cap, 140) / yukseklik());
    return 1 / Math.sin(yari) - 1;
  };

  // Ülkenin saldırı ayrıntıları ancak özeti açılınca istenir.
  let ulkeHaberleri = new Map();
  const saldirilar = new Map();
  const ozetle = () => arayuz.ozet(secili, {
    veri, olaylar, ulkeler: koddan, gun: ulkeHaberleri.get(secili.kod), saldiri: saldirilar.get(secili.kod)?.veri,
  });
  async function saldiriAl(ulke) {
    if (!ulke.aktif || Date.now() - (saldirilar.get(ulke.kod)?.zaman ?? 0) < ULKE_TAZE) return;
    let gelen = null;
    try {
      const y = await fetch(`ulke/${ulke.kod}.json`, { cache: 'no-cache' });
      if (y.ok) gelen = await y.json();
    } catch { /* aşağıda okunamadı sayılır */ }
    saldirilar.set(ulke.kod, { veri: gelen?.gelen ? gelen : null, zaman: gelen?.gelen ? Date.now() : 0 });
    if (secili === ulke && !acikOlay) ozetle();
    if (ulke === turkiye) kosele();
  }
  const kosele = () => arayuz.turkiye({ veri, ulkeler: koddan, gun: ulkeHaberleri.get('TR'), saldiri: saldirilar.get('TR')?.veri });

  // Ülke özetini ya da (olay verilirse) o olayın ayrıntısını açar. Olayın ülkesi belirsizse küre uzakta kalır.
  function sec(ulke, klavyeden = false, olay = null) {
    if (!secili && !acikOlay) basaDon();
    secili = ulke;
    acikOlay = olay;
    const taban = genelYukseklik();
    if (ulke) {
      yaklas(ulke, taban);
      if (olay) vur(ulke, 24, 0.6, 2.6);
    } else {
      globe.pointOfView({ altitude: taban }, sakin ? 0 : 1200);
    }
    zamanKapat();
    if (olay) arayuz.olay(olay, { veri, olaylar, ulkeler: koddan });
    else {
      ozetle();
      grafikle();
      saldiriAl(ulke);
    }
    $('ulke-sec').value = ulke?.aktif ? ulke.id : '';
    document.body.classList.add('odakta');
    sinirlar();
    donus();
    history.replaceState(null, '', ulke?.aktif && !olay ? `#${ulke.kod}` : location.pathname + location.search);
    if (klavyeden) $(olay ? 'olay-ad' : 'ozet-ad').focus();
  }

  function yaklas(ulke, taban) {
    const yukseklik = Math.min(taban, Math.max(taban * (ulke.yaricap < 0.03 ? 0.24 : 0.38), Math.sin(Math.min(ulke.yaricap, 1.5)) * taban * 1.15));
    globe.pointOfView({ lat: ulke.lat, lng: ulke.lng, altitude: yukseklik }, sakin ? 0 : 1500);
  }

  // Telefonda liste aşağıdayken küreye dönülür; özet kapanınca kalınan yer geri gelir.
  let kalinanYer = 0;
  const basaDon = () => {
    kalinanYer = scrollY;
    scrollTo({ top: 0, behavior: 'instant' });
  };

  function birak() {
    if (!secili && !acikOlay) return;
    const odakIceride = document.activeElement.closest('.ozet');
    secili = null;
    acikOlay = null;
    history.replaceState(null, '', location.pathname + location.search);
    arayuz.ozetiKapat();
    $('ulke-sec').value = '';
    document.body.classList.remove('odakta');
    boslukOlc();
    globe.pointOfView({ altitude: genelYukseklik() }, sakin ? 0 : 1200);
    sinirlar();
    donus();
    if (odakIceride) $('ulke-sec').focus({ preventScroll: true });
    scrollTo({ top: kalinanYer, behavior: 'instant' });
  }

  const grafikle = () => {
    if (secili?.aktif) {
      arayuz.grafik('ozet-hedef-grafik', 'Hedef payı', gecmis, 'hedef', secili.kod);
      arayuz.grafik('ozet-kaynak-grafik', 'Kaynak payı', gecmis, 'kaynak', secili.kod);
    }
    arayuz.grafik('turkiye-grafik', 'Hedef payı', gecmis, 'hedef', 'TR');
  };
  const gecmisYukle = async () => {
    gecmis ??= await gecmisAl();
    grafikle();
    return gecmis;
  };
  const ciftle = (liste) => liste.map(([k, h, pay]) => ({ kaynak: koddan.get(k), hedef: koddan.get(h), pay })).filter((c) => c.kaynak && c.hedef && c.pay > 0);

  function gunuGoster(gun, i) {
    akis.ayarla(ciftle(gun.ciftler));
    const enCok = Math.max(...Object.values(gun.hedef));
    for (const u of ulkeler) u.gunluk = Math.sqrt((gun.hedef[u.kod] ?? 0) / enCok) * 0.55;
    $('zaman-gun').textContent = gunMetni(gun.gun);
    const ilk = (yon) => Object.entries(gun[yon]).sort((a, b) => b[1] - a[1]).find(([k]) => koddan.has(k));
    const y = gununYukselisi(gecmis, i, (k) => koddan.has(k));
    const [h, k] = [ilk('hedef'), ilk('kaynak')];
    $('zaman-ozet').textContent = y
      ? `Öne çıkan: ${koddan.get(y.kod).ad}, ${y.yon} payı haftalık ortalamasının ${y.kat.toLocaleString('tr', { maximumFractionDigits: 1 })} katı (${oran(y.pay)})`
      : `En çok hedef alınan ${koddan.get(h[0]).ad} (${oran(h[1])}), en çok kaynak olan ${koddan.get(k[0]).ad} (${oran(k[1])})`;
  }

  async function zamanAc() {
    const dugme = $('zaman-ac');
    dugme.disabled = true;
    dugme.textContent = 'Yükleniyor';
    const gunler = await gecmisYukle();
    dugme.disabled = false;
    dugme.textContent = gunler ? 'Son 90 gün' : 'Okunamadı';
    if (!gunler || zaman) return;
    birak();
    basaDon();
    zaman = new ZamanMakinesi({ gunler, surgu: $('zaman-surgu'), oynat: $('zaman-oynat'), goster: gunuGoster });
    document.body.classList.add('gecmiste');
    $('zaman').hidden = false;
    $('veri-baslik').textContent = 'Geçmiş veri.';
    $('veri-metin').textContent = 'Yaylar ve ülkelerin parlaklığı, seçilen günün saldırı oranlarını gösterir.';
    zaman.git(sakin ? gunler.length - 1 : 0);
    boyutla(); // çubuğun yüksekliği metin gelince belli olur
    if (!sakin) zaman.basla();
    $('zaman-oynat').focus();
  }

  function zamanKapat() {
    if (!zaman) return;
    zaman.dur();
    zaman = null;
    for (const u of ulkeler) u.gunluk = 0;
    document.body.classList.remove('gecmiste');
    $('zaman').hidden = true;
    akis.ayarla(ciftler);
    arayuz.durum(veri);
    boyutla();
  }
  sinema = new Sinema({
    kap: $('sinema'),
    yazilar: () => [
      ...(veri?.radar.degisim ?? []).filter(([, k]) => koddan.has(k)).map((d) => ({
        metin: `${koddan.get(d[1]).ad}: ${degisimMetni(d)}`, alt: 'Son 24 saat, önceki 7 günün ortalamasına göre', ulke: koddan.get(d[1]),
      })),
      ...(veri?.ozet?.olaylar ?? []).map((o) => ({ metin: o.metin, alt: o.kaynaklar.map((k) => k.ad).join(', ') })),
    ],
    git: (u) => {
      u.isi = 1;
      globe.pointOfView({ lat: u.lat, lng: u.lng, altitude: genelYukseklik() }, sakin ? 0 : 3500);
    },
    kapaninca: () => {
      history.replaceState(null, '', location.pathname + location.search);
      boyutla();
      donus();
      $('sinema-ac').focus();
    },
  });
  const sinemaAc = () => {
    zamanKapat();
    birak();
    basaDon();
    sinema.ac();
    boyutla();
    donus();
  };
  $('sinema-ac').addEventListener('click', sinemaAc);
  $('zaman-ac').addEventListener('click', zamanAc);
  $('zaman-kapat').addEventListener('click', () => { zamanKapat(); $('zaman-ac').focus(); });

  async function ulkePaylas(ulke) {
    await saldiriAl(ulke); // kart eksik veriyle çizilmesin
    const saldiri = saldirilar.get(ulke.kod)?.veri;
    const gunluk = (z) => Date.now() - new Date(z) < 24 * 3600_000;
    const olaySayisi = olaylar.filter((o) => o.ulke === ulke.kod && gunluk(o.zaman)).length
      + (ulkeHaberleri.get(ulke.kod) ?? []).filter((h) => h.tur === 'olay' && !h.basindan && gunluk(h.zaman)).length;
    const paylar = [['Hedef payı', veri?.radar.hedef?.[ulke.kod]], ['Kaynak payı', veri?.radar.kaynak?.[ulke.kod]]]
      .filter(([, v]) => v != null).map(([ad, v]) => [ad, oran(v)]);
    const sayilar = [...paylar, saldiri?.usomAdres ? ['Zararlı adres (USOM)', String(saldiri.usomAdres)] : ['Siber olay kaydı', String(olaySayisi)]];
    const satirlar = (veri?.radar.degisim ?? []).filter(([, k]) => k === ulke.kod)
      .map((d) => `Haftalık ortalamaya göre ${degisimMetni(d)}`);
    const liste = (l) => l.map(([k, v]) => `${k === 'T1' ? 'Tor ağı' : arayuz.ulkeAdi(k, koddan)} (${oran(v)})`).join(', ');
    if (saldiri?.gelen.length) satirlar.push(`Saldırılar en çok şuralardan geliyor: ${liste(saldiri.gelen)}`);
    if (saldiri?.giden.length) satirlar.push(`Buradan çıkanlar en çok şuralara gidiyor: ${liste(saldiri.giden)}`);
    const tarih = uzunTarih(Date.now());
    await arayuz.paylas({
      baslik: `${ulke.ad} kartı`,
      metin: `${ulke.ad}, son 24 saat: ${sayilar.map(([a, d]) => `${a.toLocaleLowerCase('tr').replace('(usom)', '(USOM)')} ${d}`).join(', ')}`,
      adres: `${site}u/${ulke.kod}`,
      dosyaAdi: `siber-saldiri-${ulke.kod}.png`,
      tuval: await ulkeKarti({ ulke, ulkeler, tarih, sayilar, satirlar }),
    });
  }

  async function gunPaylas() {
    const { gun, olaylar: liste } = veri.ozet;
    await arayuz.paylas({
      baslik: 'Günün kartı',
      metin: `Siber dünyada bugün: ${liste[0].metin}`,
      adres: site,
      dosyaAdi: `siber-gundem-${gun}.png`,
      tuval: await gunKarti({
        ulkeler, tarih: uzunTarih(`${gun}T12:00:00`), cumleler: liste.map((o) => `${o.metin} (${o.kaynaklar[0].ad})`),
      }),
    });
  }

  // globe.gl'in tıklaması en küçük fare titremesini sürükleme saydığı için seçim burada yapılır.
  // Ülkeye değmeyen tıklama (deniz veya boşluk) genel görünüme döndürür.
  globe.onPolygonHover((u) => { uzerinde = u; kap.style.cursor = u ? 'pointer' : ''; });
  let basis = null;
  kap.addEventListener('pointerdown', (e) => { basis = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null; }, true);
  kap.addEventListener('pointerup', (e) => {
    const b = basis;
    basis = null;
    if (!b || Math.hypot(e.clientX - b.x, e.clientY - b.y) > (e.pointerType === 'mouse' ? 5 : 12)) return;
    if (sinema.acik) return;
    const kutu = kap.getBoundingClientRect();
    const nokta = globe.toGlobeCoords(e.clientX - kutu.left, e.clientY - kutu.top);
    const ulke = nokta && ulkeBul(ulkeler, nokta, yon([nokta.lng, nokta.lat]), 0.02 * globe.pointOfView().altitude);
    if (ulke) sec(ulke); else birak();
  }, true);
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (sinema.acik) sinema.kapat();
    else if (zaman) zamanKapat();
    else birak();
  });
  $('ozet-kapat').addEventListener('click', birak);
  $('olay-kapat').addEventListener('click', birak);
  $('ozet-paylas').addEventListener('click', () => ulkePaylas(secili));
  $('bugun-paylas').addEventListener('click', gunPaylas);
  $('turkiye-ac').addEventListener('click', (e) => sec(turkiye, e.detail === 0));

  const secici = $('ulke-sec');
  for (const u of [...aktif].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'))) secici.append(new Option(u.ad, u.id));
  secici.addEventListener('change', () => {
    const u = aktif.find((x) => x.id === secici.value);
    if (u) sec(u, true); else birak();
  });

  $('duraklat').addEventListener('click', (e) => {
    durdu = !durdu;
    e.currentTarget.textContent = durdu ? 'Devam et' : 'Duraklat';
    e.currentTarget.setAttribute('aria-pressed', durdu);
    donus();
  });

  let girisBitis = performance.now() + GIRIS;
  const boyutla = () => {
    globe.width(kap.clientWidth).height(yukseklik());
    boslukOlc();
    if (!secili && performance.now() > girisBitis) globe.pointOfView({ altitude: genelYukseklik() });
  };
  // Telefonda adres çubuğu her kaydırmada "resize" gönderir; küre alanı değişmediyse yakınlık bozulmasın.
  let olcu = '';
  addEventListener('resize', () => {
    const yeni = `${kap.clientWidth}x${yukseklik()}`;
    if (yeni === olcu) return;
    olcu = yeni;
    boyutla();
  });

  boslukOlc();
  // Açılış: küre uzaktan yaklaşır.
  if (sakin) girisBitis = 0;
  else globe.pointOfView({ lat: 6, lng: -40, altitude: genelYukseklik() * 2.1 });
  const evdenBak = (sure = 0) => globe.pointOfView({ lat: 28, lng: 30, altitude: genelYukseklik() }, sure);
  let dokunuldu = false;
  for (const t of ['pointerdown', 'wheel']) kap.addEventListener(t, () => { dokunuldu = true; }, { once: true, passive: true });
  evdenBak(sakin ? 0 : GIRIS);
  // Yavaş cihazda hareket yarıda kalmış olabilir; ziyaretçi dokunmadıysa yerine oturt.
  setTimeout(() => { if (!secili && !dokunuldu && !zaman && !sinema.acik) evdenBak(); }, GIRIS + 100);
  Object.assign(kaydirma, kaydirmaHedefi());
  donus();
  sinirlar();
  boyutla();

  function vur(ulke, boyut, isi, sure) {
    ulke.isi = Math.min(1, ulke.isi + isi);
    sinema?.vurdu(ulke, isi);
    if (!sakin) yaylar.halka(ulke.yon, boyut, sure);
  }

  veriIzle((gelen) => {
    veri = gelen;
    ciftler = ciftle(veri?.radar.ciftler ?? []);
    if (!zaman) akis.ayarla(ciftler);
    const oncekiIlk = olaylar[0]?.anahtar;
    olaylar = (veri?.fidye.olaylar ?? []).map((o) => ({ ...o, anahtar: [o.zaman, o.ulke, o.grup].join('|') }));
    if (olaylar[0]?.anahtar !== oncekiIlk) olaySirasi = 0; // yeni duyuru varsa önce o gösterilsin
    if (!zaman) arayuz.durum(veri);
    arayuz.oranlar(veri);
    arayuz.kayit(olaylar, koddan);
    arayuz.haberler(veri?.haber);
    arayuz.bugun(veri, koddan);
    ulkeHaberleri = haberleriAyir(veri?.haber?.haberler ?? [], [...koddan.keys()]);
    kosele();
    saldiriAl(turkiye);
    if (acikOlay) arayuz.sec(acikOlay);
    else if (secili) ozetle();
    boyutla(); // başlık metni değişince boş alan da değişir
  });

  const sag = new THREE.Vector3(), yukari = new THREE.Vector3(), geri = new THREE.Vector3();
  let onceki = performance.now();
  function kare(simdi) {
    const dt = Math.min(0.05, Math.max(0, (simdi - onceki) / 1000));
    onceki = simdi;

    if (!durdu) {
      for (const c of akis.ilerle(dt * (sakin ? 0.5 : 1))) {
        // Aynı ülke içindeki saldırının yayı olmaz; ülkenin üstünde halka çakar.
        if (c.kaynak !== c.hedef) yaylar.ekle(c);
        else vur(c.hedef, 5 + c.guc * 7, 0.3 + c.guc * 0.3);
      }
      for (const c of yaylar.ilerle(dt)) vur(c.hedef, 6 + c.guc * 7, 0.35 + c.guc * 0.35);

      olayaKalan -= dt;
      if (olayaKalan <= 0 && olaylar.length && !sakin && !acikOlay && !zaman) {
        olayaKalan = OLAY_ARALIGI;
        const o = olaylar[olaySirasi++ % olaylar.length];
        if (!sinema.acik) arayuz.vurgula(o);
        const u = koddan.get(o.ulke);
        if (u) vur(u, 24, 0.6, 2.6);
      }
    }
    for (const u of ulkeler) {
      if (!durdu) u.isi *= Math.exp(-dt * 1.4);
      const taban = u === secili ? 0.16 : u === uzerinde ? 0.09 : u === turkiye && !zaman ? 0.07 : 0;
      u.parlak = (u.parlak ?? 0) + ((u.gunluk ?? 0) - (u.parlak ?? 0)) * Math.min(1, dt * 5);
      u.malzeme.emissiveIntensity = taban + u.parlak + u.isi * (zaman ? 0.12 : 0.42);
    }

    yaylar.olcekle((kamera.position.length() / 100 - 1) * (darEkran.matches ? 0.36 : 0.55));

    // Işık kameraya bağlı: gölge hep sağ altta kalır.
    kamera.matrixWorld.extractBasis(sag, yukari, geri);
    isik.position.set(0, 0, 0).addScaledVector(sag, -130).addScaledVector(yukari, 120).addScaledVector(geri, 90);

    const h = kaydirmaHedefi(), k = sakin ? 1 : 1 - Math.exp(-dt * 3.2);
    if (Math.abs(h.x - kaydirma.x) + Math.abs(h.y - kaydirma.y) > 0.3 || !kare.basladi) {
      kaydirma.x += (h.x - kaydirma.x) * k;
      kaydirma.y += (h.y - kaydirma.y) * k;
      globe.globeOffset([kaydirma.x, kaydirma.y]);
      kare.basladi = true;
    }
    requestAnimationFrame(kare);
  }
  requestAnimationFrame(kare);
  // Paylaşılan bağlantı doğrudan ülkeyi açar.
  const adresten = () => {
    if (location.hash === '#sinema') {
      sinemaAc();
      return;
    }
    const u = koddan.get(location.hash.slice(1).toUpperCase());
    if (u && u !== secili) sec(u);
  };
  addEventListener('hashchange', adresten);
  adresten();
  setTimeout(gecmisYukle, 2500); // ilk görüntüyü bekletmesin
  $('durum').hidden = true;
  document.body.classList.add('hazir');
}

baslat().catch((e) => {
  console.error(e);
  $('durum').textContent = 'Küre açılamadı. Tarayıcında WebGL açık mı kontrol edip sayfayı yenile.';
});
