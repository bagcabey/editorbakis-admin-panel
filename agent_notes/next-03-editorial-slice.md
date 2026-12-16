# Editör Bakış — Editorial Slice 03 frontend çalışma sözleşmesi

**Kaynak:** Tester 03 bulguları T03-02–T03-08, `agent_notes/02-editorial-model.md`, `agent_notes/05-quality-security-plan.md`  
**Kapsam:** Proje detayının gerçek frontend çalışma sözleşmesi: yetki kapısı, hizmet/operasyon/görev ayrımı, dosya sürümü, kalite/review, revizyon, teslim, audit, atama ve takvim.  
**Kapsam dışı:** Backend uygulaması, gerçek depolama sağlayıcısı, ödeme, canlı bildirim kanalı. Bu dosya frontend’in bağlanacağı kanonik sözleşmeyi tanımlar.  
**Durum:** Tasarım/uygulama öncesi karar dokümanı. Kod değişikliği yapılmadı.

## 1. Dilimin amacı ve bitiş ölçütü

Proje detayında “editör işi tamamladı” ile “bağımsız kalite kontrolünden geçti ve teslim edilebilir” kararlarını birbirinden ayırmak.

Bu dilim ancak aşağıdaki zincir gerçek veri ve karar durumlarıyla gezilebildiğinde tamam sayılır:

```text
Project
  → ProjectService (kapsam/sahip/deadline/review politikası)
    → ProjectOperation (üretim / kontrol / teslim amacı)
      → EditorTask (kişinin somut işi)
        → FileVersion (girdi/çıktı sürümü)
          → QualityCheck + Review (bağımsız kalite kararı)
            → RevisionRound (karar sonrası düzeltme turu)
              → DeliveryEvent (belirli sürümün belirli alıcıya gönderimi)
```

Bitiş ölçütleri:

- Başka editörün proje ID’si bilinse bile route, veri ve eylem policy’den geçmeden açılmaz.
- Hizmet, operasyon, görev, dosya, review ve teslim ayrı görünür; tek “tamamlandı” checkbox’ı yoktur.
- Üretici ile zorunlu reviewer aynı kişi olamaz; istisna gerekçeli ve süreli bir policy kararıdır.
- Dosya sürümü seçilmeden quality/review/teslim kararı verilemez.
- Zorunlu kalite maddeleri ve bağımsız review onayı geçmeden teslim eylemi etkinleşmez.
- Her kapsam, atama, durum, sürüm, review, revizyon, teslim ve ret olayı audit’e yazılır.
- Görev ilerlemesi, sayaçlar, kuyruklar ve takvim aynı kanonik kaynaktan türetilir.

## 2. Kanonik nesne ayrımı

### 2.1 `ProjectService`

Projenin kabul edilmiş hizmet kapsamının değişmez snapshot’ıdır. Katalogdaki genel tanım değildir.

```ts
type ProjectService = {
  id: string;
  projectId: string;
  serviceCatalogItemId: string;
  catalogVersion: string;
  code: string;
  title: string;
  sequence: number;              // yalnız varsayılan görüntüleme sırası
  ownerId: string;
  reviewerId?: string;
  requiredReviewPolicy: 'none' | 'peer' | 'lead' | 'two_person';
  dataClass: 'public_content' | 'work_restricted' | 'private_editor' | 'child_sensitive';
  plannedStart?: string;
  committedDue?: string;
  status: ProjectServiceStatus;
  expectedDeliverables: DeliverableDefinition[];
  fileAccessClass: 'project_shared' | 'owner_only' | 'review_only' | 'restricted';
  scopeSnapshot: ScopeSnapshot;
  createdAt: string;
  updatedAt: string;
};
```

`ProjectService` şunları yapmaz:

- Bir kişinin tamamlayacağı görevi temsil etmez.
- Bir dosya sürümünü veya gönderilmiş teslimi temsil etmez.
- Katalog güncellendiğinde eski kabul edilmiş kapsamı sessizce değiştirmez.
- Reviewer kararını üretim tamamlanmasına bağlamaz.

### 2.2 `ProjectOperation`

