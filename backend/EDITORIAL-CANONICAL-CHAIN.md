# Editör Bakış — Kanonik Editoryal Zincir Sözleşmesi

**Sürüm:** 0.1 / 16 Aralık 2026  
**Durum:** Tasarım ve üretim kabul sözleşmesi; uygulama değildir.  
**Kapsam:** `Work → Project → ProjectService → Operation → EditorTask → FileVersion → QualityCheck → Review → RevisionRound → DeliveryEvent`  
**Release hükmü:** Bu sözleşmenin bütün zorunlu kapıları gerçek PostgreSQL, gerçek kimlik doğrulama ve uçtan uca fixture ile kanıtlanana kadar **NO-GO**.

## 1. Bu belgenin amacı

Bu belge, bir eserin sisteme girişinden teslim edilmesine kadar olan editoryal
iş akışının tek kanonik sözleşmesidir. Ekranların, route handler’ların,
repository’lerin, background worker’ların ve test fixture’larının aynı zinciri
uygulaması gerekir.

Bu belge üç şeyi birbirinden ayırır:

1. **Mevcut kanıt:** Çalışma alanındaki kod ve SQL’in bugün gerçekten yaptığı.
2. **Kanonik kural:** Üretim sistemi için bundan sonra zorunlu olan davranış.
3. **Varsayım / ürün kararı:** Uygulama başlamadan önce açıkça sabitlenmesi gereken,
   mevcut dosyalardan kanıtlanmayan karar.

Bir UI etiketi, client tarafındaki `allowedActions` hesabı veya fixture testi,
sunucu ve veritabanı kuralının yerine geçmez. Yetki, bütün geçişler ve bütün
teslim kapıları server-side uygulanır.

## 2. Zincirin doğru yorumu

Bu zincir düz bir 1:1 liste değil, kökleri ortak bir kanonik grafiktir:

```text
Work
└── Project
    └── ProjectService  (kabul edilmiş hizmet snapshot’ı)
        └── Operation   (seçilen hizmet içindeki atomik iş alanı)
            └── EditorTask
                └── Artifact link ── FileVersion (immutable kanıt)
                                      └── QualityCheck
                                            └── Review
                                                  └── RevisionRound
                                                        └── DeliveryEvent
```

`FileVersion` bir görevin çocuğu olarak ezilen tek dosya değildir. Her yükleme
yeni bir sürüm üretir; sürüm, bir veya daha fazla operation/task bağında
kanıt olarak seçilir. `QualityCheck` ve `Review`, seçilmiş `FileVersion` kümesine
bağlanır. `RevisionRound` bir review kararından doğar; `DeliveryEvent` ise
onaylanmış bir hizmet deliverable’ının belirli dosya sürümünü dışarıya taşıyan
olaydır.

Her düğüm ve ilişki için değişmez temel kurallar:

- Tüm kaynaklar aynı `workspace` kapsamındadır; yalnız FK bulunması kapsam
  güvenliği sayılmaz. Ancestor zinciri de transaction içinde doğrulanır.
- Bir alt kaynak, ebeveyn kaynak silinerek veya başka workspace’e taşınarak
  yetkisiz biçimde erişilebilir hâle gelemez.
- Her mutable aggregate kendi `version` değerini taşır. `version`, hizmet
  kataloğunun semantik sürümüyle aynı şey değildir.
- Bütün mutation’lar yetki, geçiş kapısı, optimistic lock ve audit yazımını
  tek transaction sınırında yürütür.
- Client hiçbir zaman `workspaceId`, `actorId`, `ownerId`, `reviewerId`,
  `scanStatus`, `version`, `status`, `approvedAt` veya audit alanlarını
  güvenilir kaynak olarak gönderemez.

## 3. Kanonik varlık sözleşmeleri

### 3.1 Work — editoryal eser kökü

`Work`, editörün üzerinde çalıştığı eserin workspace içindeki kök kaydıdır.
Başlık, yazar gösterim adı ve veri sınıfı burada bulunur; hizmet seçimi ve
operasyon durumu burada tutulmaz.

Zorunlu anlamı:

- `workspaceId`: tenant sınırı.
- `title`, `authorDisplayName`: kullanıcıya gösterilebilen temel kimlik.
- `dataClass`: `manuscript`, `student_sensitive`, `private_note` gibi sınıf.
- `createdBy`, timestamps ve aggregate `version`.
- Arşivlenen veya legal-hold altındaki Work fiziksel olarak silinmez; silme/
  anonimleştirme retention prosedürüdür.

Bir Work birden fazla Project veya hizmete sahip olabilir; aynı Work üzerindeki
iki Project’in dosya ve teslimleri birbirine karıştırılamaz.

### 3.2 Project — çalışma konteyneri

`Project`, belirli Work için yürütülen müşteri/iş konteyneridir. Proje sahibi
veya primary editor, hizmet sahibiyle karıştırılmaz:

- **Project owner / primary editor:** koordinasyon bağlamı.
- **ProjectService owner:** belirli bir hizmetin iş sahibi.
- **Operation assignee:** belirli operasyonun uygulayıcısı.
- **EditorTask assignee:** en küçük yapılabilir görevin uygulayıcısı.

Project oluşturulmadan hizmet veya operation açılamaz. Workspace, Work ve
Project eşleşmeleri her sorguda birlikte doğrulanır.

Önerilen lifecycle:

```text
draft → awaiting_acceptance → planned → active → completed → archived
                              └──────→ blocked / cancelled
```

`completed` yalnızca zorunlu hizmetler terminal olarak `closed` veya açıkça
`cancelled` olduğunda verilebilir. `archived` mutation kabul etmez; yalnız
retention/break-glass prosedürü audit ile çalışabilir.

### 3.3 ProjectService — kabul edilmiş hizmet ve snapshot sınırı

`ProjectService`, katalogdan seçilen hizmetin bu Project için kabul edilmiş
kapsamıdır. Katalog satırı referans olarak kalır; üretim akışı katalogdan tekrar
okunarak geriye dönük değiştirilemez.

#### 3.3.1 Snapshot zorunluluğu

`accepted` durumuna geçiş atomik olarak aşağıdaki immutable snapshot’ı üretir:

