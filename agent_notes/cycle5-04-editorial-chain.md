# Döngü 5 — Editoryal operasyon zinciri denetimi

Tarih: 16 Aralık 2026  
Kapsam: `Work/Eser → Project/İş → ProjectService → ProjectOperation → EditorTask → FileVersion → QualityCheck → bağımsız Review → RevisionRound → DeliveryEvent` zincirinin mevcut prototype ve backend taslaklarıyla karşılaştırılması.  
Kod değişikliği yapılmadı.

## Yönetici hükmü

**NO-GO: Editoryal zincir prototype’ta uçtan uca mevcut değil.**

Backend migration taslakları zincirin tablolarını büyük ölçüde tanımlıyor; ancak `backend/README.md` migration’ların henüz uygulanmadığını, Route Handler/Server Action/policy runtime’ının kurulmadığını söylüyor. Prototype ise `state.jobs` içindeki düz örnek kayıtları render ediyor; hizmetleri `items[]` dizisinden fazlara çeviriyor ve checkbox/mutation’ları kalıcı bir kaynağa bağlamıyor.

Bu nedenle mevcut ekran “iş detayı” görsel kabuğu olarak değerlendirilebilir; üretim, kalite, bağımsız review, revizyon ve teslim kararı veren operasyon merkezi olarak değerlendirilemez.

## Zincir karşılaştırması

| Zincir halkası | Backend taslağındaki karşılık | Prototype karşılığı | Sonuç |
|---|---|---|---|
| Eser / iş | `work`, `project` | `job.title`, `author`, düz `id` | Project/Work ayrımı görünmüyor; UUID/persist yok |
| Çoklu hizmet | `project_service`, katalog snapshot’ı | `job.items[]` + ilk öğe `job.service` | Hizmet kartları yalnız ad/faz; kapsam, sıra, owner, reviewer, deadline yok |
| Operation | `project_operation`, bağımlılık, input/output | Yok | Üretim, kontrol ve teslim turu ayrıştırılmamış |
| Task | `editor_task`, assignee/status/progress/blocker/version | Genel progress ve sabit checkbox metinleri | Görev kaydı, sahiplik alanı, DoD, blocker ve version yok |
| Dosya sürümü | `file_version`, scan/hash/access sınıfı | Yok | Girdi/çıktı sürümü seçilemiyor; storage/scan kanıtı yok |
| Kalite | `quality_check`, required/result/evidence | Yok | Kalite kapısı yok |
| Bağımsız review | `review`, reviewer/SoD/decision | `Kontrolde` etiketi ve aktivite metni | Reviewer kararı, seçili sürüm ve SoD yok |
| Revizyon | `revision_round`, kapsam/hak snapshot’ı | `Revizyonda` serbest status etiketi | Tur, kaynak review, hak tüketimi ve girdi/çıktı yok |
| Teslim | `deliverable_definition`, `delivery_event` | Teslim tarihi/etiketi | Beklenen çıktı ile gönderilmiş sürüm ayrılmıyor; alıcı/kanal/audit yok |

## Blocker

### B-01 — İş detayı kanonik zinciri temsil etmiyor veya backend’e bağlı değil

Kanıt:

- `prototype/index.html:399-430`: örnek veri tek `state.jobs` nesnesinde; `job.items[]` hizmet adlarının düz listesi.
- `prototype/index.html:436`: `jobItems()` yalnız `name`, `phase`, `className` üretir; phase sırası gerçek bağımlılık değildir.
- `prototype/index.html:494-500`: detay yalnız `Özet`, `Görevler`, `Notlar`, `Geçmiş` sekmelerini ve tek `job.progress` değerini gösterir.
- `backend/README.md:3-14`: migration’lar uygulanmamış; canlı backend/kalıcı veri yok.
- Çalışma alanında Route Handler, Server Action, Drizzle runtime veya API istemcisi yok.

Etkisi: Aynı proje içindeki dört hizmetin her biri ayrı operasyon, görev, dosya, kalite, review ve teslim zinciri olarak izlenemiyor. Sayfa yenilemesi/başka oturum/başka kullanıcı sonrası kanonik veri kanıtı üretilemiyor.

Gereken çözüm: İlk gerçek detail DTO’su `Project` ve ilişkili `ProjectService[]`, her hizmet için `ProjectOperation[]`, `EditorTask[]`, `FileVersion[]`, `QualityCheck[]`, `Review[]`, `RevisionRound[]`, `DeliveryEvent[]` ve policy sonucunu taşımalı. Prototype state’i bu DTO’nun yerel taklidi olmaktan çıkarılıp gerçek loader/mutation’a bağlanmalı.

