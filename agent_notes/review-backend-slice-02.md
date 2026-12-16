# P0 — EditorTask backend dilimi denetimi

**Kapsam:** `EditorTask` PATCH alan whitelistesi, durum geçişleri, `owner / assignee / reviewer` ayrımı ve eşzamanlı güncelleme (conflict) semantiği.

**Karar:** Mevcut SQL ve policy metni doğru yönü gösteriyor; ancak uygulamaya açılacak kadar tutarlı değil. En kritik açık, policy’nin kontrol ettiği alanların gerçek `editor_task` şemasıyla birebir eşleşmemesi ve enum’ların geçiş politikası olmadan bırakılmasıdır.

## 1. Kanıt özeti

| Alan | Mevcut durum | Karar |
|---|---|---|
| PATCH sözleşmesi | Policy `progress_note` ve `output_file_id` izin veriyor; SQL’de bu kolonlar yok. Frontend sözleşmesi `estimateMinutes`, `completionNote`, `outputFileVersionIds[]` kullanıyor. | Tek canonical request/domain şeması üret; isimleri SQL, policy, handler ve testte birebir eşleştir. |
| Status | SQL yalnız enum tanımlıyor; geçiş matrisi, geçiş komutu, önkoşul ve audit bağlantısı yok. | `PATCH status` yasak; yalnız `transitionEditorTask` komutu geçiş yapmalı. |
| Blocker | SQL’de serbest `blocker text` var; modelde ayrı `Blocker` kaydı var. | Blocker ayrı kaynak olmalı; görev PATCH’i ham blocker metni yazmamalı. |
| Sahiplik | `ProjectService.owner_id`, `ProjectOperation.assignee_id`, `EditorTask.assignee_id` ayrımı tasarımda var; workspace üyelik ve null-state invariant’ı DB’de korunmuyor. | Her ilişki ayrı action ve policy olmalı; aktif görevde assignee zorunlu. |
| Reviewer | Review kaydında reviewer var; service/operation’da da reviewer kopyaları bulunuyor. | Review kararının gerçek sahibi `Review.reviewer_id`; service yalnız review policy, operation ise planlanan/atanan review kapsamı taşımalı. |
| Conflict | `version` kolonları var; beklenen sürümle atomik update, ETag, 409 gövdesi ve test yok. | Optimistic locking transaction içinde zorunlu; son yazan sessizce kazanamaz. |

Kanıt kaynakları: [backend/001_core.sql](<C:\Users\omerb\OneDrive\Desktop\editörbakış admin paneli\backend\001_core.sql>), [backend/POLICY-SPEC.md](<C:\Users\omerb\OneDrive\Desktop\editörbakış admin paneli\backend\POLICY-SPEC.md>), [next-03-editorial-slice.md](<C:\Users\omerb\OneDrive\Desktop\editörbakış admin paneli\agent_notes\next-03-editorial-slice.md>), [cycle2-ceo-gate.md](<C:\Users\omerb\OneDrive\Desktop\editörbakış admin paneli\agent_notes\cycle2-ceo-gate.md>).

## 2. Canonical EditorTask sözleşmesi

`EditorTask` operasyon içindeki tek kişinin tamamlayacağı işi temsil eder. Hizmet sahibi, operasyon yürütücüsü ve review kararını veren kişi değildir.

```ts
type EditorTask = {
  id: string;
  projectOperationId: string;
  title: string;
  assigneeId: string | null;
  status: TaskStatus;
  progress: number;                 // 0..100
  estimateMinutes: number | null;
  progressNote: string | null;
  completionNote: string | null;
  blockerId: string | null;         // serbest metin değil, Blocker FK
  inputFileVersionIds: string[];
  outputFileVersionIds: string[];
  createdBy: string;
  startedAt: string | null;
  completedAt: string | null;
  version: number;
  updatedAt: string;
};
```

`projectId` ve `projectServiceId` response projection’ında gösterilebilir; `EditorTask` üzerinde istemcinin yazabileceği bağımsız ilişki alanları değildir. Bunlar `projectOperationId` üzerinden sunucu tarafından çözülür. `ownerId` görev seviyesinde ikinci bir sahiplik anlamı yaratmamalıdır; görevde hesap verebilirlik gerekiyorsa `createdBy` ve üst kaydın sahibi kullanılır.

