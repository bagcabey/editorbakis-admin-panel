# Editör Bakış — Cycle 3 baş editör/reviewer retest

**Ajan:** Tester 03 — baş editör / bağımsız reviewer persona  
**Tarih:** 16 Aralık 2026  
**Kapsam:** İş detayında hizmet → görev → quality/review/delivery zinciri, status command ayrımı ve safe projection sınırları.  
**Karşılaştırma:** `prototype/index.html` güncel fixture/UI davranışı, `backend/001_core.sql`, `backend/POLICY-SPEC.md`.  
**Sınır:** Kod değiştirilmedi. Bu retest frontend fixture’ı ve statik backend sözleşmesiyle sınırlıdır; canlı route handler/integration testleri yoktur.

## Kısa hüküm

Önceki turdaki bazı yüzeysel düzeltmeler mevcut: `currentUser` tanımlı, `#/isler/6` Ömer’in sahibi olarak görünüyor, yeni iş modalı yalnız editoryal kalemleri listeliyor, status ve edit modalları ile owner filtresi eklenmiş, atölye ekip özeti redakte edilmiş.

Buna rağmen kanonik çalışma zinciri hâlâ yok. Hizmet kartı string dizisinden faz etiketi üretiyor; görevler hizmet/operasyon ilişkisi olmayan checkbox’lar; status command serbest etiket seçiyor; quality/review/delivery state’i bulunmuyor; safe projection yalnız yerel `job.owner === currentUser.name` kontrolüne indirgenmiş. **Cycle 3 sonucu: RED.**

## Bulgular

### C3-01 — Hizmet → operasyon → görev bağlamı hâlâ string/checkbox düzeyinde

- **Route:** `#/isler/6`, `#/isler/2`; karşılaştırma için çoklu hizmetli `#/isler/1`
- **Yeniden üretim:** İş detayında hizmet kartlarını ve `Görevler` sekmesini aç; görevin hangi hizmet/operation’a bağlı olduğunu, input/output dosyasını ve assignee/reviewer’ı bulmaya çalış.
- **Beklenen:** `ProjectService` seçilmiş kapsamı; `ProjectOperation` somut üretim/kontrol/teslim turunu; `EditorTask` tek kişinin işini göstermeli. Her görev hizmet ve operation ID’siyle bağlanmalı.
- **Gerçekleşen:** `job.items` yalnız string; `jobItems()` index’e göre `Aktif/Sırada/Planlandı` etiketi üretiyor. `Görevler` sekmesi her iş için aynı üç genel checkbox’ı render ediyor: “Dosyayı ve seçilen hizmet kapsamını incele”, “Editoryal notları işle”, “Teslim öncesi son kontrolü yap”. `#/isler/6` tek kartta, `#/isler/1` çoklu kartta aynı düz model kullanılıyor; operation, assignee, reviewer, input/output sürümü veya dependency yok.
- **Önem:** **Blocker** — baş editör hangi hizmetin hangi üretim/kontrol turunda olduğunu ve görevin gerçek owner’ını belirleyemez.
- **Düzeltme:** `ProjectService[]`, `ProjectOperation[]`, `EditorTask[]` ayrı projection olarak yüklenmeli. Task satırı `operationId/serviceId`, assignee, status, progress, blocker, input/output FileVersion ve izinli transition taşımadan gösterilmemeli.
- **Kabul testi:** Bir hizmet iki operation içerdiğinde görevler doğru operation altında gruplanır; bir hizmetin görevi tamamlanınca review/delivery otomatik tamamlanmaz; bağımlı operation çözülmeden successor task `ready/in_progress` olamaz.
- **İlgili sözleşme:** `backend/001_core.sql` `project_service`, `project_operation`, `editor_task`; `backend/POLICY-SPEC.md` §3; `agent_notes/next-03-editorial-slice.md` §2–§4.

### C3-02 — Status command var, fakat kanonik entity/transition/policy ayrımı yok

