# Backend dilimi / iş detayı incelemesi

Tarih: 16 Aralık 2026  
Kapsam: Backend diliminin `prototype/index.html#/isler/:id` iş detayına bağlanması; loading, empty, error, permission, conflict ve erişilebilirlik koşulları.  
Kod değişikliği yapılmadı.

## Kısa hüküm

İş detayı backend’e bağlı değil. `backend/README.md` migration’ların henüz uygulanmadığını açıkça söylüyor; çalışma alanında Route Handler, Server Action, Drizzle runtime’ı veya API istemcisi bulunmuyor. Prototip `state.jobs` içindeki örnek kayıtları render ediyor ve mutation’ları doğrudan bellekte değiştiriyor. Bu nedenle backend dilimi için karar **NO-GO**.

## Öncelik özeti

- **Blocker:** 2
- **High:** 7
- **Medium:** 5
- **Low:** 2

## Blocker

### B-01 — İş detayı gerçek backend/API’ye bağlı değil

Kanıt:

- `backend/README.md:3-14`: klasörün migration planı olduğu, veritabanının henüz uygulanmadığı ve `psql` bulunmadığı yazıyor.
- Çalışma alanında `package.json`, `tsconfig.json`, `src/`, `app/`, `pages/`, API route veya server dosyası yok.
- `prototype/index.html:399-430`: veri kaynağı yalnız `state.jobs` ve `state.activities`.
- `prototype/index.html:607-627`: yeni iş, düzenleme ve durum değişikliği doğrudan `state` nesnesini mutasyona uğratıyor; `fetch`, API çağrısı veya kalıcı kayıt yok.

Etkisi: Yenileme, başka oturum, başka kullanıcı veya gerçek veritabanı iş detayı üzerinde hiçbir kanıt üretmiyor. `Project → ProjectService → ProjectOperation → EditorTask` dikey dilimi (`TEKNIK-MIMARI-KARAR-KAYDI.md:53-65`) henüz çalışır bir dilim değil.

Gereken kapı: önce gerçek `GET /projects/:id` veya eşdeğer Route Handler, gerçek mutation endpoint’i, session/workspace çözümleme, policy çağrısı ve kalıcı transaction kurulmalı. UI ancak bu sözleşmeye bağlandıktan sonra “backend’e bağlı” sayılmalı.

### B-02 — Permission banner istemci kontrolü; default-deny enforcement yok

Kanıt:

- `prototype/index.html:397`: kimlik sabit `currentUser = { id: 'omer', ... }` fixture’ı.
- `prototype/index.html:574-584`: `canEditJob` yalnız `job.owner === currentUser.name` karşılaştırması yapıyor.
- `prototype/index.html:555-557`, `576`: salt okunur görünüm ve modal kararı istemci state’inden veriliyor.
- `backend/POLICY-SPEC.md:1-18, 45-78`: gerçek sözleşme session, workspace, data class, action, field, transition, default-deny ve denial audit istiyor.

Etkisi: Hash/DOM/istemci state’ine güvenen UI, backend yetkisi yerine geçemez. Editör B’nin ID’siyle GET/PATCH, alan enjeksiyonu (`owner_id`, `committed_due`, `classification`) veya başka workspace erişimi şu an test edilemiyor.

Gereken kapı: sunucu her okumada ve mutation’da session + workspace membership + resource relation + field whitelist + status transition kontrolü yapmalı; `401/403` güvenli projection/denial ile dönmeli ve reddedilen erişim audit’e yazılmalı. Banner yalnız sonucu anlatan UX olmalı.

## High

### H-01 — Loading, network error, retry ve kayıt bulunamadı ayrımı yok

İş detayı `findJob()` başarısız olunca yalnız `<div class="empty">İş bulunamadı...</div>` döndürüyor (`prototype/index.html:495`). Bu ekran 404, erişim reddi, ağ hatası, backend timeout ve henüz yükleniyor durumlarını ayırmıyor. `prototype/index.html` içinde `loading`, `retry`, `401`, `403`, `404` veya `500` state’i yok.

Öneri: API sözleşmesini şu ayrı durumlarla bağlayın: `loading`, `loaded`, `not_found`, `forbidden`, `unauthorized`, `error`, `conflict`. Her durumda neden ve sonraki eylem gösterin; erişilemeyen kaydı varmış gibi render etmeyin.

### H-02 — Mutation’lar status transition, version ve audit’e bağlı değil

