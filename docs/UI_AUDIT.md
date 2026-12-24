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
- Brif G kapsamında görsel QA dedektörü clipping, ham ISO, kaynak enum, WCAG AA, dikey
  harf akışı ve başlık kimliği kusurlarını ayrı raporluyor; ortak tarih/etiket biçimlendirici,
  390/820 mobil düzenleri, sarma davranışları ve koyu tema yüzey tokenları 534/534 PASS ile doğrulandı.
- Brif G2 kapsamında dedektör; alfa katmanlarını birleştirerek kontrastı, input/select/textarea
  metnini ve placeholder'ı, koyu tema kontrol zemini farkını, 72 px sütun ve çok satırlı akış
  eşiklerini denetliyor. Eski UI hedef probe'u `reports/visual/20261224-024354.752Z/`
  içinde 52 PASS / 44 FAIL ile üç kusur ailesini yakaladı; düzeltme sonrası final koşu
  `reports/visual/20261224-034815.396Z/` içinde 534 PASS / 0 FAIL verdi.

## Açık görsel borç

- Kontrast katmanı `prefers-contrast: more` ve `forced-colors` ile çizgi/odak ağırlığını artırıyor; açık/koyu token çiftleri kaynak kontratıyla AA eşiğinde kilitli.
- EB-006 gerçek görsel QA tamamlandı: taze geçici PostgreSQL, 1 CEO + 1 baş editör + 2 editör hesabı, 23/22 aktif route, 1440/820/390 genişlik, açık/koyu tema ve 534/534 PASS. Ölçümlerde yatay taşma, console/page error, başarısız ağ isteği, görünmez odak, boş düğme ve tamamlanmayan loading bulunmadı.
- Final screenshot raporu `reports/visual/20261224-034815.396Z/` altında 534 PNG ve `summary.md` içeriyor; `reports/visual/` gitignore kapsamında.
- Görev filtresi enum/text sınırı, mesajlaşma RLS policy döngüsü ve boş avatar 404’ü gerçek taramada bulundu ve kök kaynakta düzeltildi; kontrat regresyonları mevcut.

## Görsel doğrulama komutları

```text
npm test
npm run next:build
```

Beklenen kontrat kanıtı: görsel QA testleri geçer; canlı ekran kanıtı ayrıca URL ile
çalıştırılır.
