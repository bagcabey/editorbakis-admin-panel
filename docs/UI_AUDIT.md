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
- EB-005 legacy ekran temizliği tamamlandı; aktif route kökleri `route-tree.contract.test.mjs`
  ile `WorkspaceApp → EnhancedShell` ve `SelfServicePanel` zincirlerine kilitlendi.
- Ayarlar ekranına cihaz-başına Açık/Koyu/Sistem tema seçicisi eklendi; erken SSR script,
  `data-theme` ve koyu token eşlemesi kaynak kontratlarıyla doğrulanıyor.
- Brif F kapsamında Ayarlar gerçek session list/revoke uçlarını, CEO alanı kilidini,
  409 yenileme ve 403 açıklamalarını sunuyor; iş, atölye ve katalog arşiv eylemleri
  idempotency-key, busy/`aria-busy` ve drawer içi yenileme durumlarıyla eşleşiyor.

## Açık görsel borç

- Kontrast katmanı `prefers-contrast: more` ve `forced-colors` ile çizgi/odak ağırlığını artırıyor; açık/koyu token çiftleri kaynak kontratıyla AA eşiğinde kilitli.
- Gerçek tarayıcı screenshot/smoke için üçüncü taraf eklentiden bağımsız Playwright runner
  hazır; bu koşuda yerel PostgreSQL bağlantısı olmadığı için `SKIPPED/UNVERIFIED`.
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
