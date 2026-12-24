function halkaIcinde([x, y], halka) {
  let ic = false;
  for (let i = 0, j = halka.length - 1; i < halka.length; j = i++) {
    const [xi, yi] = halka[i], [xj, yj] = halka[j];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ic = !ic;
  }
  return ic;
}

const icinde = (nokta, { type, coordinates }) =>
  (type === 'Polygon' ? [coordinates] : coordinates)
    .some(([dis, ...delikler]) => halkaIcinde(nokta, dis) && !delikler.some((d) => halkaIcinde(nokta, d)));

// Noktadaki ülke; yoksa tolerans (radyan) içindeki en yakın küçük ülke, o da yoksa null.
export function ulkeBul(ulkeler, { lat, lng }, yonu, tolerans) {
  const tam = ulkeler.find((u) => icinde([lng, lat], u.geometry));
  if (tam) return tam;
  let enYakin = null, enAz = tolerans;
  for (const u of ulkeler) {
    if (!u.aktif || u.yaricap > 0.03) continue;
    const aci = u.yon.angleTo(yonu);
    if (aci < enAz) [enYakin, enAz] = [u, aci];
  }
  return enYakin;
}
