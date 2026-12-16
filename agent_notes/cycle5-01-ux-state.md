# Döngü 5 — UX / State Denetimi

**Tarih:** 16 Aralık 2026  
**Kapsam:** `prototype/index.html`, `http://127.0.0.1:4173/`  
**Profil:** Ömer B. / Yönetici  
**Karar:** **NO-GO — frontend state ve ana eylem kabulü tamamlanmamış.**

## 1. Yöntem ve sınır

4173 prototipi tarayıcıda açıldı; dashboard, işler, iş detayı, takvim, ekip, atölyeler, ayarlar ve ayrık `Yayın Yolu` rotaları gezildi. Filtreli boş sonuç, bulunamayan iş, sahibi olunmayan iş, modal açma/kapatma, klavye ile rota, Escape ve mevcut menü akışları yeniden üretildi.

Bu prototip statik/in-memory çalışıyor. Kaynakta `fetch`, API istemcisi, loading store veya hata store'u yok. Bu nedenle gerçek ağ loading/API error davranışı **yeniden üretilemediği için eksik kabul kriteri** olarak işaretlendi; mevcut demo davranışı backend yetkisi veya kalıcılık kanıtı değildir.

## 2. Yönetici özeti

| Öncelik | Bulgu | Sonuç |
|---|---|---|
| **P0** | Yeni iş, iş düzenleme, hizmet ekleme, özel not ve durum değiştirme yalnız tarayıcı belleğini değiştiriyor; loading, API error, 409 conflict, audit ve kalıcı yeniden yükleme yok. | Ana editoryal dikey dilim kabul edilemez. |
| **P0** | Permission modalı açıldığında odak modal içine taşınmıyor; Escape sonrası odak geri yüklenmiyor. Modal focus trap yok. | Klavye ve erişilebilirlik blocker'ı. |
| **P0** | API/DB olmadığı için 401/403 sınırı yalnız UI metniyle simüle ediliyor. | Güvenlik/ownership davranışı kanıtlanmış değil. |
| **P1** | Bildirimler, takvim kontrolleri, editör ekleme, ayar alt ekranları ve sahip atölye eylemleri sahte/no-op. | Kullanıcıya tamamlanmış ürün algısı veriyor. |
| **P1** | Mobilde global arama gizleniyor, drawer'da overlay/Escape/dışarı tıklama kapanışı yok; 44 px hedef standardı sağlanmıyor. | Mobil ana akış eksik. |
| **P1** | Filtreli boş durumda yalnız mesaj var; bir sonraki eylem yok. Loading/error/empty bileşen sistemi yok. | Durum yönetimi tutarsız. |
| **P2** | `#/yayinyolu` doğrudan rota olarak bilerek ayrık ürün/faz mesajına gidiyor; ana navigasyonda yok. | Ürün sınırı açıkça korunmalı, aksi halde orphan route. |

## 3. Kanıtlı yeniden üretimler

### 3.1 Normal ve izinli görünümler

- Dashboard, Ömer bağlamında `Kayıp Zaman Atlası` işini “Benim işlerim” altında gösteriyor; sahiplik filtresi ve iş listesi çalışıyor.
- `#/isler/6` (sorumlu Ömer) üzerinde `Düzenle` modalı açılıyor ve ilk input'a odaklanıyor. Durum, hizmet ve özel not değişiklikleri ekranda hemen güncelleniyor.
- `#/isler/1` (sorumlu Zeynep) üzerinde detay görünür, checkbox'lar disabled. `Düzenle` ve `Durumu değiştir` butonları enabled kalıyor; tıklanınca “Salt okunur iş” modalı geliyor. Bu, sessiz no-op olmaması açısından doğru; ancak modal odağı underlying `Düzenle` butonunda kalıyor.
- `#/atolyeler` Ömer için öğrenci, veli, yoklama, ödev, geri bildirim ve rıza ayrıntılarını göstermeyen güvenli ekip özetine gidiyor. Bu sınır UX olarak doğru yönde; gerçek backend 403/response redaction testi yok.

### 3.2 Empty ve missing record

