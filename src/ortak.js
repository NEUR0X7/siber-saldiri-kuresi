import * as THREE from 'three';

export const RENK = { zemin: '#16181A', deniz: '#202428', kara: '#3E444A', sinir: '#6A7077', vurgu: '#E0A458', metin: '#E9E5DC', ikincil: '#A5A49E', cizgi: '#34383C' };

// globe.gl ile aynı koordinat düzeni
export function yon([lng, lat]) {
  const f = (90 - lat) * Math.PI / 180, t = (90 - lng) * Math.PI / 180;
  return new THREE.Vector3(Math.sin(f) * Math.cos(t), Math.cos(f), Math.sin(f) * Math.sin(t));
}

export const site = document.querySelector('link[rel="canonical"]').href;
