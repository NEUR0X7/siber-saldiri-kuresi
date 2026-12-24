const gunAy = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const gunMetni = (g) => gunAy.format(new Date(`${g}T00:00:00Z`));

const EN = 300, BOY = 46, UST = 5, ALT = 3;
const SVG = 'http://www.w3.org/2000/svg';
const dugum = (ad, ozellik) => {
  const e = document.createElementNS(SVG, ad);
  for (const [k, v] of Object.entries(ozellik)) e.setAttribute(k, v);
  return e;
};

// Bir ülkenin 90 günlük payını tek çizgiyle gösterir. noktalar: [{ gun, deger }], değeri olmayan gün boş kalır.
export function cizgi(kap, { ad, noktalar, bicim }) {
  const dolu = noktalar.filter((n) => n.deger != null);
  kap.replaceChildren();
  if (dolu.length < noktalar.length * 0.6) return false;
  const enCok = dolu.reduce((a, b) => (b.deger > a.deger ? b : a));
  const x = (i) => 4 + (i / (noktalar.length - 1)) * (EN - 8);
  const y = (v) => UST + (1 - v / enCok.deger) * (BOY - UST - ALT);

  const baslik = Object.assign(document.createElement('p'), { className: 'cizgi-ad' });
  const okuma = document.createElement('span');
  baslik.append(ad, okuma);
  const ozet = `en yüksek ${bicim(enCok.deger)}, ${gunMetni(enCok.gun)}`;
  okuma.textContent = ozet;

  const svg = dugum('svg', { viewBox: `0 0 ${EN} ${BOY}`, role: 'img', 'aria-label': `${ad}, son ${noktalar.length} gün: ${ozet}, şimdi ${bicim(dolu.at(-1).deger)}` });
  let yol = '', acik = false;
  noktalar.forEach((n, i) => {
    if (n.deger == null) { acik = false; return; }
    yol += `${acik ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n.deger).toFixed(1)}`;
    acik = true;
  });
  const taban = dugum('line', { x1: 0, x2: EN, y1: BOY - 1, y2: BOY - 1, class: 'taban' });
  const isaret = dugum('circle', { r: 4, class: 'isaret' });
  const imlec = dugum('line', { y1: 0, y2: BOY, class: 'imlec', visibility: 'hidden' });
  const yerlestir = (n) => { isaret.setAttribute('cx', x(noktalar.indexOf(n))); isaret.setAttribute('cy', y(n.deger)); };
  yerlestir(enCok);
  svg.append(taban, imlec, dugum('path', { d: yol, class: 'cizgi' }), isaret);

  svg.addEventListener('pointermove', (e) => {
    const k = svg.getBoundingClientRect();
    const i = Math.round(((e.clientX - k.left) / k.width) * (noktalar.length - 1));
    const n = noktalar[Math.max(0, Math.min(noktalar.length - 1, i))];
    if (n.deger == null) return;
    yerlestir(n);
    imlec.setAttribute('x1', isaret.getAttribute('cx'));
    imlec.setAttribute('x2', isaret.getAttribute('cx'));
    imlec.setAttribute('visibility', 'visible');
    okuma.textContent = `${bicim(n.deger)}, ${gunMetni(n.gun)}`;
  });
  svg.addEventListener('pointerleave', () => {
    yerlestir(enCok);
    imlec.setAttribute('visibility', 'hidden');
    okuma.textContent = ozet;
  });
  kap.append(baslik, svg);
  return true;
}