### B-02 — Kalite/review/teslim kapısı yok; “tamamlandı” yanlış anlam taşıyor

Kanıt:

- `prototype/index.html:499`: “Çalışma kontrolü” üç checkbox’tan oluşuyor; bunlar `EditorTask`, `QualityCheck` veya kanıtlı `FileVersion` seçimi değil.
- `prototype/index.html:590-600`: tek status select’i `Planlandı`, `Devam ediyor`, `Kontrolde`, `Revizyonda`, `Tamamlandı` etiketlerini değiştiriyor.
- `prototype/index.html:609-627`: durum/düzenleme submit’i doğrudan local job nesnesini değiştiriyor; quality, review, revision veya delivery mutation’ı yok.
- `agent_notes/next-03-editorial-slice.md:193-238`, `341-346`: review için clean çıktı, zorunlu kalite maddeleri, bağımsız reviewer ve seçili teslim sürümü şart.

Etkisi: Üretici işini tamamladığında sistem bunu bağımsız kalite kontrolü, review onayı veya teslim edilebilirlik ile karıştırabilecek durumda. Teslim öncesi zorunlu kontrolü bypass eden bir UI yolu var.

Gereken çözüm: `EditorTask.completed` → clean `FileVersion` → required `QualityCheck` pass → bağımsız `Review.approved` → `DeliveryEvent.ready` sırasını server-side transition guard ile zorunlu kılın. UI’da genel “Tamamlandı” checkbox’ı yerine her kapının kendi sonucu ve engel listesi görünmeli.

## High

### H-01 — `ProjectService` kartları kapsam/sahip/reviewer/teslim bilgisini taşımıyor

`prototype/index.html:498-500` kartları yalnız `Hizmet kalemi`, hizmet adı ve `Aktif/Sırada/Planlandı` gösteriyor. Backend `project_service` ise `catalog_snapshot`, `owner_id`, `reviewer_id`, `status`, `committed_due`, `version` ve benzersiz ilişki bekliyor (`backend/001_core.sql:79-92`). Editorial slice ayrıca sıra, review policy, beklenen teslimler ve erişim sınıfını zorunlu kabul ediyor (`agent_notes/next-03-editorial-slice.md:37-70`).

Öneri: Her kartta hizmet snapshot’ı, sequence, owner, reviewer policy, committed due, status, progress/active operation, required deliverable sayısı ve version görünmeli. Katalog adı sonradan değişse bile kabul edilmiş kapsam snapshot’ı korunmalı.

### H-02 — Operation ve task ayrımı yok; checkbox’lar no-op

Prototype checkbox’ları (`prototype/index.html:499`) `name`, `id`, task ID veya operation ID taşımıyor. `change` listener’ı yok; işaretleme `state.jobs` içine yazılmıyor ve activity/audit üretmiyor. Backend’te `project_operation` ile `editor_task` ayrı tablolar (`backend/001_core.sql:111-147`); görev tamamlanması operation/review/teslim kabulü değildir (`agent_notes/02-editorial-model.md:134-147`).

Öneri: `OperationPlan` ve `TaskList` bileşenlerini ayırın. Her task satırı task status, assignee, progress, estimate, blocker, input/output sürümleri ve DoD ile çalışsın; yalnız izinli task alanları mutation’a gitsin.

### H-03 — FileVersion zinciri tamamen eksik

`prototype/index.html` içinde dosya listesi, sürüm numarası, kaynak/çalışma/track changes/clean copy/proof/delivery etiketi, scan status, checksum veya seçili review/teslim sürümü yok. `backend/001_core.sql:95-109` ve `agent_notes/next-03-editorial-slice.md:126-159` dosyayı değişmez sürüm ve güvenli erişim metadata’sı olarak tanımlıyor.

Öneri: Detayda `FileVersionList` ekleyin. `preview`, `download`, `selectForReview`, `selectForDelivery` ayrı eylemler olmalı. `scanStatus !== clean` sürüm review/teslim seçicisinde disabled görünmeli; ham storage URL’si UI state’ine girmemeli.

### H-04 — QualityCheck ve Review ekranı/işlemi yok

`prototype/index.html:496-500` içinde `Kontrol` ifadesi yalnız genel açıklama ve checkbox olarak geçiyor; required quality item, evidence file version, checkedBy, review status/decision/note, reviewer kimliği ve separation-of-duty gösterilmiyor. Backend `quality_check` ve `review` tablolarını ayrı tutuyor (`backend/001_core.sql:150-176`).

