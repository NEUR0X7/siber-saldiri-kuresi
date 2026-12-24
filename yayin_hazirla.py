"""Siteyi GitHub Pages için _site klasörüne hazırlar ve güncel veriyi veri.json olarak ekler.

GitHub Actions çalıştırır. Anahtar CLOUDFLARE_API_TOKEN ortam değişkeninden okunur, siteye yazılmaz.
"""
import calendar
import html
import json
import os
import re
import shutil
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import ceviri
import gecmis
import gunluk
import haberler
import sunucu

CIKTI = sunucu.KOK / "_site"
ULKE_TAZE = 3 * 3600  # ülke ayrıntıları yaklaşık 700 istek tutuyor; üç saatte bir yenilenir
ULKE_ARA = 15
SITE_TAZE = 25 * 60   # zamanlanmış çalışma, yayındaki veri bundan yeniyse bir şey yapmaz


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


def taze_mi():
    zaman = yayindan("veri.json").get("hazirlandi")
    if not zaman:
        return False
    yas = time.time() - calendar.timegm(time.strptime(zaman, "%Y-%m-%dT%H:%M:%SZ"))
    return 0 <= yas < SITE_TAZE


def ulkeler():
    onceki = yayindan("ulke/hepsi.json")
    taze = time.time() - onceki.get("zaman", 0) < ULKE_TAZE
    kodlar = sorted(u["kod"] for u in json.loads((sunucu.KOK / "data/ulkeler.json").read_text(encoding="utf-8")).values() if u["aktif"])
    eski, yeni = onceki.get("ulkeler", {}), {}
    if taze:  # yalnızca geçen sefer okunamayanlar tamamlanır
        yeni = dict(eski)
        if all(kod in eski for kod in kodlar):
            return onceki

    def al(kod):
        try:
            return kod, sunucu.ulke_verisi(kod)
        except Exception:
            return kod, None

    kalan = [kod for kod in kodlar if kod not in yeni]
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
    if taze:
        return {"zaman": onceki["zaman"], "ulkeler": yeni}
    return {"zaman": time.time() if hata < len(kodlar) / 4 else onceki.get("zaman", 0), "ulkeler": yeni}


def yuzde(v):
    return f"%{v:.2f}".rstrip("0").rstrip(".").replace(".", ",")


def paylasim_sayfalari(radar):
    """Her ülke için küçük bir sayfa: sosyal medya önizlemesi ülkenin adını gösterir, ziyaretçi küreye geçer."""
    site = re.search(r'rel="canonical" href="([^"]+)"', (sunucu.KOK / "index.html").read_text(encoding="utf-8"))[1]
    (CIKTI / "u").mkdir()
    for u in json.loads((sunucu.KOK / "data/ulkeler.json").read_text(encoding="utf-8")).values():
        if not u["aktif"]:
            continue
        kod, ad = u["kod"], html.escape(u["ad"])
        paylar = [f"{b} payı {yuzde(radar[a][kod])}" for a, b in (("hedef", "hedef"), ("kaynak", "kaynak")) if kod in radar.get(a, {})]
        aciklama = "Dünyadaki siber saldırılarda " + ", ".join(paylar) + "." if paylar else "Son 24 saatin siber saldırıları, olayları ve güvenlik haberleri."
        (CIKTI / f"u/{kod}.html").write_text(f"""<!DOCTYPE html>
<html lang="tr">
<meta charset="utf-8">
<title>{ad}, son 24 saat | Siber saldırı küresi</title>
<meta name="description" content="{aciklama}">
<meta property="og:title" content="{ad}: son 24 saatin siber özeti">
<meta property="og:description" content="{aciklama}">
<meta property="og:image" content="{site}gorsel/onizleme.jpg">
<meta property="og:url" content="{site}u/{kod}">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=../#{kod}">
<a href="../#{kod}">{ad} özetini aç</a>
</html>
""", encoding="utf-8")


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
        "haber": oku("Haberler", lambda: haberler.topla(ceviri.eskiyi_ayikla(onceki.get("haber", {}))), onceki.get("haber", {})),
    }
    k = sunucu.anahtar_oku()
    if veri["haber"]["durum"] == "tamam":
        ceviri.haberleri_cevir(veri["haber"], k)
    veri["ozet"] = gunluk.guncelle(onceki.get("ozet"), veri["haber"].get("haberler", []), k)
    ceviri.gruplari_cevir(veri["fidye"].get("gruplar", {}), k)
    ulke = ulkeler()
    gecen = gecmis.guncelle(yayindan("gecmis.json"), sunucu.radar, k)
    shutil.rmtree(CIKTI, ignore_errors=True)
    CIKTI.mkdir()
    for ad in sorted(sunucu.SUNULAN):
        kaynak = sunucu.KOK / ad
        (shutil.copytree if kaynak.is_dir() else shutil.copy2)(kaynak, CIKTI / ad)
    (CIKTI / "veri.json").write_text(json.dumps(veri, ensure_ascii=False), encoding="utf-8")
    paylasim_sayfalari(veri["radar"])
    (CIKTI / "ulke").mkdir()
    (CIKTI / "ulke/hepsi.json").write_text(json.dumps(ulke), encoding="utf-8")
    for kod, u in ulke["ulkeler"].items():
        (CIKTI / f"ulke/{kod}.json").write_text(json.dumps({"durum": "tamam", **u}), encoding="utf-8")
    (CIKTI / "gecmis.json").write_text(json.dumps(gecen, separators=(",", ":")), encoding="utf-8")
    print(f"Hazır: geçmiş {len(gecen['gunler'])} gün, radar {veri['radar']['durum']}, fidye {veri['fidye']['durum']}, haber {veri['haber']['durum']}, çeviri {veri['haber'].get('ceviri')}, günün listesi {(veri['ozet'] or {}).get('gun')}")


if __name__ == "__main__":
    if "--taze-mi" in sys.argv:
        print("taze=" + ("evet" if taze_mi() else "hayir"))
    else:
        main()
