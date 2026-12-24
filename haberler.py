"""Haberleri ve resmî uyarıları toplar, "olay" ve "guvenlik" diye ayırır.

Yalnızca başlık, kaynak, tarih ve bağlantı alınır; metin kaynağında okunur.
"""
import html
import re
import sys
import time
import urllib.parse
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

from ag import getir, indir
from kaynaklar import CISA_KEV, KAYNAKLAR, USOM, USOM_BILDIRIM

GUN_SINIRI = 7
KAYNAK_SINIRI = 15  # tek kaynak listeyi doldurmasın


def _desen(*parcalar):
    return re.compile("|".join(parcalar), re.IGNORECASE)


# Başlığın siber güvenlikle ilgili olduğunu gösteren kökler
SIBER = _desen(
    r"\bcyber(?!cab|punk|truck|monday|week|power|port)", r"\bsiber", r"\bciber(?!cab|punk)", r"\bkiber(?!sport)", r"\bkyber", r"\bküber", r"κυβερνο",
    r"кибер(?!спорт|понед|кэб|кеб)", r"\bкібер(?!спорт)", r"\bhack(?!athon|intosh)", r"\bhakk?er", r"хак[еі]р", r"взлом", r"χάκερ",
    r"ransom", r"malware", r"phish", r"spyware", r"botnet", r"infostealer", r"\bddos\b", r"zero.?day", r"data (?:breach|leak)", r"vulnerabilit",
    r"fidye yazılım", r"oltalama", r"zararlı yazılım", r"veri (?:ihlal|sızınt)", r"güvenlik açığ", r"\bzafiyet",
    r"sicherheitslück", r"datenleck", r"datenpanne", r"datenabfluss", r"schadsoftware", r"IT-Sicherheit", r"rançon", r"fuite de données", r"piratage",
    r"violazione dei dati", r"fuga de datos", r"filtración de datos", r"vazamento de dados", r"datalek", r"kwetsbaarhe", r"gijzelsoftware",
    r"datal[æe]k", r"dataintrång", r"sårbar(?:het|hed)", r"tietoturva", r"tietomurto", r"wyciek danych", r"podatnoś", r"únik (?:dat|údajov)",
    r"zsarolóvírus", r"adatszivárg", r"adathalász", r"curenje podataka", r"уязвимост", r"вразливіст", r"утечк\w* данных", r"вит[оі]к\w* даних", r"вредонос", r"вымогател",
    r"διαρροή δεδομένων", r"kebocoran data", r"peretas", r"tấn công mạng", r"mã độc", r"an ninh mạng", r"แฮก", r"ไซเบอร์", r"มัลแวร์", r"ช่องโหว่",
    r"هک", r"سایبری", r"باج.?افزار", r"بدافزار", r"فیشینگ", r"サイバー", r"セキュリティ", r"不正アクセス", r"ランサム", r"情報漏", r"脆弱性",
    r"해킹", r"해커", r"랜섬웨어", r"보안", r"개인정보", r"사이버", r"악성코드", r"資安", r"駭客", r"勒索", r"漏洞", r"網路攻擊", r"個資",
)
# Olmuş bir saldırı ya da sızıntı
OLAY = _desen(
    r"breach", r"\battack", r"cyberattack", r"ransomware", r"\bstol[e]?n", r"\bsteal", r"\bleak", r"\bhacked", r"\bhackers?\b", r"extort", r"\bddos\b", r"unauthori[sz]ed access", r"seize[sd]", r"\bcyber incident", r"compromis", r"hijack",
    r"\barrest", r"sentenced", r"\bscam", r"\bfraud", r"\boutage", r"\btarget(?:s|ed|ing)\b", r"espionage", r"\bvictim",
    r"saldırı", r"sızdır", r"sızınt", r"ihlal", r"ele geçir", r"hacklen", r"çalın", r"çaldı", r"dolandır", r"fidye",
    r"angriff", r"angegriffen", r"gehackt", r"gestohlen", r"datenleck", r"datenpanne", r"datenabfluss", r"erpress", r"sicherheitsvorfall",
    r"attaqu", r"pirat", r"fuite", r"\bvolé", r"rançon", r"attacc", r"violazione", r"rubat", r"truff", r"ataque", r"ataca", r"filtraci", r"\bbrecha", r"robo de", r"estafa", r"vazamento", r"invadi", r"golpe",
    r"aanval", r"gestolen", r"datalek", r"gijzel", r"angreb", r"angrep", r"stjål", r"stul[en]", r"dataintrång", r"hyökkäy", r"tietomurto", r"\batak", r"wyciek", r"włama", r"skradz", r"okrad", r"oszust",
    r"útok", r"únik", r"támad", r"szivárg", r"napad", r"curenj", r"взлом", r"атак", r"утеч", r"похи[тщ]", r"украл", r"мошенн", r"злам", r"вит[оі]к", r"επίθεση", r"διαρροή", r"κλοπή", r"σύλληψη", r"\batac", r"furt",
    r"serangan", r"kebocoran", r"penipuan", r"tấn công", r"lừa đảo", r"โจมตี", r"รั่วไหล", r"حمله", r"نشت", r"不正アクセス", r"侵害", r"被害", r"流出", r"漏洩", r"漏えい", r"攻撃", r"ランサム", r"詐欺",
    r"해킹", r"유출", r"공격", r"랜섬웨어", r"탈취", r"攻擊", r"駭", r"外洩", r"勒索", r"詐騙",
)
# Açık, yama, uyarı
ACIK = _desen(
    r"vulnerabilit", r"\bflaws?\b", r"\bcve-\d", r"\bpatch", r"zero.?day", r"\badvisory", r"\bbugs?\b", r"\bfix(?:es|ed)?\b", r"security update",
    r"zafiyet", r"\baçı[kğ]", r"güncelle", r"\byama", r"sicherheitslück", r"schwachstelle", r"\bfaille", r"vulnérabilit", r"\bfalla", r"\bparche", r"kwetsba", r"\blek\b", r"sårbar",
    r"podatnoś", r"\bluk[aięi]", r"zraniteľnos", r"zranitelnos", r"sebezhetős", r"ranjivost", r"уязвимост", r"вразлив", r"обновлени", r"ευπάθει", r"haavoittuv", r"lỗ hổng", r"ช่องโหว่", r"آسیب.?پذیری", r"脆弱性", r"취약점", r"漏洞", r"修補",
)


