"""Siber saldırı küresinin yerel sunucusu.

Sayfayı sunar; gerçek veriyi Cloudflare Radar, ransomware.live ve haber akışlarından alır.
Cloudflare anahtarı yalnızca burada okunur; tarayıcıya gönderilmez.

Çalıştırmak için:  python3 sunucu.py
"""
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import ceviri
import haberler
from ag import getir

KOK = Path(__file__).resolve().parent
KAPI = 5173
ANAHTAR_DOSYASI = KOK / "cloudflare-anahtari.txt"
RADAR = "https://api.cloudflare.com/client/v4/radar/attacks/"
FIDYE = "https://api.ransomware.live/v2/recentvictims"
GRUPLAR = "https://api.ransomware.live/v2/groups"
TAZE = 15 * 60       # başarılı yanıt bu kadar saniye saklanır
YENIDEN_DENE = 60    # hatadan sonra en az bu kadar beklenir
GRUP_TAZE = 24 * 3600  # grup profilleri seyrek değişir
SUNULAN = {"index.html", "styles.css", "src", "data", "fonts", "vendor"}


class AnahtarYok(Exception):
    pass


class AnahtarGecersiz(Exception):
    pass


def anahtar_oku():
    ortam = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()  # GitHub Actions
    try:
        satirlar = [ortam] if ortam else ANAHTAR_DOSYASI.read_text(encoding="utf-8-sig").splitlines()
    except FileNotFoundError:
        raise AnahtarYok
    for satir in map(str.strip, satirlar):
        if satir and not satir.startswith("#"):
            if not re.fullmatch(r"[\w.-]{20,200}", satir, re.ASCII):
                raise AnahtarGecersiz
            return satir
    raise AnahtarYok


def radar(yol, anahtar, sinirlar=(None,), **parametre):
    """Radar'dan bir uç noktayı okur. Belgede üst sınır yazmadığı için limit reddedilirse küçüğünü dener."""
    for i, sinir in enumerate(sinirlar):
        p = {"dateRange": "1d", "format": "json", **parametre, **({"limit": sinir} if sinir else {})}
        try:
            yanit = getir(RADAR + yol + "?" + urllib.parse.urlencode(p), {"Authorization": "Bearer " + anahtar})
            return yanit["result"]
        except urllib.error.HTTPError as e:
            try:
                kodlar = {h.get("code") for h in json.load(e).get("errors", [])}
            except (ValueError, AttributeError):
                kodlar = set()
            if e.code in (401, 403) or kodlar & {6003, 6111, 9106, 9109, 10000}:
                raise AnahtarGecersiz from None
            if e.code != 400 or i == len(sinirlar) - 1:
                raise


def oranlar(sonuc):
    cift = ((ad, float(deger)) for ad, deger in sonuc["summary_0"].items())
    return sorted(([a, d] for a, d in cift if d > 0 and a.lower() != "other"), key=lambda x: -x[1])[:5]


def radar_verisi():
    k = anahtar_oku()
    with ThreadPoolExecutor(5) as havuz:
        ciftler = havuz.submit(radar, "layer7/top/attacks", k, (500, 100, 50), limitPerLocation=25)
        kaynak = havuz.submit(radar, "layer7/top/locations/origin", k, (250, 100, 50))
        hedef = havuz.submit(radar, "layer7/top/locations/target", k, (250, 100, 50))
        koruma = havuz.submit(radar, "layer7/summary/MITIGATION_PRODUCT", k)
        yontem = havuz.submit(radar, "layer3/summary/VECTOR", k)
        c = ciftler.result()
        return {
            "guncelleme": c["meta"]["lastUpdated"],
            "ciftler": [[x["originCountryAlpha2"], x["targetCountryAlpha2"], float(x["value"])] for x in c["top_0"]],
            "kaynak": {x["originCountryAlpha2"]: float(x["value"]) for x in kaynak.result()["top_0"]},
            "hedef": {x["targetCountryAlpha2"]: float(x["value"]) for x in hedef.result()["top_0"]},
            "koruma": oranlar(koruma.result()),
            "yontem": oranlar(yontem.result()),
        }


def simdi():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def kaynak_sayfasi(adres):
    return adres if isinstance(adres, str) and adres.startswith("https://www.ransomware.live/") else None