`prototype/index.html:607-616` düzenleme ve durum değişikliğini doğrudan objeye yazar. Backend sözleşmesi ise görev için izinli alanları, enum geçişlerini, optimistic locking’i ve audit’i zorunlu kılıyor (`backend/POLICY-SPEC.md:29-49`, `TEKNIK-MIMARI-KARAR-KAYDI.md:29-46`). UI’da “geçmişe yazılacak” metni var, fakat gerçek `AuditEvent` veya server response yok.

Öneri: Mutation payload’ı kaynak/version ile gönderin; sunucu izinli alanları whitelist etsin, transition tablosunu uygulasın, transaction + audit üretsin. Başarılı response ile canonical kaydı yeniden hydrate edin; local state’i başarı varsayımıyla güncellemeyin.

### H-03 — Conflict durumu ve kullanıcı kurtarma akışı yok

Şemada `project.version`, `project_service.version`, `project_operation.version`, `editor_task.version`, `review.version` alanları var (`backend/001_core.sql:58-64`, `79-92`, `111-147`) ve teknik kararda “son yazan sessizce kazanmaz” deniyor (`TEKNIK-MIMARI-KARAR-KAYDI.md:40-46`). Prototipte version/etag yok; iki oturum aynı kaydı güncellediğinde conflict üretilemez veya gösterilemez.

Öneri: `If-Match`/version gönderin. `409 Conflict` geldiğinde “Kayıt güncellendi” uyarısı, sunucudaki güncel değer, kullanıcının taslağı ve “Günceli yükle / değişikliklerimi yeniden uygula” seçenekleri sunulmalı. Sessiz overwrite yasak olmalı.

### H-04 — UI veri modeli backend kanonik zincirini düzleştiriyor

Prototip işi tek `job` nesnesi ve `items` dizisi olarak gösteriyor (`prototype/index.html:399-430`, `493`). Backend ise `Work`, `Project`, `ProjectService`, `ProjectOperation`, `EditorTask`, `Review`, `QualityCheck`, `DeliveryEvent` ayrımını kuruyor (`backend/001_core.sql:53-176`, `backend/002_calendar_workshop_delivery.sql:15-85`). İş detayındaki checkbox’lar gerçek `EditorTask`/`QualityCheck` kaydı değil; hizmet kartında owner, reviewer, sıra, teslim, operation ve review bağlantısı da görünmüyor.

Öneri: Detail DTO’sunu kanonik alt kaynaklarla tasarlayın. `ProjectService` özeti, aktif `ProjectOperation`, görevler, review/quality gate, revision ve delivery birbirinden ayrılmalı; UI’daki “tamamlandı” checkbox’ı review/teslim kabulü anlamına gelmemeli.

### H-05 — Yeni iş akışı backend sözleşmesine bağlı değil

`prototype/index.html:568-569`, `621-627` yeni kaydı `Date.now()` ID’siyle oluşturuyor, hizmetleri yalnız ilk iki seçeneğe göre fixture’a yazıyor ve owner’ı istemci seçimine bırakıyor. Backend’te `Work`, `Project`, çoklu `ProjectService`, katalog snapshot’ı, workspace ve created_by ilişkileri zorunlu (`backend/001_core.sql:53-109`).

Öneri: Form submit’i server mutation’a taşıyın. Sunucu workspace/identity’den `created_by` ve yetkiyi türetsin, katalog sürümünü snapshot’lasın, seçili hizmetleri transaction içinde oluştursun ve canonical UUID/version döndürsün. İstemciden owner/workspace/classification gibi korumalı alanları kabul etmeyin.

### H-06 — Detail erişilebilirlik koşulları kısmen düzeltilmiş, ancak kabul için eksik

Olumlu: modalda `role="dialog"`, `aria-modal`, `aria-labelledby` ve açılışta ilk alana focus var (`prototype/index.html:569-570`, `576-584`); route öğelerine keyboard `Enter/Space` desteği eklenmiş (`prototype/index.html:550-556`, `629-637`).

Eksikler:

- Focus trap ve modal kapanınca önceki odağa dönme yok (`prototype/index.html:629-633`).
- `Escape` modalı kapatıyor, fakat açık mobil sidebar’ı kapatmıyor.
- Detay sekmeleri gerçek `tablist/tab/tabpanel`, `aria-selected` ve `aria-controls` semantiğine sahip değil (`prototype/index.html:500`).
- Tıklanabilir `tr`/`div` öğelerine sonradan `tabindex=0 role=link` ekleniyor; gerçek link kadar sağlam değil ve erişilebilir ad/URL ilişkisi açık değil (`prototype/index.html:555`).
- Checkbox’lar metinle aynı satırda olsa da `label for`/`id` ilişkisi yok; görev kontrolünün server action’a bağlı olduğu da gösterilmiyor (`prototype/index.html:499`).
- Global görünür `:focus-visible` halkası yok; focus stilleri esas olarak input/select/textarea ile sınırlı (`prototype/index.html:82`, `160`, `311`).

Öneri: İlk hücrede gerçek `<a>` kullanın; tab pattern’i uygulayın; modal trap/restore ekleyin; checkbox’ları label ile eşleyin; tüm buton/link/tab/row eylemlerine ortak focus ring verin.

### H-07 — Backend hata ve permission mesajları için güvenli projection sözleşmesi yok

`backend/POLICY-SPEC.md:51-65` ekip takvimi ve atölye için hassas alanların response’a hiç girmemesini istiyor. Prototipte permission banner ve ekip özeti doğru yönde (`prototype/index.html:518-522`), fakat bu redaction backend response’unda kanıtlanmıyor; yalnız sabit metin ve fixture seçimi var. Aynı problem iş detayında manuscript/özel not alanları için de geçerli.

Öneri: Her detail response’u `visibleFields`, `redaction`, `reasonCode` ve `auditRequired` policy sonucuyla üretin. Yetkisiz alanları DOM’dan gizlemek yerine server DTO’sundan hiç döndürmeyin. UI `403`/redacted sonucu güvenli “salt okunur özet” bileşenine bağlasın.

## Medium

### M-01 — Empty state yalnız rota bulunamamasını kapsıyor

`prototype/index.html:540` Yayın Yolu için anlamlı bir `role="status"` boş/ayrı faz mesajı var; ancak iş listesi boş, proje hizmeti yok, görev kuyruğu boş, audit boş veya filtre sonucu boş durumları backend kaynaklı veri durumu olarak modellenmemiş. Detail’te “kayıt yok” ile “izin yok” ayrımı da yok.

Öneri: API’nin `items: []` cevabını gerçek `EmptyState` ile, `404`/`403`/`500` cevaplarını ayrı state’lerle gösterin. Her boş durumda tek bir sonraki eylem verin.

### M-02 — Error boundary ve form alanı hata sözleşmesi yok

Formlarda native `required` var, fakat server validation, alan bazlı hata kodları, tekrar deneme, kaydetme bekliyor/başarısız ve kaydın güncel versiyonuna dönme yüzeyi yok. Bu, `AGENT-SENTEZ-RAPORU.md:121-129` ve `next-ceo-release-plan.md:102` içindeki ekran durumları şartını karşılamıyor.

Öneri: Problem Details benzeri normalize hata modeli kullanın: `code`, `message`, `fieldErrors`, `retryable`, `requestId`. Form alanlarına `aria-describedby` ve `aria-invalid` bağlayın; submit sırasında `aria-busy`/disabled state gösterin.

### M-03 — Status/quality/review transition UX’i backend enum’larıyla uyuşmuyor

UI `Planlandı`, `Devam ediyor`, `Kontrolde`, `Revizyonda`, `Tamamlandı` etiketlerini kullanıyor (`prototype/index.html:574-584`); backend’te `project_service_status`, `operation_status`, `task_status`, `review_status`, `quality_status` ayrı enum’lar (`backend/001_core.sql:10-21`). Tek bir “Durumu değiştir” select’i hangi varlık ve transition’ın değiştiğini belirtmiyor.

Öneri: Durum kontrolünü varlık seviyesine ayırın: görev durumu, hizmet durumu, review kararı, kalite kapısı ve teslim durumu. Her geçişte gerekçe/ön koşul ve yetki kontrolü gösterin.

### M-04 — Detail ekranında kaydetme/audit sonrası kullanıcı geri bildirimi yok

Yerel mutation sonrası modal kapanıyor ve ekran render ediliyor (`prototype/index.html:609-627`); “kaydediliyor”, “kaydedildi”, “kaydetme başarısız” veya audit event’in ID/zamanı görünmüyor. Kullanıcı kalıcılığı doğrulayamıyor.

