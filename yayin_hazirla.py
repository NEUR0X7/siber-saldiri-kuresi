"""Siteyi GitHub Pages için _site klasörüne hazırlar ve güncel veriyi veri.json olarak ekler.

GitHub Actions çalıştırır. Anahtar CLOUDFLARE_API_TOKEN ortam değişkeninden okunur, siteye yazılmaz.
"""
import json
import os
import shutil
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import ceviri
import haberler
import sunucu

CIKTI = sunucu.KOK / "_site"
ULKE_TAZE = 3 * 3600  # ülke ayrıntıları yaklaşık 700 istek tutuyor; üç saatte bir yenilenir
ULKE_ARA = 15


def yayindan(yol):
    """Yayındaki son dosya; bir kaynak düşerse onun yerine kullanılır."""
    site = os.environ.get("YAYINDAKI_SITE")
    if not site:
        return {}
    try:
        return sunucu.getir(f"{site.rstrip('/')}/{yol}")
    except Exception as e:
        print(f"Yayındaki {yol} okunamadı: {type(e).__name__}", file=sys.stderr)
        return {}


def ulkeler():
    onceki = yayindan("ulke/hepsi.json")
    if time.time() - onceki.get("zaman", 0) < ULKE_TAZE:
        return onceki
    kodlar = sorted(u["kod"] for u in json.loads((sunucu.KOK / "data/ulkeler.json").read_text(encoding="utf-8")).values() if u["aktif"])
    eski, yeni = onceki.get("ulkeler", {}), {}

    def al(kod):
        try:
            return kod, sunucu.ulke_verisi(kod)
        except Exception:
            return kod, None

    kalan = kodlar
    for deneme in range(2):  # yoğunlukta birkaç istek geri çevrilebiliyor; kalanlar bir kez daha denenir
        if deneme and kalan:
            time.sleep(ULKE_ARA)
        with ThreadPoolExecutor(6) as havuz:
            yeni.update({kod: sonuc for kod, sonuc in havuz.map(al, kalan) if sonuc})
        kalan = [kod for kod in kodlar if kod not in yeni]
    hata = len(kalan)
    yeni.update({kod: eski[kod] for kod in kalan if kod in eski})
    print(f"Ülkeler: {len(kodlar) - hata} yenilendi, {hata} okunamadı {' '.join(kalan[:20])}".rstrip())
    # Çoğu okunamadıysa zaman ilerlemesin, bir sonraki çalışmada yeniden denensin.
    return {"zaman": time.time() if hata < len(kodlar) / 4 else onceki.get("zaman", 0), "ulkeler": yeni}


def oku(ad, al, onceki):
    try:
        return {"durum": "tamam", **al()}
    except sunucu.AnahtarYok:
        sys.exit("CLOUDFLARE_API_TOKEN gizli değeri eklenmemiş. Yayındaki site değiştirilmedi.")
    except sunucu.AnahtarGecersiz:
        sys.exit("Cloudflare anahtarı kabul edilmedi. Yayındaki site değiştirilmedi.")
    except Exception as e:
        print(f"{ad} okunamadı: {type(e).__name__}: {e}", file=sys.stderr)
        return {**onceki, "durum": "eski"} if onceki.get("guncelleme") else {"durum": "hata"}


def main():
    onceki = yayindan("veri.json")
    eski_fidye = onceki.get("fidye", {})
    sunucu.gruplar.yukle(eski_fidye.get("gruplarZaman", 0), eski_fidye.get("gruplar", {}))
    veri = {
        "hazirlandi": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "radar": oku("Cloudflare Radar", sunucu.radar_verisi, onceki.get("radar", {})),
        "fidye": oku("ransomware.live", sunucu.fidye_verisi, eski_fidye),
        "haber": oku("Haberler", lambda: haberler.topla(onceki.get("haber", {}).get("haberler", ())), onceki.get("haber", {})),
    }
    k = sunucu.anahtar_oku()
    if veri["haber"]["durum"] == "tamam":
        ceviri.haberleri_cevir(veri["haber"], k)
    ceviri.gruplari_cevir(veri["fidye"].get("gruplar", {}), k)
    ulke = ulkeler()
    shutil.rmtree(CIKTI, ignore_errors=True)
    CIKTI.mkdir()
    for ad in sorted(sunucu.SUNULAN):
        kaynak = sunucu.KOK / ad
        (shutil.copytree if kaynak.is_dir() else shutil.copy2)(kaynak, CIKTI / ad)
    (CIKTI / "veri.json").write_text(json.dumps(veri, ensure_ascii=False), encoding="utf-8")
    (CIKTI / "ulke").mkdir()
    (CIKTI / "ulke/hepsi.json").write_text(json.dumps(ulke), encoding="utf-8")
    for kod, u in ulke["ulkeler"].items():
        (CIKTI / f"ulke/{kod}.json").write_text(json.dumps({"durum": "tamam", **u}), encoding="utf-8")
    print(f"Hazır: radar {veri['radar']['durum']}, fidye {veri['fidye']['durum']}, haber {veri['haber']['durum']}, çeviri {veri['haber'].get('ceviri')}")


if __name__ == "__main__":
    main()
