# Cycle 7 — Dört Persona Retest Raporu

Tarih: 2026-12-16  
Ortam: `http://127.0.0.1:4173/`  
Kapsam: `#/`, `#/isler`, `#/isler/6`, `#/takvim`, `#/atolyeler`, bilinmeyen rota  
Kaynak kodu: Bu retest sırasında kaynak koda dokunulmadı.

## Çalışma yöntemi ve sınır

Dört persona aynı prototipi gerçek kullanıcı akışları gibi denedi:

1. Kitap editörü — eser/iş arama, iş detayı, hizmet kalemleri ve modal klavye akışı.
2. Çocuk/yetişkin atölye editörü — takvim, etkinlik, hafta/ay görünümü ve güvenli ekip özeti.
3. Baş editör/reviewer — rota güvenliği, klavye erişilebilirliği, redaction ve hata yüzeyleri.
4. Operasyon koordinatörü — takvim gezinmesi, filtre/boş durum, aksiyon geri bildirimi ve iş akışı sürekliliği.

Mevcut tarayıcı otomasyon oturumları başka ajanlar tarafından tutulduğu için bu son retestte Playwright ile bağımsız `390x844` ve tam `1440x900` viewport kilitlemesi yapılamadı. Masaüstü geniş görünüm ve mevcut mobil kırılım CUA ile kontrol edildi; exact viewport/console DevTools doğrulaması bu nedenle PASS olarak işaretlenmemelidir. Bu bir çevresel doğrulama açığıdır, ürün kusuru olarak tek başına sınıflandırılmadı.

## Kabul edilen çalışan akışlar

- `#/`, `#/isler`, `#/isler/6`, `#/takvim` ve `#/atolyeler` rotaları yükleniyor.
- Bilinmeyen rota güvenli fallback gösteriyor: “Sayfa bulunamadı” ve Çalışma Masası/İşler’e dönüş bağlantıları mevcut.
- İşler aramasında `zzzz` sonucu `0 iş gösteriliyor` ve boş durum CTA’sı geliyor. “Filtreleri temizle” ile 6 iş geri dönüyor.
- Yeni iş modalı ilk odağı `İş adı` alanına alıyor.
- Modal içinde Tab odağı alanlarda dolaşıyor, modal dışına taşmıyor; döngünün sonunda tekrar ilk alana dönüyor.
- Escape modalı kapatıyor ve odağı `＋ Yeni iş` tetikleyicisine geri getiriyor.
- Takvimde önceki/sonraki hafta çalışıyor: `14–20 Aralık 2026` → `21–27 Aralık 2026` → geri dönüş doğrulandı.
- Hafta/Ay seçimi çalışıyor. Ay görünümünde başlık `Aralık 2026`, gezinme kontrolleri `Önceki ay`/`Sonraki ay` oluyor.
- Atölye ekip özeti öğrenci/veli/yoklama/ödev/özel not ayrıntılarını göstermiyor; ekip görünümünde yalnız güvenli teslim/meşguliyet özetleri görünüyor.
- Masaüstü geniş görünümde sidebar, sarı çalışma bandı, mor birincil aksiyon ve mobil hızlı gezinme görsel sistemi tutarlı biçimde çalışıyor.

## Bulgular

### P1-UI-01 — “＋ Etkinlik ekle” no-op

Persona: Çocuk/yetişkin atölye editörü, operasyon koordinatörü  
Rota: `#/takvim`

Adımlar:

1. Takvim rotasını aç.
2. “＋ Etkinlik ekle” düğmesine tıkla.

Beklenen:

- Etkinlik oluşturma modalı/formu açılmalı.
- Tarih, saat, program/etkinlik türü, sahiplik ve görünürlük alanları gösterilmeli.
- Kaydetme/iptal sonrası belirgin başarı veya hata geri bildirimi oluşmalı.

Gerçekleşen:

- URL değişmedi.
- Modal/form açılmadı.
- Toast, hata, başarı veya yeni etkinlik görünmedi.

Kabul testi:

- Owner editör “＋ Etkinlik ekle” ile formu açar.
- Geçerli etkinlik kaydedildiğinde kendi takviminde görünür ve yenileme sonrasında korunur.
- Çakışan zaman aralığı reddedilir ve kullanıcıya anlaşılır hata gösterilir.
- İptal/Escape formu kapatır ve tetikleyici odağına döner.

Durum: BLOCKED — frontend aksiyonu bağlı değil; backend kalıcılığı da yok.

### P1-UI-02 — Takvim etkinliği detay açmıyor

Persona: Atölye editörü, baş editör/reviewer  
Rota: `#/takvim`, Hafta görünümü

Adımlar:

1. Hafta görünümünde “Kayıp Zaman Atlası” etkinliğini bul.
2. Etkinlik metnine tıkla.

Beklenen:

- Etkinlik detayı açılmalı veya detay rotasına gidilmeli.
- Tarih/saat, etkinlik türü, ilgili iş, sahip ve yetki kapsamı gösterilmeli.
- Owner olmayan editör yalnız güvenli özeti görmeli.

Gerçekleşen:

- Etkinlik erişilebilir ağaçta düz metin olarak görünüyor.
- `button`, `link`, `role=button` veya `tabindex` yok.
- Tıklama URL’yi, modalı veya görünür içeriği değiştirmiyor.

Kabul testi:

- Etkinlik kartı klavye ile de erişilebilir olur.
- Owner detay ekranını açar ve yalnız yetkili alanları düzenler.
- Ekip üyesi PII içermeyen güvenli özet görür.
- Etkinlik detayından takvime dönüş ve Escape davranışı çalışır.

Durum: BLOCKED — detay aksiyonu ve owner/team projeksiyonu tamamlanmamış.

### P1-DATA-01 — Backend, kalıcılık ve yetki matrisi doğrulanamadı

Persona: Dört persona için ortak üretim blocker’ı  
Kapsam: İş, takvim ve atölye mutasyonları

Beklenen:

- Her editör yalnız kendi takvim/iş mutasyonunu yapabilmeli.
- Başka editörün alanına müdahale 403/uygun yetki hatası vermeli.
- Ekip görünümü redacted projection olarak dönmeli.
- Değişiklik yenileme ve yeni oturum sonrasında kalmalı.
- Her mutation audit olayına bağlanmalı.

Gerçekleşen:

- Prototip örnek veri ve istemci içi state ile çalışıyor.
- Gerçek kimlik doğrulamalı dört persona oturumu açılmadı.
- DB persistence, RLS, gerçek 403, optimistic conflict ve audit davranışı bu UI retestinde doğrulanamadı.

Kabul testi:

- Owner token ile başarılı yazma; başka editör token’ı ile 403.
- UI’dan yapılan değişiklik DB’den yeniden okunur.
- Ekip okumasında öğrenci adı, veli, yoklama, ödev ve özel not dönmez.
- Aynı kayda eşzamanlı yazma 409/version conflict üretir.
- Başarılı ve reddedilen işlem audit kaydına yazılır.

Durum: BLOCKED — canlıya alma öncesi P0/P1 release gate.

### P1-DATA-02 — Atölye owner akışı test edilemedi

Persona: Çocuk/yetişkin atölye editörü  
Rota: `#/atolyeler`

Beklenen:

- Kohort sahibi editör kendi öğrencilerini, haftalık planını, yoklamayı, ödevi ve geri bildirimi yönetebilmeli.
- Başka editör aynı kohortun öğrenci/veli/ödev/özel not alanlarına erişememeli.

Gerçekleşen:

- Mevcut oturum ekip özeti/redacted görünümünü doğruluyor.
- Owner moduna geçiş, gerçek öğrenci kaydı, yoklama ve haftalık plan mutasyonu UI üzerinden doğrulanamadı.

Kabul testi:

- Owner ve non-owner oturumlarıyla ayrı ayrı çalıştırılmalı.
- Owner CRUD başarılı; non-owner tüm öğrenci hassas alanlarında 403/redacted.
- Haftalık tekrarlı plan, devam eden oturumlar ve çakışma kuralları test edilmeli.

Durum: BLOCKED — auth/DB ve owner projection hazır olmadan kabul edilemez.

### P2-VALIDATION-01 — Exact mobile/desktop ve console gate bağımsız doğrulanamadı

Adımlar:

1. `1440x900` ve `390x844` viewport’larında tüm rotaları aç.
2. Console error/warning ve yatay taşmayı ölç.

Gerçekleşen:

- Mevcut tarayıcı oturumu kilitli olduğu için exact viewport override ve bağımsız DevTools console toplama tamamlanamadı.
- Mevcut masaüstü görünümde sidebar ve mevcut mobil kırılım görsel olarak kontrol edildi.

Kabul testi:

- Her route iki viewport’ta render olur.
- `scrollWidth <= innerWidth`.
- Uncaught exception, console error ve anlamlı warning sayısı sıfırdır.
- Modal ve hızlı gezinme 390px genişlikte klavye/ekran okuyucu ile çalışır.

Durum: BLOCKED — izole Playwright oturumunda tekrar çalıştırılmalı.

## Persona bazlı sonuç

### 1. Kitap editörü

Sonuç: İş listesi, arama boş durumu, iş detayı ve yeni iş modalı kullanılabilir. Modal klavye davranışı retestte geçti. İş oluşturma/değiştirme kalıcılığı ve editörler arası yazma sınırı backend blocker’ı olarak kaldı.

### 2. Çocuk/yetişkin atölye editörü

Sonuç: Hafta/ay ve ileri/geri takvim kontrolleri çalışıyor; ekip redaction doğru görünüyor. Etkinlik ekleme ve etkinlik detayına girme no-op olduğu için atölye operasyonu tamamlanmış kabul edilemez.

### 3. Baş editör/reviewer

Sonuç: Bilinmeyen rota güvenli fallback veriyor, modal odağı ve Escape geri dönüşü geçiyor. Gerçek owner/non-owner authorization, audit ve console release gate doğrulanamadı.

### 4. Operasyon koordinatörü

Sonuç: Boş arama ve filtre temizleme, takvim gezinmesi ve görünüm değişimi çalışıyor. “Etkinlik ekle” geri bildirim vermiyor; operasyonel takvim akışı bu nedenle BLOCKED.

## P0 özeti

Bu retestte gözlenen P0 frontend bulgusu yok.

## Release kararı

**NO-GO.** Prototype görsel ve temel gezinme akışlarında ilerlemiş durumda; ancak etkinlik ekleme/detay aksiyonları no-op, gerçek owner/non-owner backend yetkisi ve kalıcılık doğrulanmamış, exact viewport/console gate tamamlanmamış. Bu blocker’lar çözülüp dört persona ile yeniden koşulmadan canlıya alma kabul edilmemeli.