```json
{
  "schemaVersion": 1,
  "catalogItemId": "catalog-redaction-v7",
  "catalogVersion": 7,
  "serviceCode": "editorial-development",
  "canonicalName": "Geliştirici editörlük",
  "domain": "editorial",
  "selectedScopes": [
    { "code": "structure", "label": "Yapı ve akış", "required": true },
    { "code": "line_edit", "label": "Satır editörlüğü", "required": false }
  ],
  "workflowTemplateVersion": 3,
  "deliverables": [
    { "code": "edited-manuscript", "label": "Düzeltilmiş eser", "required": true }
  ],
  "dor": {
    "requiresCleanInput": true,
    "requiresAssignedOwner": true,
    "requiresIndependentReviewer": true
  },
  "dod": {
    "requiredQualityCodes": ["scope", "consistency", "format"],
    "requiresReviewApproval": true,
    "requiresCleanOutput": true
  },
  "reviewPolicy": {
    "independent": true,
    "allowedReviewerRoles": ["lead_editor", "coordinator", "admin"]
  },
  "revisionPolicy": {
    "maxRounds": 2,
    "overrideRole": "admin"
  },
  "dataPolicy": {
    "dataClass": "manuscript",
    "retentionPolicyVersion": "manuscript-v1"
  }
}
```

Snapshot ile birlikte server tarafından:

- `serviceSnapshotVersion` (ilk kabulde `1`, amendment ile artar),
- canonical JSON üzerinden `snapshotHash`,
- `acceptedBy`, `acceptedAt`,
- kullanılan katalog sürümü ve workflow template sürümü

saklanır.

`catalog_snapshot` JSON’ı kabulden sonra update edilemez. Hizmet kapsamı
değişirse eski snapshot geriye dönük oynanmaz; yeni bir **service amendment /
snapshot version** açılır ve hangi operation’ların yeni sürüme ait olduğu audit
edilir. Eski teslimler eski snapshot’a bağlı kalır.

#### 3.3.2 Hizmet sahipliği

`ownerId`, hizmetin iş sahibi ve editöryal sorumlusudur. Owner:

- kendi hizmetinin kapsamını ve operation atamalarını yönetebilir;
- kendi hizmetine ait dosya/kalite/review görünümünü görebilir;
- kendisini reviewer olarak atayamaz ve kendi üretimini onaylayamaz;
- başka editörün özel task notunu veya hassas atölye verisini otomatik olarak
  göremez.

Hizmet owner’ı ile reviewer aynı kişi olamaz. Üretim sistemi bu ayrımı yalnız
UI’da değil DB constraint/policy ve domain command seviyesinde zorlar.

### 3.4 Operation — hizmet içindeki atomik operasyon

Bir `Operation`, snapshot’ta seçilmiş hizmet scope’larından biri veya bir
workflow adımıdır. Operation, hizmetin tamamı değildir; bir hizmette birden çok
operation olabilir.

Zorunlu alanlar:

- `projectServiceId`, `operationCode`, `operationTemplateVersion`;
- `assigneeId`, gerekliyse `reviewerId`;
- `inputFileVersionId` ve output ilişkisinin yalnız referans olması;
- `status`, `version`, timestamps;
- DoR/DoD kanıtlarının operation ve seçilmiş artifact sürümüyle ilişkisi.

Operation assignee’si yalnız kendisine atanmış operation/task mutation’larını
yapar. Atama, yeniden atama, reviewer seçimi ve hizmet kapsamı değişimi ayrı
komutlardır; genel PATCH ile değiştirilemez.

Önerilen lifecycle:

```text
planned → ready → in_progress → internal_review → approved → delivered → closed
                      ├──────→ blocked / waiting_for_input / cancelled
                      └──────→ revision
```

`ready` DoR, `approved` Review + DoD, `delivered` ise ilgili service delivery
kapısı ile doğrulanır.

### 3.5 EditorTask — uygulanabilir iş birimi

`EditorTask`, Operation’ın editörün günlük çalışma planına girebilecek en küçük
uygulanabilir parçasıdır. Mevcut ilk dilimde yalnız `progress` ve
`progressNote` PATCH edilebilmesi bu modelin dar bir alt kümesidir.

Kanonik görev alanları:

- operation, assignee, başlık/açıklama, sıra ve due;
- `status`, `progress`, `progressNote`, blocker/input request referansı;
- DoR/DoD checklist referansları;
- input/output artifact linkleri;
- aggregate `version` ve `allowedActions` ile hesaplanan komut yüzeyi.

Görev durumları ve minimum kapıları:

| Geçiş | Zorunlu kapı |
|---|---|
| `backlog → planned` | operation ve assignee atanmış olmalı |
| `planned → in_progress` | task DoR tamamlanmış, input gerekiyorsa clean olmalı |
| `in_progress → blocked` | serbest `blocker` metni değil, Blocker kaydı |
| `in_progress → waiting_for_input` | InputRequest kaydı |
| `in_progress → ready_for_review` | DoD checklist, output FileVersion, clean scan |
| `ready_for_review → completed` | bağımsız review sonucu ve operation kapısı |
| `blocked/waiting_for_input → planned/in_progress` | blocker/input çözümü ve audit |
| `completed → *` | normal kullanıcı için geçiş yok; yeni revision command gerekir |
| `* → cancelled` | yetkili rol + neden + audit |

### 3.6 FileVersion — immutable dosya kanıtı

Bir dosyanın üzerine yazılmaz. Her upload veya yeniden üretilen çıktı yeni bir
`FileVersion` kaydı ve yeni object-storage key üretir.

Değişmez alanlar:

- `id`, `workspaceId`, `workId`, operation/task context;
- `storageKey`, `originalName`, MIME, byte size;
- SHA-256 veya seçilmiş güçlü `contentHash`;
- uploader/service actor, oluşturulma zamanı ve veri sınıfı.

`contentHash` eşleşse bile güvenli varsayılan, eski kaydı overwrite etmek değil
yeni kullanım bağlamını yeni artifact linkiyle kaydetmektir.

#### 3.6.1 Tarama lifecycle’ı

İçerik sisteme girdiğinde:

```text
pending_scan → clean
             └→ rejected / quarantined
```

`scanStatus` client tarafından set edilemez. Tarama sonucu scanner callback veya
güvenilir worker kimliğiyle, idempotent scan result olarak yazılır. İçeriğin
kendisi immutable kalır; scan metadata’sı da append-only scan history ile
izlenir.

