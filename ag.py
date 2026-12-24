"""Dış isteklerin ortak kısmı."""
import json
import os
import ssl
import urllib.error
import urllib.request

KIMLIK = "local-dashboard/1.0"


def _tls():
    baglam = ssl.create_default_context()
    # python.org kurulumunda kök sertifikalar boş gelebiliyor; macOS'in listesini kullan.
    if not baglam.cert_store_stats()["x509_ca"] and os.path.exists("/etc/ssl/cert.pem"):
        baglam.load_verify_locations("/etc/ssl/cert.pem")
    return baglam


class _YonlendirmeYok(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):  # anahtar başka bir adrese taşınmasın
        return None


def _akis_tls():
    # Bazı kurumların sertifika zinciri Python 3.13'ün ek biçim kurallarına uymuyor.
    # Zincir ve alan adı doğrulaması açık kalır, yalnızca o ek kurallar gevşetilir.
    baglam = _tls()
    baglam.verify_flags &= ~ssl.VERIFY_X509_STRICT
    return baglam


_DUZ = urllib.request.build_opener(_YonlendirmeYok, urllib.request.HTTPSHandler(context=_tls()))
_YONLENEN = urllib.request.build_opener(urllib.request.HTTPSHandler(context=_akis_tls()))


def getir(adres, basliklar=None):
    """JSON okur; yönlendirme izlemez."""
    istek = urllib.request.Request(adres, headers={"User-Agent": KIMLIK, "Accept": "application/json", **(basliklar or {})})
    with _DUZ.open(istek, timeout=20) as yanit:
        return json.load(yanit)


def gonder(adres, basliklar, veri=None):
    """JSON gönderir (veri yoksa yalnızca okur). Hata gövdesi, istisnanın "ayrinti" alanındadır."""
    govde = None if veri is None else json.dumps(veri).encode()
    istek = urllib.request.Request(adres, data=govde, headers={"User-Agent": KIMLIK, "Content-Type": "application/json", **basliklar})
    try:
        with _DUZ.open(istek, timeout=60) as yanit:
            return json.load(yanit)
    except urllib.error.HTTPError as e:
        try:
            e.ayrinti = json.load(e)
        except ValueError:
            e.ayrinti = {}
        raise


def indir(adres, sinir=5_000_000):
    """Anahtarsız istekler (haber akışları) için; yönlendirme izler."""
    istek = urllib.request.Request(adres, headers={"User-Agent": KIMLIK, "Accept": "*/*"})
    with _YONLENEN.open(istek, timeout=12) as yanit:
        return yanit.read(sinir)