- **Route:** `#/isler/6` → `Durumu değiştir`; negatif karşılaştırma `#/isler/2` → aynı eylem
- **Yeniden üretim:** Ömer’in sahibi olduğu `Kayıp Zaman Atlası` işinde status modalını aç; `Devam ediyor` işini doğrudan `Tamamlandı` yap. Ali’nin sahibi olduğu `Bir Şehrin Notları` işinde aynı butona bas.
- **Beklenen:** Status command hangi entity’ye (`Project`, `ProjectService`, `ProjectOperation`, `EditorTask`, `Review`) uygulanacağını açıkça belirtmeli; backend’den gelen `allowedTransitions`, önkoşullar, gerekçe ve version/etag ile çalışmalı. Yetkisiz durumda status komutu ayrı safe denial vermeli.
- **Gerçekleşen:** Ömer’in işinde modal yalnız beş serbest UI etiketi sunuyor: `Planlandı`, `Devam ediyor`, `Kontrolde`, `Revizyonda`, `Tamamlandı`. Geçiş guard’ı yok; `Tamamlandı` seçimi yalnız `progress = 100` yapıp fixture’ı değiştiriyor. Görev, quality, review, FileVersion veya delivery önkoşulu kontrol edilmiyor. Ali’nin işinde `openStatusModal()` yetkisizliği ayrı status denial yerine `openJobEditModal(job)` çağırıyor ve “Salt okunur iş” mesajı gösteriyor.
- **Önem:** **Critical** — üretim tamamlandı etiketi, review onayı veya teslim kabulü gibi yanlış yorumlanabilir; geçişler backend enum’larına yazılmıyor.
- **Düzeltme:** `StatusCommand` tipini entity/status/target/version/reason/allowedTransitions ile tanımla. Project status ile service/operation/task/review status command’larını ayır. Yetkisiz status eylemi için `PolicyDecision.reasonCode` göster; edit modalına yönlendirme yapma.
- **Kabul testi:** `in_progress → completed` yalnız task için ve izinli alanlarla yapılır; service/operation `approved/delivered` ayrı kapılardır. `completed → delivered` review/quality/deliverable olmadan reddedilir. Her geçerli/ret command audit event üretir; conflict sessizce üzerine yazmaz.
- **İlgili sözleşme:** `backend/001_core.sql` `project_status`, `project_service_status`, `operation_status`, `task_status`, `review_status`; `backend/POLICY-SPEC.md` §1 ve §3; `agent_notes/next-03-editorial-slice.md` §3–§4.

### C3-03 — Review/quality/delivery zinciri hâlâ “çalışma kontrolü” metnine sıkışmış

- **Route:** `#/isler/6`, `#/isler/2` → `Özet` / `Görevler`
- **Yeniden üretim:** `Kontrol ve teslim notu oluşturuldu` checkbox’ını bul; seçili dosya sürümü, quality maddesi, reviewer kararı veya teslim alıcısı ile bağlantısını ara.
- **Beklenen:** `FileVersion → QualityCheck → Review → RevisionRound → DeliveryEvent` ayrı state ve route’lar olmalı. Review, belirli sürümü ve operation’ı onaylamalı; delivery yalnız approved sürümü alıcı/kanal ile göndermeli.
- **Gerçekleşen:** `job.progress === 100` ise “Kontrol ve teslim notu oluşturuldu” checkbox’ı işaretleniyor. Ayrı `Dosyalar`, `Kontrol`, `Revizyonlar`, `Teslimatlar` sekmesi yok. `review`, `quality_check` ve `file_version` tabloları SQL’de bulunmasına rağmen frontend bunları yüklemiyor veya bağlamıyor. `DeliveryEvent`/`RevisionRound` SQL’de de yok.
- **Önem:** **Critical** — tamamlandı ile yayın/teslim edilebilir kararı ayrıştırılamıyor.
- **Düzeltme:** Her kapıyı ayrı route/component yap: `/dosyalar`, `/kontrol`, `/revizyonlar`, `/teslimatlar`. `DeliveryReadiness` eksik kapıları açıkça listelemeli; tek checkbox hiçbir kanonik kararı temsil etmemeli.
- **Kabul testi:** Clean FileVersion seçilmeden quality/review başlatılamaz; zorunlu quality maddeleri pass olmadan review approve edilemez; `changes_requested` RevisionRound açar; approved sürüm ve alıcı/kanal olmadan DeliveryEvent sent olamaz.
- **İlgili sözleşme:** `backend/001_core.sql` `file_version`, `quality_check`, `review`; `backend/POLICY-SPEC.md` §5; `agent_notes/next-03-editorial-slice.md` §2.4–§2.7 ve §7.5–§7.9.