## 3. PATCH whitelistesi

### 3.1 Editörün kendi görevinde izinli PATCH alanları

`PATCH /editor-tasks/:taskId` yalnız bu gövdeyi kabul etmelidir:

```ts
type UpdateOwnEditorTaskInput = {
  progress?: number;
  progressNote?: string | null;
  estimateMinutes?: number | null;
  completionNote?: string | null;
  expectedVersion: number;
};
```

Kurallar:

- `progress` yalnız `0..100`; `completed` geçişiyle otomatik yazılacaksa progress `100` doğrulanır.
- `completionNote` yalnız görevin tamamlanma akışında veya tamamlanmış görevi yeniden açan yetkili action’da yazılır; genel serbest alan olarak status kapısını aşamaz.
- `progressNote` kişisel ilerleme bilgisidir; müşteri/yazar kararı veya kapsam değişikliği değildir.
- `estimateMinutes` çalışma tahminidir; kanonik teslim tarihini değiştirmez.
- `status` bu PATCH’in alanı değildir. Durum için ayrı `transitionEditorTask` command’i gerekir.
- `blockerId` bu PATCH’in alanı değildir. Blocker açma/kapatma ayrı command ve ayrı audit olayıdır.
- Dosya sürümü ekleme `attachTaskOutput` action’ıdır; yalnız temiz/izinli ve ilgili operation kapsamındaki immutable `FileVersion` referansı kabul edilir.
- Unknown field geldiğinde body kısmen uygulanmaz; `400 unknown_field` döner.

### 3.2 İstemciden kesinlikle yazılamayacak alanlar

`id`, `workspaceId`, `projectId`, `projectServiceId`, `projectOperationId`, `assigneeId`, `ownerId`, `reviewerId`, `committedDue`, `dataClass`, `classification`, `status`, `blocker`, `blockerId`, `reviewDecision`, `createdBy`, `version`, `createdAt`, `updatedAt`, `startedAt`, `completedAt`, `inputFileVersionIds` ve `outputFileVersionIds` genel PATCH ile yazılamaz.

İstisna, alanı doğrudan açmak değil, dar kapsamlı command kullanmaktır:

| Command | Değiştirdiği alan/ilişki | Yetki |
|---|---|---|
| `transitionEditorTask` | `status`, ilgili zaman alanları | Görev sahibi kendi izinli geçişi; lead policy sınırında override |
| `assignEditorTask` | `assigneeId` | Lead/atanmış yönetici; workspace ve data class kontrolü |
| `openBlocker` / `resolveBlocker` | `Blocker` kaydı ve görev bağlantısı | Görev sahibi açabilir; çözüm kararı yetkili sahip/lead |
| `attachTaskOutput` | Çıktı FileVersion ilişkisi | Görev sahibi, ilgili operation/file policy’si içinde |
| `requestReview` | Review oluşturma/atama isteği | Görev sahibi veya lead; reviewer SoD kontrolü |
| `decideReview` | Review kararı | Atanmış bağımsız reviewer |

Bu ayrım `POLICY-SPEC.md`teki eski `output_file_id` adıyla değil, gerçek `outputFileVersionIds[]` / `file_version` ilişkisiyle uygulanmalıdır. Tek bir ID ve çoklu çıktı ihtiyacından biri seçilmeli; editoryal model için öneri çoklu immutable sürüm ilişkisidir.

### 3.3 Lead ve admin kapsamı

Lead’in daha geniş yetkisi, editör PATCH whitelist’ini genişletmez. Lead ayrı command’lerle görev başlığı, priority, assignee, plan dönemi veya reviewer atayabilir; her command kendi alan whitelistesine sahiptir.

Admin, sırf rolü nedeniyle görev içeriğini veya manuscript’i açamaz. Break-glass erişim varsa gerekçe, süre, grant ve her okuma/indirme audit’e yazılır.

## 4. Status geçişleri

Canonical `TaskStatus`:

```text
backlog → planned → in_progress → ready_for_review → completed
```

Her üretim durumundan şu yan durumlara gidilebilir:

```text
backlog | planned | in_progress | ready_for_review
  → waiting_for_input | blocked | cancelled
```

Geçiş kuralları:

| Geçiş | Zorunlu koşul |
|---|---|
| `backlog → planned` | Görev operation’a bağlı, gerekli scope erişilebilir; haftalık plan ilişkisi varsa ayrıca yazılır |
| `planned → in_progress` | `assigneeId` aktif workspace üyesi ve data class erişimine sahip; operation hazır; hard dependency çözülmüş |
| `in_progress → ready_for_review` | Görev DoD’si, gerekli çıktı referansı ve tamamlanma notu mevcut |
| `ready_for_review → completed` | Bu yalnız görev teslimidir; varsa review command’i ayrı çalışır |
| herhangi bir üretim durumu → `waiting_for_input` | Beklenen girdi ve bekleyen kişi/kayıt açıkça belirtilmiş |
| herhangi bir üretim durumu → `blocked` | Açık `Blocker` kaydı var; yalnız serbest blocker text yazmak yeterli değil |
| `blocked/waiting_for_input →` önceki üretim durumu | Engel/girdi çözülmüş, gerekçe ve aktör kaydedilmiş |
| `backlog/planned/in_progress/blocked → cancelled` | Yetkili actor ve gerekçe |
| `completed → in_progress` | Normal editör için yasak; lead reopen command’i, gerekçe ve audit gerekir |

Şunlar `EditorTask.status` olamaz:

- `Bu hafta`: `WeekPlanItem` ilişkisi.
- `review`: review kaydının status’u.
- `approved`: Review/operation kararının status’u.
- `delivered`: DeliveryEvent/operation status’u.
- `revision`: RevisionRound veya operation turu.

`transitionEditorTask` şu girdileri almalıdır:

```ts
type TransitionEditorTaskInput = {
  taskId: string;
  to: TaskStatus;
  expectedVersion: number;
  reason?: string;
  blockerId?: string;
};
```

Sunucu sırasıyla identity, workspace, object scope, field/action policy, mevcut status, geçiş matrisi, dependency, ownership ve DoD önkoşullarını kontrol eder. Enum’un veritabanında bulunması tek başına geçiş izni değildir.

## 5. Owner / assignee / reviewer ayrımı

| İlişki | Anlamı | Görev update yetkisi |
|---|---|---|
| `ProjectService.ownerId` | Hizmet kapsamının hesap verebilir sahibi | Görevin günlük durumunu otomatik belirlemez |
| `ProjectOperation.assigneeId` | Operasyon/turun fiilî yürütücüsü | Operation kapsamındaki üretimi koordine eder |
| `EditorTask.assigneeId` | Tek görevin günlük uygulayıcısı | Kendi görev PATCH/transition alanlarını kullanır |
| `Review.reviewerId` | Belirli sürüm/operasyon için kalite kararını veren kişi | Üretim görevini tamamlamaz; review command’i kullanır |
| `createdBy` | Kaydı oluşturan aktör | Sahiplik değildir |

Zorunlu kurallar:

1. `ownerId`, `assigneeId` ve `reviewerId` aynı kavram veya aynı genel `update` alanı değildir.
2. `ProjectService.reviewer_id` kararın kaynağı olmamalıdır. Öneri: service üzerinde yalnız `requiredReviewPolicy` tut; planlanan reviewer gerekiyorsa operation üzerinde tut; gerçek karar sahibi her zaman `Review.reviewerId` olsun.
3. `ProjectOperation.reviewer_id` varsa “atanmış/planlanan reviewer” olarak tanımlanmalı; `Review.reviewer_id` ile command sırasında eşleşmeli veya açık bir override/audit kuralı bulunmalıdır.
4. Review reviewer’ı, incelediği çıktıyı üreten assignee ile aynı kişi olamaz. Sadece `requested_by <> reviewer_id` kontrolü yeterli değildir; output’un tüm üretici görevleri kontrol edilmelidir.
5. `EditorTask.assigneeId` backlog’da null olabilir; `planned`, `in_progress`, `ready_for_review` ve `completed` geçişlerinden önce aktif kullanıcı, workspace membership, data class ve görev kapsamı transaction içinde doğrulanmalıdır.
6. Atama değişikliği görev PATCH’iyle yapılamaz; `assignEditorTask` önceki/yeni assignee, gerekçe, actor ve bildirim audit’i üretir. Mevcut görev sessizce başka kullanıcıya taşınmaz.
7. Kullanıcı pasifleştirilirse yeni task transition ve dosya erişimi reddedilir; mevcut assignee/grant ilişkileri yeniden atama akışına girer.
8. Kullanıcılar farklı workspace’lerde ise yalnız `app_user` FK’si yeterli değildir; `workspace_id + user_id` üyelik ilişkisi command/policy ve mümkünse composite FK/RLS ile doğrulanmalıdır.

Bu modelde `EditorTask`a yeni bir `owner_id` eklemek önerilmez. İki sahiplik alanı günlük sorumluluk ile hizmet hesap verebilirliğini yeniden karıştırır.

## 6. Conflict semantiği

### 6.1 Optimistic locking

Her task mutation’ı `expectedVersion` veya eşdeğer `If-Match: "task:<id>:<version>"` taşımalıdır. `version` sunucu tarafından artırılır; istemci yazamaz.

Atomik işlem mantığı:

```sql
update editor_task
set progress = :progress,
    progress_note = :progress_note,
    estimate_minutes = :estimate_minutes,
    version = version + 1,
    updated_at = now()
where id = :task_id
  and version = :expected_version;
```

Gerçek handler ayrıca policy scope, allowlist, status/dependency ve cross-workspace kontrollerini aynı transaction içinde yapmalıdır. `row_count = 0` olduğunda kayıt bulunamadı ile stale version güvenli biçimde ayrılır; yetkisiz kullanıcıya kaydın varlığı açıklanmaz.

### 6.2 Response sözleşmesi

Başarılı mutation:

```ts
{ ok: true, data: EditorTaskProjection, auditEventId: string, etag: string }
```

Stale mutation:

```ts
{
  ok: false,
  code: 'version_conflict',
  retryable: true,
  resourceType: 'editor_task',
  resourceId: string,
  expectedVersion: number,
  currentVersion: number,
  currentEtag: string,
  message: 'Görev başka bir kullanıcı tarafından güncellendi.'
}
```

`currentVersion/currentEtag` yalnız kullanıcı kaydı görmeye yetkiliyse döndürülür. Hassas alanlar veya başkasının özel notu conflict gövdesine girmez.

### 6.3 Conflict ile policy/status reddini ayırma

| Durum | Kod | Anlam |
|---|---|---|
| Beklenen version eski | `409 version_conflict` | Yenile, değişiklikleri karşılaştır; sessiz merge yok |
| Mevcut status bu geçişe izin vermiyor | `409 status_conflict` | Kayıt güncel, fakat komut artık geçerli değil |
| Hard dependency/DoD eksik | `409 precondition_blocked` | Geçiş için iş kuralı tamamlanmamış |
| Kullanıcının işlem/alan yetkisi yok | `403 policy_denied` | Kaydı veya gizli alanı sızdırmadan reddet |
| Body’de bilinmeyen/yanlış tip alan | `400 validation_error` | Hiçbir alan yazılmadı |

Conflict otomatik olarak son yazanı kazanan birleştirme yapmamalıdır. Aynı task’ta biri status, diğeri progress güncellese bile iki mutation aynı `expectedVersion` ile yarışıyorsa ikincisi conflict alır; istemci güncel projection’ı çekip kullanıcıya “yeniden dene / değişikliği koru” seçeneği gösterir.

Bir mutation hem task hem operation/service aggregate’ini değiştiriyorsa her ilgili version transaction içinde kilitlenmeli veya aggregate ETag’i birlikte doğrulanmalıdır. Task version’ını artırıp operation status’unu stale bırakmak kabul edilmez.

### 6.4 Audit

Şunların her biri audit üretir:

- başarılı task PATCH’i ve transition;
- rejected unknown field, policy denial, status/dependency blokajı;
- version conflict;
- atama ve reviewer değişikliği;
- blocker açma/kapama;
- output FileVersion bağlama;
- reopen/cancel işlemi.

Audit en az actor, UTC zamanı, action, resource, sonuç, gerekçe, expected/current version, request/correlation ID ve güvenli before/after alanlarını içerir. Conflict başarısız olsa da deneme kaybolmamalıdır.

## 7. P0 kabul testleri

1. Editör kendi task’ında `progress`, `progressNote`, `estimateMinutes`, `completionNote` günceller; response yeni version/ETag ve audit döner.
2. Aynı PATCH’e `ownerId`, `projectId`, `projectOperationId`, `assigneeId`, `reviewerId`, `status`, `dataClass`, `committedDue`, `version` veya bilinmeyen alan eklenince hiçbir kısmi update olmadan reddedilir.
3. `PATCH status` route’u yoktur veya `status` alanını reddeder; geçiş yalnız matrix kontrollü command ile yapılır.
4. `in_progress → ready_for_review` için görev DoD’si ve gerekli çıktı koşulu yoksa `409 precondition_blocked` döner.
5. `ready_for_review → completed` görev completion’ıdır; review otomatik onaylanmaz, operation teslim edilebilir hale gelmez.
6. Blocker açma `Blocker` kaydı üretir; blocker çözülmeden blocked görev tekrar üretime dönemez.
7. `ProjectService.ownerId`, `ProjectOperation.assigneeId`, `EditorTask.assigneeId` ve `Review.reviewerId` ayrı command/projection alanlarıdır; birinin PATCH’i diğerini değiştirmez.
8. Üretici kendisini reviewer seçemez; yalnız `requested_by <> reviewer_id` değil, çıktıyı üreten tüm task assignee’leriyle SoD kontrolü yapılır.
9. Farklı workspace kullanıcısı assignee/reviewer olamaz; pasif kullanıcı yeni işlem yapamaz.
10. İki client aynı `expectedVersion` ile güncelleme yaptığında ilk mutation başarılı, ikinci `409 version_conflict`; ikinci deneme sessizce ezme yapmaz.
11. Stale status transition ile stale progress PATCH aynı conflict sözleşmesini kullanır; geçerli olmayan mevcut status ile eski version ayrıştırılır.
12. Conflict, denial ve başarılı mutation audit’leri request/correlation ID ile sorgulanabilir.

## 8. Schema / policy canonical eşleşme denetimi

Mevcut `backend/src` artık genel PATCH’ten status’u ayırıyor ve `If-Match` ile conflict testi yapıyor; bu olumlu. Ancak TypeScript domain tipi, SQL migration, policy ve HTTP sözleşmesi hâlâ tek bir canonical model değil.

