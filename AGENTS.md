# Editör Bakış Çalışma Merkezi — Proje Kuralları

Bu depo, Editör Bakış ekibinin kurum içi çalışma merkezidir. Türkçe arayüz ve
değişmez iş kuralları [docs/PROJECT_SCOPE.md](docs/PROJECT_SCOPE.md) içinde tutulur.

## Değişmez sınırlar

- Her kullanıcı kendi hesabı ve oturumu ile çalışır.
- Editörler ortak özetleri okuyabilir; başka editörün kaydını değiştiremez veya silemez.
- Bir işin aynı anda yalnızca bir sorumlu editörü olabilir.
- İş dağıtımı, kabul/reddetme ve yazar görüşmeleri platform dışındadır.
- Eser dosyası yükleme ve eser üzerinde çevrim içi düzenleme yoktur; Word ve dış iletişim araçları kullanılır.
- Teslim öncesi yönetici onayı gerekir.
- Finansal kayıtlar yalnızca sahibine ve yetkili yöneticiye açıktır.
- Yetki menü gizleme ile değil, sunucu tarafı RBAC/RLS ve sahiplik kontrolleriyle uygulanır.
- Yapay zekâ asistanı, reklam/SEO/sosyal medya/Yayın Yolu/yazar veya öğrenci portalı eklenmez.

## Çalışma ve doğrulama

- Değişiklikten önce ilgili `docs/` dosyasını ve mevcut testleri oku.
- Her işlev için normal, boş, loading, hata, yetkisiz ve eşzamanlı değişiklik durumlarını düşün.
- `npm test`, `npm run next:build` ve değişen modülün ilgili testlerini çalıştır.
- Gerçek DB/SMTP/deploy değişkenleri yoksa test sonucu `SKIPPED/UNVERIFIED` olarak kaydedilir; başarılı gösterilmez.
- Görsel değişikliklerde `docs/UI_AUDIT.md` ve `docs/UX_AUDIT.md` güncellenir.
- Geçici çözüm, sessiz hata yutma ve sahte başarı mesajı kabul edilmez.

Güncel durum ve sonraki kesin adım [docs/WORK_STATE.md](docs/WORK_STATE.md) dosyasındadır.