Şu kaynaklar `clean` olmayan sürüme bağlanamaz:

- DoR tamamlanması,
- operation/task output,
- QualityCheck geçişi,
- Review request veya approve,
- RevisionRound çözümü,
- DeliveryEvent `prepared/sent`.

Signed URL yalnız yetkili projection üzerinden, kısa süreli ve artifact kapsamı
ile verilir. `storageKey` ve ham object URL doğrudan DTO’ya konulmaz.

### 3.7 QualityCheck — dosya sürümüne bağlı kalite kapısı

Quality check yalnız operation’a değil, kontrol edilen `FileVersion`’a da bağlı
olmalıdır. Aksi hâlde eski dosyanın “geçti” sonucu yeni dosyaya yanlışlıkla
taşınır.

Her check için:

- operation, `fileVersionId`, check code ve check definition version;
- `pending`, `passed`, `failed`, `not_applicable` durumu;
- checker actor veya trusted scanner actor;
- kanıt/özet, `checkedAt` ve aggregate/version;
- `not_applicable` için yetkili rol ve zorunlu neden

bulunur.

Yeni bir FileVersion seçildiğinde eski QualityCheck sonuçları yeni sürüme
otomatik kopyalanmaz; yeni target sürüm için tekrar `pending` olur.

### 3.8 Review — bağımsız karar kaydı

Review, “kontrolde” etiketi değildir. Review request belirli bir output
FileVersion kümesini, QualityCheck snapshot’ını ve reviewer atamasını taşır.

#### 3.8.1 Separation of duty

Varsayılan ve zorunlu kural:

```text
reviewerId ≠ service.ownerId
reviewerId ≠ operation.assigneeId
reviewerId ≠ task.assigneeId
reviewerId ≠ review.requestedBy
```

Reviewer, üreticiyle aynı kişi olamaz. Küçük ekipte bağımsız reviewer yoksa
kendini onaylama açılmaz; `waive_independent_review` komutu yalnız lead/admin
tarafından, gerekçe ve ikinci audit olayıyla çalışır. Waive, self-approve
değildir ve teslim DTO’sunda görünür bir istisna olarak kalır.

#### 3.8.2 Kararlar

Karar, sonradan sessizce değiştirilen tek text alanı değil, immutable karar
olayıdır. Kanonik kararlar:

- `approve`: seçilmiş sürüm ve zorunlu kalite kontrolleri geçerli.
- `request_changes`: gerekçe, kapsam ve beklenen düzeltme; RevisionRound açar.
- `reject`: hizmet/operation politikasına göre kapatma veya yeniden kapsamlandırma;
  karar gerekçesiz terminale dönemez.
- `waive`: bağımsız review veya belirli check’in yetkili istisnası; rol ve neden
  zorunlu.

Karar verildikten sonra review kararı değiştirilmez. Düzeltme için yeni review
veya revision command açılır; eski karar geçmişte kalır.

`approve` ancak şu koşullarda verilebilir:

1. Reviewer bağımsız ve aktif workspace üyesidir.
2. Target FileVersion clean’dir ve operation kapsamındadır.
3. Gerekli QualityCheck’lerin tamamı `passed` veya yetkili `not_applicable`.
4. Operation/Task DoD tamamdır; açık blocker yoktur.
5. Reviewer’ın gördüğü input/output, request anındaki immutable version’larla
   aynıdır.

### 3.9 RevisionRound — sınırlı ve izlenebilir revizyon

`request_changes` kararı bir `RevisionRound` açar. Her round:

- `projectServiceId`, kaynak review ve kaynak file version’ları;
- monotonik `roundNumber`;
- snapshot’tan alınmış revision policy;
- istek sahibi, gerekçe, kapsam ve beklenen düzeltmeler;
- `open → in_progress → resolved → closed` lifecycle’ı;
- kendi version’ı ve audit bağlantısı

taşır.

Kurallar:

- Aynı service için aynı anda birden fazla açık round yoktur.
- `roundNumber` service snapshot’taki `maxRounds` değerini aşamaz.
- Limit dolduğunda yeni round `409 REVISION_LIMIT_REACHED` döner; sessizce
  round numarası artırılmaz.
- İstisna yalnız snapshot’ta tanımlı override role tarafından, gerekçe ve audit
  ile açılabilir. Override eski limit değerini silmez.
- Yeni output FileVersion, eski review/quality sonuçlarını geçersiz kılar;
  yeni sürüm clean scan ve kalite/review akışından geçer.

Önerilen başlangıç ürünü kararı `maxRounds = 2`’dir; bu değer katalog ve
müşteri sözleşmesiyle değişebilir, ancak her hizmet snapshot’ında açıkça
saklanmadan sistem `accepted` olamaz.

### 3.10 DeliveryEvent — idempotent teslim

Delivery, “approved” durumunu dış kanala göndermeye eşitlemez. `DeliveryEvent`,
belirli `deliverableDefinition`, FileVersion, RevisionRound ve recipient/channel
bağlamının teslim niyetidir.

Teslim öncesi tüm zorunlu koşullar:

- service snapshot değişmez ve service/operation `approved` durumunda;
- zorunlu deliverable’ların her biri seçilmiş, operation kapsamındaki clean
  FileVersion’a bağlı;
- gerekli QualityCheck ve bağımsız Review onayları geçerli;
- açık RevisionRound, blocker, legal hold veya retention engeli yok;
- recipient ve channel policy tarafından izinli;
- teslim idempotency anahtarı ve canonical request hash mevcut.

#### 3.10.1 Idempotency

`Idempotency-Key` zorunludur. Anahtar workspace içinde aynı canonical komutla
yeniden gelirse mevcut `DeliveryEvent` ve aynı sonuç döndürülür; yeni dış mesaj
gönderilmez. Aynı anahtar farklı payload, recipient, file version veya channel
ile gelirse `409 IDEMPOTENCY_KEY_REUSE` döner.

Dış sağlayıcıyla exactly-once garanti edilemez. Uygulama:

1. Delivery row + outbox kaydını aynı DB transaction’ında hazırlar.
2. Worker sağlayıcı idempotency anahtarını da kullanır.
3. Timeout sonrası status inquiry/retry yapar; duplicate gönderimi kendi key’iyle
   önler.
