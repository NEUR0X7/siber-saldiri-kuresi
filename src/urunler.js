// Ziyaretçinin seçebildiği ürünler. desen: başlıkta aranan adlar · oneri: her zaman geçerli, kısa bir önlem
export const URUNLER = [
  { id: 'apple', ad: 'iPhone ve Apple', desen: /\bApple\b|\biPhone|\biOS\b|\biPad|\bmacOS|\bSafari\b|iCloud/, oneri: 'Ayarlar, Genel, Yazılım Güncelleme sayfasından son sürümü kur.' },
  { id: 'android', ad: 'Android', desen: /\bAndroid|Google Play|\bPixel \d|\bGalaxy [A-Z]\d|\bXiaomi\b/, oneri: 'Sistem güncellemesini denetle, uygulamaları yalnızca resmî mağazadan kur.' },
  { id: 'windows', ad: 'Windows', desen: /\bWindows\b|Microsoft Defender/, oneri: 'Ayarlar içindeki Windows Update sayfasından güncellemeleri denetle.' },
  { id: 'office', ad: 'Outlook ve Microsoft 365', desen: /\bOutlook|Microsoft 365|\bMicrosoft Teams|\bExchange Server|SharePoint|\bOneDrive/, oneri: 'İki aşamalı doğrulamayı aç, beklemediğin giriş isteğini onaylama.' },
  { id: 'google', ad: 'Gmail ve Google', desen: /\bGmail|Google (?:Workspace|Hesab|Account|Drive)/, oneri: 'Google hesabındaki Güvenlik Kontrolü sayfasından açık oturumları gözden geçir.' },
  { id: 'tarayici', ad: 'Chrome, Edge, Firefox', desen: /\bChrome\b|Chromium|\bFirefox|Microsoft Edge/, oneri: 'Tarayıcının "Hakkında" sayfasını aç; güncelleme varsa kendiliğinden iner.' },
  { id: 'whatsapp', ad: 'WhatsApp', desen: /WhatsApp/, oneri: 'Bağlı cihazlar listesinde tanımadığın oturumu kapat, iki adımlı doğrulamayı aç.' },
  { id: 'sosyal', ad: 'Instagram ve Facebook', desen: /Instagram|Facebook/, oneri: 'İki faktörlü doğrulamayı aç, mesajla gelen bağlantıda parolanı girme.' },
  { id: 'modem', ad: 'Modem', desen: /TP-Link|\bD-Link|\bASUS\b|Netgear|NETGEAR|Zyxel|MikroTik|OpenWrt|GL\.iNet|\b[Rr]outer|\b[Mm]odem|[Yy]önlendirici/, oneri: 'Modemin yazılımını güncelle, fabrika çıkışı yönetici parolasını değiştir.' },
  { id: 'ev', ad: 'Kamera ve akıllı ev', desen: /Hikvision|Dahua|\bTapo\b|\bIP (?:kamera|camera)|akıllı ev|[Ss]mart home|güvenlik kamera/, oneri: 'Cihazın fabrika parolasını değiştir, güncellemelerini kur.' },
  { id: 'oyun', ad: 'Oyun hesapları', desen: /\bSteam\b|PlayStation|\bXbox|Epic Games|Rockstar|Roblox|Minecraft|Discord/, oneri: 'İki aşamalı doğrulamayı aç, bedava eşya vaat eden bağlantılara girme.' },
  { id: 'kripto', ad: 'Kripto cüzdan', desen: /[Kk]ripto(?!graf|loj)|\b[Cc]rypto(?!graph)|Bitcoin|Ethereum|MetaMask|Binance/, oneri: 'Kurtarma cümleni hiçbir siteye, uygulamaya ya da kişiye verme.' },
  { id: 'wordpress', ad: 'WordPress', desen: /WordPress|WooCommerce|Elementor/, oneri: 'Çekirdeği ve eklentileri güncelle, kullanmadığın eklentiyi sil.' },
  { id: 'linux', ad: 'Linux', desen: /\bLinux\b|\bUbuntu|\bDebian|Red Hat/, oneri: 'Paket yöneticinle güvenlik güncellemelerini kur.' },
];

const ANAHTAR = 'urunlerim';

// Seçim yalnızca bu tarayıcıda durur. Gizli sekmede saklanamazsa sayfa açık kaldıkça geçerlidir.
export function secilenler() {
  try { return new Set(JSON.parse(localStorage.getItem(ANAHTAR)) ?? []); } catch { return new Set(); }
}
export function sakla(secim) {
  try { localStorage.setItem(ANAHTAR, JSON.stringify([...secim])); } catch { /* saklama kapalı */ }
}

export const ilgililer = (urun, haberler) => haberler
  .filter((h) => urun.desen.test(h.baslik) || urun.desen.test(h.tr ?? ''))
  .sort((a, b) => new Date(b.zaman) - new Date(a.zaman));
