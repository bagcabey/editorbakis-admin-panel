# İlk Backend Dilimi Takip İncelemesi

Tarih: 16 Aralık 2026  
Kapsam: Eklenen `backend/src` domain portu, testleri, `backend/001_core.sql`, `backend/002_calendar_workshop_delivery.sql` ve mevcut backend sözleşmeleri.  
İstenen odak: atomic Project + çoklu ProjectService create ve migration drift.  
Kod değiştirilmedi.

## Sonuç

**Karar: NO-GO devam ediyor.** `npm test` sonucu 7/7 başarılı; ancak bu başarı yalnızca MemoryEditorTaskRepository üzerindeki görev PATCH/transition kontratını kanıtlıyor. Atomic Project + çoklu ProjectService create için `src` altında hiçbir type, handler, service, repository metodu veya test yok.

Eklenen dilim güvenli görev güncellemesi için iyi bir domain başlangıcıdır; fakat mevcut release kararını değiştirmez. PostgreSQL adaptörü, gerçek Route Handler bağlantısı, migration apply/rollback ve iki workspace’li integration test olmadan üretim kanıtı yoktur.

## 1. Atomic Project + çoklu ProjectService durumu

### P0 — İstenen create akışı mevcut değil

`backend/src` içinde yalnızca `EditorTaskRecord`, task policy, task repository portu, task service, task transition service ve iki task handler var. `rg` taramasında `Project`, `ProjectService`, `Work`, `createProject`, `createProjectWithServices` veya proje liste/detail handler’ı bulunmuyor.

Bu nedenle aşağıdaki zorunlu zincir henüz uygulanmamış durumda:

```text
POST /workspaces/:workspaceId/projects
  → session + membership
  → create policy
  → Work (new or existing)
  → Project
  → N x ProjectService
  → scope/catalog/owner/reviewer validation
  → append-only audit
  → commit
  → safe project projection
```

Özellikle şu garantiler kanıtlanamıyor:

- Project ve bütün hizmet kalemleri tek transaction’da oluşuyor mu?
- Bir hizmet kalemi başarısız olunca Work/Project/önceki hizmet kalemleri rollback oluyor mu?
- Aynı `Idempotency-Key` ile tekrar gelen create duplicate kayıt üretiyor mu?
- Owner/reviewer/catalog/work ilişkileri aynı workspace içinde mi?
- Her hizmet kaleminin kabul edilmiş kapsam snapshot’ı korunuyor mu?
- Create ve service kapsamları audit’e tek güvenli diff olarak mı yazılıyor?

### Atomic create için zorunlu minimum API

```text
POST /api/workspaces/{workspaceId}/projects
Idempotency-Key: <stable-client-key>
```

İstek, `work`, `services[]`, owner/reviewer, sıra, kapsam snapshot’ı ve teslim bağlamını taşımalı. Sunucu:

1. Body’den gelen workspace’i yetki kaynağı kabul etmemeli; path + session membership kullanmalı.
2. Work seçimini/oluşturmayı, Project’i ve tüm ProjectService kayıtlarını tek transaction’a almalı.
3. Her catalog item’ı active/domain/item-kind/workspace kuralıyla doğrulamalı.
4. Owner/reviewer/primary editor kullanıcılarının aktif ve aynı workspace üyesi olduğunu doğrulamalı.
5. Zorunlu reviewer ile üretici arasında separation-of-duty uygulamalı.
6. `scopeSnapshot` ve katalog sürümünü sunucu tarafında sabitlemeli; sonradan katalog güncellemesi eski projeyi değiştirmemeli.
7. Aynı idempotency key + aynı payload için önceki güvenli sonucu döndürmeli; farklı payload için `409 idempotency_key_reuse` vermeli.
8. Domain kayıtları ve allow audit event’lerini aynı transaction’da commit etmeli.

## 2. Migration drift bulguları