4. Her deneme ve sonuç audit/outbox attempt olarak saklanır.

Önerilen lifecycle:

```text
prepared → queued → sent → acknowledged → accepted
                  ├──→ failed (retryable / terminal reason)
                  └──→ changes_requested → superseded
```

Mevcut SQL’deki `delivery_event` durumları bu worker ve idempotency sözleşmesini
tam karşılamıyorsa migration ile genişletilmelidir; mevcut enum/check daraltması
üretim sözleşmesi sayılamaz.

## 4. DoR / DoD kanonik kapıları

Checklist yalnız frontend checkbox’ı değildir. Her madde evidence row olarak
ve hangi snapshot/file version için geçerli olduğu ile saklanır.

### 4.1 Work / Project DoR

- Workspace ve aktif kullanıcı doğrulanmış.
- Work veri sınıfı, retention policy ve erişim sahibi belirli.
- Project Work’e ait ve `awaiting_acceptance` sonrası planlanmış.
- Hizmet kataloğu öğesi aktif, katalog sürümü ve workflow template mevcut.

### 4.2 Service DoR

- Hizmet snapshot’ı oluşturulmuş, hash’lenmiş ve kabul edilmiş.
- Owner aktif workspace üyesi.
- Seçilen scope ve deliverable’lar snapshot’ta açık.
- Reviewer policy ve revision limitleri mevcut.
- Gerekli müşteri/input FileVersion’ları mevcut ve clean.
- Service amendment varsa eski ve yeni snapshot sınırı açık.

### 4.3 Operation / Task DoR

- Operation snapshot’taki izinli kodlardan biri.
- Assignee ve gerekiyorsa bağımsız reviewer atanmış.
- Input FileVersion doğru Work/Service/Operation bağında, clean ve erişilebilir.
- Operation dependency’leri tamam veya açıkça beklenebilir durumda.
- Task başlığı, kabul kriterleri, due ve checklist tanımlı.
- Açık blokaj veya çözümlenmemiş input request yok.

### 4.4 Task / Operation DoD

- Task’ın gerekli checklist’leri tamam.
- Output FileVersion yeni ve immutable.
- Output scan sonucu `clean`.
- Gerekli QualityCheck’lerin tamamı geçer.
- Açık blocker yok; progress yüzdesi tek başına DoD kanıtı değil.
- Review request için target file version ve kalite snapshot’ı sabit.
- Operation’da tüm zorunlu task’lar tamam.

### 4.5 Service / Delivery DoD

- Tüm zorunlu operation’lar `approved` veya policy’nin açık istisnasında.
- Her deliverable tek bir current candidate FileVersion’a bağlı.
- Bağımsız review `approve` ve varsa waiver görünür.
- RevisionRound’lar closed veya superseded; açık round yok.
- Delivery idempotency kaydı transaction içinde oluşturulmuş.
- Teslim sonucu audit, outbox ve recipient/channel kanıtıyla izlenebilir.

## 5. Durum geçişi ve transaction invariants

Her command şu sırada değerlendirilir:

1. Authentication: OIDC token, issuer/audience/exp ve aktif kullanıcı.
2. Workspace context: kullanıcı üyeliği ve trusted transaction context.
3. Resource scope: tüm ancestor’lar aynı workspace’te.
4. Policy: rol, owner/assignee/reviewer ve veri sınıfı.
5. Command schema: yalnız izinli alanlar; bilinmeyen alanlar reddedilir.
6. State gate: geçiş matrisi, DoR/DoD, file scan, quality, review, revision.
7. Preconditions: `If-Match` ve gerekiyorsa `Idempotency-Key`.
8. Mutation: ilgili aggregate ve ilişkiler aynı transaction’da kilitlenir.
9. Audit/outbox: trusted append ve dispatch kaydı başarılı değilse rollback.
10. Projection: yeni version, ETag ve server-derived `allowedActions` döner.

Transaction içinde zorunlu invariants:

- `workspaceId` client’tan alınmaz; trusted context veya ancestor’dan türetilir.
- Aynı aggregate üzerinde iki başarılı mutation aynı `expectedVersion` ile
  gerçekleşemez.
- `FileVersion` clean olmadan Review veya Delivery row’u ilerleyemez.
- Yeni artifact sürümü eski kalite/review sonucunu yeniden kullanamaz.
- Reviewer self-review veya service owner ile aynı kişi olamaz.
- Audit yazımı başarısızsa domain mutation, version bump ve outbox commit olmaz.
- Idempotent yeniden deneme aynı event’i döndürür; ikinci side effect üretmez.

## 6. İzin modeli

Sunucu, rol + kaynak ilişkisi + veri sınıfı + state üzerinden karar verir.
Workspace’te üye olmak tek başına her eseri ve her özel notu görme yetkisi
vermez.

| Aktör | Görme | Mutation | Yasak |
|---|---|---|---|
| Atanmış editor | Kendi service/operation/task detayını, izinli artifact’i | Kendi task ilerlemesi, kendi output upload’ı, DoD kanıtı ve review request | Başkasının task’ı, service snapshot’ı, reviewer kararı, delivery approve |
| Service owner | Kendi hizmetinin tam operasyon görünümü; team summary | Hizmet kapsamı için yetkili amendment, operation planı/ataması, kendi iş akışı | Kendi üretimini review/approve etmek; başka service özel notları |
| Bağımsız reviewer | Review target FileVersion, gerekli kalite kanıtları ve snapshot | Review start/decision | İçeriği veya task assignee’sini değiştirmek; kendi ürettiğini onaylamak |
| Lead editor | Workspace team summary; explicit grant varsa detay | Reviewer atama, waiver/override policy’si, koordinasyon | Grant olmadan student/manuscript private alanı; gizli not export’u |
| Coordinator | İş yükü, safe calendar/team summary, atama görünümü | Planlama ve yetkili atama | Editörün özel edit notunu değiştirmek; bağımsız review’u atlamak |
| Admin | Policy’nin izin verdiği break-glass görünümü | Kullanıcı/workspace/policy yönetimi; sınırlı override | Audit’i değiştirmek/silmek, sessiz self-approval |