Bir hizmetin somut üretim, kontrol veya teslim amacına ait çalışma turudur. Aynı hizmetin birden fazla operasyonu olabilir.

```ts
type ProjectOperation = {
  id: string;
  projectServiceId: string;
  operationType: 'production' | 'quality_check' | 'review' | 'revision' | 'delivery';
  operationCode: string;       // ör. tracked_changes_pass, clean_copy_review
  templateVersion: string;
  sequence: number;
  status: OperationStatus;
  primaryAssigneeId?: string;
  supportingAssigneeIds: string[];
  reviewerId?: string;
  inputFileVersionIds: string[];
  outputFileVersionIds: string[];
  expectedDeliverableDefinitionIds: string[];
  dependencyIds: string[];
  startedAt?: string;
  completedAt?: string;
  blockedReason?: string;
};
```

`sequence` yalnız gösterim/varsayılan plan içindir. Gerçek engelleme `OperationDependency` ile yapılır.

### 2.3 `EditorTask`

Bir kişinin tamamlayacağı en küçük anlamlı iştir. Görev tamamlanması hizmetin veya teslimin kabul edildiği anlamına gelmez.

```ts
type EditorTask = {
  id: string;
  operationId: string;
  projectServiceId: string;
  projectId: string;
  title: string;
  assigneeId: string;
  status: TaskStatus;
  progress: number;
  estimateMinutes?: number;
  inputFileVersionIds: string[];
  outputFileVersionIds: string[];
  blocker?: Blocker;
  completionNote?: string;
  updatedAt: string;
  version: number;
};
```

Editörün frontend’den güncelleyebileceği alanlar yalnız `status`, `progress`, `estimateMinutes`, `blocker`, `completionNote` ve izinli çıktı referanslarıdır. `ownerId`, `projectId`, `projectServiceId`, `committedDue`, kapsam, veri sınıfı ve `reviewDecision` form payload’ına alınmaz.

### 2.4 `FileVersion`

Belirli bir proje/hizmet/operasyon çıktısının değişmez sürüm kaydıdır. Dosyanın kendisi değil, güvenli dosya erişim metadata’sıdır.

```ts
type FileVersion = {
  id: string;
  projectId: string;
  projectServiceId?: string;
  operationId?: string;
  fileGroupId: string;
  versionNumber: number;
  label: 'source' | 'working' | 'tracked_changes' | 'clean_copy' | 'proof' | 'delivery';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
  scanStatus: 'pending' | 'clean' | 'quarantined' | 'failed';
  accessClass: 'project_shared' | 'owner_only' | 'review_only' | 'restricted';
  uploadedById: string;
  createdAt: string;
  supersedesId?: string;
  isImmutable: true;
};
```

Frontend sözleşmesi:

- Ham storage URL’si state, list veya audit görünümüne girmez.
- `scanStatus !== clean` sürüm review/teslim seçicisinde kullanılamaz.
- Önizleme, indirme ve sürüm seçimi ayrı eylemlerdir.
- İndirme/önizleme sonucu, başarısız olsa dahi audit sinyali üretir.
- Yeni sürüm eski sürümü silmez; `supersedesId` ile geçmişe bağlanır.

### 2.5 `QualityCheck` ve `Review`

`QualityCheck`, checklist maddelerinin kanıtlı sonucu; `Review`, bağımsız karar kaydıdır.

```ts
type QualityCheck = {
  id: string;
  operationId: string;
  templateItemCode: string;
  description: string;
  required: boolean;
  evidenceFileVersionIds: string[];
  result: 'unanswered' | 'pass' | 'fail' | 'not_applicable';
  note?: string;
  checkedById?: string;
  checkedAt?: string;
};

type Review = {
  id: string;
  operationId: string;
  fileVersionId: string;
  reviewerId: string;
  requestedById: string;
  status: ReviewStatus;
  decision?: 'approved' | 'changes_requested' | 'waived';
  decisionNote?: string;
  qualityCheckIds: string[];
  decidedAt?: string;
  separationOfDuty: 'pass' | 'blocked' | 'waived_with_reason';
};
```

