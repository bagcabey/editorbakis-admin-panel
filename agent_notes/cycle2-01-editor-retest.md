# Döngü 2 retest — editör personası

Tarih: 16 Aralık 2026  
Test edilen yüzey: `prototype/index.html` üzerinden güncel yerel prototype (`http://127.0.0.1:8766/prototype/index.html`)  
Persona: Ömer B. / kitap editörü; kendi işini düzenler, başkasının işini salt-okunur görür.  
Kapsam: P0 düzeltmeleri; ortak dosya ve uygulama kodu değiştirilmedi.

## Sonuç

P0 düzeltmelerinin ana akışı çalışıyor: Ömer’in kişisel kuyruğu doğru, iş 6’da düzenleme ve durum modalı açılıp kaydediliyor, iş 2’de düzenleme salt-okunur uyarısına düşüyor. Klavye satır açma, Escape ve yeni işte yalnız editoryal hizmetler için canlı yeniden etkileşim bu turda yönetici talimatıyla uzatılmadı; bunlar mevcut kod yolundan doğrulandı ve aşağıda ayrı işaretlendi.

## Kabul testleri

### C2-01 — currentUser / Ömer kişisel kuyruk

- Kabul: **Gerçekleşti — canlı doğrulandı.**
- Adımlar: Çalışma Masası ve `Eserler & İşler` açıldı; kullanıcı `Ömer B. · Yönetici` olarak göründü. `Bana ait` filtresine basıldı.
- Beklenen: Yalnız Ömer’e ait işler görünmeli.
- Gerçekleşen: Sayaç `1`; yalnız `Kayıp Zaman Atlası` göründü ve sorumlu `ÖB Ömer B.` olarak listelendi. Dashboard’daki `Benim işlerim` de aynı işi gösterdi.
- Kod kanıtı: `currentUser` `prototype/index.html:397`; dashboard ve mine filtresi `:456`, `:481`, sayaç `:489`.
- Açık nokta: Sahiplik hâlâ kullanıcı adı string’iyle karşılaştırılıyor (`job.owner === currentUser.name`); backend/ID tabanlı gerçek yetki bu prototipte doğrulanamaz.

### C2-02 — İş 6 düzenleme modalı ve kaydetme

- Kabul: **Gerçekleşti — canlı doğrulandı.**
- Adımlar: `#/isler/6` açıldı; `Düzenle`ye basıldı; `Kayıp Zaman Atlası` başlığı `Kayıp Zaman Atlası — Retest` yapılıp `Değişiklikleri kaydet` seçildi.
- Beklenen: Düzenleme modalı açılmalı ve kayıt sonrası detay güncellenmeli.
- Gerçekleşen: `İşi düzenle` modalı açıldı; iş adı, yazar ve teslim tarihi alanları vardı. Kaydetme sonrası modal kapandı ve detay başlığı yeni değerle güncellendi.
- Kod kanıtı: `openJobEditModal()` `:564-568`; submit güncellemesi `:598-601`.
- Açık nokta: Değişiklik yalnız prototype memory state’inde; sayfa yenilemesinde kalıcılık yok.

### C2-03 — İş 6 durum modalı ve geçişi

- Kabul: **Gerçekleşti — canlı doğrulandı.**
- Adımlar: İş 6’da `Durumu değiştir` seçildi; `Yeni durum` menüsü açıldı; `Kontrolde` seçilip `Durumu kaydet` basıldı.
- Beklenen: Durum seçenekleri görünmeli, seçim kaydedilmeli ve iş badge’i güncellenmeli.
- Gerçekleşen: Modal; `Planlandı`, `Devam ediyor`, `Kontrolde`, `Revizyonda`, `Tamamlandı` seçenekleriyle açıldı. Kayıt sonrası detay badge’i `Kontrolde` oldu.
- Kod kanıtı: `openStatusModal()` `:570-575`; submit ve status class güncellemesi `:603-607`.
- Açık nokta: Geçiş kuralı her durumdan her duruma izin veriyor; domain’e uygun geçiş matrisi hâlâ tanımlı değil.

### C2-04 — İş 2 salt-okunur düzenleme

- Kabul: **Gerçekleşti — canlı doğrulandı.**
- Adımlar: `#/isler/2` açıldı; sorumlusu `Ali Demir` olan işte `Düzenle`ye basıldı.
- Beklenen: Düzenleme formu açılmamalı; neden ve sahibin adı açıklanmalı.
- Gerçekleşen: `Salt okunur iş` modalı açıldı. “Yalnızca sorumlu editör düzenleyebilir”, “Sahibi: Ali Demir” ve “değişiklik yetkin yok” metinleri göründü; düzenleme formu açılmadı.
- Kod kanıtı: `canEditJob()` ve salt-okunur branch `:564-566`.
- Açık nokta: `Durumu değiştir` için kod da aynı `openJobEditModal(job)` salt-okunur branch’ine yönlendiriyor (`:570-571`); bu canlı turda ayrıca tıklanmadı, ancak kaynak yolundan doğrulandı.