`admin` olmak audit’i bypass etmez. Break-glass erişim, gerekçe, süre, veri
sınıfı ve audit ile sınırlıdır. Öğrenci/veli verisi bu editoryal zincirin dış
projection’ına taşınmaz.

## 7. API DTO ve `allowedActions` sözleşmesi

### 7.1 Okuma projection’ı

Kanonik detail endpoint örneği:

```text
GET /api/editorial/projects/{projectId}/chain
```

Response:

```json
{
  "data": {
    "work": {
      "id": "work-1",
      "title": "Kediler",
      "authorDisplayName": "Yazar",
      "dataClass": "manuscript"
    },
    "project": {
      "id": "project-1",
      "status": "active",
      "version": 4
    },
    "services": [
      {
        "id": "service-1",
        "code": "editorial-development",
        "snapshotVersion": 1,
        "snapshotHash": "sha256:…",
        "status": "in_progress",
        "version": 8,
        "owner": { "id": "editor-1", "displayName": "Editör" },
        "operations": [
          {
            "id": "operation-1",
            "code": "structure",
            "status": "ready_for_review",
            "version": 3,
            "assignee": { "id": "editor-1", "displayName": "Editör" },
            "artifacts": [
              {
                "id": "file-version-2",
                "role": "output",
                "version": 2,
                "scanStatus": "clean",
                "contentHash": "sha256:…",
                "download": { "href": "/api/file-versions/file-version-2/url", "expiresAt": "…" }
              }
            ],
            "quality": { "required": 3, "passed": 3, "failed": 0 },
            "review": { "status": "approved", "decision": "approve", "reviewer": { "displayName": "Baş editör" } }
          }
        ],
        "revisionRounds": [],
        "deliveries": []
      }
    ]
  },
  "meta": {
    "schemaVersion": 1,
    "generatedAt": "2026-12-16T12:00:00.000Z",
    "requestId": "req-1"
  },
  "visibleFields": ["work.title", "project.status", "services.operations.artifacts"],
  "allowedActions": [
    {
      "code": "request_review",
      "method": "POST",
      "href": "/api/editorial/operations/operation-1/review-requests",
      "requiresIfMatch": true,
      "targetVersion": 3
    }
  ],
  "etag": "\"project-1:4:service-1:8\""
}
```

Hassas alanlar görünür değilse `null` ile doldurulmaz; DTO’dan çıkarılır ve
`visibleFields` ile tanımlanır. `storageKey`, raw scanner payload’ı, özel task
notu ve başka kullanıcının revision gerekçesi safe summary’ye girmez.

### 7.2 `allowedActions`

Bu liste server tarafından o anki actor, state, version, grant ve DoR/DoD’ye
göre üretilir. UI yalnız listedeki eylemi gösterebilir; server her istekte
yeniden hesaplar.

Kanonik action kodları:

```text
edit_task_progress
add_task_note
attach_input_file
attach_output_file
submit_dod
request_review
assign_operation
assign_reviewer
decide_review
open_revision_round
resolve_revision_round
create_delivery
retry_delivery
acknowledge_delivery
close_operation
close_service
amend_service_snapshot
waive_review_gate
```

Bir action’ın DTO’sunda en az `code`, `href`, HTTP method, `requiresIfMatch`,
target aggregate version ve gerekiyorsa `requiredFields` bulunur. Eylem
listede yoksa client’ın manuel POST’u yine reddedilir. Yetkisiz resource için
enumeration azaltmak üzere çoğu durumda `404 NOT_FOUND` döner.

### 7.3 Command DTO örnekleri

#### Review request

```json
{
  "fileVersionIds": ["file-version-2"],
  "qualityCheckVersion": 5,
  "note": "Yapı kontrolü tamamlandı."
}
```

`requestedBy`, workspace, operation, owner ve version server’dan türetilir.

#### Review decision

```json
{
  "decision": "request_changes",
  "reason": "Bölüm geçişleri ikinci turda yeniden ele alınmalı.",
  "findings": [
    { "code": "structure", "severity": "major", "note": "…" }
  ]
}
```

`reviewerId`, actor’dan; target FileVersion ve review version’dan türetilir.

#### Delivery create

```text
POST /api/editorial/services/service-1/deliveries
Idempotency-Key: delivery-service-1-round-0-output-2
If-Match: "8"
```

```json
{
  "deliverables": [
    { "definitionCode": "edited-manuscript", "fileVersionId": "file-version-2" }
  ],
  "recipientRef": "client-ref-1",
  "channel": "portal"
}
```

Recipient’in gerçek iletişim bilgisi güvenli contact projection’dan seçilir;
client’ın serbest recipient e-mail’iyle delivery açılmaz.

## 8. HTTP hata ve concurrency sözleşmesi

| Durum | HTTP | Kod | Mutation |
|---|---:|---|---|
| Oturum yok/geçersiz | 401 | `UNAUTHENTICATED` | yapılmaz |
| Scope/permission görünmüyor | 404 | `NOT_FOUND` | yapılmaz |
| Görünür kaynakta policy reddi | 403 | `FORBIDDEN` | yapılmaz |
| Bilinmeyen/korunan DTO alanı | 400 | `INVALID_COMMAND` | yapılmaz |
| `If-Match` yok/geçersiz | 428 | `IF_MATCH_REQUIRED` | yapılmaz |
| Optimistic version eski | 409 | `VERSION_CONFLICT` | yapılmaz |
| DoR eksik | 409 | `DOR_NOT_MET` | yapılmaz |
| DoD eksik | 409 | `DOD_NOT_MET` | yapılmaz |
| Dosya clean değil | 409 | `FILE_NOT_CLEAN` | yapılmaz |
| Quality gate başarısız | 409 | `QUALITY_GATE_FAILED` | yapılmaz |
| Reviewer bağımsız değil | 409 | `REVIEWER_NOT_INDEPENDENT` | yapılmaz |
| Geçersiz review kararı | 409 | `REVIEW_DECISION_NOT_ALLOWED` | yapılmaz |
| Revizyon limiti dolu | 409 | `REVISION_LIMIT_REACHED` | yapılmaz |
| Teslim koşulları eksik | 409 | `DELIVERY_NOT_READY` | yapılmaz |
| Aynı key farklı komut | 409 | `IDEMPOTENCY_KEY_REUSE` | side effect yok |
| Geçersiz durum/ilişki | 409 | `INVALID_TRANSITION` | yapılmaz |
| İç hata/audit başarısız | 500 | `INTERNAL_ERROR` | transaction rollback |