Review kararı, üretim görevinin `completed` durumundan ayrı ve daha yüksek bir kalite kapısıdır. `approved` kararı yalnızca policy’nin izin verdiği reviewer tarafından verilebilir.

### 2.6 `RevisionRound`

Teslim/review sonucunda açılan kapsamlı ve sayılabilir düzeltme turudur; hizmet status alanına serbest not olarak yazılmaz.

```ts
type RevisionRound = {
  id: string;
  projectServiceId: string;
  sourceReviewId?: string;
  roundNumber: number;
  requestedById: string;
  ownerId: string;
  status: 'requested' | 'accepted' | 'in_progress' | 'submitted' | 'approved' | 'rejected' | 'closed';
  scopeSnapshot: ScopeSnapshot;
  unit: 'round' | 'page' | 'word' | 'hour' | 'deliverable_item';
  allowanceSnapshot?: number;
  requestedItems: RevisionItem[];
  inputFileVersionIds: string[];
  outputFileVersionIds: string[];
};
```

### 2.7 `DeliveryEvent`

Belirli `FileVersion` veya metin çıktısının belirli alıcıya gönderilmesi olaydır. Beklenen teslim kalemi değildir.

```ts
type DeliveryEvent = {
  id: string;
  projectId: string;
  projectServiceId?: string;
  deliverableDefinitionId: string;
  fileVersionId: string;
  recipientId: string;
  channel: 'portal' | 'email' | 'download' | 'manual';
  status: 'draft' | 'ready' | 'sent' | 'received' | 'accepted' | 'rejected' | 'failed';
  sentById?: string;
  sentAt?: string;
  note?: string;
  auditEventId: string;
};
```

`DeliveryEvent` oluşturulması için kanonik deadline değil, seçilen sürüm, gerekli quality/review kararları ve teslim alıcısı doğrulanır.

## 3. Ayrı status sözlükleri ve geçişler

Serbest `Aktif`, `Review`, `Revizyonda`, `Tamamlandı` etiketleri frontend state’inde kanonik status olarak kullanılmaz. UI etiketleri enum’dan türetilir.

### 3.1 `ProjectServiceStatus`

```text
proposed → accepted → scheduled → ready → in_progress
in_progress → internal_review → client_review → revision → approved → delivered → closed
her normal üretim durumu → blocked | waiting_for_input
accepted / scheduled / ready / in_progress / blocked → cancelled
```

Kurallar:

- `accepted` olmadan operasyon planlanamaz.
- `revision` hizmetin yeni teslim/review turudur; proje yaşam döngüsü status’u değildir.
- `delivered` yalnız `DeliveryEvent.sent/received` ile ilişkilidir.
- `closed` geri alınamaz son durum değildir; kontrollü reopen yolu ayrı policy ile tanımlanır.

### 3.2 `OperationStatus`

```text
planned → ready → in_progress → internal_review → client_review → revision → approved → delivered → closed
ready / in_progress / internal_review / client_review / revision → waiting_for_input | blocked
planned / ready / in_progress / blocked → cancelled
```

- `internal_review` operasyonun kontrol aşamasıdır.
- `approved` reviewer kararının sonucu olmadan elle seçilemez.
- Proof işlerinde `proof_review` ve `press_ready` gibi domain checkpoint’leri `approved` ile eş anlamlı değildir.

### 3.3 `TaskStatus`

```text
backlog → planned → in_progress → ready_for_review → completed
backlog / planned / in_progress / ready_for_review → waiting_for_input | blocked | cancelled
```

- `completed` yalnız görev teslimidir.
- `ready_for_review` review talebi başlatabilir; review onayı değildir.
- “Bu hafta” status değildir; `WeekPlanItem` ilişkisidir.

### 3.4 `ReviewStatus`

```text
requested → assigned → in_review → changes_requested → approved
requested → waived
```

- `changes_requested` en az bir `RevisionRound` veya gerekçeli kapsam dışı kararı gerektirir.
- `approved` için reviewer, dosya sürümü, zorunlu quality check’ler ve SoD policy’si geçmelidir.
- Üretici ile reviewer aynı kişi ise `blocked`; istisna varsa gerekçe, yetkili ve süre kaydedilir.

