# Editör Bakış — Cycle 2 baş editör/reviewer retest

**Ajan:** Tester 03 — baş editör / bağımsız reviewer persona  
**Tarih:** 16 Aralık 2026  
**Karşılaştırılan yüzeyler:** `prototype/index.html` içinde `#/isler/6`, `#/isler/2`, `#/isler` yeni iş modalı ve iş detayındaki `Durumu değiştir`; `backend/001_core.sql`; `backend/POLICY-SPEC.md`.  
**Sınır:** Yalnız retest ve sözleşme karşılaştırması. Ortak dosyalara ve koda dokunulmadı.

## Kısa retest hükmü

Frontend hâlâ backend/policy sözleşmesinin yalnız görsel kabuğunu temsil ediyor. `#/isler/6` ve `#/isler/2` aynı genel detay yüzeyini kullanıyor; `ProjectService → ProjectOperation → EditorTask → FileVersion → QualityCheck → Review → Revision → Delivery` ayrımı route veya state olarak yok. `Durumu değiştir` gerçek modal açmıyor. Yeni iş modalı ise backend’in workspace/project/service snapshot ve reviewer ayrımını kurmadan tek bir `owner` seçip doğrudan fixture’a iş ekliyor.

**Release sonucu:** Cycle 2 retest geçmedi. UI, `POLICY-SPEC.md` default-deny ve field-whitelist kararlarını kanıtlamıyor; SQL çekirdeği de UI’nin beklediği teslim/revizyon/bağımlılık sözleşmesini henüz taşımıyor.

## Kanonik referans özeti

- `backend/001_core.sql`: `project`, `project_service`, `project_operation`, `editor_task`, `file_version`, `review`, `quality_check`, `audit_event` tabloları ve ayrı enum’lar var.
- `backend/POLICY-SPEC.md` §1–§3: karar kapsamı `workspace + identity + role + relation + dataClass + action + field + transition`; default deny; UI buton gizleme güvenlik değildir; editör PATCH whitelist’i daraltılmıştır.
- `backend/POLICY-SPEC.md` §4–§5: ekip takvimi/atölye güvenli projection, IDOR, mass assignment, SoD, pasif kullanıcı ve conflict negatif testleri zorunludur.

## Bulgular

### C2-01 — `/isler/6` ve `/isler/2` kanonik status katmanlarını tek serbest etiket altında birleştiriyor

- **Route:** `#/isler/6`, `#/isler/2`
- **Yeniden üretim:** `Kayıp Zaman Atlası` detayını aç; üstte `Devam ediyor`, hizmet kartında `Aktif` gör. Ardından `Bir Şehrin Notları` detayını aç; üstte `Kontrolde`, hizmet kartında `Aktif` gör.
- **Beklenen:** Proje status’u, `ProjectService.status`, `ProjectOperation.status`, `EditorTask.status` ve `Review.status` ayrı gösterilmeli. `Kontrolde` gibi UI etiketi, enum ve hangi nesneye ait olduğu ile açıklanmalı.
- **Gerçekleşen:** Tek iş status’u ve hizmet kartında `Aktif/Sırada` bulunuyor. `Devam ediyor`, `Kontrolde`, `Revizyonda`, `Tamamlandı` backend’in ayrı project/service/operation/task/review enum’larına bağlanmıyor. `#/isler/6` için “Yayına hazırlık” bir hizmet adı olarak görünüyor; brief/teslim item/operation/quality checkpoint ayrımı yok.
- **Önem:** **Blocker** — yanlış status, yanlış sonraki adım ve yanlış teslim kapısı üretir.
- **Düzeltme:** UI label’larını typed status projection’dan türet; her status yanında `entityType` ve `nextAllowedTransitions` taşı. Proje `completed` ile review `approved` veya teslim `sent` aynı state olmasın.
- **Kabul testi:** Aynı proje için project/service/operation/task/review status’ları ayrı render edilir. `Kontrolde` görünen kayıt hangi review/operation’a bağlı olduğunu gösterir; geçiş yalnız ilgili enum whitelist’inden yapılır.
- **İlgili sözleşme:** `backend/001_core.sql` enum’ları `project_status`, `project_service_status`, `operation_status`, `task_status`, `review_status`; `backend/POLICY-SPEC.md` §1 ve §3; `agent_notes/02-editorial-model.md` §5.