- İşler ekranında global aramaya `zzzz` yazınca `0 iş gösteriliyor` ve `Bu filtreyle eşleşen iş bulunamadı.` görülüyor. Mesajın yanında aramayı temizle, filtreleri sıfırla veya yeni iş oluştur CTA'sı yok.
- `#/isler/999` üzerinde `İş bulunamadı.` ve `İşlere dön.` görülüyor. Bu temel missing-record durumu var; hata kodu, yeniden dene veya destek/audit bilgisi yok.
- Hash ile rota değişince önceki arama değeri (`zzzz`) üst arama alanında kalıyor. Bu state sızıntısı bazı rotalarda anlaşılır değil; global arama ya route-scoped olmalı ya da açıkça global sonuç ekranına sahip olmalı.

### 3.3 No loading / API error / conflict

- Kaynakta API çağrısı veya `loading`/`error` state'i bulunmuyor. Submit sonrası buton disabled/loading olmadan state hemen bellekte değişiyor.
- Yeniden yüklemede oluşturulan/değiştirilen kayıtlar kalıcı değil; bu nedenle başarı ekranı gerçek kayıt başarıyla yazıldı anlamına gelmiyor.
- 401, 403, 404, 409 optimistic-concurrency çatışması, timeout ve retry akışlarının hiçbiri yeniden üretilemiyor.

### 3.4 Keyboard

Mevcut iyi davranışlar:

- İş tablosu satırları ve dashboard görev satırları `tabindex`/link rolü alıyor; Enter/Space ile rota çalışıyor.
- Yeni iş ve edit modalı açılınca ilk input'a odak gidiyor.
- Modal açıkken Escape modalı kapatıyor.

Eksikler:

- Permission modalında odak modal içine taşınmıyor; Escape veya kapatma sonrası önceki elemana odak iadesi yok.
- Modal içinde Tab focus trap yok; arka sayfadaki kontrollere kaçılabiliyor.
- Escape yalnız modalı ele alıyor; mobil sidebar açıkken Escape kapatmıyor.
- Button/icon-button için genel `:focus-visible` stili yok. Kaynakta focus görünürlüğü esas olarak `.task-row` ve `tr[data-route]` için tanımlı.
- Toast/inline mutation sonucu için `aria-live` yok. API başarısı/hatası olduğunda ekran okuyucuya duyurulacak kanal tanımlanmamış.
- `Düzenle` ve `Durumu değiştir` davranışı `button.textContent` eşleşmesine bağlı; metin değişikliği veya çeviri bunu kırar.

### 3.5 Mobile kaynak denetimi

`prototype/index.html` içindeki `@media (max-width: 780px)` ve `@media (max-width: 480px)` incelendi:

- Sidebar fixed drawer oluyor ancak backdrop yok; dış alana tıklama ve Escape kapanışı yok.
- Global arama `display:none` oluyor; mobilde aramanın alternatif yolu yok.
- `＋ Yeni iş` yalnız 37 px ikon düğmesine küçülüyor, fakat `#quick-add` üzerinde `aria-label` yok. Kullanıcı ikonun anlamını ve ekran okuyucu adı alamıyor.
- `.button` ve `.icon-button` 37 px yüksekliğinde; 44 px touch target standardının altında.
- İş tablosu `min-width: 780px` ile yatay kaydırılıyor; ilk sütun sticky değil, mobilde iş adı ve eylem bağlamı kayboluyor.
- Takvim ve atölye grid'leri yatay overflow kullanıyor; agenda/list fallback, “bugün”e otomatik görünürlük veya hücre odak modeli yok.
- Detail tabs yatay kaydırılabilir; scroll konumu ve aktif sekmenin görünür kalması yönetilmiyor.
- Mobil bottom navigation yok. Sidebar drawer tek navigasyon kanalı olarak kalıyor.

## 4. No-op / sahte eylemler

Her satırda verilen kabul kriteri frontend tamamlanmadan önce otomasyonla doğrulanmalıdır. “Çalışıyor” ancak in-memory render demektir; P0 mutasyonları API ve DB kanıtı olmadan geçmez.

