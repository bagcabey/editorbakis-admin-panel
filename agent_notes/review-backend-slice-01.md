# İlk Dikey Editoryal Backend Dilimi — Yönetici İncelemesi

Tarih: 16 Aralık 2026  
Kapsam: `UI → Route Handler → default-deny policy → transaction repository → append-only audit → optimistic concurrency` sözleşmesi; `backend/README.md`, `backend/POLICY-SPEC.md`, `backend/001_core.sql`, `backend/002_calendar_workshop_delivery.sql`, `P0-KARAR-KAYDI.md`, `TEKNIK-MIMARI-KARAR-KAYDI.md` ve ilgili editoryal dilim notları.

## Yönetici hükmü

**Durum: NO-GO / runtime doğrulaması BLOCKED.** Çalışma alanında henüz Next.js/TypeScript uygulaması, Route Handler/Server Action, policy implementasyonu, Drizzle repository, append-only audit writer veya test paketi yok; `backend` klasöründe yalnızca migration taslakları ve policy metni var. README de migration’ların uygulanmadığını ve `psql` bulunmadığını açıkça söylüyor.

Mimari sıra doğru; ancak sözleşme uygulamaya geçmek için yeterince kesin değil. İlk dilim “işler listesi → yeni Project + çoklu ProjectService → proje detayı → EditorTask güncellemesi → audit → yenileme sonrası kalıcılık” olarak daraltılmalı ve her adımın request/response, policy kararı, transaction sınırı, hata kodu, audit olayı ve concurrency davranışı kilitlenmeli.

## 1. Mevcut sözleşmede eksik katmanlar

| Katman | Mevcut durum | Eksik olan | Karar |
|---|---|---|---|
| UI | Prototip ve frontend görev notları var | API’ye bağlanan form sözleşmesi, pending/error/conflict durumları, güvenli projection alanları | Form alanları API whitelist’iyle birebir eşleşmeli |
| Route Handler | Yok | Session, workspace, input parse, auth sonucu, hata envelope, idempotency ve response kodları | Her mutation kendi handler’ında session + policy kontrolü yapmalı |
| Policy | `POLICY-SPEC.md` karar modeli tanımlıyor | Çalışan `PolicyInput`, capability matrisi, reason-code enum’u, redaction projection’ları ve transition tablosu | Eksik karar varsayılan olarak deny olmalı |
| Repository | Yok | Transaction callback, ancestor scope sorguları, row lock, atomic version update, safe projection | Handler doğrudan ORM/SQL kullanmamalı |
| Audit | SQL tablosu var | Aynı transaction’da append, denial audit, request/correlation, changed fields, append-only DB yetkisi | Audit yazılamazsa izinli mutation commit edilmemeli |
| Concurrency | Bazı tablolarda `version` kolonu var | `expectedVersion`/ETag zorunluluğu, atomic `WHERE version`, 409 response, UI conflict akışı | Son yazan sessizce kazanamaz |
| Test | Test dosyası yok | Unit, policy, API integration, DB transaction, concurrency ve persona E2E paketleri | Testler release kapısına bağlanmalı |

## 2. Zorunlu API sözleşmesi

İlk dilim için aşağıdaki sınır yeterli ve nettir. Route adları uygulama standardına göre değişebilir; kaynak ve davranış değişmemeli.

### 2.1 Liste ve detay

```text
GET  /api/workspaces/{workspaceId}/projects
GET  /api/workspaces/{workspaceId}/projects/{projectId}
```

Zorunlu davranış:

- `workspaceId` path’ten gelir; body veya query içindeki workspace ID yetki kaynağı değildir.
- Session’daki kullanıcı ve aktif üyelik doğrulanır.
- Liste ve detay aynı merkezi safe projection’dan üretilir; UI’ya `created_by`, özel not, ham audit payload’ı veya storage URL’si sızmaz.
- Liste cursor pagination, `status`, `owner`, `due`, `search` filtreleri ve güvenli sıralama allowlist’i taşır. Sayfa boyutu sunucu tarafından sınırlandırılır.
- Yetkisiz bir proje “var ama gösteremiyorum” biçiminde ayrışmamalı; ürünün seçtiği güvenli `404`/`403` davranışı tüm route’larda tutarlı olmalıdır. Benim önerim, kayıt varlığını gizleyen kaynak route’larında `404`, üyelik yokluğunda `403` kullanılmasıdır.
- Yanıt envelope’ı en az `data`, `meta`, `requestId` alanlarını içermeli; hata envelope’ı `code`, kullanıcıya güvenli `message`, alan hataları ve `requestId` taşımalıdır.