Öneri: `QualityChecklist` zorunlu/opsiyonel maddeleri ve kanıt sürümlerini göstermeli. `ReviewDecisionPanel` seçili FileVersion, reviewer, SoD sonucu, kalite özeti, karar ve gerekçe alanını göstermeli. Reviewer üreticiyle aynıysa karar eylemi server tarafından engellenmeli.

### H-05 — Revizyon ve teslim zinciri status etiketi seviyesinde kalıyor

`prototype/index.html:411`, `590-600` “Revizyonda” ve “Tamamlandı” düz string/status değerleri. `RevisionRound` için tur numarası, kaynak review, kapsam snapshot’ı, input/output dosyaları ve hak tüketimi; `DeliveryEvent` için seçili sürüm, alıcı, kanal, gönderim/ack/accept durumu yok (`backend/002_calendar_workshop_delivery.sql:15-85`; `agent_notes/next-03-editorial-slice.md:195-238`).

Öneri: `changes_requested` kararı RevisionRound oluşturmayı veya mevcut tura bağlanmayı zorunlu kılsın. `DeliveryReadiness` eksik kapıları listelesin; `DeliveryComposer` yalnız `DeliveryEvent.ready` olduğunda gönderimi açsın. Gönderim sonrası immutable event özeti ve audit ID gösterilsin.

### H-06 — UI status sözlüğü backend statülerini düzleştiriyor

`statusClassMap` (`prototype/index.html:590`) beş genel etikete sahip. Backend’te proje, hizmet, operation, task, review ve quality için ayrı enum’lar var (`backend/001_core.sql:10-21`). `Kontrolde`, `Revizyonda`, `Tamamlandı` hangi varlığın hangi geçişi olduğu belirtilmeden tek select’te değişiyor.

Öneri: Status control’leri varlık seviyesine ayırın: task status, operation status, service status, review decision, quality result, delivery status. Kullanıcıya yerel UI etiketi gösterilebilir; mutation payload’ı yalnız kanonik enum ve transition ID içermeli.

### H-07 — Hizmetler arası dependency graph ve gerçek blocker kapısı yok

`jobItems()` faz sırası veriyor; ancak `OperationDependency` tablosu (`backend/002_calendar_workshop_delivery.sql:1-13`) ve model kararı (`agent_notes/02-editorial-model.md:231-248`) gerçek finish-to-start/finish-to-finish bağımlılığını şart koşuyor. Prototype’ta sonraki hizmet, önceki operation tamamlanmadan açılmıyor; döngü veya dependency ihlali de gösterilmiyor.

Öneri: Operation planı dependency graph/liste olarak gösterilsin. Bağımlılık ihlalinde transition reddedilsin ve hangi operation’ın beklediği açıklansın. `sequence` yalnız varsayılan görüntüleme sırası olarak kullanılmalı.

### H-08 — Audit ve aktivite zinciri operasyon kararlarını kanıtlamıyor

Prototype `state.activities` içine sınırlı metin ekliyor (`prototype/index.html:614-616`); status, dosya, kalite, review, revizyon ve teslim olaylarının actor/resource/version/before/after/reason bilgisi yok. Backend `audit_event` append-only tasarlanmış (`backend/001_core.sql:171-182`, `backend/POLICY-SPEC.md:1-18`).

Öneri: `ActivityTimeline` kullanıcı dostu özet, `AuditTimeline` ise policy/audit ID, actor, resource, version ve gerekçe ile ayrı gösterilsin. Reddedilen mutation da denial audit üretmeli.

## Medium

### M-01 — Detail loader için loading/empty/error/permission/conflict matrisi zincire bağlanmamış

Önceki UI retestinde route-level empty/not-found ve permission mesajları eklendi; ancak gerçek API response’ları yok. `agent_notes/next-03-editorial-slice.md:539-594` loader sözleşmesi `loading`, `empty`, `error`, `forbidden`, `not_found`, `conflict` durumlarını detail projection’a bağlamayı istiyor. Prototype’ta FileVersion yok, bu yüzden “dosya yok”, “scan bekliyor”, “review kapısı eksik” gibi eylemli boş durumlar da yok.

Öneri: Her alt kaynak için bağımsız state tutun; tüm detail’in tek hata nedeniyle çökmesi yerine dosya/quality/review/delivery panelleri kendi retry ve permission state’ini gösterebilsin.