### C2-02 — Başka editörün işi ID ile açılıyor; default-deny ve admin/manager sınırı uygulanmıyor

- **Route:** `#/isler/2`
- **Yeniden üretim:** Ekrandaki `Ömer B. · Yönetici` oturumunda doğrudan `#/isler/2` aç; iş sahibi olarak `Ali Demir` görünürken `Düzenle`, `Durumu değiştir`, `Notlar` ve `＋ Not ekle` kontrollerini incele.
- **Beklenen:** `backend/POLICY-SPEC.md` §1–§2’ye göre karar workspace + identity + role + relation + dataClass + action + field + transition bileşimiyle verilmelidir. Yönetici sırf rolü nedeniyle manuscript/private note tam içeriğine erişmemeli; erişim yoksa safe denial/404 ve denial audit oluşmalıdır.
- **Gerçekleşen:** Tahmin edilebilir ID, Ali’nin işini doğrudan açıyor. UI düzenleme/durum butonlarını ve özel not alanını gösteriyor; sahiplik banner’ı yalnız metin, `PolicyDecision` sonucu yok. `#/isler/6` Merve’ye ait işte de aynı yüzey var.
- **Önem:** **Critical** — IDOR ve yetkisiz tam proje/özel not erişimi riski.
- **Düzeltme:** Route loader önce policy kararı almalı; safe projection dışında veri render edilmemeli. `allowedActions` olmadan buton üretilmemeli, fakat gerçek güvenlik backend policy/handler’da da zorunlu kalmalı. Yönetici için metadata/grant ile manuscript/private note ayrılmalı.
- **Kabul testi:** Editör A, B’nin ID’sini bilse bile proje içeriği ve mutation endpoint’i reddedilir; güvenli yok sonucu başka projenin varlığını doğrulamaz; denial `audit_event.allowed=false` ile kaydolur. Baş editör yalnız atanmış workspace/project scope içinde reviewer/atama kararı görebilir.
- **İlgili sözleşme:** `backend/POLICY-SPEC.md` §1–§2 ve §5 negatif test 1, 3, 4; `backend/001_core.sql` `workspace_membership`, `data_class`, `audit_event`.

### C2-03 — Yeni iş modalı Project/Service sözleşmesini ve reviewer ayrımını kurmuyor

- **Route:** `#/isler` → `＋ Yeni iş`
- **Yeniden üretim:** Yeni iş modalını aç; hizmet listesini, `Sorumlu editör` alanını ve form gönderiminden sonra oluşan satırı incele.
- **Beklenen:** İş oluşturma, workspace/work/project kimliği, müşteri/yazar, data class, kabul edilmiş scope snapshot’ı, katalog sürümü, her ProjectService için owner/reviewer, service-level deadline, deliverable ve workflow template seçimini kurmalı. Eğitim/program kalemleri ayrı domain akışına gitmeli.
- **Gerçekleşen:** Modal yalnız iş adı, yazar/müşteri, tek `Sorumlu editör`, düz checkbox hizmet listesi, tek teslim tarihi ve açıklama alıyor. İlk iki hizmet varsayılan seçili; domain başlıkları yok; her hizmet için owner/reviewer/sıra/bağımlılık/teslim kalemi yok. Gönderim fixture’a `status: 'Planlandı'`, tek `service` ve `items` dizisi ekliyor; `project_service`, `project_operation`, `editor_task`, `catalog_snapshot`, workspace ve reviewer kaydı yok.
- **Önem:** **High** — yeni kayıt backend çekirdeğine taşınamaz; scope ve bağımsız review baştan kaybolur.
- **Düzeltme:** Modalı adımlı akış yap: workspace/Work → Project → domain/katalog snapshot → ProjectService başına kapsam/owner/reviewer/deadline → operation template/dependency → deliverable. `editor` ile `lead reviewer` alanlarını ayır; seçili hizmetleri default olarak işaretleme.
- **Kabul testi:** Her seçili hizmet ayrı ProjectService snapshot’ı üretir; katalog version ve data class saklanır; owner/reviewer ayrılığı doğrulanır; eğitim kalemi editorial manuscript formuna sessizce karışmaz; oluşturma sonrası detay route’u gerçek service/operation/task projection gösterir.
- **İlgili sözleşme:** `backend/001_core.sql` `work`, `project`, `service_catalog_item`, `project_service`; `backend/POLICY-SPEC.md` §3 proje hizmeti whitelist’i; `agent_notes/02-editorial-model.md` §2–§4.