### P0 — Audit TypeScript ve SQL arasında doğrudan uyuşmuyor

TypeScript `AuditEvent` (`backend/src/types.ts:46-60`) şu alanları kullanıyor:

`changedFields`, `correlationId`, `expectedVersion`, `currentVersion`, `occurredAt`.

SQL `audit_event` (`backend/001_core.sql:163-176`) ise yalnız:

`workspace_id`, `actor_id`, `action`, `resource_type`, `resource_id`, `data_class`, `allowed`, `reason`, `before_data`, `after_data`, `occurred_at`.

Bu iki model doğrudan aynı persistence adapter’ına yazılamaz. Ayrıca:

- TypeScript `actorId` zorunlu `string`, SQL `actor_id` nullable.
- TypeScript `resourceType` yalnız `'editor_task'`, SQL serbest `text`.
- TypeScript’te `id` veya `auditEventId` yok; API başarılı mutation response’unda audit referansı dönmüyor.
- SQL’de correlation/request ID ve version conflict alanları yok.
- `before_data`/`after_data` için allowlisted safe diff veya hassas alan redaksiyon kuralı yok.

**Zorunlu karar:** Audit DTO, SQL migration ve response contract tek canonical sözlükte birleştirilmeli. Migration uygulanmadan önce ya audit tablosu genişletilmeli ya da TypeScript’in yalnız mevcut kolonlara izin veren güvenli bir persistence mapping’i olmalı. İki farklı audit anlamı paralel yaşayamaz.

### P0 — Atomic create için gerekli model TypeScript’te yok

SQL’de `work`, `project`, `service_catalog_item` ve `project_service` tabloları var (`backend/001_core.sql:42-93`); ancak `backend/src/types.ts` içinde bunların hiçbir domain tipi veya create input’u yok. Bu, route handler’ın SQL’e doğrudan body bağlama riskini doğurur.

Eksik canonical tipler en az şunlar:

```ts
type CreateProjectInput = {
  work: { id?: string; title?: string; authorDisplayName?: string };
  services: Array<{
    catalogItemId: string;
    scopeSnapshot: unknown;
    ownerId?: string;
    reviewerId?: string;
    sequence: number;
    committedDue?: string;
  }>;
  primaryEditorId?: string;
  committedDue?: string;
};
```

Bu tipte `workspaceId`, `createdBy`, `version`, `catalogSnapshot` gibi server-owned alanlar istemci input’una girmemeli.

### P0 — SQL ilişkileri cross-workspace bütünlüğünü tam korumuyor

`project_service.project_id` ve `project_operation.project_service_id` temel FK taşıyor; fakat:

- `project.workspace_id` ile `work.workspace_id` eşitliğini DB garanti etmiyor.
- `project_service.owner_id`/`reviewer_id` yalnız `app_user` FK’si; aynı workspace membership yok.
- `project_operation.assignee_id`/`reviewer_id` ve `editor_task.assignee_id` aynı workspace’i garanti etmiyor.
- `project_operation.input_file_version_id` ve `output_file_version_id` UUID olarak duruyor; `file_version(id)` FK’si yok (`backend/001_core.sql:111-124`).
- `project_service` içinde sequence, planned start, review policy, file access class ve tipli scope snapshot yok; yalnız `catalog_snapshot jsonb` bulunuyor (`backend/001_core.sql:79-93`).

Repository ancestor join ile bunları kontrol edebilir; ancak ilk atomic create için bu kontrolün yalnız uygulama kodunda kalması savunma derinliğini zayıflatır. Composite FK/constraint veya en azından migration + integration test ile tenant invariant’ı açıkça kanıtlanmalı.

### P1 — EditorTask sözleşmesi hâlâ kısmi drift taşıyor