### C3-04 — Safe projection sınırı yalnız owner string’ine bağlı; role/workspace/dataClass/policy yok

- **Route:** `#/isler/2` ve `#/isler/6`
- **Yeniden üretim:** `Ömer B. · Yönetici` olarak Ali’nin `Bir Şehrin Notları` işini aç; ekranın title, author, description, service, due, owner, status, Notlar ve Geçmiş alanlarını kontrol et. Sonra Ömer sahibi `Kayıp Zaman Atlası` ile karşılaştır.
- **Beklenen:** `PolicyDecision` `workspace + identity + role + relation + dataClass + action + field + transition` üzerinden safe projection üretmeli. Yönetici rolü tek başına manuscript/private note tam erişimi vermemeli; ekip özetinde yalnız izinli metadata görünmeli.
- **Gerçekleşen:** Editlenebilirlik `canEditJob(job) => job.owner === currentUser.name` ile belirleniyor. `role`, workspace membership, `data_class`, project relation, grant veya action/field policy okunmuyor. Owner olmayan işte düzenleme checkbox’ları disable ediliyor ve özel not butonu salt okunura çevriliyor; fakat title/author/description, teslim, hizmet ve genel “Geçmiş” verisi yine render ediliyor. `PolicyDecision.visibleFields`, `redaction`, `auditRequired` karşılığı yok.
- **Önem:** **Critical** — UI kısmi gizlemeyi gerçek yetki enforcement gibi gösteriyor; hassas alan sınırı kanıtlanamıyor.
- **Düzeltme:** Route loader ilk adımda policy kararını almalı; `SafeProjectProjection` yalnız `visibleFields` ile oluşturulmalı. `canEditJob` kaldırılıp action bazlı decision kullanılmalı. Yönetici/baş editör için metadata, review ve restricted content grant’leri ayrı modellenmeli.
- **Kabul testi:** Yetkisiz kullanıcı DOM/response içinde private note, manuscript veya child-sensitive alan göremez; yalnız izinli güvenli özet alır. Admin break-glass olmadan tam içeriği açamaz. Erişim reddi 404/safe denial ve denial audit üretir.
- **İlgili sözleşme:** `backend/POLICY-SPEC.md` §1–§2 ve §4; `backend/001_core.sql` `data_class`, `workspace_membership`, `audit_event`.

### C3-05 — Yeni iş modalı görsel olarak iyileşmiş, fakat canonical Project/Service/Operation kaydı üretmiyor