### 3.5 `FileVersion` ve `DeliveryEvent`

Dosya sürümünün status’u mutasyona uğratılmaz; yükleme/scan/erişim state’i ayrı tutulur:

```text
uploaded → scan_pending → clean | quarantined | scan_failed
```

Teslim:

```text
draft → ready → sent → received → accepted
ready / sent / received → rejected | failed
```

`ready` için zorunlu kalite/review kapıları tamamlanmış olmalı; `sent` sonrası dosya sürümü değiştirilmez, yeni sürüm ve yeni teslim olayı açılır.

## 4. Bağımlılık ve karar kapıları

### 4.1 `OperationDependency`

```ts
type OperationDependency = {
  id: string;
  predecessorOperationId: string;
  successorOperationId: string;
  type: 'finish_to_start' | 'start_to_start' | 'finish_to_finish' | 'start_to_finish';
  isHard: boolean;
  workflowVersion: string;
  status: 'active' | 'resolved' | 'waived' | 'cancelled';
  waivedById?: string;
  waiverReason?: string;
};
```

Frontend davranışı:

- Sert bağımlılık çözülmeden sonraki operasyonun `ready/in_progress` eylemi disabled olur.
- Disabled state yalnız renk değildir; neden, öncül operasyon ve eksik karar açıklanır.
- Bağımlılık döngüsü kaydetme sırasında hata olarak gösterilir.
- Bağımlılık waiver’ı yalnız yetkili baş editör/uygun rol için görünür; gerekçe zorunludur.

### 4.2 Karar matrisi

| Eylem | Gerekli önkoşullar | Ayrı karar mı? |
|---|---|---|
| Görevi tamamla | Görev girdileri mevcut; görev sahibi yetkili | Evet, yalnız görev kararı |
| Review iste | Görev `ready_for_review`; çıktı `clean`; reviewer atanmış | Evet |
| Quality check başlat | İlgili operation `internal_review`; sürüm seçilmiş | Evet |
| Review approve | Tüm zorunlu check’ler `pass`; reviewer uygun; SoD geçer | Evet |
| Revizyon aç | `changes_requested` veya yetkili revizyon talebi; kapsam snapshot’ı | Evet |
| Teslimi hazırla | Beklenen deliverable’lar mevcut; review `approved`; sürüm clean | Evet |
| Teslim gönder | Teslim alıcısı/kanalı doğrulanmış; `DeliveryEvent.ready` | Evet |
| Projeyi kapat | Gerekli hizmetler delivered/closed; teslim audit’i mevcut | Evet |

## 5. Yetki ve sahiplik sözleşmesi

Frontend her route/komponent için `PolicyDecision` bekler. `allowed` false ise yalnız güvenli redakte projection ve sonraki adım gösterilir.

```ts
type PolicyDecision = {
  allowed: boolean;
  reasonCode?:
    | 'not_authenticated'
    | 'workspace_denied'
    | 'ownership_denied'
    | 'data_class_denied'
    | 'operation_denied'
    | 'separation_of_duty'
    | 'dependency_blocked'
    | 'status_blocked';
  visibleFields: string[];
  allowedActions: string[];
  grantId?: string;
  expiresAt?: string;
};
```

### 5.1 Roller

| Rol/ilişki | Görür | Değiştirir | Değiştiremez |
|---|---|---|---|
| Proje/hizmet sahibi editör | İzinli proje, kendi görevleri, izinli dosya sürümleri | Görev status/progress/blocker/çıktı; kendi not alanları | Kapsam, owner, canonical deadline, reviewer kararı, teslim alıcısı |
| Baş editör | Yetkili workspace’te güvenli proje özeti ve atanmış review kuyruğu | Hizmet/görev/reviewer ataması, kapsam istisnası, kalite/review kararı, teslim kapısı | Yetkisiz child/private tam metin; break-glass olmadan restricted alan |
| Bağımsız reviewer | Kendisine atanmış review operation’ı, seçilen sürüm ve check’ler | Quality sonucu, review kararı ve gerekçesi | Kendi ürettiği işin zorunlu ikinci review’su |
| Yönetici/admin | Üyelik/rol/grant metadata’sı | Rol, grant, kullanıcı durumu | Sırf admin olduğu için manuscript/child-sensitive tam içerik |
| Teslim sahibi | Hazır teslim paketi ve olay kaydı | DeliveryEvent hazırlama/gönderme, kanal/not | Review kararı veya kalite maddesi |