Mevcut TypeScript `EditorTaskRecord` (`backend/src/types.ts:26-40`) projection olarak `workspaceId`, `projectId`, `projectOwnerId`, `reviewerId`, `progressNote` kullanıyor. SQL’de `workspaceId`, `projectId`, `projectOwnerId`, `reviewerId` task kolonları değil; bunlar ancestor join projection’ı olabilir. Bu durumda repository portu bunu açıkça “safe projection” olarak adlandırmalı; persistence record ile API projection karıştırılmamalı.

Ayrıca:

- SQL’de `progress_note` var; `completion_note`, `estimate_minutes`, `blocker_id`, immutable output file ilişkisi yok.
- `EditorTaskPatch` yalnız `progress` ve `progressNote` kabul ediyor; önceki frontend/backend sözleşmesinde blocker, estimate, completion note ve output command’leri de tanımlı.
- `blocker` SQL’de serbest text iken karar notlarında blocker ayrı kaynak/command olarak tanımlanıyor.
- `project_operation` tek input/output UUID taşıyor; editoryal modelde çoklu immutable `FileVersion` ilişkisi bekleniyor.

İlk dilim gerçekten yalnız progress/progressNote ise bu sınır README, policy ve SQL’de açıkça “slice boundary” olarak yazılmalı. Aksi hâlde canonical model tamamlanmadan endpoint kabul edilmemeli.

### P1 — Idempotency persistence yok

`notification.idempotency_key` yalnız notification tablosunda mevcut. Project create için idempotency key, request hash, actor/workspace scope, status, response reference ve expiry tutan kalıcı bir kayıt yok. Network retry veya kullanıcı çift tıklaması atomic create’in duplicate kayıt üretmesine açık kapı bırakır.

### P1 — Migration uygulanabilirliği hâlâ kanıtsız

`backend/README.md` migration’ların PostgreSQL’de execute edilmediğini ve `psql` bulunmadığını söylüyor. `package.json` yalnız TypeScript compile + Memory test çalıştırıyor; Drizzle, migration runner, PostgreSQL test service, schema dump veya rollback script’i yok.

`npm test` sonucu:

```text
7 tests passed
```

Bu sonuç SQL’in apply olduğunu, FK’lerin çalıştığını, transaction rollback’inin, lock davranışının veya audit append-only yetkisinin kanıtı değildir.

## 3. Eklenen EditorTask kodunda önemli bulgular

### P0 — Memory transaction atomic değil

`MemoryEditorTaskRepository.transaction()` (`backend/src/repository.ts:27-50`) state’i kopyalamıyor veya rollback snapshot’ı tutmuyor. `updateTask()` map’i hemen değiştiriyor; callback daha sonra hata atarsa task değişikliği kalıyor. `appendAudit()` de doğrudan array’e push ediyor.

Bu adapter domain kontratı için kullanılabilir, ancak transaction semantiğini test etmiyor. En azından test adapter’ı callback exception’ında state ve audit’i geri almalı; ayrıca “audit yazılamazsa mutation rollback” test fixture’ı olmalı. Aksi hâlde testler gerçek transaction garantisi varmış gibi yanlış güven verir.

### P0 — Atomic/concurrent davranış PostgreSQL’de hiç uygulanmamış

Repository yorumunda `SELECT ... FOR UPDATE` gereği yazıyor; kodda yalnız Map lookup ve `current.version` karşılaştırması var. Gerçek implementasyon yok. İki concurrent request, DB seviyesinde `UPDATE ... WHERE id AND version` ve row lock ile test edilmeden optimistic concurrency kabul edilemez.

### P1 — Read policy `projectOwnerId` ile özel task alanlarını genişletiyor

`decideEditorTaskRead()` (`backend/src/policy.ts:33-46`) `assigneeId === session.userId || projectOwnerId === session.userId` olduğunda `ownerFields` döndürüyor. Proje sahibi, görevin assignee’si değilse bile `progressNote` gibi owner-level alanları okuyabilir.