### M-02 — DoR/DoD görünür değil

Detayda “Çalışma kontrolü” üç sabit cümleye indirgenmiş (`prototype/index.html:499`). Hizmete göre DoD, expected deliverable, kalite şablonu, kanıt ve tamamlanma notu görünmüyor. `agent_notes/02-editorial-model.md:250-269` DoD’yi quality/deliverable/review kapılarıyla tanımlıyor.

Öneri: Operation bazında “Başlamak için”, “Tamamlamak için”, “Review’a göndermek için”, “Teslime hazır olmak için” checklist’leri üretin; her madde data ID, required flag, evidence ve actor/time ile görünür olsun.

### M-03 — UI/DB alan eşlemesi ve canonical ID/version taşınmıyor

`job.id` sayısal fixture; backend bütün kaynaklarda UUID ve version kullanıyor. `job.owner`, `job.due`, `job.status`, `job.progress` alanlarının hangi `ProjectService`, `ProjectOperation` veya `EditorTask` alanına karşılık geldiği adapter sözleşmesiyle belgelenmemiş. Yeni işte `Date.now()` ID üretimi (`prototype/index.html:621`) bu ayrımı daha da pekiştiriyor.

Öneri: Ayrı DTO/adapter mapping dokümanı kilitleyin. UI her mutation’da `resourceId`, `resourceType`, `version` ve `allowedActions` kullanmalı; istemci ID üretmemeli.

### M-04 — Progress ve sayaçlar kanonik alt kaynaklardan türetilmiyor

Dashboard/list/detail progress `job.progress` üzerinden çalışıyor; operation/task/quality/review/delivery durumları hesaba katılmıyor. Dört hizmetli proje için tek yüzde, hangi hizmetin gerçekten tamamlandığını veya hangi kapının beklediğini ayırt etmiyor.

Öneri: Progress projection’ı operation/task completion ve açık blocker’lardan türetin. Quality/review/delivery kapıları ayrı sayaç olarak gösterilsin; proje yüzdesi bu kararların yerine geçmesin.

### M-05 — Service-specific operation template ve bağımlı teslim listesi yok

Her seçili hizmetin farklı operation/DoD/teslim şablonu olmalı (`agent_notes/02-editorial-model.md:193-229`). Prototype bütün hizmetleri aynı `phase` modeline sokuyor. Bu, gelişim editörlüğü, redaksiyon, son okuma ve yayına hazırlığın farklı kalite ve teslim ihtiyaçlarını kaybettiriyor.

Öneri: Katalog item’ı `workflow_template_version`, operation template, required quality set ve DeliverableDefinition ile yükleyin; ProjectService kabulünde snapshot’layın.

## Low

### L-01 — Tek satırlık HTML template’leri kanonik bileşen sınırlarını gizliyor

`jobDetail()` içinde service rail, tabs, checklist, side card ve activity aynı uzun template içinde (`prototype/index.html:499-500`). Bu, her zincir halkasına ayrı loading/error/permission state eklemeyi ve test etmeyi zorlaştırıyor.

Öneri: `ProjectContextHeader`, `ServiceScopeCard`, `OperationPlan`, `TaskList`, `FileVersionList`, `QualityChecklist`, `ReviewDecisionPanel`, `RevisionRoundPanel`, `DeliveryReadiness` ve `AuditTimeline` ayrı bileşen sözleşmeleri olarak ayrılmalı.

### L-02 — Contract test fikstürü ve sentetik zincir örneği yok

Backend migration’larında tablolar var; ancak dört hizmetli tek proje üzerinde en az iki operation, iki task, iki dosya sürümü, zorunlu kalite maddesi, farklı reviewer, revision ve delivery event içeren çalıştırılabilir fixture/test yok. Bu olmadan UI’nin zinciri gerçekten taşıdığı doğrulanamaz.

## Definition of Ready (DoR)

Editoryal zincir işi başlamadan önce aşağıdakiler kilitli olmalı:

1. Kanonik isim ve ilişki: `Work → Project → ProjectService → ProjectOperation → EditorTask`.
2. Her hizmet için catalog snapshot, sequence, owner, reviewer policy, committed due, data class ve workflow template version.
3. Her operation için type/code, dependency, assignee, input/output FileVersion, required deliverable ve quality set.
4. Task’ın izinli mutation alanları: status, progress, estimate, blocker, completion note ve izinli output referansı.
5. FileVersion erişim/scan/immutable/version sözleşmesi; ham storage URL’si yasak.
6. QualityCheck, Review, RevisionRound ve DeliveryEvent status/transition tabloları; reviewer ile üretici SoD kuralı.
7. `allowedActions`, `visibleFields`, `redaction`, `version` içeren detail DTO’su.
8. `loading`, `empty`, `error`, `401`, `403`, `404`, `409`, validation ve retry response matrisi.
9. Gerçek API endpoint/action listesi, field whitelist’i, audit event sözleşmesi ve negatif yetki test fikstürü.
10. 4 hizmetli sentetik proje: en az bir blocker, bir clean olmayan dosya, bir quality fail, bir changes requested review ve bir teslim edilebilir hizmet.

## Definition of Done (DoD)

1. Yeni iş → çoklu ProjectService → detail loader akışı gerçek API ve kalıcı veriyle çalışıyor.
2. Detail ekranı her hizmetin operation/task/file/quality/review/revision/delivery alt kaynaklarını ayrı gösteriyor.
3. Üretici task’ı tamamlayabiliyor; bu işlem operation/review/teslimi otomatik kabul etmiyor.
4. `scanStatus !== clean` dosya review/teslim için seçilemiyor.
5. Zorunlu QualityCheck maddeleri kanıtlı `pass` olmadan review approve veya delivery ready oluşmuyor.
6. Reviewer üreticiden bağımsız; SoD ihlali UI ve API’de reddediliyor.
7. `changes_requested` sonucu RevisionRound açıyor/bağlıyor; kapsam ve revizyon hakkı snapshot’lanıyor.
8. Teslim yalnız seçili FileVersion + doğrulanmış recipient/channel + tüm kapılar hazır olduğunda gönderilebiliyor.
9. Her mutation success/error/denial/conflict olarak audit’e yazılıyor; yenileme sonrası aynı projection geri geliyor.
10. `loading`, `empty`, `error`, `permission`, `conflict`, `unsaved` ve retry state’leri her alt panelde test edilmiş.
11. Klavye erişimi, gerçek link/tab/dialog semantiği, focus ring ve `aria-live` geri bildirimleri doğrulanmış.
12. Playwright/persona testleri: owner, farklı editör, lead/reviewer ve admin için pozitif/negatif akışları geçiyor; console error 0.

## Sıralı görev listesi

1. **Contract freeze:** DTO, enum/transition, field whitelist, `allowedActions`, version ve audit sözleşmesini kilitle.
2. **Runtime foundation:** PostgreSQL migration runner, Drizzle schema, session/workspace policy ve default-deny Route Handler sınırını kur.
3. **Project detail loader:** Project + ProjectService + safe projection + loading/empty/error/permission/conflict state’lerini bağla.
4. **Service/operation/task:** Hizmet kartını gerçek snapshot’a; operation planını dependency ve DoD’ye; task listesini izinli mutation’a bağla.
5. **FileVersion:** upload/version/scan/preview/download/select-for-review/select-for-delivery akışlarını policy ve audit ile ekle.
6. **Quality/review:** QualityChecklist ve bağımsız ReviewDecisionPanel; clean file, required checks ve SoD transition guard’larını uygula.
7. **Revision:** `changes_requested` → RevisionRound; scope/allowance/input/output sürümleri ve hak takibi.
8. **Delivery:** DeliverableDefinition + DeliveryReadiness + DeliveryEvent; recipient/channel/ack/audit ve immutable event özeti.
9. **Derived views:** Dashboard/list/detail progress, sayaç ve activity’yi aynı canonical projection’dan üret.
10. **Retest:** dört hizmetli sentetik zincirle owner, başka editör, reviewer ve admin persona testlerini; 401/403/404/409, quality fail, clean olmayan dosya ve refresh sonrası kalıcılığı doğrula.

## Son karar

**Editoryal operasyon zinciri tamamlanmamış; tam zincir release’i NO-GO.** Mevcut prototype yalnız iş başlığı, hizmet adı/fazı, genel progress, not ve aktivite kabuğunu gösteriyor. `FileVersion → QualityCheck → independent Review → RevisionRound → DeliveryEvent` kapıları ve bunların API/policy/audit karşılıkları yok. İlk kabul edilebilir hedef, tek bir dört-hizmetli sentetik projeyi yukarıdaki zincirin tamamından geçirip her kararı kalıcı, yetkili, audit’li ve yenileme sonrası tutarlı biçimde göstermek olmalı.

