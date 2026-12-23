# UI denetimi

## Doğrulananlar

- Mürekkep Masası token paleti merkezi CSS değişkenlerinden geliyor.
- Marka SVG'si gerçek `viewBox` ve erişilebilir isimlendirme taşıyor.
- Sol navigasyon uzun içerikte bağımsız kayıyor; mobilde drawer kuralları var.
- Takvim, görev toolbar'ı, hata/boş/loading durumları ve audit sekmeleri için
  kaynak kontratları mevcut.
- Profil avatarı için PNG/JPG/WebP doğrulaması ve 2 MB sınırı bulunuyor.
- Eser detayında kapsam dışı Dosyalar sekmesi ve work-file API çağrısı yok; belge yükleme yalnız Belgelerim `/api/documents` yüzeyinde.
- Hizmet kataloğu bağımsız Kurum menü dilimi olarak eklendi; yönetici formu, durum pill'leri, satır eylemleri ve editör salt-okur görünümü aynı tasarım token'larını kullanıyor.
- Arşiv/kurtarma UI'sı iş ve atölye listelerinde Tümü/Bana ait/Arşiv filtrelerini, drawer içi sürüm durumunu ve sahip/yönetici koşullu Arşivle/Arşivden geri al eylemlerini taşıyor; kaynak kontratıyla doğrulandı.
- Yazarlar ekranı aynı yaşam döngüsü token'larını kullanıyor: düzenleme drawer'ı, Aktif/Arşiv/Tümü URL filtresi, arşiv/restore, 409 yenileme, editör için 403 açıklaması ve `aria-busy` busy durumları kontratla doğrulandı.
- URL ile açılan görünüm ve drawer `id` state'leri SSR'da sabit `home`/`null` başlangıcından başlıyor; tarayıcı URL'si yalnız hydration sonrası senkronlanıyor.
- CEO ekip ekranında özel görev rolleri için rol kodu/adı, açıklama, aktif-arşiv durumu ve izin checkbox'ları görünür; sürüm kontrollü API akışına bağlı.
- Uzun sol menü için masaüstü ve mobil bağımsız kaydırma alanı korunuyor; mobil drawer açıldığında klavye odağı menüye taşınıyor ve kapanınca tetikleyiciye dönüyor.
- Yerel Chrome denetiminde Next HMR cross-origin reddi `allowedDevOrigins` ile giderildi; üretim yapılandırması bu ayardan etkilenmiyor.

## Açık görsel borç

- Aktif dosyada eski ve Enhanced bileşenlerin birlikte bulunması bakım maliyeti
  yaratıyor; tek bileşen ağacına indirilmeli.
- Koyu tema için token altyapısı var ancak kullanıcı tarafından seçilebilir tema
  anahtarı tam doğrulanmış değil.
- Kontrast katmanı `prefers-contrast: more` ve `forced-colors` ile çizgi/odak ağırlığını artırıyor; tema seçicisi olmadığı için koyu yüzeylerde tam renk kontrastı henüz doğrulanmış değil.
- `workspace-app.tsx` içinde aktif route ağacına bağlı olmayan eski `Shell`, `Home`, `LegacyHome`, `Works`, `Calendar` ve `Workshops` bileşenleri tutuluyor; çalışmayı etkilemiyor ancak bakım maliyeti yaratıyor.
- Gerçek tarayıcı screenshot/smoke, bu çalışma ortamında browser-client runtime
  import kısıtı nedeniyle `UNVERIFIED`.
- Katalog ekranının gerçek tarayıcı yerleşimi bu koşuda ayrıca `UNVERIFIED`; kaynak UI ve Next production build doğrulandı.
- Arşiv/kurtarma ekranlarının gerçek tarayıcı yerleşimi `UNVERIFIED`; kaynak UI, typecheck, production build ve temiz yerel DB davranışı doğrulandı.
- Yetki/rol yönetimi ve mobil drawer gerçek kullanıcı oturumuyla bu koşuda `UNVERIFIED`; kaynak sözleşmesi, typecheck ve production build doğrulandı.

## Görsel doğrulama komutları

```text
npm test
npm run next:build
```

Beklenen kontrat kanıtı: görsel QA testleri geçer; canlı ekran kanıtı ayrıca URL ile
çalıştırılır.
