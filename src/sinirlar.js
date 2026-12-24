import * as THREE from 'three';

const ADIM = 2; // derece; uzun düz sınırlar küre yüzeyine gömülmesin

// Tüm sınırları tek çizim çağrısında toplar. cizgiler: [[lng, lat], ...] dizileri
export function sinirCizgisi(cizgiler, yon, yaricap, renk) {
  const nokta = [];
  const ekle = (lng, lat) => { const v = yon([lng, lat]); nokta.push(v.x * yaricap, v.y * yaricap, v.z * yaricap); };
  for (const c of cizgiler) {
    for (let i = 1; i < c.length; i++) {
      const [x0, y0] = c[i - 1], [x1, y1] = c[i];
      const dx = x1 - x0, dy = y1 - y0;
      // Haritanın 180. meridyen ve kutup kesikleri gerçek sınır değil.
      if (Math.abs(dx) > 180 || (Math.abs(x0) > 179.99 && Math.abs(x1) > 179.99) || (y0 < -89.9 && y1 < -89.9)) continue;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / ADIM));
      for (let k = 0; k < n; k++) {
        ekle(x0 + dx * k / n, y0 + dy * k / n);
        ekle(x0 + dx * (k + 1) / n, y0 + dy * (k + 1) / n);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(nokta, 3));
  const cizgi = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: renk }));
  cizgi.raycast = () => {};
  return cizgi;
}

export const halkalar = (geometri) =>
  (geometri.type === 'Polygon' ? [geometri.coordinates] : geometri.coordinates).flat();