409 response’u aynı workspace yetkisi içindeki güvenli `resourceType`,
`resourceId`, `expectedVersion`, güvenli `currentVersion`, `requestId` ve
`retryable` bilgisini taşıyabilir. Başka kullanıcının özel notu, dosya adı veya
başka workspace’in varlığı response ile sızdırılmaz.

`If-Match` parse edilemeyen bir değer ise eksik precondition gibi ele alınır;
client’ın body içindeki `version` alanına güvenilmez. Başarılı her mutation yeni
ETag döndürür.

## 9. Audit sözleşmesi

Her accepted, denied-in-scope, conflict, scan result, quality check, review
decision, revision ve delivery command audit üretir. Audit alanları:

- trusted `workspaceId`, `actorId` veya service actor;
- session/request/correlation id;
- action, resource type/id, data class, allowed/denied, reason;
- changed fields ve expected/current version;
- safe before/after summary; raw manuscript, student veya sır içeriği değil;
- `idempotencyKey` ve outbox attempt referansı gerekiyorsa;
- occurredAt; client’ın gönderdiği saat yalnız metadata olarak kalır.

Audit append function ve rol sınırı gereği `eb_app` doğrudan audit INSERT/UPDATE/
DELETE yapamaz. Audit yazılamazsa mutation commit olamaz. Retention düzeltmesi
de ayrı yetkili prosedür, legal hold kontrolü ve kendi audit olayı olmadan
çalışamaz.

Çapraz workspace ID’siyle yapılan istek, hedefin varlığını doğrulamayacak şekilde
safe 404 olmalıdır. Bu durumda hedef kaydı hakkında audit üretmek enumeration
riski yaratıyorsa yalnız request-level güvenlik metriği yazılır; kaynak kimliği
ve hassas içerik yazılmaz.

## 10. Mevcut durum ile kanonik hedef arasındaki fark

| Alan | Mevcut kanıt | Kanonik gereklilik | Durum |
|---|---|---|---|
| Work → Project → Service → Operation → Task tabloları | `backend/001_core.sql` temel tabloları tanımlıyor | workspace/ancestor consistency ve workflow kapıları | Kısmi |
| Service snapshot | `project_service.catalog_snapshot` ve workflow template sürümü var | immutable kabul snapshot’ı, snapshot version/hash, amendment | Eksik |
| Owner/reviewer ayrımı | SQL’de bazı `reviewer_id <> owner/assignee` check’leri var | bütün zincir ve review command’da requester/task/owner ayrımı | Kısmi |
| FileVersion | `file_version` ve `scan_status` var | immutable metadata/content, scan history, artifact linki ve signed access | Eksik |
| Task → FileVersion | Operation’da yalnız input/output ID var | task/output relation, versioned target ve historical links | Eksik |
| QualityCheck | operation + code + status var | target FileVersion, definition version, evidence, DoD gate | Eksik |
| Review | requested/reviewer/status/version var | karar olayı, target versions, findings, approve/changes/reject/waive | Eksik |
| RevisionRound | round number ve scope snapshot var | kaynak review, max limit, open-round uniqueness, override audit | Eksik |
| DeliveryEvent | service/deliverable/file/revision ilişkisi var | idempotency key/hash, outbox, retry/failed state, approved-file gate | Eksik |
| Task mutation | `task-service.ts` yalnız progress/note whitelistesi | zincir command’ları, action projection ve evidence gate’leri | Kısmi |
| Task transition | `transition-service.ts` output/DoD yoksa geçişi kapatıyor | gerçek DoR/DoD kayıtları ve FileVersion/Quality/Review entegrasyonu | Kısmi |
| HTTP DTO | `http.ts` yalnız EditorTask GET/PATCH/transition | canonical chain read/command endpoint’leri ve allowedActions | Eksik |
| Audit | repository doğrudan `audit_event` INSERT ediyor | trusted append function, app DML yok, safe diff | Eksik |
| PostgreSQL/RLS | Cycle 7 CEO gate’i gerçek DB’nin olmadığını belirtiyor | RLS/FORCE RLS, trusted context, gerçek negatif fixture | Eksik |
| Frontend | prototype fixture/in-memory state kullanıyor | gerçek DTO, refresh persistence, loading/error/409 | Eksik |

## 11. Üretim kabul fixture’ı

Bu sözleşme, yalnız Memory adapter testleriyle kabul edilmez. En az bir gerçek
PostgreSQL fixture’ı şu sabit sentetik veriyi kurmalıdır:

### 11.1 Fixture kimlikleri

| Kimlik | Rol / veri |
|---|---|
| `workspace-a` | Ana test workspace’i |
| `workspace-b` | Çapraz tenant negatif test workspace’i |
| `editor-a` | Work owner, service owner, task assignee |
| `editor-b` | Başka editör; aynı workspace safe summary |
| `lead-a` | Bağımsız reviewer / lead |
| `coordinator-a` | Planlama ve atama aktörü |
| `admin-a` | Sınırlı override ve break-glass aktörü |
| `editor-b2` | workspace-b editörü |
| `work-kediler` | `manuscript` sınıfında sentetik eser |
| `project-kediler` | aktif Project |
| `service-kediler` | üç seçilmiş scope, snapshot version 1 |

Service snapshot’ında en az `redaction`, `developmental_editing` ve `flow`
operation’ları; bir zorunlu ve bir seçmeli deliverable; `maxRounds = 2` bulunur.

### 11.2 Zorunlu acceptance senaryoları

1. **Snapshot freeze:** Katalog version 7 kabul edilir; katalog version 8’e
   değiştirilse bile mevcut service DTO’su version 7 ve aynı hash’i döndürür.
2. **Service owner:** `editor-a` kendi service detayını ve operation planını
   görür; `editor-b` yalnız safe summary görür ve assignment mutation yapamaz.
3. **Reviewer separation:** `editor-a`, `editor-b` veya request sahibi reviewer
   seçilemez; `lead-a` seçilebilir; self-review server’da reddedilir.
4. **Workspace isolation:** `editor-b2`, `work-kediler`, service, task, file,
   review veya delivery ID’lerini bilse bile safe 404 alır; değer sızmaz.