### 5.2 Route seviyesinde default deny

`/isler/:projectId` route’u önce proje kimliğiyle değil policy ile açılır. İlk yükleme akışı:

```text
route param → project scope resolve → policy decision → safe projection → allowed actions
```

Beklenen hata davranışları:

- Kaydı yok veya erişim yok: “İş bulunamadı”/404; başka proje varlığını ele verme.
- Kayıt görünür, ayrıntı kısıtlı: metadata + redakte alanlar; özel not/dosya/ödev yok.
- İşlem yasak: buton gizlemek yerine disabled/tooltip veya güvenli açıklama; backend kararı yine zorunlu.
- Grant süresi dolmuş: içerik ve signed URL geçersiz; audit’te deneme görünür.

## 6. Route ve ekran planı

### 6.1 Kanonik route ağacı

```text
/isler
  /isler/:projectId
    /ozet
    /kapsam
    /plan
    /dosyalar
    /kontrol
    /revizyonlar
    /teslimatlar
    /notlar
    /gecmis

/calisma-masasi
  /calisma-masasi/review
  /calisma-masasi/revizyon
  /calisma-masasi/teslim
  /calisma-masasi/blocker

/takvim
  ?scope=mine|team&project=:projectId&editor=:editorId

/ekip
  /ekip/ozet
  /ekip/atama
  /ekip/kapasite
```

`/isler/:id/review` gibi belirsiz alt route’lar aynı genel detay sayfasına sessizce düşmez. Her alt route kendi loader/policy/empty/error sözleşmesine sahiptir.

### 6.2 Proje detay yerleşimi

Üst sabit bağlam:

- Proje adı, eser/yazar, proje ID, güvenlik sınıfı ve yetki görünümü.
- Genel proje lifecycle status’u ile seçili hizmet status’u ayrı.
- Kanonik teslim tarihi, çalışma bloğu ve gecikme nedeni birbirinden ayrı.
- `Sonraki izinli adım` tek birincil eylem olarak gösterilir.

Sekmeler:

1. **Özet:** hizmet/operasyon durum özeti, blockers, sonraki adım, teslim riski.
2. **Kapsam:** ProjectService snapshot, katalog sürümü, sıra, sahip, reviewer politikası, deliverable listesi.
3. **Plan:** operasyonlar, görevler, bağımlılık grafiği, assignee ve tarih planı.
4. **Dosyalar:** FileVersion listesi, scan/erişim sınıfı, önizleme, yeni sürüm yükleme.
5. **Kontrol:** QualityCheck maddeleri, kanıt sürümleri, reviewer atama ve Review state.
6. **Revizyonlar:** RevisionRound listesi, tur kapsamı, hak snapshot’ı, girdiler/çıktılar.
7. **Teslimatlar:** DeliverableDefinition ve DeliveryEvent listesi, sürüm/alıcı/kanal/karar.
8. **Notlar:** görünürlük etiketi her notta; özel not policy ile redakte.
9. **Geçmiş:** kullanıcı aktivitesi ile audit ayrımı; filtre ve değişen alan özeti.

### 6.3 Çalışma masası kuyrukları

Proje içi ekranların çapraz kuyruk karşılığı:

- `Bana ait görevler`
- `Review bekleyenler`
- `Revizyon bekleyenler`
- `Teslim yaklaşanlar`
- `Blocker’lar`

Kuyruk kartı en az proje, hizmet, operasyon, sonraki adım, owner/reviewer, seçili sürüm, deadline ve güvenli status alanlarını gösterir. Sayaçlar hardcode edilmez; aynı query/selectors ile proje detayına bağlanır.

## 7. UI bileşen sözleşmesi

### 7.1 `ProjectContextHeader`

Props:

```ts
{ project: SafeProjectProjection; policy: PolicyDecision; nextAction?: ActionDescriptor }
```

Gösterir: proje kimliği, data class etiketi, owner, baş editör, canonical deadline, lifecycle status, yetki banner’ı ve tek birincil sonraki adım.

Kabul: yetki banner’ı yalnız metin değildir; `policy.allowedActions` ile butonlar ve alanlar tutarlıdır.

### 7.2 `ServiceScopeRail` / `ServiceScopeCard`

Kart alanları: hizmet adı/kodu, katalog sürümü, owner, reviewer policy, status, planned start, committed due, progress, blocked reason, deliverable/review sinyali.

Davranış: kart gerçek link veya button’dur; seçildiğinde `/kapsam?service=:id` veya yan panel açılır. Salt `<article>` tıklanabilir gibi görünmez.

### 7.3 `OperationPlan`

Her operation için: amaç, input/output sürümü, assignee, reviewer, status, bağımlılıklar, blocker ve izinli geçişler.

Davranış: sert bağımlılık çözülmemişse sonraki geçiş disabled + açıklamalıdır. Sıra numarası tek başına “hazır” anlamına gelmez.

### 7.4 `TaskList`

Görev satırı: başlık, operation, assignee, status, progress, deadline, blocker, sürüm bağlantıları ve son güncelleme.

Davranış: checkbox, `EditorTask` transition dispatch eder; local DOM toggling yapmaz. Optimistic update conflict olursa önceki state’e dönüp açık hata/yenileme eylemi gösterir.

### 7.5 `FileVersionList`

Sütun/kart: dosya adı, sürüm, tür etiketi, scan state, uploaded by, created at, access class, input/output kullanımı, seçilebilirlik.

Davranış: `preview`, `download`, `selectForReview`, `selectForDelivery` ayrı action ve policy çağrısıdır. Quarantine/failed sürüm görünür olabilir ama seçilemez.

### 7.6 `QualityChecklist`

Her madde: kod, açıklama, zorunluluk, result, kanıt, checked by, checked at, not.

Davranış: zorunlu maddeler cevaplanmadan `ReviewRequest` veya `DeliveryReady` dispatch edilmez. `not_applicable` gerekçe ister.

### 7.7 `ReviewDecisionPanel`

Gösterir: seçili FileVersion, reviewer kimliği, SoD sonucu, quality özeti, karar seçenekleri, gerekçe alanı ve audit önizlemesi.

Davranış:

- Üretici = reviewer ise `blocked` state ve neden görünür.
- `changes_requested` seçilirse RevisionRound oluşturma veya mevcut tura bağlama zorunludur.
- `approved` sonrası aynı sürüm üzerinde sessiz değişiklik yapılamaz; yeni sürüm yeni review gerektirir.

### 7.8 `RevisionRoundPanel`

Gösterir: tur numarası, source review, talep maddeleri, kapsam/hak snapshot’ı, owner, durum, input/output sürümleri.

Davranış: kapsam dışı madde ayrı karar ister; revizyon notu hizmet status’una gömülmez.

### 7.9 `DeliveryReadiness` / `DeliveryComposer`

Gösterir: beklenen deliverable’lar, seçili sürüm, quality/review kararları, alıcı, kanal, not, retention/access uyarısı.

Davranış: eksik kapılar listelenir; gönder butonu yalnız `DeliveryEvent.ready` policy’sinde etkinleşir. Gönderim sonrası immutable olay özeti ve audit ID görünür.

### 7.10 `ActivityTimeline` ve `AuditTimeline`

İki ayrı bileşen:

- `ActivityTimeline`: kullanıcıya sade, proje bağlamlı hareketler.
- `AuditTimeline`: yetkili role; actor/effective actor, action, target, result, denial reason, changed fields, correlation ID, grant/break-glass.

Global aktiviteler proje geçmişine karıştırılmaz.

## 8. Frontend veri sözleşmesi ve state yönetimi

### 8.1 Loader sonucu

Her detail loader aşağıdaki zarfı döndürür:

```ts
type ProjectDetailPayload = {
  project: SafeProjectProjection;
  services: ProjectServiceProjection[];
  operations: ProjectOperationProjection[];
  tasks: EditorTaskProjection[];
  files: FileVersionProjection[];
  qualityChecks: QualityCheckProjection[];
  reviews: ReviewProjection[];
  revisions: RevisionRoundProjection[];
  deliveries: DeliveryEventProjection[];
  policy: PolicyDecision;
  counts: DerivedCounts;
  etag: string;
};
```

Frontend mock verisi de bu şekli korur. `service` string’i veya tek `progress` alanı gerçek çalışma state’i yerine geçmez.

### 8.2 Mutasyon sonucu

```ts
type MutationResult<T> =
  | { ok: true; data: T; auditEventId: string; etag: string }
  | { ok: false; code: PolicyErrorCode | ConflictCode | ValidationCode; message: string; retryable: boolean };
```

Mutasyonlar:

- `updateTaskProgress`
- `transitionTask`
- `assignOperation`
- `requestReview`
- `recordQualityCheck`
- `decideReview`
- `createRevisionRound`
- `uploadFileVersion`
- `prepareDelivery`
- `sendDelivery`

`owner_id`, `project_id`, `committed_due`, `data_class`, `review_decision` gibi alanlar genel `updateProject` payload’ına konulmaz.

### 8.3 Yükleniyor/boş/hata/yetkisiz durumları

Her sekme için dört durum zorunludur:

- **Loading:** bağlam skeleton; hassas eski veri flash edilmez.
- **Empty:** neden ve birincil sonraki adım; ör. “Henüz FileVersion yok → kaynak dosyasını yükle”.
- **Error:** güvenli hata kodu, retry ve destek/audit referansı.
- **Denied:** kaydın varlığını gereksizce doğrulamayan redakte açıklama.

## 9. Audit olay sözleşmesi

Bu dilimde en az şu olaylar UI action’dan emit edilir:

```text
project_view_denied
service_scope_changed
operation_assigned
task_transitioned
task_update_denied
file_version_uploaded
file_version_previewed
file_version_downloaded
quality_check_recorded
review_requested
review_assigned
review_decided
review_separation_blocked
revision_round_created
delivery_prepared
delivery_sent
delivery_denied
calendar_scope_viewed
calendar_entry_created
calendar_entry_update_denied
```

Her olayda en az `actorId`, effective actor, UTC time, workspace/project target, action, result, reason, changed fields, request/correlation ID ve grant/break-glass ID bulunur. Audit yazılamazsa hassas işlem başarıyla gösterilmez; kullanıcıya retry/işlem durumu verilir.

## 10. Takvim ve atama entegrasyonu

Takvim proje içindeki kanonik deadline’ın sahibi değildir.

### 10.1 Takvim kayıtları

```ts
type CalendarEntry = {
  id: string;
  ownerId: string;
  projectId?: string;
  operationId?: string;
  kind: 'work_block' | 'meeting' | 'workshop' | 'delivery';
  visibility: 'private' | 'project_shared' | 'team_summary';
  startsAt: string;
  endsAt: string;
  title: string;
  status: 'planned' | 'completed' | 'cancelled';
};
```

Kişisel görünüm `private` ayrıntıyı gösterebilir; ekip görünümü yalnız `team_summary` projection’ı gösterir. Başkasının özel başlığı, dosya adı, öğrenci veya özel notu filtre/export yoluyla dönmez.

### 10.2 Atama

Atama paneli şu kontrolleri sırayla gösterir:

1. Yetkili rol/workspace.
2. Kullanıcının iş alanı ve veri sınıfına erişimi.
3. Aktif görev/kapasite ve teslim çakışması.
4. Reviewer ile üretici separation-of-duty.
5. Kanonik deadline’ın etkilenmediği uyarısı.
6. Onay, audit ve bildirim özeti.

Atama yalnız `ProjectService.ownerId`, `ProjectOperation.primaryAssigneeId`, `EditorTask.assigneeId` veya `Review.reviewerId` için ayrı action’dır. Genel proje düzenleme formu owner’ı mass-assign edemez.

## 11. Kabul senaryoları