Policy sözleşmesinde proje/hizmet sahibi ile görev sahibi ayrı ilişkiler. Proje sahibi için tam task/private alan erişimi açıkça kararlaştırılmadıysa bu koşul kaldırılmalı veya ayrı `projectOwnerSummaryFields` projection’ı tanımlanmalı. Kabul testi: proje sahibi ancak izin verilen güvenli özet alanlarını görür; başka editörün özel ilerleme notu dönmez.

### P1 — Policy rol tabanlı kaldı; capability/active identity yok

`Session` (`backend/src/types.ts:20-24`) yalnız `userId` ve memberships taşıyor. `Membership` yalnız workspace, user ve role taşıyor. `POLICY-SPEC.md` ise active identity + workspace membership + role/capability + relation + data class + action + field + transition bileşimini istiyor.

Eksikler:

- suspended/deactivated kullanıcıyı policy seviyesinde ayırma;
- capability listesi veya capability adapter’ı;
- session ID/correlation actor ayrımı;
- data class’a göre field projection;
- action/field/transition bilgisini policy input’una taşıma.

Bu kod slice’ı deliberately dar tutulacaksa bile `Session` ve policy portu ileride capability eklenmesine izin veren biçimde tanımlanmalı; `role === admin` gibi sabit istisna üretmemeli.

### P1 — Hata ve response contract hâlâ eksik

`backend/src/http.ts`:

- `requestId` response’a dönmüyor; yalnız `x-request-id` audit correlation olarak kullanılıyor.
- Hata responses’ı `{ error, reason }` biçiminde; canonical `code`, güvenli `message`, `fieldErrors`, `requestId`, `retryable` envelope yok.
- `invalid` reason ham iç kod ve kullanıcı tarafından gönderilen alan adlarını dönebiliyor.
- `409` response yalnız `currentVersion` veriyor; güvenli current projection, current ETag ve retry davranışı yok.
- `If-Match` parser `W/` weak ETag’ı strong version gibi kabul ediyor; ETag semantiği açıkça tekleştirilmeli.
- Client’ın `x-request-id` değeri uzunluk/karakter/format olarak doğrulanmadan correlation ID oluyor.

Bu sorunlar task kodunu çalıştırmaz hâle getirmiyor; fakat gerçek Route Handler sözleşmesine bağlanmadan önce P1 olarak kapanmalı.

### P1 — Transition pozitif yolu henüz kanıtlanamıyor

`transition-service.ts:73` `in_progress → ready_for_review` geçişini her zaman `OUTPUT_AND_DOD_REQUIRED` ile kapatıyor. Task record/repository’de output file veya DoD alanı bulunmadığı için bu geçişin başarılı bir acceptance testi yazılamıyor.

Bu bilinçli olarak “dosya/DoD dilimi gelene kadar kapalı” ise response kodu ve UI mesajı `precondition_blocked` olarak standardize edilmeli; transition route’u genel başarı akışının parçasıymış gibi sunulmamalı. Aksi hâlde ilk slice görev lifecycle’ının ilerlediğini iddia edemez.

## 4. Zorunlu kabul testleri — takip kapısı

### Atomic create

1. Yetkili kullanıcı iki hizmet kalemiyle Project oluşturur; tek response’da Work, Project ve iki ProjectService görünür.
2. İkinci hizmet kaleminin catalog ID’si geçersiz/inactive olduğunda hiçbir kayıt kalmaz; ilk hizmet kalemi de rollback olur.
3. Owner, reviewer veya primary editor başka workspace’teyse create reddedilir ve hiçbir kayıt oluşmaz.
4. Aynı service catalog item aynı Project’te tekrar ederse davranış açıkça `409 duplicate_service` veya bilinçli parallel-round kuralı olarak test edilir.
5. `reviewerId === ownerId` ve üretici/reviewer SoD ihlalleri reddedilir.
6. Aynı `Idempotency-Key` + aynı payload tek Project döndürür; farklı payload `409` verir.
7. Audit append başarısızlığında Work/Project/Service ve idempotency kaydı rollback olur.
8. İki concurrent create aynı Work/service kümesiyle yarıştığında unique/lock/idempotency sonucu deterministiktir; duplicate veya yarım aggregate kalmaz.
9. Katalog snapshot’ı create sonrasında katalog güncellemesinden etkilenmez.
10. Create allow/deny/conflict olayları actor, workspace, resource, reason code, request/correlation ve güvenli diff ile audit edilir.