- **Route:** `#/isler` → `＋ Yeni iş`
- **Yeniden üretim:** Modalı aç; yalnız editoryal hizmetlerin geldiğini ve ilk iki checkbox’ın seçili olduğunu kontrol et; formu gönderip oluşan iş detayına gir.
- **Beklenen:** UI formu Work → Project → ProjectService snapshot → Operation template → Task/Review policy zincirine dönüştürmeli. Her hizmet için catalog version, owner, reviewer policy, data class, scope, deliverable ve bağımlılık belirlenmeli.
- **Gerçekleşen:** Eğitim kalemleri çıkarılmış ve `role=dialog`, focus, current user seçeneği eklenmiş; ancak form hâlâ iş adı, author, tek owner, düz hizmet checkbox’ları, tek due ve açıklamadan oluşuyor. Submit yalnız `state.jobs.unshift()` yapıyor; `id: Date.now()`, `status: 'Planlandı'`, `items`, `owner` ve `description` fixture’a yazılıyor. Workspace, created_by, data_class, catalog_snapshot/version, ProjectService owner/reviewer, ProjectOperation, EditorTask, deliverable veya audit oluşmuyor. İlk iki hizmet otomatik seçili.
- **Önem:** **High** — görsel oluşturma akışı backend contract’a taşınamaz; scope/review/teslim kararları ilk anda kaybolur.
- **Düzeltme:** Formu adımlı typed command’a çevir. Editorial hizmet başına scope snapshot, katalog sürümü, owner/reviewer, operation template, expected deliverable ve dependency alanları ekle. Varsayılan seçim yerine açık seçim ve doğrulama kullan.
- **Kabul testi:** Submit sonrası gerçek payload her Work/Project/ProjectService/Operation/Task ilişkisini içerir; seçilmeyen hizmet oluşmaz; her service için reviewer policy ve data class vardır; aynı idempotency key ile çift kayıt oluşmaz.
- **İlgili sözleşme:** `backend/001_core.sql` `work`, `project`, `service_catalog_item`, `project_service`; `backend/POLICY-SPEC.md` §3; `agent_notes/next-03-editorial-slice.md` §2.1–§2.3.

### C3-06 — Edit modalı policy field whitelist ve optimistic concurrency ile uyumsuz

- **Route:** `#/isler/6` → `Düzenle`; negatif karşılaştırma `#/isler/2` → `Düzenle`
- **Yeniden üretim:** Ömer’in işinde edit modalını aç; iş adı, author ve due değiştirip kaydet. Ali’nin işinde aynı eylemi dene.
- **Beklenen:** `EditorTask` whitelist’i ile Project/Work alanları ayrılmalı; owner editörü service scope, reviewer, canonical due veya hassas sınıfı değiştirememeli. Mutation version/etag ve policy kararıyla sunucuya gitmeli.
- **Gerçekleşen:** Ömer sahibi olduğu işte `title`, `author`, `due` alanlarını local job üzerinde doğrudan değiştiriyor. `due` backend’de `project.committed_due` ile eşlenmiyor; `version`/etag yok, conflict yok, audit yok. Owner olmayan işte permission modalı açılıyor; baş editörün owner dışı atanmış scope yetkisi modellenmiyor.
- **Önem:** **High** — canonical deadline, Work ve Project alanları birbirine karışıyor; son yazan sessizce kazanabilir.
- **Düzeltme:** Edit action’larını `updateWorkMetadata`, `updateProjectScope`, `updateServiceAssignment` gibi ayrı command’lara böl. Her command field whitelist, policy, ETag/version ve audit sonucu döndürsün.
- **Kabul testi:** Editör title/author/due command’ını yalnız izinli relation’da kullanır; `committed_due` takvim veya basit edit formuyla değişmez; eşzamanlı eski version mutation conflict verir; owner/reviewer/data class alanları mass assignment ile değişmez.
- **İlgili sözleşme:** `backend/001_core.sql` `work`, `project.version`, `project.committed_due`; `backend/POLICY-SPEC.md` §3; `agent_notes/05-quality-security-plan.md` §2.3.

### C3-07 — Status değişikliği activity’ye yazılıyor; append-only audit ve command sonucu yok

