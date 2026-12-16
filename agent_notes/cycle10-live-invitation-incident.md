# Cycle 10 — canlı davet gönderimi

## Gözlenen

- Ekip & yetki ekranındaki davet formu, canlıda eski “Davet oluştur” metnini gösterdi.
- Gönderim sonrasında “Sunucuda beklenmeyen bir hata oluştu. Tekrar dene.” görüldü.
- Canlı ekranın yerel düzeltmelerden önceki deployment’ı çalıştırdığı doğrulandı; bu nedenle ekran kanıtı yeni route sözleşmesini temsil etmiyor.

## Kök neden hipotezi ve kalıcı kapılar

Teslimat izleme route’u `005_invitation_delivery.sql` ile gelen kolonlara yazıyor. SMTP gönderimi başarılı olduğu halde production migration uygulanmamışsa durum güncellemesi undefined-column ile patlayıp generic 500 üretebilir. SMTP secret eksikse akış 503 `EMAIL_PROVIDER_NOT_CONFIGURED` ile durmalıdır; başarı gibi görünmemelidir.

Uygulanan kaynak düzeltmeleri:

- Ham invite URL response ve DOM’dan çıkarıldı.
- Eksik/yanlış DB teslimat bağımlılığı güvenli 503 koduna sınıflandırıldı.
- `DATABASE_MIGRATION_REQUIRED` ve `INVITATION_DELIVERY_UNAVAILABLE` UI mesajları eklendi.
- `verify-production.mjs` 005 teslimat kolonlarını gerçek veritabanında kontrol edecek şekilde genişletildi.
- Migration, SMTP ve production smoke kanıtı olmadan release NO-GO bırakıldı.

## Yayın sonrası kabul testi

1. 005 migration’ı onaylı production migration job’ı ile uygulanır.
2. Vercel Production’da SMTP host/port/secure/user/from ve password secret’ları doğrulanır; parola loglanmaz.
3. Yeni deployment’ın davet formunda “Davet gönder” metni görünür.
4. Sent e-posta sent status/provider message id ile kaydolur; raw token response’ta yoktur.
5. SMTP hatasında güvenli hata ve failed delivery kaydı oluşur.
6. Alıcı davet bağlantısından tek kullanımlık kayıt akışını tamamlar.