| Eylem / yer | Kanıt | Öncelik | Zorunlu kabul kriteri | Önerilen görev |
|---|---|---:|---|---|
| **Bildirimler** — üst bar | Her rotada `Bildirimler` butonu var; tıklama sonrası panel, rota veya state değişmedi. | P1 | Tıklama notification center/drawer açmalı; loading, boş, hata ve unread/read durumları olmalı; bildirim içeriği yalnız yetkili kapsamı göstermeli; Escape ve focus restore çalışmalı. | Notification center sözleşmesi + drawer bileşeni + permission-safe endpoint. |
| **＋ Etkinlik ekle** — Takvim | Takvimde buton var; tıklama sonrası modal açılmadı. | P1 | Modal açılır, tarih/saat/başlık validasyonu yapılır, submit loading gösterir, başarıda takvim güncellenir, 409/403 hata verir ve retry sağlar. | Calendar event create handler/repository ve state machine ekle. |
| **‹ / Bugün / ›** — Takvim | `14–20 Aralık 2026` başlığı tıklamadan sonra değişmedi. | P1 | Önceki/sonraki aralık ve Bugün başlığı değişmeli; seçim URL/state ile korunmalı; loading/error görünür olmalı. | Calendar range state + navigation acceptance testleri. |
| **Hafta/Ay** — Takvim | Native select açılıyor ancak seçimin grid görünümüne etkisi yok. | P1 | Hafta ve Ay seçimi gerçek layout/date range değiştirmeli; mobilde agenda fallback bulunmalı. | View adapter ve responsive calendar acceptance testleri. |
| **＋ Editör ekle** — Ekip & Yetki | Tıklama sonrası modal, rota veya mesaj yok. | P1 | Yetkili rol davet formunu açar; geçersiz e-posta, duplicate, 403 ve gönderim loading'i gösterilir; başarı audit'e yazılır. Yetkisiz rol no-op değil açıklayıcı 403 görünümü alır. | Member invite flow + role policy + audit. |
| **＋ Yeni program** — sahip Atölyeler görünümü | Kodda buton var; `data-action`/handler yok. | P1 | Program/kohort formu açılır; öğrenci kişisel veri alanları rol sınırıyla gösterilir; başarı programı listede kalıcı gösterir; 403 redacted state olur. | Workshop program route/form + ownership policy. |
| **Hafta/Ay** — sahip Atölyeler görünümü | İki statik button var; `data-calendar-view` veya handler yok. | P1 | Aktif görünüm gerçekten değişir, URL/state korunur, loading/error/empty tanımlıdır. | Workshop calendar view state ve testleri. |
| **Öğrencileri gör** — sahip Atölyeler | Buton var; handler yok. | P1 | Yetkili kohort ekranına gider; öğrenci listesi empty/loading/error/403 durumlarını gösterir; yetkisiz kullanıcıya kişi verisi gönderilmez. | Student list route + backend field redaction. |
| **Ayarlar alt satırları** — Kullanıcılar, Hizmet kataloğu, Durum kuralları, Arşiv | `setting-row` button'ları var; hiçbirinde route/action yok. Birine tıklamada ekran değişmedi. | P1 | Her satır gerçek child route/modal açmalı veya “bu fazda yok” linki yerine disabled + açıklama kullanmalı; dead button kalmamalı. | Settings route map çıkar; her satır için owner/permission/empty/error sözleşmesi ekle. |
| **Dashboard metrik kartları** — Aktif işler, Bu hafta, Kontrolde, Geciken | Kartlar metin/div; filtre veya detay rotası yok. | P1 | Kartlar eylemliyse ilgili filtreli iş listesine gider ve sonuç sayısı eşleşir; eylemsizse kart gibi görünmemeli. | Metric-to-filter route contract ve count consistency testi. |
| **Global arama** | Listener yalnız `currentRoute().name === 'isler'` iken render ediyor; diğer ekranlarda arama alanı görünmesine rağmen sonuç üretmiyor. | P1 | Arama ya tüm çalışma alanında güvenli sonuç ekranı açmalı ya da “İşlerde ara” olarak yalnız İşler rotasında görünmeli. Loading/empty/error ve permission redaction olmalı. | Search scope kararını uygulama; global UI yanıltmasını kaldır. |
| **Düzenle / Durumu değiştir / Hizmet kalemi / Not / Yeni iş** | Owner akışında çalışıyor gibi görünür; submit doğrudan `state.jobs`/`state.activities` belleğini değiştiriyor. `fetch`/DB yok. | **P0** | UI→route handler→default-deny policy→transaction repository→append-only audit→optimistic concurrency zinciri çalışmalı. Submit loading/disable, başarı toast/live region, 401/403/404/409/5xx ve retry zorunlu; reload sonrası veri korunmalı. | İlk dikey editoryal dilimi gerçek API/DB ile bağla; demo in-memory mutation'ı kabul kriterinden çıkar. |