### C2-04 — `Durumu değiştir` gerçek durum modalı değil; transition guard, gerekçe ve audit yok

- **Route:** `#/isler/2` → `Durumu değiştir`
- **Yeniden üretim:** `Bir Şehrin Notları` detayını aç ve `Durumu değiştir` butonuna tıkla.
- **Beklenen:** Eylem, mevcut entity/status’a göre izinli geçişleri, önkoşulları, dependency/review durumunu, gerekçe alanını ve policy kararını gösteren bir modal/panel açmalı. Mutation sonrası typed status, version/etag ve audit dönmeli.
- **Gerçekleşen:** Buton odak alıyor, ancak modal/panel, geçiş listesi veya hata yok; status değişmiyor. `Kontrolde` status’unu hangi backend entity’sine yazacağı belli değil. `blocked`, `waiting_for_input`, `internal_review`, `client_review`, `approved`, `delivered` gibi kanonik geçişler UI’da yok.
- **Önem:** **Blocker** — review/teslim kapıları bypass edilebilir veya hiç işletilemez.
- **Düzeltme:** `TransitionModal` yalnız backend’den gelen `allowedTransitions` ile çizilmeli. Her seçenek hedef entity, önkoşul, reason, confirmation, conflict token ve audit sonucu taşımalı. Project status ile service/operation status ayrı aksiyonlar olmalı.
- **Kabul testi:** `in_progress → internal_review` ancak gerekli görev/sürüm koşullarıyla açılır; `approved → delivered` review ve deliverable olmadan reddedilir; geçersiz geçiş UI ve backend’de reddedilir; ret gerekçesi audit’e girer.
- **İlgili sözleşme:** `backend/001_core.sql` status enum’ları; `backend/POLICY-SPEC.md` §1 ve §3; `agent_notes/next-03-editorial-slice.md` §3–§4.

### C2-05 — Dosya sürümü ve kalite/review akışı SQL’de kısmen var, UI’da hiç yok; tablo ilişkileri de yetersiz

- **Route:** `#/isler/6`, `#/isler/2`
- **Yeniden üretim:** Her iki detayda `Dosyalar`, sürüm yükleme/seçme, `Kalite/Kontrol`, reviewer atama, quality checklist veya review kararı arayın.
- **Beklenen:** `FileVersion` seçimi operation/review/delivery ile bağlanmalı; clean scan olmayan dosya seçilememeli; `quality_check` maddeleri kanıtla tamamlanmalı; `review` belirli sürüme ve operation’a bağlanmalı.
- **Gerçekleşen:** UI’da dosya sekmesi, yükleme, sürüm, scan, quality checklist veya review paneli yok. SQL’de `file_version` yalnız `work_id` taşıyor; `version_number`, label, project/service/operation linki, access class, preview/download audit bağı yok. `project_operation` yalnız tek `input_file_version_id` ve tek `output_file_version_id` taşıyor. `review` içinde `file_version_id`, decision enum, checked quality kanıtları ve decided_at yok. `quality_check` içinde evidence/note yok.
- **Önem:** **Critical** — reviewer hangi sürümü ve hangi kanıtı onayladığını belirleyemez.
- **Düzeltme:** FileVersion’ı immutable sürüm nesnesi yap; project/service/operation ilişkileri ve access/scan metadata ekle. Review belirli FileVersion’a bağlansın; quality check kanıt ve karar zamanı taşısın. UI route’ları `/dosyalar` ve `/kontrol` olarak ayır.
- **Kabul testi:** Sürüm 3 clean scan ve operation output olarak seçilmeden review açılamaz; review kararı sürüm ID’siyle saklanır; yeni sürüm, eski approved kararı geçersizleştirip yeni review gerektirir; quarantine/rejected sürüm teslim seçicisinde kullanılamaz.
- **İlgili sözleşme:** `backend/001_core.sql` `file_version`, `project_operation`, `review`, `quality_check`; `backend/POLICY-SPEC.md` §2–§5; `agent_notes/next-03-editorial-slice.md` §2.4–§2.5.