### C2-05 — Satır klavye ile açılmalı

- Kabul: **Koddan doğrulandı; canlı yeniden etkileşim yapılmadı.**
- Beklenen: İşler tablosundaki satır/link odaklanabilir olmalı; `Enter` veya `Space` ile detay açılmalı.
- Kod kanıtı: `[data-route]` öğelerine `tabindex="0"` ve `role="link"` ekleniyor `:550`; `keydown` listener’ı `Enter`/`Space` ile `routeTo()` çağırıyor `:624-628`.
- Değerlendirme: Kabul yolunun implementasyonu mevcut; bir sonraki canlı smoke testinde Tab → Enter ve Tab → Space ile ayrı ayrı doğrulanmalı.
- Açık nokta: `role="link"` ve `tabindex` genel `[data-route]` selector’ına uygulanıyor; bunun yalnız gerçekten klavye ile açılabilir hedeflerde kalması regresyon testiyle korunmalı.

### C2-06 — Modal Escape ile kapanmalı

- Kabul: **Koddan doğrulandı; canlı yeniden etkileşim yapılmadı.**
- Beklenen: Açık iş düzenleme/durum/yeni iş modalında `Escape` modalı kapatmalı ve form state’ini kaydetmemeli.
- Kod kanıtı: `document.addEventListener('keydown', ...)` içinde `event.key === 'Escape'` modal root’u temizliyor `:619-623`.
- Değerlendirme: Genel modal kapanma yolu mevcut; bir sonraki canlı smoke testinde düzenleme ve yeni iş modalında Escape sonrası `modal-root` boşluğu ve veri değişmemesi kontrol edilmeli.
- Açık nokta: Escape, modal içindeki form alanı odaktayken de global dinleyicide çalışır; metin alanında kullanıcı beklentisiyle çakışmadığı doğrulanmalı.

### C2-07 — Yeni iş formunda yalnız editoryal hizmetler

- Kabul: **Koddan doğrulandı; canlı yeniden etkileşim yapılmadı.**
- Beklenen: Yeni editoryal iş formunda atölye/eğitim/Yayın Yolu hizmetleri seçilememeli; yalnız editoryal katalog görünmeli.
- Kod kanıtı: `openModal()` yalnız `Eserler ve editoryal üretim` domain’ini seçiyor `:557`; checkbox seçenekleri bu listenin item’larından üretiliyor `:558`. Açıklama eğitim/atölye kayıtlarının ayrı akışta olduğunu belirtiyor ve form başlığı `Yeni editoryal iş` `:559`.
- Değerlendirme: Kaynakta yalnız yedi editoryal hizmet kalemi var; `Birebir yazarlık dersi`, grup atölyeleri ve Yayın Yolu kalemleri formdan dışarıda.
- Açık nokta: Bu turda formu canlı açıp checkbox sayısını yeniden saymadım. Sonraki smoke testte formda tam yedi seçenek, hiçbir eğitim/Yayın Yolu seçeneği olmadığını kontrol et.

### C2-08 — Modal Escape ve klavye yollarının regresyon güvenliği

- Kabul: **Kısmen gerçekleşti.**
- Gerçekleşen: Kod yolları mevcut; iş 6 edit/status canlı akışı mouse ile geçti; iş 2 read-only canlı akışı geçti.
- Gerçekleşmeyen: C2-05, C2-06 ve C2-07’nin klavye/form canlı etkileşimi bu retest turunda yönetici talimatıyla açılmadı.
- Sonraki kabul adımı: Tek kısa smoke turunda `#/isler` → satıra Tab/Enter, `Yeni iş` → Escape, form aç → yedi editoryal checkbox doğrulaması.

## Kalan riskler / açık noktalar

- Yetki kontrolü frontend’de `job.owner === currentUser.name` ile yapılıyor; isim değişikliği/duplikasyon ve gerçek backend authorization riski sürüyor.
- İş 6 durum modalı her status seçimine izin veriyor; durum geçiş matrisi ve hata state’i yok.
- Düzenleme/durum kayıtları memory state’inde; kalıcı veri ve sunucu reddi test edilmedi.
- Klavye, Escape ve yeni iş formu koddan doğrulandı ancak bu turda canlı kabul testi olarak işaretlenmedi.
- Rapora konu olmayan diğer P0 akışları (dosya/review/teslim, iş bazlı geçmiş) bu döngüde yeniden test edilmedi.

## Son karar

**P0 kimlik ve temel sahiplik akışı kabul edilebilir seviyeye geldi; tam editoryal uçtan uca kullanım henüz kabul edilmemeli.** Ömer artık kendi işini bulabiliyor, iş 6’yı düzenleyip durumunu değiştirebiliyor ve iş 2’de salt-okunur sınırını görüyor. Tam kabul için yukarıdaki üç canlı smoke testi, ID tabanlı gerçek yetki ve kalıcı mutation doğrulaması tamamlanmalı.