## 5. Durum matrisi ve kabul kapıları

| Durum | Mevcut gözlem | Kabul edilmesi için gereken |
|---|---|---|
| Loading | Yok; tüm ekranlar örnek veriyi anında render ediyor. | Liste/detay/mutation için skeleton veya progress, `aria-busy`, duplicate submit engeli ve minimum değil gerçek request lifecycle. |
| Empty | Filtreli işler için tek mesaj var; CTA yok. | İlk kullanım boşluğu, filtreli boşluk, arama boşluğu ve yetkili ama boş kohort ayrı tasarlanmalı; her birinde sonraki eylem. |
| API error | Üretilemiyor; API katmanı yok. | Standart `{code,message,requestId,fieldErrors}` envelope; inline hata, retry, destek/audit bilgisi ve `aria-live`. |
| Permission | İş detayında read-only modal, atölyede güvenli ekip özeti var. | UI yalnız yardımcı katman olmalı; server 401/403 gerçek testleri, hassas alanların response/DOM'da bulunmadığı test ve role matrix. |
| Missing record | `İş bulunamadı` + İşlere dön var. | 404 ayrımı, retry/list CTA, stale deep-link davranışı ve telemetry. |
| Conflict | Yok. | `version`/ETag ile 409; kullanıcıya başkasının değişikliğini ezmeme, yeniden yükle/diff seçeneği. |
| Audit | Demo activity listesine bellekte satır ekleniyor. | Append-only server audit; actor, action, resource, before/after veya diff, request id, timestamp. |

## 6. Önceliklendirilmiş görev sırası

### P0 — frontend tamamlanmadan önce zorunlu

1. Editoryal iş mutasyonlarını gerçek route handler, default-deny policy, transaction repository, append-only audit ve optimistic concurrency zincirine bağla.
2. Ortak async state katmanı kur: loading/success/empty/401/403/404/409/5xx/retry. Yeni iş, düzenleme, durum, hizmet ve not akışlarını bu katmana taşı.
3. Modal erişilebilirlik sözleşmesini tamamla: açılış odağı, permission modalı dahil focus trap, Escape, overlay, focus restore, `aria-live` sonucu.
4. Server permission testlerini yaz: Ömer'in kendi işi, başka editör işi, rolü yetersiz kullanıcı ve atölye öğrenci verisi. UI'da gizlemek tek başına kabul değildir.

### P1 — ana UX akışları

1. Bildirim merkezi, takvim navigation/create/view, ekip daveti ve ayar child route'larını gerçek eyleme bağla.
2. Atölye sahip görünümündeki Yeni program, Hafta/Ay ve Öğrencileri gör akışlarını ownership-aware route'lara bağla.
3. Dashboard metriklerini filtreli İşler rotasına bağla; global aramayı gerçekten global yap veya kapsamını İşler ile sınırla.
4. Boş durumların her birine CTA; error state'lerine retry ve request id ekle.
5. Mobil drawer için backdrop, dış tık/Escape kapanışı, focus yönetimi; 44 px touch target; arama veya mobile search route; tablo için sticky kimlik sütunu ya da card/agenda görünümü.

### P2 — ürün sınırı ve kalite

1. `Yayın Yolu` ayrı ürün/faz olarak kalacaksa ana navigasyon ve deep-link mesajını ürün sözleşmesine bağla; değilse route'u gerçek ürün ekranına taşı.
2. Button davranışlarını text eşleşmesinden `data-action`/komut sözleşmesine çıkar; çeviri ve metin değişiklikleri davranışı bozmamalı.
3. Her ana rota için Playwright/keyboard/mobile acceptance suite'i ve state fixture'ları ekle.

## 7. Kısa hüküm

**NO-GO.** Görsel prototipte temel sahiplik sınırları ve bazı empty/missing ekranları doğru yönde; fakat ana butonların bir bölümü no-op, kritik mutasyonlar yalnız in-memory, gerçek loading/API error/403/409 davranışı yok ve modal/mobile klavye sözleşmesi tamamlanmamış. Frontend “tamam” denmeden önce P0 kapıları ve yukarıdaki no-op listesi bitirilmelidir.