Örnek safe proje alanları: `id`, `work`, `status`, `primaryEditor`, `services[]`, `committedDue`, `version`, `updatedAt`, güvenli `riskSummary`. Ham `data_class`, özel not, iç policy reason veya başka workspace ilişkisi dönmemeli.

### 2.2 Atomic proje oluşturma

```text
POST /api/workspaces/{workspaceId}/projects
Headers: Idempotency-Key: <client-generated-key>
```

Payload minimumu:

```ts
{
  work: { id?: string, title?: string, authorDisplayName?: string },
  services: [{
    catalogItemId: string,
    scopeSnapshot: object,
    ownerId?: string,
    reviewerId?: string,
    committedDue?: string,
    sequence: number
  }],
  primaryEditorId?: string,
  status?: 'draft' | 'planned',
  committedDue?: string
}
```

Kurallar:

- Yeni `Work`, `Project` ve bütün `ProjectService` kayıtları **tek transaction** içinde oluşur; bir hizmet kalemi geçersizse hiçbir kayıt commit edilmez.
- Katalog kalemi workspace/domain/item kind/active durumu ile doğrulanır; `scopeSnapshot` sunucu tarafından katalog sürümüyle ilişkilendirilir.
- `ownerId`, `reviewerId` ve `primaryEditorId` aynı workspace üyeliğinden ve uygun capability’den gelmelidir. Kullanıcı body’ye başka workspace kullanıcı ID’si yazamaz.
- `reviewerId === ownerId` veya üretici ile zorunlu reviewer ayrımı policy’ye aykırıysa `422`/`403` ayrımı sözleşmede belirlenmelidir; ben validation için `422`, yetki yetersizliği için `403` öneriyorum.
- İstek tekrarlanırsa aynı `Idempotency-Key` aynı güvenli sonucu döndürmeli; ikinci Project/Service oluşturmamalı. Aynı anahtarla farklı payload gelirse `409 idempotency_key_reuse` dönmeli.
- Response `201` ve proje detay safe projection’ı dönmeli. Audit, proje ve her hizmet kapsamı için transaction içinde yazılmalı.

### 2.3 EditorTask güncellemesi

```text
PATCH /api/editor-tasks/{taskId}
Headers: If-Match: "<version>"
```

İzinli alanlar policy ile sabitlenmeli. İlk dilim için önerilen payload:

```ts
{
  status?: TaskStatus,
  progress?: number,
  blocker?: string | null,
  progressNote?: string | null,
  completionNote?: string | null,
  outputFileVersionId?: string | null
}
```

Sunucu tarafından reddedilecek alanlar:

`id`, `workspaceId`, `projectOperationId`, `assigneeId`, `ownerId`, `projectId`, `committedDue`, `dataClass`, `reviewerId`, `reviewDecision`, `version`, `createdAt`, `updatedAt`.

Güncelleme davranışı:

- Session + workspace + kayıt sahipliği + field whitelist + status transition policy transaction başlamadan önce ve kayıt kilitliyken yeniden doğrulanır.
- SQL güncellemesi `WHERE id = :id AND version = :expectedVersion` ile yapılır; başarıda `version = version + 1`, `updated_at = now()` atomik değişir.
- Etkilenen satır sayısı sıfırsa `409 version_conflict` dönmeli; mevcut kayıt güvenli projection olarak `conflict.current` içinde, özel alanlar redakte edilerek verilebilir.
- Başarılı mutation, değişen alanları ve önce/sonra güvenli değerlerini audit’e yazar. UI optimistic update yaptıysa 409’da yerel değişiklik geri alınmalı ve kullanıcıya “yenile/benim değişikliğimi tekrar uygula” seçeneği sunulmalı.

## 3. Policy ayrıntıları

`POLICY-SPEC.md` içindeki `allowed`, `reasonCode`, `visibleFields`, `redaction`, `auditRequired` doğru başlangıçtır; uygulamaya geçmeden şu ayrıntılar eklenmeli:

```ts
type PolicyInput = {
  actor: { userId: string; sessionId: string; status: 'active' | 'suspended' | 'deactivated' },
  workspaceId: string,
  membership: { role: WorkspaceRole; capabilities: string[] },
  resource: { type: string; id?: string; workspaceId?: string; ownerId?: string; dataClass?: DataClass },
  action: 'list' | 'read' | 'create' | 'update' | 'transition' | 'assign' | 'archive',
  fields: string[],
  transition?: { from: string; to: string }
}
```

Zorunlu policy kuralları:

1. Session, active user ve workspace membership yoksa karar doğrudan deny.
2. `workspaceId` uyuşmazlığı doğrudan deny; kullanıcının body’de seçtiği workspace policy girdisi olamaz.
3. Sadece rol değil; capability + owner/relation + data class + action + field + transition birlikte değerlendirilir.
4. `fields` boş veya tanımsızsa mutation için allow verilmez; bilinmeyen alanlar sessizce yutulmaz, `422 unknown_field` döner.
5. State transition’lar whitelist tablosundan gelir. Enum yalnız izin verilen değer kümesini kontrol eder; `planned → completed` gibi geçişlerin iş kuralını tek başına korumaz.
6. Policy sonucu ile safe projection aynı kararın ürünü olmalı; UI’da buton gizlemek policy yerine geçmez.
7. Denial reason kullanıcıya güvenli kodla (`not_workspace_member`, `not_owner`, `field_forbidden`, `transition_forbidden`, `resource_not_found`, `version_conflict`) döner; iç kural/ID/SQL ayrıntısı dönmez.

### İlk dilim için yetki matrisi

| Eylem | Editör | Baş editör | Koordinatör | Yönetici |
|---|---|---|---|---|
| Workspace proje listesi | Güvenli özet | Güvenli özet | Güvenli özet | Güvenli metadata |
| Proje oluşturma | Capability varsa | Evet | Açık capability varsa | Metadata kapsamı |
| Kendi EditorTask alanları | `status/progress/blocker/note/output` | Atanmış kapsamda | Salt okunur | Salt okunur |
| Başkasının EditorTask alanları | Red | Policy kapsamındaysa | Redakte özet | Salt okunur metadata |
| ProjectService owner/due/scope | Red | Atanmış kapsamda | Red | Grant/policy |
| Review kararı | Üretici olarak red | Yetkili reviewer | Red | Break-glass dışında red |

Yönetici sırf rolü admin olduğu için manuscript veya özel görev içeriğini okuyamamalı; break-glass ayrıca süreli, gerekçeli ve audit’li olmalı.

## 4. Repository ve transaction sözleşmesi

Önerilen tek akış:

```text
Route Handler
  → parse + session + workspace context
  → policy pre-check
  → repository.transaction(tx)
      → canonical resource select / lock
      → policy re-check on current row
      → validate transition + related records
      → mutation with expected version
      → append audit event in same tx
      → create outbox/notification only if in scope
  → commit
  → safe projection response
```

Zorunlu ayrıntılar:

- Handler ORM tablosuna doğrudan yazmamalı; transaction repository domain komutu almalı.
- Authorization kararı transaction dışında alınıp bırakılmamalı. Kaydın sahibi/status’u değişebileceği için kritik mutation öncesi güncel satır lock’lanarak tekrar policy değerlendirilmelidir.
- Audit insert’i başarısız olursa izinli mutation rollback olmalı. Denial audit’i için güvenli ayrı yazma yolu kullanılabilir; audit altyapısı tamamen çökmüşse hassas işlem fail-closed davranmalı ve alarm üretmelidir.
- Create komutlarında idempotency kaydı da aynı transaction ile korunmalı; yalnız memory cache yeterli değildir.
- Cross-resource ilişki doğrulanmalı: service → project → work → workspace; operation → service; task → operation; file → work/project. İlişki zincirindeki herhangi bir workspace uyuşmazlığında rollback.
- `after commit` event/outbox varsa audit ve domain mutation’dan sonra, aynı transaction’ın commit garantisiyle yazılmalı; transaction içinde uzak servise çağrı yapılmamalı.
- Hata sınıfları domain exception’dan HTTP response’a tek mapping ile çevrilmeli; repository SQL hata metni response’a sızmamalı.

## 5. SQL taslağında ilk dilime etkileyen açıklar

