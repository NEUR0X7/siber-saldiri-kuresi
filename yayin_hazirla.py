"""Siteyi GitHub Pages için _site klasörüne hazırlar ve güncel veriyi veri.json olarak ekler.

GitHub Actions çalıştırır. Anahtar CLOUDFLARE_API_TOKEN ortam değişkeninden okunur, siteye yazılmaz.
"""
import json
import os
import shutil
import sys
import time

import sunucu

CIKTI = sunucu.KOK / "_site"


def onceki_veri():
    """Yayındaki son veri; bir kaynak düşerse onun yerine kullanılır."""
    adres = os.environ.get("ONCEKI_VERI")
    if not adres:
        return {}
    try:
        return sunucu.getir(adres)
    except Exception as e:
        print(f"Yayındaki veri okunamadı: {type(e).__name__}", file=sys.stderr)
        return {}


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
    onceki = onceki_veri()
    veri = {
        "hazirlandi": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "radar": oku("Cloudflare Radar", sunucu.radar_verisi, onceki.get("radar", {})),
        "fidye": oku("ransomware.live", sunucu.fidye_verisi, onceki.get("fidye", {})),
    }
    shutil.rmtree(CIKTI, ignore_errors=True)
    CIKTI.mkdir()
    for ad in sorted(sunucu.SUNULAN):
        kaynak = sunucu.KOK / ad
        (shutil.copytree if kaynak.is_dir() else shutil.copy2)(kaynak, CIKTI / ad)
    (CIKTI / "veri.json").write_text(json.dumps(veri, ensure_ascii=False), encoding="utf-8")
    print(f"Hazır: radar {veri['radar']['durum']}, fidye {veri['fidye']['durum']}")


if __name__ == "__main__":
    main()