def turu(baslik, tur):
    """Başlığın bölümü: "olay", "guvenlik" ya da ilgisizse None."""
    if tur == "resmi":
        return "guvenlik"
    olay, acik = OLAY.search(baslik), ACIK.search(baslik)
    if not SIBER.search(baslik) and (tur == "genel" or not (olay or acik)):
        return None
    return "olay" if olay and not acik else "guvenlik"


def _zaman(metin):
    metin = (metin or "").strip()
    try:
        z = parsedate_to_datetime(metin)
    except ValueError:
        try:
            z = datetime.fromisoformat(metin)
        except ValueError:
            return None
    return z.replace(tzinfo=z.tzinfo or timezone.utc).astimezone(timezone.utc)


def _alanlar(oge):
    """RSS, Atom ve RDF öğelerini aynı biçime getirir."""
    alan = {}
    for c in oge:
        ad = c.tag.rsplit("}", 1)[-1]
        if ad == "link" and c.get("href"):
            if c.get("rel", "alternate") == "alternate":
                alan.setdefault("link", c.get("href"))
        elif ad in ("title", "link", "pubDate", "date", "published", "updated"):
            alan.setdefault(ad, "".join(c.itertext()))
    return alan.get("title"), alan.get("link"), next((alan[k] for k in ("pubDate", "published", "date", "updated") if alan.get(k)), None)