| Canonical alan | TypeScript / handler | SQL | Policy / mevcut sonuç | Karar |
|---|---|---|---|---|
| `projectOperationId` | `EditorTaskRecord` yok; yalnız service/repository tipinde `projectId` ve task ID kullanılıyor | `editor_task.project_operation_id` var | Policy `project_operation_id`i yasak alan sayıyor | Response ve repository task kaydına gerçek `projectOperationId` eklenmeli; `projectId` ancestor projection’ı olmalı |
| `progressNote` | `EditorTaskRecord`, patch ve service var | `editor_task`ta yok | Policy izinli | SQL/API’ye eklenmeli veya tüm katmanlardan çıkarılmalı; öneri eklenmesi |
| `completionNote` | Editorial slice ve rapor bekliyor | Yok | Yok | `ready_for_review`/completion command’inin kanıt alanı olarak tanımlanmalı; genel PATCH’e eklenmemeli |
| `estimateMinutes` | Editorial slice bekliyor | Yok | Yok | Günlük tahmin gerekiyorsa ayrı izinli PATCH alanı olarak tüm katmanlara eklenmeli |
| `blockerId` | Model ayrı `Blocker` ilişkisi istiyor; runtime `blocker: string` taşıyor | `editor_task.blocker` serbest text | Policy `blocker` izinli read alanı | `Blocker` tablosu/FK + `openBlocker/resolveBlocker` command’i; ham text kaldırılmalı |
| `outputFileVersionIds[]` | Domain modelde çoklu sürüm | Task SQL’inde yok; operation’da FK’siz tek input/output UUID var | Policy eski `output_file_id` adını kullanıyor | `editor_task_output` join tablosu veya canonical child relation; `attachTaskOutput` command’i |
| `reviewerId` | `EditorTaskRecord`ta var | `editor_task`ta yok; gerçek review tablosunda var | PATCH’te yasak | Task’tan çıkarılmalı veya aktif `Review.reviewerId` projection’ından türetilmeli |
| `ownerId` | Runtime `projectOwnerId` ile okunuyor | Task’ta yok | Policy ownerFields kararında kullanıyor | Task owner’ı yaratılmamalı; `ProjectService.ownerId` / operation assignee / task assignee ayrı çözümlenmeli |
| `dataClass` | `internal \| manuscript \| student_sensitive \| private_note \| finance` | Aynı sözlük | Tasarım notlarında `public_content`, `work_restricted`, `private_editor`, `child_sensitive` de kullanılıyor | Tek enum/sözlük ve migration kararı olmadan policy testi güvenilir değil |
| `version` / ETag | `If-Match` parse ediliyor, memory testinde artırılıyor | `version` var | Policy yalnız “conflict” diyor | Production repository’de atomic `WHERE id AND version` ve yeni ETag zorunlu |

### Kritik policy hatası: owner ile assignee aynı görünürlük değil

`policy.ts` şu anda `task.assigneeId === session.userId || task.projectOwnerId === session.userId` koşuluyla tam `ownerFields` döndürüyor. Bu iki ilişki farklıdır:

- Task assignee kendi görev alanlarını değiştirebilir.
- Project/service owner, görevi görme veya yönetme yetkisine ayrıca sahip olabilir; bu otomatik olarak assignee’nin özel ilerleme notunu tam okuma hakkı vermez.
- Lead/admin görünümü güvenli takım özeti olmalıdır; açık review/file grant’i yoksa özel task alanları redakte kalmalıdır.

Bu nedenle policy kararı `isOwner` gibi tek boolean yerine `relation: task_assignee | service_owner | project_primary_editor | reviewer | team_member` üzerinden alan projeksiyonu üretmelidir. Mevcut koşul, owner’ın görev içeriğini istemeden açma riski taşıyor.

## 9. Transition önkoşulları: mevcut kod ve açık kapılar

`transition-service.ts`te geçiş listesi tanımlı; fakat yalnız `task.status`, assignee policy’si ve tek bir sabit `OUTPUT_AND_DOD_REQUIRED` reddi kontrol ediliyor. Aşağıdaki kapılar gerçek repository/policy sorgularına bağlanmalıdır:

| Geçiş | Mevcut kod | Gerekli canonical önkoşul |
|---|---|---|
| `backlog → planned` | Serbest | Task operation’a bağlı; task scope’u aktif; gerekiyorsa WeekPlanItem ilişkisi mevcut |
| `planned → in_progress` | Yalnız görev assignee’si işlem yapabiliyor | Aktif assignee, workspace/data-class erişimi, operation `ready`, hard dependency çözülmüş, gerekli input mevcut |
| `in_progress → ready_for_review` | Her zaman `OUTPUT_AND_DOD_REQUIRED` ile reddediliyor | Bu fail-closed davranış doğru; fakat gerçek `TaskDoD`, output FileVersion ve quality evidence sorguları bağlanmadan geçiş açılamaz |
| `ready_for_review → completed` | Status değişimi dışında kontrol yok | Task DoD tamam, gerekli output referansı mevcut; bunun service/operation review’ı olmadığı açık kalmalı |
| `ready_for_review → in_progress` | Serbest | Review/changes requested veya lead reopen gerekçesi; aksi durumda görevi sessizce geri alma olmamalı |
| `in_progress → blocked` | Serbest, `blockerId` yok | Önce `openBlocker` command’i; transition yalnız açık Blocker ID ile |
| `blocked → planned/in_progress` | Serbest | Bağlı Blocker resolved/verified; çözüm aktörü ve zamanı mevcut |
| `in_progress → waiting_for_input` | Serbest | Beklenen input türü, bekleyen kişi/kayıt ve takip tarihi yapılandırılmış |
| `waiting_for_input → planned/in_progress` | Serbest | Beklenen input gerçekten geldi ve yetkili tarafından ilişkilendirildi |
| `cancelled` geçişleri | `reason` boş olabilir | `cancelled` için non-empty reason zorunlu; iptal edilen görev reopen edilemez veya ayrı yetkili command ister |
| `completed` sonrası | Son durum, reopen yolu yok | Ürün kararı açıkça “reopen yok” veya lead-only `reopenEditorTask` command’i olarak yazılmalı |