class GrupProfilleri:
    """Duyurularda adı geçen grupların profilleri. Liste büyük olduğu için günde bir okunur."""

    def __init__(self):
        self.zaman, self.veri = 0, {}

    def yukle(self, zaman, veri):
        self.zaman, self.veri = zaman, veri

    def al(self, adlar):
        adlar = {a.lower() for a in adlar}
        if time.time() - self.zaman > GRUP_TAZE or not adlar <= self.veri.keys():
            try:
                hepsi = {(g.get("name") or "").lower(): g for g in getir(GRUPLAR)}
                yeni = {a: self._ozet(hepsi.get(a, {})) for a in adlar}
                for a, g in yeni.items():  # tanım değişmediyse eski çevirisi geçerli
                    eski = self.veri.get(a, {})
                    if "tr" in eski and eski["aciklama"] == g["aciklama"]:
                        g["tr"] = eski["tr"]
                self.yukle(time.time(), yeni)
            except Exception as e:  # profil olmadan da olaylar gösterilebilir
                print(f"Grup profilleri okunamadı: {type(e).__name__}: {e}", file=sys.stderr)
        return {a: self.veri[a] for a in sorted(adlar & self.veri.keys())}

    @staticmethod
    def _ozet(g):
        aciklama = " ".join((g.get("description") or "").split())
        return {
            "ilk": g.get("added_date") or None,
            "aciklama": aciklama if len(aciklama) >= 40 else None,
            "taktikler": sorted({t.get("tactic_id") for t in g.get("ttps") or [] if t.get("tactic_id")}),
            "adres": kaynak_sayfasi(g.get("url")),
        }


gruplar = GrupProfilleri()


def fidye_verisi():
    # Kurbanın adı, alan adı, grubun tehdit metni ve sızıntı bağlantısı bilerek dışarıda bırakılır.
    olaylar = [
        {
            "zaman": x["discovered"],
            "saldiri": x.get("attackdate") or None,
            "ulke": x.get("country") or None,
            "sektor": x.get("activity") or None,
            "grup": x.get("group") or None,
            "boyut": x.get("data_size") or None,
            "kayit": kaynak_sayfasi(x.get("url")),
        }
        for x in getir(FIDYE)
    ]
    olaylar.sort(key=lambda o: o["zaman"], reverse=True)
    profiller = gruplar.al({o["grup"] for o in olaylar if o["grup"]})
    return {"guncelleme": simdi(), "olaylar": olaylar, "gruplar": profiller, "gruplarZaman": gruplar.zaman}


def ulke_verisi(kod):
    """Bir ülkeye gelen ve ülkeden çıkan saldırılar, son 24 saat. Yüzdeler ülkenin kendi toplamına göredir."""
    k = anahtar_oku()
    ayar = {"location": kod, "limitPerLocation": 10}
    gelen = radar("layer7/top/attacks", k, (10,), limitDirection="TARGET", **ayar)
    giden = radar("layer7/top/attacks", k, (10,), limitDirection="ORIGIN", **ayar)
    yontem = radar("layer3/summary/VECTOR", k, location=kod, direction="TARGET")
    veri = {
        "guncelleme": gelen["meta"]["lastUpdated"],
        "gelen": [[x["originCountryAlpha2"], float(x["value"])] for x in gelen["top_0"][:3]],
        "giden": [[x["targetCountryAlpha2"], float(x["value"])] for x in giden["top_0"][:3]],
        "yontem": oranlar(yontem)[:2],
    }
    if kod == "TR":
        try:
            veri["usomAdres"] = haberler.usom_adres_sayisi()
        except Exception as e:
            print(f"USOM sayısı okunamadı: {type(e).__name__}", file=sys.stderr)
    return veri


