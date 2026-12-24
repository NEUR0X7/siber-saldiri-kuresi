# Siber saldırı küresi

Ülkeler arasındaki siber saldırıları üç boyutlu bir dünya üzerinde gösteren, gerçek veriye dayalı bir görselleştirme.

## Ne gösteriyor

- **Yaylar:** Son 24 saatte uygulama katmanı saldırılarının hangi ülkeden hangi ülkeye gittiği. Bir çiftin payı büyüdükçe yayı sıklaşır ve kalınlaşır. Yaylar oranların canlandırmasıdır; her yay tek bir saldırı değildir.
- **Fidye yazılımı kaydı:** Son 100 duyurunun tarihi, ülkesi, sektörü ve grubu. Kurban adları bilerek gösterilmez.
- **Oranlar:** Saldırıları durduran korumalar ve ağ saldırılarının yöntemleri.

## Verinin sınırları

- Kaynak ülke, saldırıyı gönderen bilgisayarın yeridir. Saldırının arkasındaki kişi başka bir ülkede olabilir.
- Cloudflare yalnızca kendi ağında gördüğünü ölçer; hedef ülke, müşterinin fatura ülkesine göre belirlenir.
- Yalnızca en büyük ülke çiftleri gelir, küçük paylar yay olarak görünmez.

## Bilgisayarında çalıştırma

Python 3 yeterli, kurulacak paket yok.

1. [Cloudflare'da](https://dash.cloudflare.com/profile/api-tokens) `Account > Radar > Read` izinli bir anahtar oluştur.
2. Anahtarı proje klasöründe `cloudflare-anahtari.txt` adlı bir dosyaya kaydet. Git bu dosyayı yok sayar.
3. `python3 sunucu.py` komutunu çalıştır ve http://localhost:5173 adresini aç.

## Yayın

GitHub Actions siteyi yarım saatte bir güncel veriyle yeniden yayınlar. Anahtar, deponun `CLOUDFLARE_API_TOKEN` adlı gizli değerinde durur.

## Kaynaklar

- [Cloudflare Radar](https://radar.cloudflare.com), CC BY-NC 4.0
- [ransomware.live](https://www.ransomware.live), ticari olmayan kullanım
- Sınırlar: Natural Earth, [world-atlas](https://github.com/topojson/world-atlas) üzerinden
- [globe.gl](https://github.com/vasturiano/globe.gl), [Three.js](https://threejs.org), Fraunces, Inter; lisansları `vendor/licenses` klasöründe

Veri kaynaklarının koşulları gereği ticari amaçla kullanılamaz.