### C2-06 — Revizyon, teslim ve bağımlılık nesneleri frontend/SQL çekirdeğinde yok

- **Route:** `#/isler/6` → `Notlar/Geçmiş` ve hizmet kartı; ayrıca beklenen `/revizyonlar`, `/teslimatlar` alt rotaları
- **Yeniden üretim:** Yayına hazırlık işinde revizyon turu, expected deliverable, teslim alıcısı/kanalı, review sonrası tekrar turu veya operation dependency ara.
- **Beklenen:** `RevisionRound`, `DeliverableDefinition`, `DeliveryEvent` ve `OperationDependency` ayrı route/state olmalı. Zorunlu review tamamlanmadan teslim `ready/sent` olmamalı; sert bağımlılık çözülmeden successor operation başlamamalı.
- **Gerçekleşen:** UI’da yalnız genel görev checkbox’ları ve “Kontrol ve teslim notu oluşturuldu” birleşik satırı var. SQL’de revision, deliverable, delivery veya dependency tablosu yok. `project_service` ve `project_operation` status enum’larında `delivered` bulunsa da gönderilen dosya, alıcı, kanal, zaman, kabul/reddet kararı ve dependency kaydı tutulacak model yok.
- **Önem:** **Critical** — “review edildi”, “müşteriye gönderildi” ve “bağımlı iş hazır” ayrımları kanıtlanamaz.
- **Düzeltme:** Teslimi status etiketi değil `DeliveryEvent` yap; beklenen çıktı ile gönderilmiş olayını ayır. RevisionRound ve OperationDependency migration sözleşmesine eklenmeli; UI’da `/revizyonlar`, `/teslimatlar`, `/plan` route’ları açılmalı.
- **Kabul testi:** `changes_requested` revizyon turu açmadan approved olamaz; review approved olmadan DeliveryReadiness blocked kalır; teslim seçilen FileVersion/recipient/channel ile audit’e girer; hard dependency çözülmeden successor transition reddedilir.
- **İlgili sözleşme:** `backend/001_core.sql` mevcut `delivered` enum’larının eksik veri modeline rağmen kullanılması; `agent_notes/02-editorial-model.md` §7–§9; `agent_notes/next-03-editorial-slice.md` §2.6–§2.7 ve §4.

### C2-07 — Reviewer/SoD policy SQL’de kısmen korunuyor, UI’da reviewer yok

- **Route:** `#/isler/2`, `#/isler/6`, `#/isler` → `Yeni iş`
- **Yeniden üretim:** Herhangi bir iş detayında reviewer alanı, review atama veya karar paneli arayın; yeni işte yalnız `Sorumlu editör` seçin.
- **Beklenen:** `project_service.reviewer_id`, `project_operation.reviewer_id` ve `review.reviewer_id` ayrı görünmeli. Üretici ile reviewer aynı kişiyse UI daha form gönderilmeden `separation_of_duty` engeli göstermeli; backend constraint/policy sonucu da görünür olmalı.
- **Gerçekleşen:** UI yalnız proje/iş sorumlusunu gösteriyor; reviewer alanı ve atama eylemi yok. `Kontrolde` etiketi Ali’nin işi için görünse de reviewer kim, hangi sürümü inceliyor, karar ne veya üretici-reviewer ayrılığı geçerli mi bilinmiyor. Yeni iş modalı üretici owner ile açılıyor; reviewer üretmiyor.
- **Önem:** **Critical** — kalite kararı üretenden bağımsız verilemiyor; “kontrolde” etiketi sahte güven yaratıyor.
- **Düzeltme:** Reviewer policy’yi hizmet/katalog snapshot’ından türet; `ReviewAssignment` paneli, SoD sonucu ve gerekçe göster. Üretici kendisini seçerse policy error; waiver varsa yetkili, süre ve gerekçe zorunlu.
- **Kabul testi:** Owner/reviewer aynı ID olamaz; `requested_by <> reviewer_id` constraint’i UI’da anlaşılır hata olarak görünür. Reviewer yalnız atanmış operation/file version’ı görür ve kararı audit’e girer.
- **İlgili sözleşme:** `backend/001_core.sql` `project_service`/`project_operation` reviewer check’leri ve `review` `requested_by <> reviewer_id`; `backend/POLICY-SPEC.md` §2 ve negatif test 5.