Özellikle mevcut `POST /transition` body’si yalnız `{to, reason}` kabul ediyor. `to = blocked` mümkün olduğu halde `Blocker` kaydı açılmasını zorunlu kılan bir `blockerId` veya ayrı command yok. Bu, rapordaki “blocker ayrı kaynak” kararını doğrudan ihlal ediyor.

### PATCH için ek status kapısı

`task-service.ts` mevcut durumda `completed`, `cancelled`, `blocked` veya `waiting_for_input` task’ında da `progress/progressNote` PATCH’ini kabul edebilir. Genel PATCH şu status kurallarını taşımalıdır:

- `completed` ve `cancelled`: normal edit PATCH’i kapalı.
- `blocked`: yalnız blokajı açıklayan güvenli not veya ayrı blocker command’i; üretim progress’i artırılamaz.
- `waiting_for_input`: yalnız bekleyen input/kişisel not alanları; “input geldi” kararı ayrı command.
- `in_progress` dışındaki üretim durumlarında progress güncelleme, geçerli task transition veya açık planlama policy’sine bağlanmalı.

Bu kontrol `validatePatch`ten sonra değil, policy + mevcut status + command türü birlikte değerlendirilerek yapılmalıdır.

## 10. Bu turun P0 kararları

1. `EditorTaskRecord`, HTTP projection ve repository aynı canonical field set’i kullanacak; runtime’da olmayan SQL alanı veya SQL’de olmayan policy alanı kalmayacak.
2. `projectOperationId` gerçek ancestor scope’unun tek kaynağı olacak; `projectId` yalnız türetilmiş güvenli projection alanı olacak.
3. `reviewerId` task alanı değildir; gerçek reviewer `Review.reviewerId`, review policy `ProjectService.requiredReviewPolicy`, planlanan operation reviewer’ı ise açıkça ayrı bir assignment’tır.
4. `blocker` serbest text değildir; `Blocker` kaydı açılmadan `blocked` transition’ı yapılamaz.
5. `outputFileVersionIds` genel PATCH alanı değildir; immutable file relation ve `attachTaskOutput` command’iyle bağlanır.
6. `in_progress → ready_for_review`, `blocked/waiting_for_input` dönüşleri ve cancellation için gerçek structured prerequisites uygulanmadan enum geçişi başarı sayılmaz.
7. `policy.ts`teki assignee/project-owner birleşimi ayrıştırılmalı; tam alan görünürlüğü ile task mutation yetkisi aynı karardan üretilmemelidir.

## P0 hükmü

`backend/001_core.sql` mevcut haliyle yalnız veri şeklinin taslağıdır; EditorTask backend dilimini kabul etmeye yetmez. Önce `POLICY-SPEC.md`, SQL kolonları, request schema ve test payload’ları tek canonical sözlüğe eşlenmeli; ardından transition command’leri, blocker FK’si, workspace/assignee invariants ve optimistic locking transaction’ı kurulmalıdır.

**Hüküm:** Bu dört kapı — gerçek PATCH whitelistesi, server-side status matrix’i, owner/assignee/reviewer ayrımı ve 409 conflict semantiği — uygulanıp negatif integration testleri geçmeden `EditorTask` endpoint’i P0 tamamlanmış sayılamaz.