### Pozitif senaryo A — Bağımsız review’dan teslim

1. Baş editör `ProjectService` kapsamını ve reviewer politikasını görür.
2. Üretici editör görevini tamamlar ve clean/track changes sürümünü yükler.
3. Reviewer farklı kullanıcı olarak atanır.
4. Reviewer zorunlu quality maddelerini kanıtla tamamlar.
5. Reviewer `approved` kararı ve notu verir.
6. Teslim sahibi approved sürümü seçer; alıcı/kanal doğrulanır.
7. `DeliveryEvent.sent` oluşur; proje geçmişi ve audit güncellenir.

**Beklenen:** Görev tamamlandıktan hemen sonra teslim butonu açılmaz; review ve sürüm kapıları tamamlanır.

### Negatif senaryo B — Üretici kendini reviewer seçiyor

1. Editör üretim görevini tamamlar.
2. Aynı kullanıcı review atamayı dener.

**Beklenen:** `separation_of_duty` nedeniyle işlem reddedilir; UI neden gösterir, audit olayı oluşur, teslim/review kapısı açılmaz.

### Negatif senaryo C — ID ile başka proje

1. Editör A, Editör B’nin proje ID’sini URL’ye yazar.

**Beklenen:** 404/güvenli red; özel not, dosya metadata’sı, görev veya reviewer bilgisi sızmaz; reddedilen erişim audit’e girer.

### Negatif senaryo D — Eski sürümle teslim

1. Review approved sürüm 3 için verilmişken kullanıcı sürüm 2’yi teslim seçer.

**Beklenen:** Sürüm 2 review ile bağlı değilse `status_blocked`; teslim hazırlanmaz.

### Negatif senaryo E — Takvimden deadline değiştirme

1. Kullanıcı proje teslim gününe bağlı çalışma bloğunu taşır.

**Beklenen:** Yalnız `CalendarEntry` değişir; `ProjectService.committedDue` değişmez. Kanonik deadline için ayrı yetkili action gerekir.

### Negatif senaryo F — Eşzamanlı görev güncellemesi

1. İki kullanıcı aynı `EditorTask` sürümünü açar.
2. İkisi de ilerleme/status günceller.

**Beklenen:** İlk geçerli update yeni etag üretir; ikincisi conflict mesajı alır, sessizce üzerine yazmaz.

## 12. Uygulama sırası

1. **Kimlik/policy kabuğu:** `currentUser`, workspace, `PolicyDecision`, safe projection, 404/denied state.
2. **Route/loader sözleşmesi:** proje detay sekmeleri, payload zarfı, loading/empty/error durumları.
3. **Kapsam ve plan:** ProjectService, ProjectOperation, EditorTask, dependency graph, assignment panel.
4. **Dosya:** FileVersion listesi, upload state, scan/preview/download policy.
5. **Kalite/review:** QualityChecklist, ReviewDecisionPanel, SoD ve transition guard.
6. **Revizyon:** RevisionRound, kapsam/hak snapshot’ı, changes requested akışı.
7. **Teslim:** DeliveryReadiness, DeliveryComposer, DeliveryEvent, recipient/channel/audit.
8. **Takvim/ekip entegrasyonu:** scope gerçek filtreleri, assignment/capacity ve canonical deadline ayrımı.
9. **Sayaç/audit:** derived counts, queue selectors, Activity/Audit ayrımı ve ret olayları.
10. **Negatif test paketi:** IDOR, mass assignment, SoD, expired grant, old file version, conflict, private calendar ve child-sensitive projection.

## 13. Dilim kabul kararı

Bu sözleşme uygulanmadan mevcut prototipteki `Düzenle`, `Durumu değiştir`, `Not ekle`, hizmet kartı, editör filtresi, `Etkinlik ekle` ve checkbox eylemleri “çalışıyor” kabul edilmemeli. Görünür bir butonun veya etiketin bulunması, state transition, policy kararı ve audit kanıtı yoksa yalnız görsel prototiptir.

**Release gate:** T03-02–T03-08 için pozitif ve negatif senaryolar geçmeden Editorial Slice 03 yayın/teslim kararına hazır değildir.