- **Route:** `#/isler/6` → status modal → `Durumu kaydet` → `Geçmiş`
- **Yeniden üretim:** Status modalında yeni bir UI status seç ve kaydet; Geçmiş sekmesine dön.
- **Beklenen:** Mutation sonucu typed status, previous/new state, actor/effective actor, target entity, reason, version, allowed/denied ve audit event ID dönmeli. Kullanıcı activity’si audit’in yerine geçmemeli.
- **Gerçekleşen:** Submit `state.activities.unshift()` ile “Az önce” metni ekliyor; `job.status` ve class local state’te değişiyor. `audit_event` insert yok; before/after, reason, resource type/id, allowed sonucu, correlation ID, version veya denial olayı yok. Geçmiş hâlâ global fixture hareketlerini listeliyor.
- **Önem:** **High** — status command’ın güvenilir kanıtı ve ret takibi yok.
- **Düzeltme:** `StatusCommandResult` auditEventId ve new etag içermeli; ActivityTimeline ve AuditTimeline ayrılmalı. Audit yazılamazsa hassas status mutation başarıyla gösterilmemeli.
- **Kabul testi:** Geçerli status değişimi tek ilgili audit event üretir; ret/SoD/dependency denial da audit’e girer; audit satırı app role ile update/delete edilemez; Geçmiş yalnız proje/operation bağlamındaki güvenli event’leri gösterir.
- **İlgili sözleşme:** `backend/001_core.sql` `audit_event`; `backend/POLICY-SPEC.md` §1 ve §5; `agent_notes/next-03-editorial-slice.md` §9.

## Drift matrisi

| Alan | UI’da mevcut | Backend/policy beklentisi | Drift |
|---|---|---|---|
| Identity | `currentUser` fixture | workspace membership + active identity | Role/workspace policy yok |
| Ownership | `job.owner` string | ProjectService owner, operation assignee, task assignee, reviewer | Relation katmanı yok |
| Status | 5 serbest UI etiketi | Entity başına ayrı enum + transition whitelist | Entity ve kapı ayrımı yok |
| Task | 3 checkbox | `editor_task` status/progress/blocker/version | Task operation/file ile bağlı değil |
| Quality | Çalışma kontrolü metni | `quality_check` status/checked_by/checked_at/evidence | Kanıt ve route yok |
| Review | `Kontrolde` etiketi | reviewer, operation, decision, SoD | Review state yok |
| FileVersion | Yok | scan/access/version/input-output ilişkisi | Tamamen eksik |
| Revision | Yok | RevisionRound, scope/hak snapshot | SQL/UI eksik |
| Delivery | “Teslim notu” checkbox’ı | DeliveryEvent, recipient/channel/file version | SQL/UI eksik |
| Projection | Owner değilse bazı checkbox’lar disabled | visibleFields/redaction/action-level policy | Local owner check yetersiz |
| Audit | `state.activities` | append-only audit_event + denial/changed fields | UI activity audit yerine kullanılıyor |

## Doğrulama sınırı ve açık noktalar

- Bu retestte canlı API/Route Handler, PostgreSQL policy trigger’ı, storage scan, signed URL, audit writer veya integration test bulunmadığı için server-side enforcement doğrulanamadı.
- `backend/001_core.sql` migration taslağı; delivery, revision ve dependency için mevcut schema kapsamı yok. UI’nin bu alanları “gizli” bırakması değil, contract’ın ayrıca tamamlanması gerekiyor.
- Atölye ekip özetinin redakte edilmesi olumlu yönde bir fixture düzeltmesi; aynı safe projection yaklaşımı iş detayına ve dosya/review/teslim route’larına taşınmamış.
- Status modalının bulunması, status command’ın kanonik olduğu anlamına gelmiyor: mevcut mutation yalnız local `job` fixture’ını değiştiriyor.

## Son karar

**Cycle 3: RED.** Görsel modal ve owner filtresi iyileştirmeleri kabul için yeterli değil. Baş editör/reviewer akışı; typed entity command’ları, gerçek service/operation/task ilişkisi, FileVersion/QualityCheck/Review bağları, revision/delivery contract’ı, default-deny safe projection ve append-only audit tamamlanmadan yayın/teslim kararı üretemez.
