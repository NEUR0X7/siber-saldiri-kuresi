"""Siber saldırı küresinin yerel sunucusu.

Sayfayı sunar, gerçek veriyi Cloudflare Radar ve ransomware.live'dan alır.
Cloudflare anahtarı yalnızca burada okunur; tarayıcıya gönderilmez.

Çalıştırmak için:  python3 sunucu.py
"""
import json
import os
import re
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

KOK = Path(__file__).resolve().parent
KAPI = 5173
ANAHTAR_DOSYASI = KOK / "cloudflare-anahtari.txt"
RADAR = "https://api.cloudflare.com/client/v4/radar/attacks/"
FIDYE = "https://api.ransomware.live/v2/recentvictims"
TAZE = 15 * 60       # başarılı yanıt bu kadar saniye saklanır
YENIDEN_DENE = 60    # hatadan sonra en az bu kadar beklenir
SUNULAN = {"index.html", "styles.css", "src", "data", "fonts", "vendor"}


def _tls():
    baglam = ssl.create_default_context()
    # python.org kurulumunda kök sertifikalar boş gelebiliyor; macOS'in listesini kullan.
    if not baglam.cert_store_stats()["x509_ca"] and os.path.exists("/etc/ssl/cert.pem"):
        baglam.load_verify_locations("/etc/ssl/cert.pem")
    return baglam


TLS = _tls()


class AnahtarYok(Exception):
    pass


class AnahtarGecersiz(Exception):
    pass


class _YonlendirmeYok(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):  # anahtar başka bir adrese taşınmasın
        return None


ACICI = urllib.request.build_opener(_YonlendirmeYok, urllib.request.HTTPSHandler(context=TLS))


def getir(adres, basliklar=None):
    istek = urllib.request.Request(adres, headers={"User-Agent": "local-dashboard/1.0", "Accept": "application/json", **(basliklar or {})})
    with ACICI.open(istek, timeout=20) as yanit:
        return json.load(yanit)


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


def fidye_verisi():
    # Kurban adı, açıklama ve sızıntı bağlantıları bilerek dışarıda bırakılır.
    olaylar = [
        {"zaman": x["discovered"], "ulke": x.get("country") or None, "sektor": x.get("activity") or None, "grup": x.get("group") or None}
        for x in getir(FIDYE)
    ]
    olaylar.sort(key=lambda o: o["zaman"], reverse=True)
    return {"guncelleme": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "olaylar": olaylar}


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
        if urllib.parse.urlsplit(self.path).path == "/veri.json":
            return self._veri()
        super().do_GET()

    def _veri(self):
        with ThreadPoolExecutor(2) as havuz:
            r, f = havuz.submit(radar_kaynagi.oku, anahtar_izi()), havuz.submit(fidye_kaynagi.oku)
            govde = json.dumps({"radar": r.result(), "fidye": f.result()}, ensure_ascii=False).encode()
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