### C2-08 — `Geçmiş` audit_event sözleşmesini göstermiyor; SQL audit alanları da policy’nin tamamını taşımıyor

- **Route:** `#/isler/2` → `Geçmiş`
- **Yeniden üretim:** Geçmiş sekmesini aç ve olayları proje/iş ile karşılaştır; yeni iş, status, reviewer, dosya veya ret olayı üretmeyi dene.
- **Beklenen:** Kullanıcı aktivitesi ile güvenlik audit’i ayrı olmalı. `audit_event`/audit projection actor, effective actor, target, action, allowed, denial reason, changed fields, correlation/request ID, grant/break-glass ve güvenli before/after değerlerini göstermeli.
- **Gerçekleşen:** `Geçmiş` Zeynep/Ali/Merve’nin farklı işlerdeki üç genel hareketini aynı listede gösteriyor; açılan `Bir Şehrin Notları` ile ilişki yok. UI mutation üretmediği için status/reviewer/file/review/delivery ve denial olayları yok. SQL `audit_event` actor/action/resource/allowed/reason/before/after içeriyor; fakat correlation/request, effective actor, session/device, grant ID ve changed fields ayrı sözleşme olarak yok.
- **Önem:** **High** — kalite kararı ve yetkisiz erişim denemesi denetlenemez; frontend’in audit varmış gibi görünmesi yanıltıcı.
- **Düzeltme:** `ActivityTimeline` ve `AuditTimeline` ayır; proje geçmişini target/resource filtresiyle yükle. SQL/contract’a effective actor, correlation ID, grant, changed fields ve denial reason standardını ekle; audit append-only kalmalı.
- **Kabul testi:** Her geçerli/ret mutation tek ilgili audit event üretir; audit filtreleri proje/operation/file/review ile eşleşir; audit satırı app rolüyle silinemez/güncellenemez; denial audit veri sızdırmadan görünür.
- **İlgili sözleşme:** `backend/001_core.sql` `audit_event`; `backend/POLICY-SPEC.md` §1 ve §5; `agent_notes/05-quality-security-plan.md` §2.6.

### C2-09 — Editör filtresi ve atama yüzeyi backend owner/assignee modeline bağlı değil

- **Route:** `#/isler`, `#/ekip`, `#/isler/6`
- **Yeniden üretim:** İşler ekranında `Tüm editörler → Ali Demir` seç; sonucu kontrol et. Ekip ekranında `＋ Editör ekle` ve iş detayında `Düzenle` eylemlerini dene.
- **Beklenen:** Filter `project_service.owner_id`, operation assignee ve task assignee projection’ını açık kapsamla süzmeli. Baş editör atama yapabilmeli; normal editör owner/reviewer alanlarına PATCH gönderememeli.
- **Gerçekleşen:** Ali seçilse de Zeynep/Merve işleri tabloda kalıyor; sonuç sayısı değişmiyor. `＋ Editör ekle` ve `Düzenle` eylemleri akış açmıyor. UI yalnız genel iş sahibi gösteriyor; `project_service.owner_id`, `project_operation.assignee_id` ve `editor_task.assignee_id` ayrımı yok.
- **Önem:** **High** — baş editör kapasite ve atama kararı veremiyor; filter sonucu yanlış güvenilirlikte.
- **Düzeltme:** Filter parametresinin hangi relation’ı süzdüğünü açıkça adlandır; service/operation/task owner facet’leri gerekiyorsa ayrı filtrele. Atama panelini policy + capacity + SoD ile bağla; frontend payload’dan yasak alanları çıkar.
- **Kabul testi:** `Ali Demir` filtresi seçilen relation’a göre doğru sonucu verir; assignment mutation audit üretir; owner editör başkasının assignee/reviewer alanını değiştiremez; baş editör yalnız yetkili scope içinde atama yapabilir.
- **İlgili sözleşme:** `backend/001_core.sql` `project_service.owner_id`, `project_operation.assignee_id`, `editor_task.assignee_id`; `backend/POLICY-SPEC.md` §2–§3; `agent_notes/04-frontend-review.md` backlog H-07.

