# Siber saldırı küresi

Ülkeler arasındaki siber saldırıları üç boyutlu bir dünya üzerinde gösteren, gerçek veriye dayalı bir görselleştirme.

## Ne gösteriyor

- **Yaylar:** Son 24 saatte uygulama katmanı saldırılarının hangi ülkeden hangi ülkeye gittiği. Bir çiftin payı büyüdükçe yayı sıklaşır ve kalınlaşır. Yaylar oranların canlandırmasıdır; her yay tek bir saldırı değildir.
- **Bugün:** Her sabah yenilenen, günün öne çıkan beş olayı. Olayları yapay zekâ seçer ama metin yazmaz; sayfada haberlerin kendi başlıkları görünür. Altında, saldırı payı haftalık ortalamasından belirgin sapan ülkeler listelenir.
- **Paylaşım kartları:** Her ülke ve günün listesi için indirilebilir görsel. `/u/TR` gibi bağlantılar doğrudan o ülkeyi açar.
- **Son 90 gün:** Günlük oranları kaydırıcıyla ya da oynatarak izleten zaman makinesi. Ülkeler o gün hedef alındıkları ölçüde parlar, haftalık ortalamasını aşan ülke öne çıkarılır. Ülke özetinde aynı dönemin eğilim çizgileri vardır.
- **Sinema modu:** Yazısız, tam ekran küre; altta sırayla günün olayları geçer. İstenirse her varan yay bir nota çalar. `#sinema` bağlantısı doğrudan bu modu açar.
- **Fidye yazılımı kaydı:** Son 100 duyuru. Bir duyuruya tıklayınca ülkesi, sektörü, tahmini saldırı tarihi ve saldırıyı üstlenen grubun profili açılır. Kurban adı sayfada yazmaz, kaynaktaki kayda bağlantı verilir.
- **Türkiye köşesi:** Türkiye'nin saldırılardaki payı, USOM'un bildirdiği zararlı adres sayısı, saldırıların geldiği ülkeler ve son haberler.
- **Haberler:** Dünya genelini izleyen siber güvenlik yayınlarının son başlıkları. Yabancı başlıklar otomatik olarak Türkçeye çevrilir, özgünü başlığın üzerinde bekleyince görünür.
- **Beni ilgilendirenler:** Ziyaretçi kullandığı ürünleri seçer; son 7 günün ilgili haberlerini ve kısa bir önlemi görür. Seçim yalnızca kendi tarayıcısında durur.
- **Ülke özeti:** Bir ülkeye tıklayınca son 24 saati üç bölümde açılır:
  - *Siber saldırılar:* Ülkeye gelen ve ülkeden çıkan saldırıların payı, kaynağı, hedefi ve yöntemi.
  - *Siber olaylar:* Fidye yazılımı duyuruları, sızıntı ve saldırı haberleri; Türkiye için USOM'un bildirdiği zararlı adres sayısı.
  - *Siber güvenlik:* Resmî uyarılar, açıklar ve güvenlik haberleri.
- **Oranlar:** Saldırıları durduran korumalar ve ağ saldırılarının yöntemleri.

## Verinin sınırları

- Kaynak ülke, saldırıyı gönderen bilgisayarın yeridir. Saldırının arkasındaki kişi başka bir ülkede olabilir.
- Cloudflare yalnızca kendi ağında gördüğünü ölçer; hedef ülke, müşterinin fatura ülkesine göre belirlenir.
- Yalnızca en büyük ülke çiftleri gelir, küçük paylar yay olarak görünmez.
- Haberlerin olay ya da güvenlik diye ayrılması ve ülkelere dağıtılması başlıktaki sözcüklere göre otomatik yapılır, hata payı vardır.
- Saldırı verisi sayı değil, dünya toplamı içindeki paydır. Bir ülkenin payının artması, saldırı sayısının arttığını tek başına göstermez.
- Kaynaklar ülkelere eşit dağılmaz; bazı ülkelerde "Son 24 saatte kayıt yok" yazması olay olmadığı anlamına gelmez.

## Bilgisayarında çalıştırma

Python 3 yeterli, kurulacak paket yok.

1. [Cloudflare'da](https://dash.cloudflare.com/profile/api-tokens) `Account > Radar > Read` izinli bir anahtar oluştur. Başlıkların Türkçeye çevrilmesi için `Workers AI` (Read ve Edit) ile `Account Settings` (Read) izinlerini de ekle; bunlar olmadan site çalışır, başlıklar özgün dilinde kalır.
2. Anahtarı proje klasöründe `cloudflare-anahtari.txt` adlı bir dosyaya kaydet. Git bu dosyayı yok sayar.
3. `python3 sunucu.py` komutunu çalıştır ve http://localhost:5173 adresini aç.

## Yayın

GitHub Actions siteyi yarım saatte bir güncel veriyle yeniden yayınlar. Anahtar, deponun `CLOUDFLARE_API_TOKEN` adlı gizli değerinde durur.

## Kaynaklar

- [Cloudflare Radar](https://radar.cloudflare.com), CC BY-NC 4.0
- [ransomware.live](https://www.ransomware.live), ticari olmayan kullanım
- Çeviri: Cloudflare Workers AI üzerinde Gemma 4
- Haber ve resmî uyarı kaynaklarının tam listesi: [kaynaklar.py](kaynaklar.py). Yalnızca başlık, tarih ve bağlantı alınır.
- Sınırlar: Natural Earth, [world-atlas](https://github.com/topojson/world-atlas) üzerinden
- [globe.gl](https://github.com/vasturiano/globe.gl), [Three.js](https://threejs.org), Fraunces, Inter; lisansları `vendor/licenses` klasöründe

Veri kaynaklarının koşulları gereği ticari amaçla kullanılamaz.