### P0

1. **Uygulama ve test yok.** `backend/README.md` migration’ların henüz execute edilmediğini söylüyor; `backend` klasöründe yalnız iki SQL ve bir policy metni var. Bu nedenle sözleşmenin runtime’da default-deny, atomicity veya conflict davranışı doğrulanmış değil.
2. **Audit append-only yalnız yorum olarak var.** `audit_event` tablosu tanımlı (`backend/001_core.sql:163-176`), fakat app rolü için `REVOKE UPDATE/DELETE`, trigger veya ayrı audit writer rolü yok. “Append-only by policy” yorumu tek başına güvenlik kontrolü değildir.
3. **Cross-workspace FK bütünlüğü eksik.** `project_operation.input_file_version_id` ve `output_file_version_id` UUID olarak duruyor, `file_version(id)` referansı yok (`backend/001_core.sql:111-124`). `project_operation`, `editor_task`, `review` ve `quality_check` de workspace’i doğrudan taşımıyor. Repository tüm ancestor zincirini zorunlu doğrulamalı; tercihen composite workspace FK veya database constraint stratejisi eklenmeli.
4. **Optimistic locking uygulanmış değil.** `version` kolonları var; ancak atomic `WHERE version`, version increment, `If-Match`/`expectedVersion`, 409 envelope ve conflict projection tanımı yok. Kolon bulunması concurrency kontrolü anlamına gelmez.
5. **Durum geçişi yalnız enum ile korunuyor.** Enum geçerli değerleri sınırlar, mevcut durumdan hangi sonraki duruma geçilebileceğini korumaz. Policy transition tablosu ve testleri zorunlu; kritik geçişler transaction içinde doğrulanmalı.
6. **Atomic multi-service create sözleşmesi yok.** `ProjectService` tablosu `catalog_snapshot` tutuyor (`backend/001_core.sql:79-93`), ancak create komutunun Work + Project + çoklu Service atomikliği, sıra, scope doğrulaması, idempotency ve audit olayı tanımlı değil.

### P1

1. **Owner/assignee/reviewer workspace üyeliği DB’de garanti değil.** `owner_id`, `reviewer_id`, `assignee_id` yalnız `app_user` foreign key’ine bağlanıyor; aynı workspace üyeliği ve aktif kullanıcı koşulu uygulama policy’sine bırakılmış. Repository ve policy bunu açıkça kontrol etmeli.
2. **Frontend sözleşmesi ile `editor_task` şeması uyuşmuyor.** Frontend dilimi `estimateMinutes`, `progressNote`, `completionNote`, `outputFileVersionIds` alanlarını bekliyor; SQL’de yalnız `status`, `progress`, `blocker`, tek `output_file_version_id` yok ve `input_file_version_id` de task’ta değil operation’da bulunuyor. İlk dilim için alanlar ya SQL/API’den çıkarılmalı ya da migration ile kanonikleştirilmeli; iki farklı model paralel yaşatılmamalı.
3. **ProjectService alanları eksik/ambiguous.** Frontend sözleşmesi `sequence`, `plannedStart`, `scopeSnapshot`, `requiredReviewPolicy`, `expectedDeliverables`, `fileAccessClass` bekliyor; SQL’de `catalog_snapshot` ve `committed_due` var ama bunların anlamı/şeması kilitli değil. `catalog_snapshot` kabul edilmiş kapsamı taşıyacaksa adı ve JSON schema’sı netleşmeli; katalog güncellemesinin snapshot’ı değiştirmediği testlenmeli.
4. **Project başına tek Work kısıtı açık karar gerektiriyor.** `unique (workspace_id, work_id)` aynı eserde workspace içinde ikinci Project açılmasını engelliyor (`backend/001_core.sql:53-64`). Brif eser için zaman içinde birden fazla proje/hizmet döngüsü olabileceğini söylüyorsa bu constraint yanlış; ilk dilim için “tek aktif proje” kararıysa bunun arşiv/reopen davranışı yazılmalı.
5. **Audit güvenli veri modeli eksik.** `audit_event` içinde request/correlation ID, session/actor context, changed fields, grant/break-glass ID ve güvenli redaction metadata yok. `before_data`/`after_data` JSONB’ye özel not veya manuscript yazılmasını DB engellemiyor. Audit writer yalnız allowlisted diff kabul etmeli.
6. **Idempotency tablosu yok.** `notification.idempotency_key` yalnız bildirim için var; Project create ve Task PATCH retry davranışı için mutation idempotency sözleşmesi/kalıcı kayıt yok.
7. **Otomatik timestamp/version trigger yok.** `updated_at` ve `version` app koduna bırakılmış. Tüm mutation’lar tek repository’den geçecekse kabul edilebilir; ancak doğrudan SQL/yanlış handler riskine karşı trigger veya migration-level kural değerlendirilmelidir.
8. **Operation dependency tutarlılığı uygulama kuralına bağlı.** `operation_dependency` predecessor/successor FK’leri var ama aynı service/project/workspace ve cycle engeli constraint ile korunmuyor. İlk slice dışı olsa da operation görünümü açılmadan önce çözülmeli.