### C2-10 — Modal route değişiminde açık kalıyor ve yeni kayıt sayaçları kanonik query’den türemiyor

- **Route:** `#/isler` → `Yeni iş` → `#/isler/2`
- **Yeniden üretim:** Yeni iş modalını aç; modal açıkken hash üzerinden başka iş detayına git; sonra modalı kapatıp yeni fixture işinin listede görünümünü kontrol et.
- **Beklenen:** Route değişiminde modal state’i güvenli şekilde kapanmalı veya yeni route’a ait modal bağlamı açıkça korunmalı. Liste, sidebar rozetleri ve filtre sayaçları aynı kaynaktan türemeli.
- **Gerçekleşen:** Modal route değişiminden sonra `#/isler/2` üzerinde açık kalıyor; içerik eski liste bağlamına ait. Yeni fixture işinden sonra tablo `7 iş gösteriliyor` derken sidebar `6`, `Tümü 6` ve diğer sayaçlar eski kalıyor.
- **Önem:** **Medium/High** — yanlış bağlamda mutation ve eksik operasyon kuyruğu algısı oluşturur.
- **Düzeltme:** Modal’ı route lifecycle’a bağla; route değişiminde unmount/close ve focus restore yap. `counts` ve listeler tek derived query/selectors kaynağından gelsin.
- **Kabul testi:** Başka route’a geçince eski modal açılmaz; form context’i project ID ile uyuşmuyorsa render edilmez. Yeni iş/status/atama sonrası liste, rozet, filtre ve dashboard sayıları aynı değeri gösterir.
- **İlgili sözleşme:** `backend/001_core.sql` versioned project/service/task ilişkileri; `agent_notes/05-quality-security-plan.md` §2.3; `agent_notes/04-frontend-review.md` backlog M-05.

## Şema–UI uyum matrisi

| Kanonik ihtiyaç | SQL durumu | UI retest sonucu | Karar |
|---|---|---|---|
| Project / workspace / identity scope | Temel tablolar var | `/isler/:id` policy loader’ı yok | **Blocker** |
| ProjectService snapshot/owner/reviewer | Temel tablo ve owner/reviewer check var | Yeni modal tek owner; detay service kartı yalnız ad/status | **Blocker** |
| ProjectOperation / EditorTask | Tablolar ve enum’lar var | Tek genel görev checkbox’ları; operation ayrımı yok | **High** |
| FileVersion | Temel tablo var, service/operation/version/access alanları eksik | UI’da hiç yok | **Critical** |
| QualityCheck | Temel tablo var, evidence/note eksik | UI’da hiç yok | **Critical** |
| Review / SoD | Temel tablo ve `requested_by <> reviewer_id` var | Reviewer/decision/file version UI’da yok | **Critical** |
| RevisionRound | Yok | UI’da yok | **Critical** |
| DeliveryEvent | Yok | UI’da yok; `delivered` enum tek başına kalıyor | **Critical** |
| OperationDependency | Yok | UI’da sıra bağımlılık gibi duruyor | **Critical** |
| AuditEvent | Temel append-only niyeti var; metadata eksik | Generic global activity gösteriliyor | **High** |
| Calendar/assignment policy | Bu SQL diliminde tablo yok; policy metni var | Scope/assignment no-op veya yanlış filter | **High** |

## Retest kabul kararı

`/isler/6` ve `/isler/2` görsel olarak açılıyor; fakat bu “çalışan proje detayı” değildir. Yeni iş oluşturma kanonik ProjectService/Operation/Task zinciri üretmiyor, `Durumu değiştir` geçiş sözleşmesine bağlanmıyor, reviewer ve file version seçilmiyor, review/revision/delivery kararları yok ve policy default-deny route’a yansımıyor.

**Cycle 2 sonucu: RED.** Önce C2-02 ve C2-04 ile route/policy/status kapısı; sonra C2-03, C2-05, C2-06 ve C2-07 ile kanonik editorial slice; ardından C2-08–C2-10 audit, atama, takvim ve derived-count testleri uygulanmadan UI yayın/teslim kararı verilemez.