Öneri: Mutation yaşam döngüsü için inline status/toast + ilgili aktivite satırı kullanın. Başarı yalnız server response geldikten sonra gösterilsin; audit event zamanı ve değişen alan bağlamı detail geçmişine eklensin.

### M-05 — Detail DTO’sunda `data_class`/sensitivity ve dosya erişim durumu görünür değil

Backend şeması `data_class`, file scan status, signed URL, access grant ve retention alanlarını tanımlıyor (`backend/001_core.sql:53-109`, `backend/002_calendar_workshop_delivery.sql:90-145`; `backend/POLICY-SPEC.md:51-65`). Prototip iş detayında yalnız genel sahiplik banner’ı var; dosya, hassasiyet, erişim nedeni ve audit kapsamı görünmüyor.

Öneri: Kullanıcıya gereksiz iç politika ayrıntısı göstermeden “Dosya erişimi: izinli / tarama bekliyor / engellendi”, “Özel alan: salt okunur” ve gerekirse erişim nedeni gösterin. Ham storage key/signed URL’yi asla UI state’ine koymayın.

## Low

### L-01 — Prototipten backend’e geçiş için contract test artefaktı yok

`backend/README.md:16-20` negatif yetki fikstürü, iki workspace, iki editör ve private takvim öneriyor; fakat test dosyası veya fixture yok. İlk dikey dilimin kabulü için en az GET/PATCH success, 401, 403, 404, 409, field injection ve audit kanıtı yazılı test senaryoları eklenmeli.

### L-02 — UI fixture alan adları backend alanlarıyla açıkça eşlenmemiş

`job.title`, `author`, `owner`, `due`, `status`, `progress` alanlarının `Work.title`, `Work.author_display_name`, `ProjectService.owner_id`, `committed_due`, hangi status enum’u ve `EditorTask.progress` alanına karşılığı dokümante değil. Bu eşleme yapılmazsa adapter katmanında sessiz anlam kayması oluşur.

## Kabul matrisi

| Senaryo | Beklenen backend sonucu | Beklenen UI sonucu | Mevcut durum |
|---|---|---|---|
| Yetkili owner detail GET | 200, owner alanları görünür | Düzenle/durum eylemleri açık | Fixture ile taklit ediliyor |
| Başka editör detail GET | 200 redakte veya 403 | Salt okunur özet, hassas alan yok | İstemci karşılaştırması; backend kanıtı yok |
| Kimliksiz GET | 401 | Giriş/oturum mesajı | Yok |
| Workspace dışı ID ile GET | Güvenli 404/403 | Kayıt yok/erişim yok ayrımı korunur | Yok |
| Owner task PATCH | 200, version artar, audit | Başarı + güncel veri | Bellek içi mutation |
| Korunan alan PATCH | 400/403, audit denial | Alan hatası/izin açıklaması | Yok |
| Eski version PATCH | 409 conflict | Günceli yükle / yeniden uygula | Yok |
| Geçersiz status transition | 409/422 | Ön koşul ve sonraki adım | Serbest select fixture’ı |
| Backend timeout/5xx | Retryable error | Yeniden dene + veri korunur | Yok |
| `items: []` | 200 boş projection | Eylemli empty state | Kısmi/static |

## Uygulama sırası

1. B-01/B-02: gerçek session/workspace/policy + detail GET/PATCH Route Handler’ları.
2. H-02/H-03/H-04/H-05: canonical DTO, status transition, version/409 ve audit.
3. H-01/H-07/M-01/M-02: loading/error/404/403/empty ve güvenli redaction state’leri.
4. H-06/M-03/M-04: erişilebilir detail, modal/tab semantiği ve kaydetme geri bildirimi.
5. M-05/L-01/L-02: sensitivity/file projection, contract testleri ve field mapping dokümanı.

## Son karar

**Backend dilimi tamamlanmamış / NO-GO.** Prototipte sahiplik banner’ı, salt okunur modalı, route boş durumu, modal başlangıç focus’u ve ekip için redakte metinler yön olarak doğru; ancak bunların hiçbiri sunucu policy’si, kalıcı mutation, version/conflict, audit veya gerçek loading/error/permission response’larıyla kanıtlanmıyor. İlk güvenli editoryal dikey dilim, gerçek API + default-deny policy + optimistic locking + audit + erişilebilir state matrisi birlikte geçmeden kabul edilmemeli.