5. **DoR:** input eksik, pending scan, yanlış operation veya açık dependency ile
   `in_progress`/review request mümkün değildir.
6. **Immutable file:** FileVersion içerik/metadata overwrite ve fiziksel delete
   girişimleri app rolünde reddedilir; yeni upload yeni ID ve hash kaydı üretir.
7. **Clean scan:** pending/rejected artifact QualityCheck, Review veya Delivery
   kapılarına ilerleyemez; clean scanner callback aynı event key ile iki kez
   çalıştığında tek sonucu bırakır.
8. **Quality binding:** file version 1 için geçen check, file version 2’ye
   taşınmaz; version 2’de check’ler yeniden pending olur.
9. **DoD:** progress 100 olsa bile output, clean scan, zorunlu QC ve checklist
   yoksa `ready_for_review` 409 döner.
10. **Review approve:** yalnız `lead-a` geçerli target ve QC snapshot’ıyla
    approve eder; karar immutable’dır ve service/operation gate’ini açar.
11. **Review changes:** `request_changes` tek transaction’da decision + açık
    RevisionRound üretir; yeni output eski approve’ı geçersiz kılar.
12. **Revision limit:** iki round sonrası üçüncü istek `REVISION_LIMIT_REACHED`;
    admin override gerekçe/audit olmadan çalışmaz.
13. **Delivery readiness:** approved olmayan, clean olmayan, QC’si eksik veya
    açık revision’lı hizmet teslim edilemez.
14. **Delivery idempotency:** aynı `Idempotency-Key` ve aynı body aynı event
    sonucunu döndürür; farklı body 409; dış outbox tek side effect üretir.
15. **Concurrency:** iki actor aynı ETag’le mutation gönderir; yalnız biri 200,
    diğeri 409 alır; kayıp update ve iki delivery yoktur.
16. **Audit rollback:** audit/append veya outbox yazımı başarısızsa zincir
    mutation, version bump ve status geçişi tamamen rollback olur.
17. **Projection:** owner full detail; team summary hassas not, raw object URL,
    recipient contact ve özel review finding sızdırmaz.
18. **Refresh:** UI mutation sonrası sayfa yenilenince aynı server projection’ı
    döner; local-only state kanonik kabul edilmez.

### 11.3 Test ve CI kabul ölçütü

- Temiz PostgreSQL’de migration sırası, checksum ve rollback test edilir.
- Test runtime rolü table owner veya `BYPASSRLS` değildir.
- Her güvenlik tablosunda RLS + FORCE RLS ve policy bulunur.
- Trusted context olmadan, raw GUC spoof ile ve pool connection reuse sonrası
  sorgular fail-closed olur.
- App rolünün audit tablo DML yetkisi yoktur; yalnız güvenli append function
  çağrılabilir.
- Integration suite `EDITORBAKIS_DATABASE_URL` yoksa release CI’da skip değil
  fail olur (`EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1`).
- Domain, API, gerçek DB, permission, concurrency, idempotency ve projection
  testleri aynı release raporuna bağlanır.
- Dört editör persona’sı bu fixture’ı masaüstü ve 390 px mobilde kullanır;
  console error, no-op kritik button ve refresh kaybı sıfırdır.

## 12. Eksikleri kapatmak için sıralı uygulanabilir görev listesi

Her iş bir öncekinin kabul kanıtı oluşmadan “tamamlandı” sayılmaz.

### Faz 0 — Sözleşme ve kırmızı testler

1. Bu belgeyi ve DTO/error/action enum’larını tek kaynak olarak repository’de
   sabitle.
2. `fixture-editorial-chain-v1` sentetik veri manifestini yaz.
3. Her acceptance senaryosu için önce kırmızı test oluştur; mevcut 14/26 domain
   testinin yeşil olması production zincirini kanıtlamaz.

**Çıkış kanıtı:** Test isimleri, fixture manifesti ve DTO/action/error snapshot’ı
review edilebilir; hâlâ NO-GO.

### Faz 1 — Şema ve veri bütünlüğü

4. Service snapshot version/hash, amendment ve immutable kabul kapısını ekle.
5. Operation/task artifact linklerini, target file version’ı ve operation/
   service/workspace consistency constraint’lerini ekle.
6. QualityCheck’i FileVersion + definition version + evidence ile bağla.
7. Review decision/finding, source versions ve immutable decision history yapısını
   ekle.
8. RevisionRound’a source review, max policy snapshot, override ve tek açık round
   constraint’i ekle.
9. DeliveryEvent’e canonical request hash, idempotency key, outbox/attempt ve
   retryable/terminal durumlarını ekle.
10. FileVersion content/metadata overwrite ve app delete yollarını DB seviyesinde
    kapat; scanner history ve retention/legal-hold bağını kur.

**Çıkış kanıtı:** Temiz DB migration, constraint negatif testleri, rollback ve
schema checksum. Mevcut `001/002/003` taslakları tek başına yeterli değildir.

### Faz 2 — Güvenlik ve kimlik omurgası

11. Gerçek OIDC/JWKS doğrulamasını aktif DB user/membership ile bağla.
12. Trusted workspace/session/request context setter’ını yalnız güvenilir sınırdan
    çağrılabilir yap; raw client GUC spoof testini ekle.
13. Tüm zincir ve ancestor tablolarına RLS + FORCE RLS uygula; runtime role
    owner/BYPASSRLS olmasın.
14. `eb_app` doğrudan audit DML alamayacak şekilde append function ve trusted
    audit writer sınırını kur.
15. Cross-workspace, revoked membership, expired grant, deleted/archived resource
    ve pool connection reuse negatif testlerini yaz.

**Çıkış kanıtı:** Gerçek PostgreSQL’de permission catalog, RLS policy, role
attributes, trusted audit ve iki workspace saldırı testleri geçer.

### Faz 3 — Kanonik domain command’ları

16. Service accept/amend command’ını snapshot freeze ve owner/reviewer kurallarıyla
    uygula.
17. Operation/task assignment ve DoR/DoD command’larını genel PATCH’ten ayır.
18. Upload/finalize/scan callback akışını immutable FileVersion ve idempotent
    scanner result ile uygula.
19. Quality check create/complete/waive komutlarını target version kapısıyla bağla.
20. Review request/start/decision komutlarını separation-of-duty ve karar history
    ile uygula.
