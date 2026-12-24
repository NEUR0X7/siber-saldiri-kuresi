"""Son 90 günün günlük saldırı payları (Cloudflare Radar). Geçmiş gün değişmediği için her gün bir kez okunur."""
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

GUN_SAYISI = 90
CIFT_SAYISI = 40
GECIKME = 4  # saat; gün bittikten sonra verinin tamamlanması için beklenir


def gunler(an=None):
    son = ((an or datetime.now(timezone.utc)) - timedelta(hours=GECIKME)).replace(hour=0, minute=0, second=0, microsecond=0)
    return [son - timedelta(days=i) for i in range(GUN_SAYISI, 0, -1)]


def _gun_oku(gun, radar, anahtar):
    aralik = {"dateStart": gun.strftime("%Y-%m-%dT00:00:00Z"), "dateEnd": gun.strftime("%Y-%m-%dT23:45:00Z")}
    ciftler = radar("layer7/top/attacks", anahtar, (100,), limitPerLocation=12, **aralik)["top_0"][:CIFT_SAYISI]
    hedef = radar("layer7/top/locations/target", anahtar, (100,), **aralik)["top_0"]
    kaynak = radar("layer7/top/locations/origin", anahtar, (100,), **aralik)["top_0"]
    pay = lambda x: round(float(x["value"]), 3)
    return {
        "gun": gun.strftime("%Y-%m-%d"),
        "ciftler": [[x["originCountryAlpha2"], x["targetCountryAlpha2"], pay(x)] for x in ciftler],
        "hedef": {x["targetCountryAlpha2"]: pay(x) for x in hedef},
        "kaynak": {x["originCountryAlpha2"]: pay(x) for x in kaynak},
    }


def guncelle(onceki, radar, anahtar, an=None):
    """Eksik günleri okur; okunamayan gün bir sonraki yenilemede yeniden denenir."""
    eldeki = {g["gun"]: g for g in (onceki or {}).get("gunler", [])}
    istenen = gunler(an)
    eksik = [g for g in istenen if g.strftime("%Y-%m-%d") not in eldeki]

    def al(gun):
        try:
            return _gun_oku(gun, radar, anahtar)
        except Exception as e:
            print(f"{gun:%Y-%m-%d} okunamadı: {type(e).__name__}", file=sys.stderr)

    with ThreadPoolExecutor(6) as havuz:
        eldeki.update({g["gun"]: g for g in havuz.map(al, eksik) if g})
    return {"gunler": [eldeki[a] for g in istenen if (a := g.strftime("%Y-%m-%d")) in eldeki]}