def _haber(baslik, adres, zaman, ad, ulke, dil, tur):
    baslik = " ".join(re.sub(r"<[^>]+>", "", html.unescape(baslik or "")).split())
    baslik = re.sub(r"^ciberseguridad \| ", "", baslik)[:220]  # Escudo Digital bölüm adını başa ekliyor
    adres, zaman, simdi = (adres or "").strip(), _zaman(zaman), datetime.now(timezone.utc)
    if not baslik or not adres.startswith(("https://", "http://")) or not zaman:
        return None
    if not simdi - timedelta(days=GUN_SINIRI) < zaman < simdi + timedelta(hours=1):
        return None
    bolum = turu(baslik, tur) or ("guvenlik" if ulke is None else None)
    if not bolum:
        return None
    h = {"baslik": baslik, "adres": adres, "kaynak": ad, "zaman": zaman.strftime("%Y-%m-%dT%H:%M:%SZ"), "dil": dil, "tur": bolum}
    if ulke:
        h["ulke"] = ulke
    if tur == "resmi":
        h["resmi"] = True
    return h


def akis_oku(ad, ulke, dil, adres, tur):
    ham = indir(adres)
    if b"<!ENTITY" in ham:  # haber akışında işi yok; XML bombası olabilir
        raise ValueError("beklenmeyen XML")
    ogeler = (o for o in ET.fromstring(ham.strip()).iter() if o.tag.rsplit("}", 1)[-1] in ("item", "entry"))
    return [h for h in (_haber(*_alanlar(o), ad, ulke, dil, tur) for o in ogeler) if h]


def usom_bildirimleri():
    modeller = getir(USOM + "incident/index?per-page=20")["models"]
    return [h for h in (_haber(m["title"], USOM_BILDIRIM + m["slug"], m["date"], "USOM", "TR", "tr", "resmi") for m in modeller) if h]


def cisa_aciklari():
    acik = getir(CISA_KEV)["vulnerabilities"]
    return [h for h in (
        _haber(f"{a['cveID']}: {a['vulnerabilityName']}", "https://nvd.nist.gov/vuln/detail/" + a["cveID"], a["dateAdded"], "CISA KEV", "US", "en", "resmi")
        for a in acik) if h]


def usom_adres_sayisi():
    """Son 24 saatte bildirilen zararlı adreslerin sayısı; adreslerin kendisi alınmaz."""
    dun = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%S")
    return getir(USOM + "address/index?" + urllib.parse.urlencode({"per-page": 1, "date_gte": dun}))["totalCount"]


def topla(onceki=()):
    """Bütün kaynakları okur. Akışlar kısa olduğu için önceki haberler süresi dolana kadar korunur."""
    sinir = (datetime.now(timezone.utc) - timedelta(days=GUN_SINIRI)).strftime("%Y-%m-%dT%H:%M:%SZ")
    hepsi = {h["adres"]: h for h in onceki if h["zaman"] > sinir}
    ceviriler = {h["baslik"]: h["tr"] for h in onceki if "tr" in h}  # aynı başlık yeniden çevrilmesin
    okunan = 0
    with ThreadPoolExecutor(20) as havuz:
        isler = {k[0]: havuz.submit(akis_oku, *k) for k in KAYNAKLAR}
        isler["USOM"] = havuz.submit(usom_bildirimleri)
        isler["CISA KEV"] = havuz.submit(cisa_aciklari)
        for ad, isi in isler.items():
            try:
                hepsi.update({h["adres"]: h for h in isi.result()})
                okunan += 1
            except Exception as e:
                print(f"{ad} okunamadı: {type(e).__name__}", file=sys.stderr)
    if not okunan:
        raise RuntimeError("hiçbir haber kaynağı okunamadı")
    sirali, sayac, basliklar = [], {}, set()
    for h in sorted(hepsi.values(), key=lambda h: h["zaman"], reverse=True):
        if h["baslik"] in basliklar:  # ajans haberi birçok yayında aynı başlıkla çıkabiliyor
            continue
        sayac[h["kaynak"]] = sayac.get(h["kaynak"], 0) + 1
        if sayac[h["kaynak"]] <= KAYNAK_SINIRI:
            basliklar.add(h["baslik"])
            if h["baslik"] in ceviriler:
                h["tr"] = ceviriler[h["baslik"]]
            sirali.append(h)
    return {"guncelleme": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "kaynakSayisi": okunan, "haberler": sirali}
