# Proje kapsamı ve değişmez iş kuralları

## Amaç

Editör Bakış editörlerinin kendi iş, takvim, atölye ve kişisel çalışma kayıtlarını
yönettiği; ekibin güvenli özetleri gördüğü; üst yönetimin onay, denetim ve hak ediş
akışlarını yönettiği çok kullanıcılı çalışma merkezidir.

## Kapsam içi

Çalışma masası, editörler ve roller, çalışmalarım/tüm çalışmalar, yazar kayıtları,
kişisel görevler, kişisel ve ortak takvim, raporlar, teslim-onay, atölyeler,
mesajlar, yardım, duyurular, kurum kütüphanesi, hak ediş, izin/müsaitlik,
kişisel belgeler, bildirimler, profil/ayarlar ve CEO yönetim alanları.

## Değişmez kurallar

1. Her editör kendi hesabıyla giriş yapar ve kendi çalışma kaydını oluşturur.
2. İşler WhatsApp üzerinden verilir; uygulama iş dağıtmaz, kabul/reddetme akışı yürütmez.
3. Editörler birbirlerinin çalışma özetlerini ve izin verilen çalışma notlarını okuyabilir;
   başkasının kaydını düzenleyemez veya silemez.
4. Bir eserin aynı anda tek sorumlu editörü vardır.
5. Eser dosyası yüklenmez ve platform içinde eser düzenlenmez; dosya çalışması Word’de yapılır.
6. Yazarlar sisteme girmez; editörler amaçla sınırlı yazar iletişim bilgilerini görür.
7. Kurumsal belgeler paylaşılabilir; eser dosyası için alternatif yükleme alanı açılamaz.
8. Teslim öncesinde yönetici onayı zorunludur.
9. Hak ediş/ödeme kayıtları sahibine ve yetkili üst yöneticiye sınırlıdır; hizmet fiyatları editöre açık değildir.
10. Personel belgeleri ilgili çalışan ve yetkili yöneticiyle sınırlıdır.
11. Yönetici rol, yetki ve süreli yetkilendirme tanımlar; her işlem denetlenebilir audit kaydı bırakır.
12. Platforma yapay zekâ asistanı eklenmez.

## Kapsam dışı

Reklam, Google Ads, sosyal medya, SEO, web sitesi/WordPress, abonelik, izlenme,
şirket gelir-gider muhasebesi, Yayın Yolu, yayınevi yönetimi, yazar/öğrenci portalı,
eser dosyası yönetimi, eser düzenleme araçları ve AI yönetim merkezi.

## Roller

`admin` = CEO/süper yönetici; `lead_editor` = baş editör; `editor` = editör.
Yetki ayrıntıları [PERMISSION_MATRIX.md](PERMISSION_MATRIX.md) içinde tutulur.

## Kanıt durumu

Kod ve kontrat testleri birçok alanı doğrular; gerçek PostgreSQL, SMTP ve deploy
smoke testleri ilgili ortam değişkenleri olmadan doğrulanmış sayılmaz. Bu ayrım
[FEATURE_MATRIX.md](FEATURE_MATRIX.md) ve [TEST_MATRIX.md](TEST_MATRIX.md) içinde açıkça tutulur.