21. Revision open/resolve/override komutlarını limit ve açık-round kuralıyla
    uygula.
22. Delivery prepare/send/ack/retry command’larını outbox ve idempotency ile
    uygula.

**Çıkış kanıtı:** Tek dört-scope sentetik iş, service’ten delivery’ye yalnız
    domain command’larıyla geçer; her geçiş audit ve version üretir.

### Faz 4 — DTO, API ve gerçek persistence

23. Canonical chain GET projection’ını role/data-class redaction ve
    `visibleFields` ile yayınla.
24. Her command response’unda server-derived `allowedActions`, ETag ve güvenli
    state/next-step bilgisini üret.
25. `If-Match`/409 ve `Idempotency-Key` davranışını tüm mutation’larda ortaklaştır.
26. Route handler’ları gerçek OIDC + PostgreSQL repository’ye bağla; Memory adapter
    yalnız domain testinde kalsın.
27. Frontend fixture/in-memory mutation’larını kaldır; loading, empty, permission,
    401/403/404, validation, 409 conflict ve retry state’lerini bağla.

**Çıkış kanıtı:** Browser refresh, iki oturum ve eşzamanlı edit sonrası DTO aynı
kanonik DB state’ini gösterir; kritik no-op kontrol kalmaz.

### Faz 5 — Atölye ve ortak takvim entegrasyonu

28. Editörün kendi atölyesini/cohort’unu açma, öğrenci ekleme, gün/saat aralığı,
    IANA timezone ve haftalık session planı gerçek owner command’larına bağla.
29. Atölye hassas projection’ını editoryal zincirden ayrı data-class/grant
    politikasıyla koru; team summary yalnız güvenli busy bilgisi versin.
30. Takvim event create/detail, half-open overlap, only-this/following reschedule,
    version conflict ve redacted conflict response’larını gerçek DB’de bağla.

**Çıkış kanıtı:** Owner kendi panelini tam yönetir; diğer editörler ortak iş
yoğunluğunu güvenli biçimde görür ama öğrenci/başkasının özel alanını değiştiremez.

### Faz 6 — Operasyonel kabul ve pilot

31. Outbox worker, retry/alert, structured log, correlation ID ve idempotency
    reconciliation’ı kur.
32. Backup/restore, RPO/RTO, retention, legal hold, secret rotation ve incident
    runbook’unu prova et.
33. Dört editör personası ile bir haftalık senaryo; desktop, 390 px mobil, klavye,
    network retry ve iki oturum testini tekrarla.
34. CEO release gate’inin 10 maddesini kanıt linkleriyle doldur; tek kırmızı madde
    varsa gerçek veri pilotunu açma.

**Çıkış kanıtı:** Tam yeşil PostgreSQL integration, tüm acceptance fixture’ı,
restore tatbikatı ve imzalı pilot/rollback kararı.

## 13. Varsayımlar ve ürün kararları

Bu bölüm mevcut koddan çıkarılmış gerçekler değil, uygulama başlamadan önce
kilitlenmesi gereken tasarım kararlarıdır:

1. Başlangıçta `maxRounds = 2` önerilir; hizmet veya müşteri sözleşmesi başka
   değeri snapshot’a yazabilir.
2. Reviewer bağımsızlığı strict kabul edilir; küçük ekipte waiver, self-approve
   yerine görünür istisna olarak kalır.
3. FileVersion object storage’ta tutulur; uygulama DB’ye ham dosya blob’u yazmaz.
4. Virüs/malware taraması güvenilir worker sağlayıcısı ve imzalı/idempotent
   callback ile yapılır; sağlayıcı seçimi henüz kararlaştırılmış değildir.
5. Teslim kanalları `portal`, `email`, `internal` gibi policy kontrollü değerlerdir;
   gerçek e-posta sağlayıcısı ve recipient directory henüz belirtilmemiştir.
6. `version` optimistic lock için integer aggregate version; `snapshotVersion`
   ise hizmet kapsamının semantik version’ıdır.
7. Varsayılan team view safe summary’dir; tam manuscript/private note erişimi
   explicit grant veya görevin sahibiyle sınırlıdır.
8. İki workspace’li sentetik fixture release kapısının zorunlu minimumudur;
   gerçek müşteri/öğrenci verisi acceptance fixture’ında kullanılmaz.
9. Outbox teslimi at-least-once çalışır; exactly-once etkisi idempotency key ve
   sağlayıcı reconciliation ile sağlanır.
10. `reject` ve `waive` kararları mevcut SQL enum’larından daha zengin bir
    karar modeli gerektirir; mevcut dar enum korunacaksa semantik kaybı kabul
    edilmeden migration yapılmalıdır.

## 14. Kanıt özeti ve sınır

Bu sözleşme şu mevcut kaynaklar okunarak hazırlanmıştır:

- [`EDITORIAL-SLICE-CONTRACT.md`](./EDITORIAL-SLICE-CONTRACT.md): EditorTask
  ownership, whitelist PATCH, transition, `If-Match`, audit ve ilk release
  kapıları.
- [`001_core.sql`](./001_core.sql): Work, Project, ProjectService, Operation,
  EditorTask, FileVersion, Review, QualityCheck ve audit temel şeması.
- [`002_calendar_workshop_delivery.sql`](./002_calendar_workshop_delivery.sql):
  dependency, RevisionRound, DeliveryEvent, calendar ve workshop şeması.
- [`003_security_enforcement.sql`](./003_security_enforcement.sql): mevcut
  audit trigger/role taslağı.
- `src/task-service.ts`, `src/transition-service.ts`, `src/http.ts` ve
  `src/postgres-repository.ts`: bugün çalışan ilk EditorTask domain/HTTP
  diliminin sınırları.
- [`../agent_notes/cycle7-05-ceo-gate.md`](../agent_notes/cycle7-05-ceo-gate.md):
  üretim veto gerekçeleri, P0/P1 sırası ve 10 maddelik release checklist.

Bu dosya hiçbir kodu, migration’ı veya mevcut sözleşmeyi uygulamaz. Buradaki
hedef, sonraki uygulama işlerinin “daha fazla ekran” yerine aynı zincirin
kanıtlanabilir, güvenli ve idempotent üretim davranışına bağlanmasıdır.
