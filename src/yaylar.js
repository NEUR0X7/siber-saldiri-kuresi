import * as THREE from 'three';

const R = 100;      // globe.gl küre yarıçapı
const KUYRUK = 0.6; // ışıklı bölümün yaya oranı

const YAY_V = /* glsl */`
  uniform float uOlcek, uYaricap;
  varying float vX; varying vec3 vN; varying vec3 vG;
  void main() {
    vX = uv.x;
    vec4 p = modelViewMatrix * vec4(position + normal * uYaricap * (uOlcek - 1.0), 1.0);
    vN = normalize(normalMatrix * normal);
    vG = normalize(-p.xyz);
    gl_Position = projectionMatrix * p;
  }`;

const YAY_F = /* glsl */`
  uniform vec3 uRenk; uniform float uBas, uKuyruk, uUzunluk, uSaydam;
  varying float vX; varying vec3 vN; varying vec3 vG;
  void main() {
    float geri = uBas - vX;
    if (geri < 0.0) discard;
    float isik = pow(clamp(1.0 - geri / uKuyruk, 0.0, 1.0), 1.6);
    float iz = 0.13;
    float bas = exp(-geri * uUzunluk * 26.0) * step(uBas, 1.0);
    float k = abs(dot(normalize(vN), normalize(vG)));
    float cekirdek = smoothstep(0.88, 0.98, k);
    float hale = 0.3 * k * k;
    vec3 renk = mix(uRenk, vec3(1.0, 0.94, 0.82), bas * 0.6 * cekirdek);
    gl_FragColor = vec4(renk, ((iz + isik) * (cekirdek + hale) + bas * (cekirdek + hale * 0.4)) * uSaydam);
    #include <colorspace_fragment>
  }`;

const HALKA_V = /* glsl */`
  varying vec2 vP;
  void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const HALKA_F = /* glsl */`
  uniform vec3 uRenk; uniform float uT;
  varying vec2 vP;
  void main() {
    float d = length(vP);
    float r = 1.0 - pow(1.0 - uT, 3.0);
    float cizgi = 1.0 - smoothstep(0.0, 0.07, abs(d - r * 0.9));
    float merkez = (1.0 - smoothstep(0.0, 0.22, d)) * (1.0 - smoothstep(0.0, 0.5, uT));
    gl_FragColor = vec4(uRenk, (cizgi * 0.85 + merkez) * (1.0 - uT));
    #include <colorspace_fragment>
  }`;

// Büyük çember üzerinde, mesafeyle yükselen yay.
class YayEgrisi extends THREE.Curve {
  constructor(a, b) {
    super();
    this.a = a;
    this.b = b;
    this.aci = a.angleTo(b);
    this.tepe = 0.05 + 0.17 * this.aci;
  }
  getPoint(t, hedef = new THREE.Vector3()) {
    const s = Math.sin(this.aci);
    const ka = Math.sin((1 - t) * this.aci) / s, kb = Math.sin(t * this.aci) / s;
    return hedef.set(0, 0, 0).addScaledVector(this.a, ka).addScaledVector(this.b, kb)
      .multiplyScalar(R * (1.008 + this.tepe * Math.sin(Math.PI * t)));
  }
}

const isinsiz = (mesh) => { mesh.raycast = () => {}; return mesh; }; // tıklamalar ülkelere geçsin

export class Yaylar {
  constructor(sahne, renk, sakin) {
    this.grup = new THREE.Group();
    sahne.add(this.grup);
    this.renk = new THREE.Color(renk);
    this.sakin = sakin; // azaltılmış hareket: yay uçmaz, belirip söner
    this.yaylar = [];
    this.halkalar = [];
    this.uOlcek = { value: 1 }; // bütün yaylar paylaşır
    this.duzlem = new THREE.PlaneGeometry(1, 1);
  }

  // Yayın ekrandaki kalınlığı yakınlaşınca da uzaklaşınca da aynı kalsın.
  olcekle(olcek) { this.uOlcek.value = Math.max(0.12, olcek); }

  malzeme(vertexShader, fragmentShader, uniforms) {
    return new THREE.ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uRenk: { value: this.renk }, ...uniforms },
    });
  }

  // cift: { kaynak, hedef, guc }  guc: çiftin payı, en büyük paya göre (0-1)
  ekle(cift) {
    const egri = new YayEgrisi(cift.kaynak.yon, cift.hedef.yon);
    const parca = Math.max(24, Math.round(egri.aci * 44));
    const yaricap = (0.18 + cift.guc * 0.3) * 2.6;
    const mesh = isinsiz(new THREE.Mesh(
      new THREE.TubeGeometry(egri, parca, yaricap, 8),
      this.malzeme(YAY_V, YAY_F, {
        uOlcek: this.uOlcek, uYaricap: { value: yaricap },
        uBas: { value: 0 }, uKuyruk: { value: KUYRUK }, uUzunluk: { value: egri.aci }, uSaydam: { value: 1 },
      }),
    ));
    if (this.sakin) {
      mesh.material.uniforms.uBas.value = 1;
      mesh.material.uniforms.uKuyruk.value = 3;
      mesh.material.uniforms.uSaydam.value = 0;
    }
    this.grup.add(mesh);
    this.yaylar.push({ cift, mesh, t: 0, sure: 1.9 + egri.aci * 0.9, vardi: false });
  }

  halka(yon, boyut, sure = 1.5) {
    const mesh = isinsiz(new THREE.Mesh(this.duzlem, this.malzeme(HALKA_V, HALKA_F, { uT: { value: 0 } })));
    mesh.position.copy(yon).multiplyScalar(R * 1.012);
    mesh.lookAt(mesh.position.clone().multiplyScalar(2));
    mesh.scale.setScalar(boyut);
    this.grup.add(mesh);
    this.halkalar.push({ mesh, t: 0, sure });
  }

  // Hedefe varan çiftleri döndürür.
  ilerle(dt) {
    const varan = [];
    this.yaylar = this.yaylar.filter((y) => {
      y.t += dt / y.sure;
      const u = y.mesh.material.uniforms;
      const son = this.sakin ? 1.6 : 1 + KUYRUK;
      if (!y.vardi && y.t >= 1) {
        y.vardi = true;
        varan.push(y.cift);
      }
      if (this.sakin) {
        u.uSaydam.value = 0.6 * Math.min(1, y.t * 2, Math.max(0, (son - y.t) / 0.6));
      } else {
        u.uBas.value = y.t;
        u.uSaydam.value = y.t > 1 ? Math.max(0, 1 - (y.t - 1) / KUYRUK) : 1;
      }
      if (y.t < son) return true;
      this.grup.remove(y.mesh);
      y.mesh.geometry.dispose();
      y.mesh.material.dispose();
      return false;
    });
    this.halkalar = this.halkalar.filter((h) => {
      h.t += dt / h.sure;
      if (h.t < 1) {
        h.mesh.material.uniforms.uT.value = h.t;
        return true;
      }
      this.grup.remove(h.mesh);
      h.mesh.material.dispose();
      return false;
    });
    return varan;
  }
}