## 6. Zorunlu kabul testleri

### A. Contract ve happy path

1. Aktif üyelik sahibi yetkili kullanıcı proje listesinde yalnız workspace-safe projection görür; cursor pagination ve filtre sonucu tutarlıdır.
2. Kullanıcı yeni Work oluşturarak iki ProjectService seçer; Work + Project + iki Service tek response ve tek atomic transaction sonucunda oluşur.
3. İkinci hizmet kalemi validation hatası verdiğinde hiçbir Work/Project/Service kaydı kalmaz; success audit yazılmaz.
4. Aynı `Idempotency-Key` ile aynı payload iki kez gönderildiğinde tek proje oluşur ve aynı sonuç döner; farklı payload `409` verir.
5. Katalog adı/scope’u sonradan değiştiğinde ProjectService’in kabul snapshot’ı değişmez.
6. Proje detayında hizmet, operasyon ve görev ilişkileri doğru ancestor’dan gelir; başka projeye ait task/file ID’si ilişkiye bağlanamaz.
7. Görev sahibi izinli `status`, `progress`, `blocker`, `progressNote` alanlarını günceller; yeni version ve updatedAt döner.
8. Refresh/re-fetch sonrası görev ve proje aynı kalıcı veriden gelir; yalnız memory state’e bağlı değildir.

### B. Default-deny ve veri sızıntısı

1. Workspace üyesi olmayan kullanıcı liste, create ve detail çağrılarında güvenli red alır; workspace adı/proje varlığı sızmaz.
2. Editör A, Editör B’nin task ID’sini bilerek GET/PATCH yaptığında içerik, alan adı ve özel payload alamaz; denial audit oluşur.
3. Editör task PATCH’ine `ownerId`, `assigneeId`, `projectId`, `workspaceId`, `committedDue`, `reviewerId`, `dataClass` eklediğinde request reddedilir; alanlar sessizce uygulanmaz.
4. Editör A farklı workspace’teki catalog/service/user/file ID’lerini aynı request’te kullanırsa transaction rollback olur.
5. Yönetici break-glass olmadan manuscript/private note açamaz; rol tek başına erişim sağlamaz.
6. Kullanıcı arama, dashboard, bildirim veya export üzerinden gizli task/project ID’sini denediğinde güvenli redakte projection veya yok sonucu alır.
7. Pasif/deactivated kullanıcı eski session/token ile mutation ve signed-resource erişimi yapamaz.
8. Üretici kendisini zorunlu reviewer/approver atayamaz; separation-of-duty ihlali `403/422` sözleşmesine göre reddedilir.

### C. Transition ve validation

1. Geçersiz status değeri `422 invalid_status` verir.
2. Enum’da bulunan fakat iş akışında yasak geçiş `409/422 invalid_transition` verir ve kayıt değişmez.
3. `progress` 0–100 dışına çıkamaz; `completed` için gerekiyorsa completion note/çıktı önkoşulu policy’de doğrulanır.
4. Review/teslim kararı ilk dilimde endpoint kapsamı dışındaysa açıkça `409 not_in_slice`/`404` değil, güvenli ve dokümante edilmiş route davranışı verir; sahte başarı göstermez.
5. Arşivlenmiş veya cancelled proje üzerinde task mutation’ı policy’ye göre reddedilir.

### D. Transaction ve audit

