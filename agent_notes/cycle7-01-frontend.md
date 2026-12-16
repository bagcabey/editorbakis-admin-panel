# Cycle 7 — Frontend uzmanı kabul raporu

Tarih: 16 Aralık 2026  
Kapsam: yalnızca `prototype/index.html` ve bu rapor.

## Referans ve tasarım kararı

Canlı referans ailesi yeniden kontrol edildi:

- [Yayın Yolu / Keşfet](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kesfet/)
- [Yayın Yolu](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/)

Mevcut canlı renk sistemi korunarak kamuya açık içerik sitesi kopyalanmadı; bunun yerine çalışma masası, güvenli özet, sahiplik ve aksiyon hiyerarşisi admin paneline taşındı. Sarı çalışma bandı, mor birincil aksiyon, yeşil editoryal alan ve siyah/kremsi yüksek kontrastlı yüzey dili korunuyor.

## Yapılan düzeltmeler

### Modal erişilebilirliği

- Açan eleman `modalTrigger` ile saklanıyor.
- Açılışta anlamlı ilk alana odak veriliyor.
- `Tab` ve `Shift+Tab` döngüsü dialog içinde tutuluyor.
- `Escape`, X, Vazgeç ve backdrop kapatmaları aynı `closeModal()` yolundan geçiyor.
- Kapatma sonrası, açan eleman hâlâ DOM’daysa focus geri yükleniyor.
- Salt-okunur yetki penceresinde modal gövdesine tıklamak yanlışlıkla pencereyi kapatmıyor.
- Rota butonlarına yanlışlıkla `role="link"` verilmesi kaldırıldı; gerçek buton ve div-row davranışları ayrıştırıldı.

### Takvim state’i

- Prototip için deterministik “bugün” 16 Aralık 2026 olarak tanımlandı; API tarihi geldiğinde değiştirilebilecek tek referans noktasıdır.
- Önceki/sonraki hafta ve ay state’i gerçekten değiştiriyor.
- `Bugün` hafta ve ay offset’lerini sıfırlıyor.
- Hafta ve Ay görünümü gerçekten farklı yüzeyler üretiyor; desteklenmeyen/no-op görünüm bırakılmadı.
- Ay grid’i 42 hücreye çıkarıldı; Cumartesi başlayan 31 günlük ayların son günü kesilmiyor.
- Başlık `aria-live="polite"`, bugün hücresi `aria-current="date"`, kapsam düğmeleri `aria-pressed` ile işaretlendi.
- Takvim aksiyon düğmelerine açık `type="button"` ve anlamlı aria-label’lar eklendi.

### Arama ve regression

- Global arama yalnızca `#/isler` rotasında state tutuyor.
- Başka rotaya geçince arama temizleniyor; geri dönünce eski filtre sızmıyor.
- Eşleşme yoksa “Filtreleri temizle” ve “Yeni iş oluştur” CTA’ları görünür.
- Temizleme CTA’sı state’i sıfırlayıp 6 mock işi geri getiriyor.

## Kabul kanıtları

Local frontend: `http://127.0.0.1:4173/`

| Kontrol | Kanıt | Sonuç |
|---|---|---|
| Inline JavaScript syntax | PowerShell üzerinden `node --check -` | PASS |
| Hafta ileri | `14–20 Aralık 2026` → `21–27 Aralık 2026` | PASS |
| Ay görünümü | `Hafta` → `Ay`, başlık `Aralık 2026`, 42 tarih hücresi | PASS |
| Ay ileri | `Aralık 2026` → `Ocak 2027` | PASS |
| Bugün | `Ocak 2027` → `Aralık 2026` | PASS |
| Modal ilk focus | `job-title` | PASS |
| Modal Tab trap | 14 ardışık Tab kontrolünde aktif elemanların tamamı dialog içinde | PASS |
| Modal Escape | dialog kapanıyor, focus `Yeni iş` açan butona dönüyor | PASS |
| Salt-okunur modal | gövde tıklamasında açık kalıyor; Shift+Tab dialog içinde; kapatınca `Düzenle` focus alıyor | PASS |
| Empty CTA | `zzzz` → boş ekran + temizle CTA → 6 satır | PASS |
| Route-scoped search | `#/isler` → `#/` → `#/isler`: arama boş, 6 satır | PASS |
| Responsive | 390×844 ve 1440×900: `scrollWidth === viewport`, yatay taşma yok | PASS |

## Bilinçli kalan blockerlar

Frontend Cycle 7 kabul kapsamı **GO**. Ürün/canlıya alma kapsamı ise hâlâ **NO-GO**:

1. Bu dosya mock state kullanıyor; backend API, kalıcı kayıt, oturum, gerçek rol/ownership enforcement, audit ve 409 çatışma akışı bağlı değil.
2. `＋ Etkinlik ekle`, atölye içindeki bazı yardımcı düğmeler, ekip/editör ekleme ve ayarlar satırları henüz gerçek akışa bağlı değil; bunlar backend sözleşmeleriyle birlikte tamamlanmalı, no-op üretim davranışı olarak kabul edilmemeli.
3. Ay görünümündeki tarih navigasyonu çalışıyor; etkinliklerin gerçek veri kaynağından ay hücrelerine projeksiyonu backend takvim slice’ı tamamlandığında yapılmalı.
4. Gerçek erişim testi için PostgreSQL/RLS, OIDC ve audit entegrasyonu gereklidir; frontend’deki güvenli özet metni tek başına güvenlik garantisi değildir.

Bu rapor frontend etkileşim kabulünü kapatır; canlıya alma kararını kapatmaz.