class Kaynak:
    """Bir veri kaynağının son yanıtını saklar; kaynak düşerse eldeki son gerçek veri gösterilir."""

    def __init__(self, ad, al):
        self.ad, self.al = ad, al
        self.kilit = threading.Lock()
        self.veri, self.durum, self.sonraki, self.iz = None, "hata", 0, None

    def oku(self, iz=None):
        with self.kilit:
            if time.time() < self.sonraki and iz == self.iz:
                return self._yanit()
            self.iz = iz
            try:
                self.veri, self.durum = self.al(), "tamam"
                self.sonraki = time.time() + TAZE
            except AnahtarYok:
                self.veri, self.durum, self.sonraki = None, "anahtar-yok", 0
            except AnahtarGecersiz:
                self.veri, self.durum = None, "anahtar-gecersiz"
                self.sonraki = time.time() + YENIDEN_DENE
            except Exception as e:  # ağ, zaman aşımı, beklenmeyen biçim
                print(f"{self.ad} okunamadı: {type(e).__name__}: {e}", file=sys.stderr)
                self.durum = "eski" if self.veri else "hata"
                self.sonraki = time.time() + YENIDEN_DENE
            return self._yanit()

    def _yanit(self):
        return {"durum": self.durum, **(self.veri or {})}


radar_kaynagi = Kaynak("Cloudflare Radar", lambda: radar_verisi())
fidye_kaynagi = Kaynak("ransomware.live", lambda: fidye_verisi())
haber_kaynagi = Kaynak("Haberler", lambda: haberler.topla((haber_kaynagi.veri or {}).get("haberler", ())))
ulke_kaynaklari = {}
ceviri_kilidi = threading.Lock()


def arkada_cevir():
    """Sayfa beklemesin diye çeviri ayrı iş parçacığında yapılır; bitince sayfanın sonraki isteğinde görünür."""
    haber = haber_kaynagi.veri
    if not haber or haber.get("ceviri") or not ceviri_kilidi.acquire(blocking=False):
        return

    def calis():
        try:
            k = anahtar_oku()
            ceviri.haberleri_cevir(haber, k)
            ceviri.gruplari_cevir(gruplar.veri, k)
        except (AnahtarYok, AnahtarGecersiz):
            pass
        finally:
            ceviri_kilidi.release()

    threading.Thread(target=calis, daemon=True).start()


def anahtar_izi():
    # Anahtar dosyası değişince beklemeden yeniden denensin.
    try:
        return ANAHTAR_DOSYASI.stat().st_mtime_ns
    except FileNotFoundError:
        return None


class Istek(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(KOK), **k)

    def do_GET(self):
        yol = urllib.parse.urlsplit(self.path).path
        if yol == "/veri.json":
            return self._veri()
        if ulke := re.fullmatch(r"/ulke/([A-Z]{2})\.json", yol):
            kod = ulke[1]
            kaynak = ulke_kaynaklari.setdefault(kod, Kaynak(f"{kod} verisi", lambda: ulke_verisi(kod)))
            return self._json(kaynak.oku(anahtar_izi()))
        super().do_GET()

    def _veri(self):
        with ThreadPoolExecutor(3) as havuz:
            isler = {
                "radar": havuz.submit(radar_kaynagi.oku, anahtar_izi()),
                "fidye": havuz.submit(fidye_kaynagi.oku),
                "haber": havuz.submit(haber_kaynagi.oku),
            }
            veri = {ad: isi.result() for ad, isi in isler.items()}
        self._json(veri)
        arkada_cevir()

    def _json(self, veri):
        govde = json.dumps(veri, ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(govde)))
        self.end_headers()
        self.wfile.write(govde)

    def send_head(self):
        # Yalnızca sayfanın dosyaları sunulur; anahtar dosyası ve sunucu kodu asla.
        yol = Path(self.translate_path(self.path)).resolve()
        if yol != KOK:
            parca = yol.relative_to(KOK).parts if yol.is_relative_to(KOK) else ("",)
            if parca[0] not in SUNULAN or yol.is_dir():
                self.send_error(404)
                return None
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, bicim, *a):
        pass


if __name__ == "__main__":
    try:
        sunucu = ThreadingHTTPServer(("127.0.0.1", KAPI), Istek)
    except OSError:
        sys.exit(f"{KAPI} kapısı dolu. Küre zaten çalışıyor olabilir: http://localhost:{KAPI}")
    print(f"Küre hazır: http://localhost:{KAPI}  (durdurmak için Ctrl+C)", flush=True)
    try:
        sunucu.serve_forever()
    except KeyboardInterrupt:
        pass
