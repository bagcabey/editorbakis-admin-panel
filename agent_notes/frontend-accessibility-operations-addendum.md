# Frontend erişilebilirlik ve operasyon ek notu

**Kapsam:** `prototype/index.html` son token, çizgi ve mobil quick-nav güncellemesi.  
**Backend kararı:** Değişmez; backend release gate hâlâ **VETO / NO-GO**.

## Genel karar

Playwright’te bildirilen 1440×900 dashboard, iş detayı, 390×844 iş detayı, route seti ve console=0 doğrulaması olumlu bir görsel/regresyon kanıtıdır. Kod incelemesi ise erişilebilirlik ve operasyon tarafında release öncesi kapatılması gereken riskler gösteriyor.

## Bulgular

### P1 — Kontrast bazı yardımcı metinlerde yetersiz

`--ink-faint: #91968d` krem zemin `#f7f5ee` üzerinde yaklaşık **2.77:1**. Küçük meta, tarih, tablo başlığı ve yardımcı metinlerde kullanıldığı için WCAG normal metin eşiğini karşılamıyor. `#9e7411`/`#fff2bf` yaklaşık **3.77:1**, kırmızı yardımcı metin kombinasyonu yaklaşık **4.21:1**; küçük metinlerde bunlar da riskli.

**Kontrol:** Faint metni koyulaştır veya yalnız dekoratif/ikonik kullan; amber/red metni normal boyutta eşiği karşılayacak token’lara taşı. Renk dışı işaretleri koru.

### P1 — Modal klavye erişimi tamam değil

Dialog’lar `role="dialog"` ve `aria-modal="true"` taşıyor; Escape ile kapanma ve açılışta ilk input focus’u var. Ancak Tab focus trap, kapanınca tetikleyiciye focus dönüşü ve modal açıldığında arka içeriği `inert`/erişilemez yapma yok. Klavye kullanıcısı modal arkasındaki sayfaya kaçabilir.

**Kontrol:** Ortak dialog yöneticisi eklenmeli: ilk/son focus döngüsü, önceki focus’un saklanıp geri verilmesi, arka plan inertliği ve kapatma sonrası güvenli odak.

### P1 — Mobil quick nav semantik aktif durumu taşımıyor

Quick nav 4 anchor ile çalışıyor, ancak aktif rota için `aria-current="page"`, görsel aktif state ve ekran okuyucuya mevcut bölüm bilgisi yok. Sidebar’daki aktif nav bunu yapıyor; iki gezinme katmanı farklı davranıyor.

**Kontrol:** `aria-current` ve tek aktif görsel state ekle; route değişince focus/announcement davranışını belirle. Quick nav’ın sabit alanı için 390 px’te içerik ve zoom testini sürdür.

### P1 — Prototype “kaydetme” operasyonel olarak gerçek değil

Yeni iş, durum, hizmet kalemi ve özel not değişiklikleri yalnız `state` nesnesini değiştiriyor; sayfa yenilenince kayboluyor. Audit, server-side permission, optimistic conflict, notification ve gerçek backend çağrısı yok. `canEditJob` kullanıcı rolü yerine görünen owner adı (`currentUser.name`) karşılaştırıyor.

**Kontrol:** UI’da açıkça “örnek veri/prototip” etiketi korunmalı; canlı kabul kriteri olarak sayılmamalı. Backend bağlanırken UI yetki kararı değil, API response/projection ve 401/403/404/409 akışı kullanılmalı. “Kaydedildi” ifadesi yalnız kalıcı backend sonucu geldikten sonra gösterilmeli.

### P2 — Dinamik değişikliklerde kullanıcı geri bildirimi zayıf

Form submit sonrası modal kapanıp ekran yeniden çiziliyor; kalıcı `aria-live` başarı/hata duyurusu ve odak hedefi yok. Kullanıcı kaydın işlendiğini yalnız görsel değişimden anlamak zorunda.

**Kontrol:** Global status/live region ekle; başarı, validation, conflict ve network error mesajlarını duyur; hata halinde ilk hatalı alana focus taşı.

### P2 — Tablo ve etkileşimli satırlar semantik olarak güçlendirilmeli

İş tablosunda `caption` ve `th scope` yok. `<tr>` ve dashboard `.task-row` sonradan `tabindex=0`/`role=link` alıyor; klavye Enter/Space desteği JS ile sağlanıyor. Bu, gerçek anchor/button semantiğinden daha kırılgan.

**Kontrol:** Tablo caption/scope ekle; satır navigasyonunu gerçek link veya erişilebilir link hücresiyle kur; JS klavye fallback’ini tek erişim yolu bırakma.

### P2 — Modal form grupları ve yardımcı ikonlar

“Editoryal hizmet kalemleri” checkbox grubu `fieldset/legend` yerine düz label/div ile sunuluyor. Nav ve butonlardaki dekoratif Unicode ikonların bazıları ekran okuyucuya gereksiz metin olarak gidebilir.

**Kontrol:** Checkbox gruplarını `fieldset/legend` ile adlandır; dekoratif ikonlara `aria-hidden="true"`, icon-only kontrollerde açık `aria-label` ver. Arama alanında placeholder’a güvenmek yerine görünür veya `aria-label` metni kullan.

### P2 — Mobil menü arka plan izolasyonu

Mobil sidebar açıldığında `z-index` ile öne geliyor, fakat backdrop/inert içerik yok. Focus ve pointer etkileşimi arka sayfaya kaçabilir; quick nav ile aynı anda iki gezinme yüzeyi de açık kalabilir.

**Kontrol:** Sidebar açıkken backdrop, Escape kapatma, focus yönetimi ve arka içerik inertliği ekle; quick nav ile çakışmayı test et.

## Operasyonel kabul kapısı

Frontend için backend NO-GO’dan bağımsız geçici kabul verilemez. Aşağıdaki kanıtlar olmadan bu UI yalnız prototip olarak kalmalı:

- Kontrast ve klavye/focus testi; 200% zoom ve 390×844 testleri.
- Dialog focus trap/return ve mobil sidebar focus izolasyonu.
- `aria-current`, live region, tablo/fieldset semantiği.
- Gerçek backend’e bağlı save, error, conflict, permission ve audit akışları.
- Sayfa yenileme sonrası kalıcılık ve tekrar gönderimde idempotent davranış.

**Hüküm:** Görsel yön ve route prototipi ilerlemiş; ancak kontrast/focus açıkları ve bellekte kalan sahte kayıt işlemleri nedeniyle frontend değişikliği üretim kabulü değildir. Backend **VETO / NO-GO** kararı aynen geçerlidir.
