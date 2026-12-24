import * as THREE from 'three';
import { RENK, yon, site } from './ortak.js';

const EN = 1080, BOY = 1350, KENAR = 72;
const adres = site.replace(/^https?:\/\//, '').replace(/\/$/, '');

// Küreyi verilen noktadan görünen hâliyle çizer. olcek: yarıçapın piksel karşılığı
export function kureCiz(ctx, { merkez, olcek, x, y, ulkeler, vurgulu = new Set() }) {
  const dogu = new THREE.Vector3(0, 1, 0).cross(merkez).normalize();
  const kuzey = merkez.clone().cross(dogu);
  ctx.fillStyle = RENK.deniz;
  ctx.beginPath();
  ctx.arc(x, y, olcek, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  const sirali = [...ulkeler].sort((a, b) => vurgulu.has(a) - vurgulu.has(b));
  for (const u of sirali) {
    ctx.beginPath();
    for (const parca of u.geometry.type === 'Polygon' ? [u.geometry.coordinates] : u.geometry.coordinates) {
      for (const halka of parca) {
        const noktalar = halka.map(yon);
        if (!noktalar.some((v) => v.dot(merkez) > 0)) continue;
        noktalar.forEach((v, i) => {
          let a = v.dot(dogu), b = v.dot(kuzey);
          if (v.dot(merkez) < 0) { // ufkun arkası: kenara yasla
            const r = Math.hypot(a, b) || 1;
            a /= r;
            b /= r;
          }
          ctx[i ? 'lineTo' : 'moveTo'](x + a * olcek, y - b * olcek);
        });
        ctx.closePath();
      }
    }
    const secili = vurgulu.has(u);
    ctx.fillStyle = secili ? '#8A6A42' : RENK.kara;
    ctx.strokeStyle = secili ? RENK.vurgu : RENK.sinir;
    ctx.fill('evenodd');
    ctx.stroke();
  }
}

function satirlaraBol(ctx, metin, en) {
  const satirlar = [];
  let satir = '';
  for (const s of metin.split(/\s+/)) {
    const dene = satir ? `${satir} ${s}` : s;
    if (ctx.measureText(dene).width > en && satir) {
      satirlar.push(satir);
      satir = s;
    } else satir = dene;
  }
  return [...satirlar, satir];
}

function yaz(ctx, metin, { x = KENAR, y, boy, renk = RENK.metin, serif = false, agirlik = 400, en = EN - 2 * KENAR, aralik = 1.35, enCok = 9 }) {
  ctx.font = `${agirlik} ${boy}px ${serif ? 'Fraunces' : 'Inter'}`;
  ctx.fillStyle = renk;
  const satirlar = satirlaraBol(ctx, metin, en);
  const kalan = satirlar.slice(0, enCok);
  if (satirlar.length > enCok) kalan[enCok - 1] = kalan[enCok - 1].replace(/\s*\S*$/, '…');
  kalan.forEach((s, i) => ctx.fillText(s, x, y + i * boy * aralik));
  return y + kalan.length * boy * aralik;
}

function yeniKart() {
  const tuval = Object.assign(document.createElement('canvas'), { width: EN, height: BOY });
  const ctx = tuval.getContext('2d');
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = RENK.zemin;
  ctx.fillRect(0, 0, EN, BOY);
  return { tuval, ctx };
}

function solma(ctx, y0, y1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, `${RENK.zemin}00`);
  g.addColorStop(1, RENK.zemin);
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, EN, y1 - y0 + 1);
}

function altlik(ctx, kaynak) {
  ctx.fillStyle = RENK.cizgi;
  ctx.fillRect(KENAR, BOY - 138, EN - 2 * KENAR, 2);
  yaz(ctx, adres, { y: BOY - 86, boy: 32, renk: RENK.vurgu });
  yaz(ctx, kaynak, { y: BOY - 44, boy: 24, renk: RENK.ikincil, enCok: 1 });
}

const fontlar = () => Promise.all(['400 40px Fraunces', '400 40px Inter', '300 40px Inter'].map((f) => document.fonts.load(f, 'ığüşöçİ%0')));

// sayilar: [[ad, değer]] · satirlar: kısa cümleler
export async function ulkeKarti({ ulke, ulkeler, tarih, sayilar, satirlar }) {
  await fontlar();
  const { tuval, ctx } = yeniKart();
  const harita = 640, aci = Math.min(1.35, Math.max(0.018, ulke.yaricap));
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, EN, harita);
  ctx.clip();
  kureCiz(ctx, { merkez: ulke.yon, olcek: 235 / Math.sin(aci), x: EN / 2, y: harita / 2 + 30, ulkeler, vurgulu: new Set([ulke]) });
  const ust = ctx.createLinearGradient(0, 0, 0, 150);
  ust.addColorStop(0, RENK.zemin);
  ust.addColorStop(1, `${RENK.zemin}00`);
  ctx.fillStyle = ust;
  ctx.fillRect(0, 0, EN, 150);
  solma(ctx, harita - 170, harita);
  ctx.restore();

  yaz(ctx, 'Siber saldırı küresi', { y: 88, boy: 38, serif: true });
  let y = yaz(ctx, ulke.ad, { y: 720, boy: ulke.ad.length > 16 ? 68 : 96, serif: true, aralik: 1.05, enCok: 2 });
  y = yaz(ctx, `${tarih}, son 24 saat`, { y: y - 28, boy: 30, renk: RENK.ikincil });
  y += 48;
  const sutun = (EN - 2 * KENAR) / sayilar.length;
  sayilar.forEach(([ad, deger], i) => {
    yaz(ctx, deger, { x: KENAR + i * sutun, y, boy: 64, renk: RENK.vurgu, agirlik: 300, en: sutun });
    yaz(ctx, ad, { x: KENAR + i * sutun, y: y + 44, boy: 28, renk: RENK.ikincil, en: sutun - 12, enCok: 1 });
  });
  y += 116;
  for (const s of satirlar) {
    if (y > BOY - 200) break;
    y = yaz(ctx, s, { y, boy: 32, enCok: 2 }) + 16;
  }
  altlik(ctx, 'Dünya toplamı içindeki paylar. Veri: Cloudflare Radar (CC BY-NC 4.0)');
  return tuval;
}

export async function gunKarti({ ulkeler, tarih, cumleler }) {
  await fontlar();
  const { tuval, ctx } = yeniKart();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, EN, 520);
  ctx.clip();
  kureCiz(ctx, { merkez: yon([30, 28]), olcek: 560, x: EN / 2, y: 640, ulkeler });
  solma(ctx, 330, 520);
  ctx.restore();
  yaz(ctx, 'Siber saldırı küresi', { y: 64, boy: 34, serif: true, renk: RENK.ikincil });
  let y = yaz(ctx, 'Siber dünyada bugün', { y: 590, boy: 80, serif: true, aralik: 1.05 });
  y = yaz(ctx, tarih, { y: y - 26, boy: 30, renk: RENK.ikincil }) + 26;
  for (const c of cumleler) {
    ctx.font = '400 32px Inter';
    const satir = Math.min(4, satirlaraBol(ctx, c, EN - 2 * KENAR - 34).length);
    if (y + satir * 43 > BOY - 160) break;
    ctx.fillStyle = RENK.vurgu;
    ctx.fillRect(KENAR, y - 14, 16, 3);
    y = yaz(ctx, c, { x: KENAR + 34, y, boy: 32, en: EN - 2 * KENAR - 34, enCok: 4 }) + 22;
  }
  altlik(ctx, 'Metinler, adı yazan yayınların başlıklarıdır; yabancı olanlar otomatik çevrildi');
  return tuval;
}