### Migration drift

1. TypeScript `AuditEvent` gerçek SQL `audit_event` kolonlarına tam mapping ile yazılıp okunur; `changedFields`, correlation ve version alanlarının kaybolmadığı doğrulanır.
2. SQL’den okunan task projection ile `EditorTaskRecord` alanları ayrıştırılır: persistence row ve safe API projection yanlışlıkla aynı type değildir.
3. `project → work`, service owner/reviewer, operation assignee/reviewer ve file output ilişkilerinde cross-workspace fixture reddedilir.
4. SQL temiz PostgreSQL’de apply edilir; ikinci apply, schema dump/checksum ve rollback/restore senaryosu çalışır.
5. Audit app rolüyle UPDATE/DELETE reddedilir; retention/controlled writer yolu ayrıca test edilir.
6. ProjectService `catalog_snapshot` alanının scope, catalog version, sequence ve review policy anlamı tek DTO/migration sözleşmesiyle doğrulanır.
7. `EditorTask` patch alanları policy, TypeScript, SQL ve test payload’larında aynı isimlerle eşleşir; blocker/completion/output sınırı açıkça slice scope’unda testlidir.

### EditorTask regression

1. Memory transaction callback exception’ında task ve audit state’i rollback olur.
2. Audit append exception’ında task version/progress değişikliği kalmaz.
3. Project owner, assignee değilse private `progressNote` alamaz.
4. suspended/deactivated session read veya update yapamaz.
5. İki gerçek concurrent adapter request’inden biri 200, diğeri 409 alır; her iki audit olayı da append-only kalır.
6. 409 response canonical error envelope, safe current projection ve requestId taşır.
7. `ready_for_review` için output/DoD yoksa açık ve retryable olmayan precondition error döner; UI bunu sessiz başarısızlık gibi göstermemelidir.

## 5. Sıralı düzeltme kapısı

1. Project/Work/ProjectService canonical input, projection ve repository portlarını ekle.
2. Atomic create + idempotency + rollback test adapter’ını yaz.
3. Audit DTO ile SQL kolonlarını tekleştir; append-only DB migration ve safe diff allowlist’ini ekle.
4. Cross-workspace FK/repository ancestor checks ve owner/reviewer membership invariant’larını kur.
5. PostgreSQL migration runner + ephemeral test DB + apply/rollback CI adımını kur.
6. Gerçek Route Handler’da auth, workspace context, policy, error envelope, requestId ve transaction repository’yi bağla.
7. Memory testlerinin yanı sıra PostgreSQL integration ve concurrent tests çalıştır.
8. Ancak atomic create ve migration drift kapıları geçtikten sonra ilk slice için NO-GO kararını yeniden değerlendir.

## Son hüküm

Eklenen kod 7/7 test ile görev PATCH/transition kontratının bir bölümünü kanıtlıyor; fakat yönetici geri bildirimindeki asıl yeni kapı olan atomic Project + çoklu ProjectService create henüz başlamamış. Migration drift de yalnız dokümantasyon sorunu değil: TypeScript audit event’i SQL’e tam yazılamıyor, cross-workspace ilişkiler DB’de tam korunmuyor ve persistence model ile API projection ayrımı net değil.

**Sonuç: NO-GO korunur.** Öncelik sırası atomic create → audit/schema canonicalization → workspace invariants → gerçek PostgreSQL migration/integration/concurrency testleridir.