1. Domain mutation başarılıysa aynı transaction’da tam bir allow audit olayı oluşur; audit yazılamazsa domain mutation commit olmaz.
2. Denied GET/PATCH/create denemeleri denial reason code, actor, workspace, resource ve requestId ile audit’e girer; özel veri yazılmaz.
3. Audit app rolüyle UPDATE/DELETE edilemez; düzeltme yeni audit olayıdır.
4. Audit `before_data`/`after_data` yalnız allowlisted güvenli alanları içerir; manuscript, private note, token, storage key ve ham SQL yoktur.
5. Repository hata/exception aldığında tüm bağlı kayıtlar rollback olur ve response’ta SQL/stack trace görünmez.
6. Aynı requestId/correlationId ile route, policy, repository ve audit logları ilişkilendirilebilir; kullanıcıya güvenli requestId döner.

### E. Optimistic concurrency

1. İki istemci aynı task version’ıyla PATCH yaptığında tam olarak biri başarılı olur; version bir kez artar.
2. İkinci istemci `409 version_conflict` ve güvenli güncel projection alır; son yazan sessizce kazanmaz.
3. Conflict response özel alanları açığa çıkarmaz; UI yerel optimistic değişikliği geri alır, stale formu işaretler ve yenile/tekrar uygula seçeneği sunar.
4. Version artırma transaction içinde yapılır; iki paralel success response aynı version’ı taşıyamaz.
5. Policy, kaydın güncel owner/status/version’ı üzerinde yeniden değerlendirildiği için stale authorization ile mutation yapılamaz.

### F. UI/API birleşik kabulü

1. `/isler` loading, empty, filtered-empty, unauthorized, API error ve retry durumlarını gösterir; her durum bir sonraki eylemi açıklar.
2. Yeni iş sihirbazında alan hatası ilgili adıma döner; önceki adımlar kaybolmaz; çift submit duplicate oluşturmaz.
3. Proje detayında backend’in safe projection’ı render edilir; frontend fixture’ı veya sabit kullanıcı adı kullanılmaz.
4. Yetkisiz mutation butonu sessiz no-op değildir: disabled/read-only durumu ve gerekçe görünür; backend 403 geldiğinde aynı hata yüzeyi açılır.
5. Task güncellemesinde pending/success/error/conflict durumları görünür; hata sonrası kullanıcı verisi kaybolmaz.
6. Başarı sonrası audit/aktivite yalnız ilgili Project/Task kaydında görünür; başka işin geçmişi karışmaz.
7. Yenileme ve doğrudan detail route’una gitme aynı policy ve safe projection’ı uygular; ID bilmek erişim sağlamaz.

## 7. İlk implementasyon sırası

1. Route/error/idempotency/ETag sözleşmesini yazılı ve test fixture’lı kilitle.
2. Session + active user + workspace membership adapter’ını kur.
3. `PolicyInput`/`PolicyDecision`, field whitelist ve transition table’ı çalışan unit testlerle kur.
4. Safe project/task projection ve liste cursor sorgularını yaz.
5. Transaction repository içinde atomic multi-service project create’i ve task patch’i uygula.
6. Aynı transaction’da allow audit, ayrı güvenli denial audit ve append-only DB yetkisini uygula.
7. `version`/`If-Match`/409 conflict akışını repository + handler + UI’da uçtan uca bağla.
8. Yukarıdaki A–E API/DB testlerini ve F Playwright persona testlerini çalıştır.
9. Migration’ı izole test PostgreSQL’inde apply/rollback ile doğrula; cross-workspace ve atomic rollback fixture’larını çalıştır.
10. Ancak bu kapılar geçerse ilk dilim için “tamamlandı” de; dosya, review/teslim ve atölye hassas verisi ayrı dikey dilim olarak kalmalı.

## Sonuç

Planlanan zincir doğru, fakat bugün yalnız tasarım niyeti seviyesinde. En büyük eksik UI değil, zincirin her katmanının gerçek ve test edilebilir olmasıdır. İlk backend dilimi; atomic Project + çoklu ProjectService create, safe list/detail, owner-only EditorTask update, append-only audit ve gerçek optimistic conflict davranışı birlikte çalışmadan kapanmamalı. Migration taslağındaki eksik FK/alan/idempotency/audit korumaları da bu dilime başlamadan önce ya şema kararıyla düzeltilmeli ya da repository/policy sözleşmesinde açıkça telafi edilip test edilmelidir.
