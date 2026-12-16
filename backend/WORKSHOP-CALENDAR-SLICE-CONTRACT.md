# Editör Bakış — Döngü 5 Atölye/Takvim Dikey Dilim Sözleşmesi

**Sürüm:** 0.1 / 16 Aralık 2026  
**Durum:** Tasarım ve uygulama sözleşmesi; uygulanmış backend değildir.  
**Kapsam:** Cohort, oturum, öğrenci hassas projeksiyonu, editör sahipliği, haftalık plan, yoklama, ödev/geri bildirim, rıza özeti, takvim çakışması, saat dilimi ve kontrollü erteleme.  
**Kapsam dışı:** Veliye mesaj gönderme, kayıt/video paylaşma, rıza kanıtını değiştirme, öğrenci/veli portalı, ödeme, açık kaynak yayın, tam program şablonu editörü, ay görünümü ve sürükle-bırak.

## 0. Gerçeklik ve release hükmü

Bu belge mevcut SQL ve proje sözleşmesinin uygulanabilir hedefidir; route, command, policy, projection ve acceptance kriterlerini tarif eder. Gerçek uygulanmış gibi sunulamaz.

- `backend/001_core.sql` ve `backend/002_calendar_workshop_delivery.sql` migration taslaklarıdır.
- `backend/README.md` PostgreSQL migration, rollback, gerçek OIDC ve integration testlerin henüz release kanıtı olmadığını söyler.
- `backend/EDITORIAL-SLICE-CONTRACT.md` ilk çalışan domain diliminin `EditorTask` ile sınırlı olduğunu ve workshop tablolarına join yapılmaması gerektiğini belirtir.
- Mevcut SQL’de `program_template`, `cohort`, `student_record`, `workshop_session`, `weekly_plan`, `homework_assignment`, `homework_submission`, `feedback_entry`, `attendance`, `consent_record`, `retention_record` ve `calendar_entry` bulunur; ancak bu tabloların policy ile gerçek route’lara bağlandığı kanıtlanmış değildir.

**Başlangıç kararı: BLOCKED / NO-GO.** Aşağıdaki sözleşme gerçek Route Handler/Server Action, merkezi policy, PostgreSQL transaction ve negatif integration testleriyle doğrulanmadan gerçek öğrenci/veli verisi açılmamalı.

## 1. Dilimin sınırı

İlk dikey dilim tek bir sentetik kohortun tek haftalık kapalı döngüsünü tamamlar:

```text
Atölyelerim
  → kendi kohortum
    → 4. hafta
      → oturum
        → yoklama
        → ödev/teslim
        → öğrenciye açık geri bildirim + editöre özel not
        → haftayı kapat

Takvim
  → aynı oturum
    → yalnız bu oturum / bu ve sonraki oturumlar
      → saat dilimi + çakışma + audit
```

İlk dikeyde:

- `ProgramTemplate` yalnız seçilmiş mevcut bir şablon referansıdır; şablon CRUD’u yoktur.
- `ConsentRecord` yalnız güvenli durum özeti olarak okunur; kanıt veya rıza değiştirilemez.
- Kayıt paylaşımı, video linki, veli iletişimi ve açık kaynak metin işlemi açılmaz.
- Gerçek kişi yerine sentetik student fixture kullanılır.
- Editoryal endpoint’ler workshop namespace’ine join yapmaz; workshop takvim ayrıntısı editoryal takvim endpoint’inden okunmaz.

## 2. Mevcut SQL’e bağlı domain eşlemesi

| Domain nesnesi | Mevcut SQL kaynağı | Bu dilimdeki kullanım | Açık sınırlama |
|---|---|---|---|
| Program şablonu | `program_template` | Salt okunur başlık/kind/timezone | Şablon sürümleme/CRUD yok |
| Cohort | `cohort` | Owner, kapasite, tarih, timezone, durum | `owner_id` policy ile korunur |
| Öğrenci | `student_record` | Owner projection’ında opak ref ve gereken görünen ad | Ham ciphertext/guardian ref dönmez |
| Oturum | `workshop_session` | Hafta, gerçek başlangıç/bitiş, durum, recording state | Kayıt paylaşımı bu dilimde açılmaz |
| Takvim | `calendar_entry` | Workshop service’in event gösterimi ve erteleme | Editorial service generic workshop query yapamaz |
| Haftalık plan | `weekly_plan` | Amaç, durum, hafta kapatma | İçerik alanları şemada sınırlı; sözleşme bunu uydurmaz |
| Ödev | `homework_assignment`, `homework_submission` | Öğrenci bazlı teslim durumu ve geri bildirim kuyruğu | Dosya parent-scope doğrulaması zorunlu |
| Geri bildirim | `feedback_entry` | `student_visible` ve `editor_private` ayrımı | `guardian_visible` bu dikeyde açılmaz |
| Yoklama | `attendance` | Oturum + öğrenci başına tek durum | Durum değişimi audit ve owner policy’siyle yapılır |
| Rıza | `consent_record` | Amaç bazlı durum özeti | Kanıt/consent mutation yok |
| Saklama | `retention_record` | `delete_after`, legal hold, durum özeti | İmha worker’ı bu dilimde açılmaz |

### 2.1 SQL’den gelen ve ayrıca policy ile kapatılması gereken riskler

Mevcut migration taslağı şu garantileri tek başına sağlamıyor; servis/policy veya sonraki migration kapısı gerekir:

- `student_record` doğrudan `cohort_id` taşır; ayrı `Enrollment` ve `Guardian` tabloları yoktur. İlk dikeyde öğrenci yalnız cohort owner scope’unda okunur; veli iletişim alanı açılmaz. Kalıcı çoklu-kohort ve guardian operasyonu için bu model kararı ayrıca kilitlenmelidir.
- `student_record.guardian_ref` serbest metindir; ham veli bilgisi response’a, aramaya veya audit notuna konulamaz.
- `calendar_entry` hem `project_id/project_operation_id` hem `workshop_session_id` alanlarını opsiyonel tutar. Command, tek domain bağlantısı, aynı workspace ve doğru owner ilişkisini doğrulamazsa cross-domain sızıntı oluşur.
- `event_kind` içinde `workshop` var; editorial calendar repository’si bu türü sorgulamamalı. Workshop calendar ayrı service ve ayrı projection kullanmalıdır.
- SQL’de zaman aralığı `ends_at > starts_at` ile korunuyor; aynı owner için çakışmayı önleyen exclusion/transaction kısıtı yok. Çakışma policy + transaction/lock ile güvenli biçimde engellenmelidir.
- `workshop_session` ve `calendar_entry` arasında iki yönlü bağ vardır; `calendar_entry_id` ile `workshop_session_id` aynı olayı göstermiyorsa command reddedilmelidir.
- `homework_submission.file_version_id` genel `file_version` kaydına bağlanır; dosyanın aynı workspace, öğrenci, ödev ve izinli data class kapsamında olduğu parent-scope query ile doğrulanmalıdır.
- `consent_record.purpose` mevcut enum’unda eğitim, guardian contact, observation report, recording share ve image/audio vardır; açık kaynak çocuk metni amacı bu migration’da yoktur ve bu dilimde açılmamalıdır.
- `feedback_entry.visibility` yalnız `student_visible` ve `editor_private` içerir. Veliye açık rapor bu tablonun yanlış bir visibility değeriyle taklit edilmemeli; ayrı faz/varlık kararı gerekir.

## 3. Route sözleşmesi

Tüm route’lar şu sırayla ilerler:

```text
session → active user → workspace membership → resource/workspace scope
→ owner/grant/data-class/action policy → safe projection → response
```

Repository, policy kararı verilmeden hassas satırı yüklememeli. UI’daki buton gizleme güvenlik kontrolü değildir.

| Route | Amaç | Başarılı projection | Yetki |
|---|---|---|---|
| `GET /api/workshops` | Kullanıcının atölye ana ekranı | Owner için ayrıntı; diğerleri için güvenli cohort özeti | Üye; projection role göre |
| `GET /api/workshops/cohorts/{cohortId}` | Cohort özeti, sahiplik, oturumlar | `CohortOwnerProjection` veya `CohortTeamProjection` | Owner ayrıntı; diğerleri redakte |
| `GET /api/workshops/cohorts/{cohortId}/weeks/{weekNumber}` | Bir haftanın plan ve açık aksiyonları | Plan + güvenli session/action summary | Owner ayrıntı; diğerleri salt redakte |
| `GET /api/workshops/sessions/{sessionId}` | Oturum öncesi/sırası/sonrası alanı | Owner `SessionDetailProjection`; diğerleri `RedactedSessionSummary` | Cohort owner veya açık süreli grant |
| `GET /api/workshops/cohorts/{cohortId}/consent-summary` | Rıza/saklama kapısı özeti | Amaç, durum, `retainUntil`; kanıt yok | Owner sınırlı; diğerleri erişemez |
| `GET /api/workshops/calendar?from=&to=&scope=mine\|team` | Workshop takvim görünümü | Owner event detail; team safe summary | Owner detail; team redacted |
| `POST /api/workshops/sessions/{sessionId}/attendance` | Oturum yoklamasını kaydetme | Güncel attendance projection + audit id | Cohort owner |
| `POST /api/workshops/homework/{assignmentId}/submission` | Teslim durumunu kaydetme | Güncel homework status | Cohort owner |
| `POST /api/workshops/submissions/{submissionId}/feedback` | Öğrenciye açık/özel geri bildirim | Visibility’ye göre ayrı feedback projection | Cohort owner |
| `POST /api/workshops/weeks/{weeklyPlanId}/close` | Haftayı önkoşullarla kapatma | Kapanmış plan + derived counts | Cohort owner |
| `POST /api/workshops/sessions/{sessionId}/reschedule` | Tek veya seri erteleme | Etkilenen session projection’ları + audit id | Cohort owner; baş editör/admin ayrı grant ile |

### 3.1 Bu dilimde açılmayan route’lar

- `POST/PATCH /api/workshops/program-templates/*`
- `POST /api/workshops/cohorts/*/guardians/message`
- `POST /api/workshops/sessions/*/recording/share`
- `PATCH /api/workshops/students/*/consents/*`
- `GET /api/workshops/students/*/portal`
- `POST /api/workshops/students/*/publish-text`

Bu route’lar açılırsa ayrı policy, consent evidence, retention ve audit sözleşmesi gerekir.

## 4. Projection sözleşmeleri

Ham SQL satırı hiçbir route response’u değildir. Projection, policy’nin `visibleFields` sonucundan üretilir; hassas alanı `null` ile göndermek yerine response’tan çıkarır.

### 4.1 Cohort owner projection

```ts
type CohortOwnerProjection = {
  id: string;
  title: string;
  programKind: 'child' | 'adult' | 'one_to_one';
  ageBand?: string;
  ownerId: string;
  startsOn: string;
  endsOn?: string;
  timezone: string; // IANA
  capacity: number;
  enrolledCount: number;
  status: 'planned' | 'active' | 'completed' | 'archived';
  sessions: SessionOwnerSummary[];
  actionCounts: {
    attendancePending: number;
    homeworkPending: number;
    feedbackPending: number;
  };
};
```

`StudentOwnerProjection` yalnız cohort owner scope’unda ve gerektiği kadar görünen ad/opak ref, status, attendance summary ve homework summary taşır. `display_name_ciphertext`, `guardian_ref`, veli iletişim bilgisi, consent kanıtı ve özel not bu projection’a girmez.

### 4.2 Team projection

```ts
type CohortTeamProjection = {
  id: string;
  safeLabel: string;
  programKind: 'child' | 'adult' | 'one_to_one';
  capacity: number;
  scheduledTime: { startsAt: string; endsAt: string; timezone: string };
  status: 'planned' | 'active' | 'completed' | 'archived';
  busyState: 'busy' | 'available' | 'cancelled';
};
```

Team response’ta öğrenci adı/ID, yaş, guardian ref, yoklama, ödev metni, feedback body, private note, meeting link, recording link, consent evidence veya retention ayrıntısı bulunmaz.

### 4.3 Session projection

Owner ayrıntısı: session id, cohort safe label, week number, local start/end, IANA timezone, status, recording consent state özeti, attendance rows, homework/feedback action summary ve audit summary.

Team projection: safe label, zaman, süre, status ve busy state. Session detail, student list veya meeting link dönmez.

### 4.4 Feedback projection

`student_visible` ve `editor_private` iki ayrı alan/record projection’ıdır. Private metin student-visible response, team summary, notification, activity veya audit preview’a karışmaz. `guardian_visible` bu dikeyde geçersiz command/policy değeridir.

### 4.5 Consent/retention projection

```ts
type ConsentSummary = {
  purpose: 'education' | 'guardian_contact' | 'observation_report' | 'recording_share' | 'image_audio';
  state: 'valid' | 'missing' | 'withdrawn' | 'expired';
  retainUntil?: string;
  policyVersion: string;
};
```

Bu ilk dilimde kanıt dosyası, iletişim içeriği, temsilci kimlik bilgisi ve rıza metninin ham içeriği dönmez. `recording_share` geçerli değilse kayıt bağlantısı veya share command oluşmaz.

## 5. Command sözleşmeleri

Tüm mutation’larda `If-Match: "{version}"` ve `X-Request-Id` zorunludur. Sunucu request id yoksa üretir. Başarılı command aynı transaction’da mutation + audit yapar.

### 5.1 Attendance

`POST /api/workshops/sessions/{sessionId}/attendance`

```json
{
  "studentId": "student-demo-01",
  "status": "present",
  "correctedReason": null
}
```

İzinli status: `present`, `absent`, `late`, `excused`, `pending`. `studentId` session’ın cohort’una bağlı olmalı. Owner olmayan kullanıcı, başka cohort student ID’si veya yanlış workspace transaction’a giremez. Her kayıt/ düzeltme `attendance.recorded` veya `attendance.corrected` audit’i üretir.

### 5.2 Homework submission

`POST /api/workshops/homework/{assignmentId}/submission`

```json
{
  "status": "submitted",
  "text": "...",
  "fileVersionId": null
}
```

Command assignment → weekly plan → cohort → student zincirini doğrular. `status` yalnız `submitted`, `in_review`, `feedback_ready`, `returned` geçiş matrisiyle ilerler. Dosya varsa parent workspace, student scope, scan status ve access class yeniden doğrulanır; ham storage URL kabul edilmez.

### 5.3 Feedback

`POST /api/workshops/submissions/{submissionId}/feedback`

```json
{
  "visibility": "student_visible",
  "body": "..."
}
```

İzinli visibility: `student_visible`, `editor_private`. `guardian_visible`, `public`, `open_source` ve bilinmeyen alanlar `INVALID_COMMAND` ile reddedilir. Private feedback student projection’ına veya team projection’a konmaz.

### 5.4 Weekly plan close

`POST /api/workshops/weeks/{weeklyPlanId}/close`

```json
{
  "reason": "Hafta 4 yoklama ve öğrenci geri bildirimleri tamamlandı."
}
```

Kapanıştan önce policy şu kanıtları kontrol eder: yoklama durumları tamamlanmış, zorunlu homework state’leri kararlı, gerekli student-visible feedback işlenmiş, açık blocker yok. Eksik kayıtlar otomatik tamamlanmaz; command `WEEK_CLOSE_PREREQUISITE_MISSING` döner.

### 5.5 Session reschedule

`POST /api/workshops/sessions/{sessionId}/reschedule`

```json
{
  "startsAt": "2026-12-16T18:30:00+03:00",
  "endsAt": "2026-12-16T20:00:00+03:00",
  "timezone": "Europe/Istanbul",
  "scope": "only_this_session",
  "reason": "Editör uygunluğu değişti."
}
```

`scope` zorunludur:

- `only_this_session`: yalnız seçilen session/calendar event değişir.
- `this_and_following`: aynı cohort ve recurrence serisindeki seçilen ve sonraki planned session’lar değişir; geçmiş/completed session’lar değişmez.

Command:

1. IANA timezone doğrular; offset tek başına timezone değildir.
2. `endsAt > startsAt`, beklenen program süresi ve cohort tarih aralığını kontrol eder.
3. Aynı owner’ın workshop session’ları ve takvimdeki private/work/meeting/delivery bloklarıyla aralık çakışmasını kontrol eder.
4. Conflict mesajında başka event başlığı, öğrenci, veli veya özel not göstermez.
5. Affected session set’ini `SELECT ... FOR UPDATE` veya eşdeğer atomik optimistic lock ile kilitler.
6. Yalnız yetkili session/calendar satırlarını günceller; kanonik editorial deadline’ı değiştirmez.
7. `workshop_session.rescheduled` ve `calendar_entry.updated` audit olaylarını aynı transaction’da yazar.

## 6. Policy sözleşmesi

Policy kapsamı:

```text
active session
  + workspace membership
  + resource type / workspace scope
  + cohort.ownerId or explicit time-bound grant
  + data class = student_sensitive
  + action + field whitelist
  + status transition
  + consent/retention gate where relevant
  + version/conflict check
```

### 6.1 Yetki matrisi

| Aktör/ilişki | Cohort listesi | Öğrenci ayrıntısı | Attendance/homework/feedback | Reschedule | Consent mutation |
|---|---|---|---|---|---|
| Cohort owner | Kendi ayrıntısı | Kendi cohort’u | Kendi cohort’u | Kendi session’ı | Bu dilimde yok; yalnız summary |
| Süreli yardımcı/vekil | Açık grant kapsamı | Grant alanı kadar | Grant alanı kadar | Grant açıkça verildiyse | Yok |
| Baş editör | Güvenli metadata; atanmış kapsam | Need-to-know ve audit | Açık atanmış scope | Reassign/override ayrı command | Yok; ayrı policy |
| Admin | Metadata/grant | Break-glass olmadan yok | Break-glass olmadan yok | Ayrı grant | Yok; ayrı policy |
| Diğer editör | Safe team projection | Yok | Yok | Yok | Yok |
| Öğrenci/veli | Bu dikeyde yok | Bu dikeyde yok | Bu dikeyde yok | Yok | Yok |

`role=admin` veya `role=lead_editor` cohort ownership’ini otomatik bypass etmez. `access_grant` varsa resource type, action listesi, data class, expiry ve revoke kontrol edilir; süresi bitmiş/revoked grant okunamaz.

### 6.2 Editorial isolation

Editorial route/repository aşağıdakileri yapamaz:

- `cohort`, `student_record`, `workshop_session`, `attendance`, `homework_*`, `feedback_entry`, `consent_record` veya `retention_record` tablolarına join.
- `calendar_entry.event_kind = 'workshop'` ayrıntısını listeleme, filtreleme, export veya mutation.
- Generic project/file serializer içinde `student_sensitive` child relation yükleme.
- `guardian_ref`, student name, recording link veya consent evidence’ı error, audit preview, notification veya DOM state’ine koyma.

Editorial calendar yalnız kendi kaynak allowlist’ini kullanır. Workshop calendar ayrı repository ve policy ile çalışır; ortak tablo kullanılsa bile projection ve query sınırı ortak generic endpoint’e bırakılmaz.

## 7. Hata sözleşmesi

| Durum | HTTP | Dış kod | Davranış |
|---|---:|---|---|
| Oturum yok/pasif kullanıcı | 401 | `UNAUTHENTICATED` | Repository’ye gitmez |
| Kayıt yok, workspace yok veya sahiplik yok | 404 | `NOT_FOUND` | Enumeration azaltılır |
| Workspace/resource domain reddi | 404 | `NOT_FOUND` | Workshop varlığını editorial route’tan doğrulamaz |
| Takımda yalnız redakte projection | 200 | `REDACTED_PROJECTION` | Hassas alanlar response’a hiç girmez |
| Bilinmeyen/korunan alan | 400 | `INVALID_COMMAND` | Kısmi mutation yok |
| Geçersiz status/visibility | 422 | `INVALID_TRANSITION` | Mevcut state korunur |
| Eksik If-Match | 428 | `IF_MATCH_REQUIRED` | Mutation yok |
| Eski sürüm | 409 | `VERSION_CONFLICT` | Sessiz overwrite yok |
| Takvim aralığı kesişiyor | 409 | `CALENDAR_CONFLICT` | Başka event’in hassas ayrıntısı yok |
| Erteleme kapsamı seçilmedi | 409 | `RESCHEDULE_SCOPE_REQUIRED` | Kaydetme yok |
| Süre/timezone geçersiz | 422 | `INVALID_TIME_RANGE` / `INVALID_TIMEZONE` | Mutation yok |
| Hafta kapanış önkoşulu eksik | 409 | `WEEK_CLOSE_PREREQUISITE_MISSING` | Eksikler güvenli özet olarak döner |
| Rıza kapısı geçersiz | 409 | `CONSENT_GATE_BLOCKED` | Kayıt/share linki yok |
| Saklama/legal hold engeli | 409 | `RETENTION_GATE_BLOCKED` | İmha veya paylaşım yok |
| Audit yazılamadı | 503 | `AUDIT_WRITE_FAILED` | Hassas işlem commit edilmez |
| Editorial endpoint workshop’a erişmeyi denedi | 404 | `WORKSHOP_OUTSIDE_EDITORIAL_SCOPE` | Aynı güvenli 404 şekli |

Hata mesajları başka öğrencinin adı, cohort başlığı, event başlığı, private note, veli bilgisi, recording linki veya rıza kanıtını taşımaz.

## 8. Audit sözleşmesi

Her başarılı veya kayda değer başarısız işlem için en az:

```text
actorId, effectiveActorId, workspaceId, resourceType, resourceId,
action, allowed, denialReason, changedFields,
expectedVersion, currentVersion, correlationId, occurredAt UTC,
grantId/breakGlassId (varsa)
```

Minimum olaylar:

- `workshop_cohort_viewed`, `workshop_cohort_denied`
- `student_sensitive_projection_viewed`, `student_sensitive_projection_denied`
- `attendance_recorded`, `attendance_corrected`
- `homework_submission_recorded`, `feedback_recorded`
- `weekly_plan_close_denied`, `weekly_plan_closed`
- `calendar_conflict_detected`, `session_rescheduled`
- `consent_summary_viewed`, `recording_share_denied`
- `expired_grant_denied`, `cross_workspace_denied`

Özel metinler, öğrenci metni, veli iletişim içeriği ve rıza kanıtı audit `before_data/after_data` alanlarına kopyalanmaz. Audit append-only kalır; düzeltme yeni olaydır.

## 9. Kabul kriterleri

### WC-01 — Owner happy path

Sentetik kohort sahibi `/api/workshops` açar; kendi cohort’u, 4. hafta ve session deep-link’i görünür. Owner session’da yoklama, homework submission, `student_visible` feedback ve ayrı `editor_private` note kaydedebilir. State yeniden okununca değerler korunur.

### WC-02 — Team redaction

Başka editör `/api/workshops` ve `/api/workshops/calendar?scope=team` çağırır. Güvenli etiket, zaman, kapasite ve busy state döner; öğrenci/veli/yoklama/ödev/feedback/private note/meeting link/consent kanıtı response, DOM, accessibility tree, notification ve export’ta bulunmaz.

### WC-03 — Owner boundary / IDOR

Owner A, Owner B’nin cohort/session/student/homework ID’siyle GET ve POST dener. Sonuç güvenli 404; B’nin kaydının varlığı veya alanları açığa çıkmaz; denial audit oluşur.

### WC-04 — Editorial isolation

Editorial task/project/file endpoint’leri workshop ID, `student_sensitive` child relation veya `event_kind=workshop` ile çağrıldığında workshop namespace’ine join yapmaz. Generic serializer hassas alan üretmez. Editorial calendar workshop event detail’i döndürmez.

### WC-05 — Attendance and homework isolation

Attendance yalnız session’ın cohort’una kayıtlı student için yazılır. Assignment yalnız kendi weekly plan/cohort/student zincirinde yazılır. Başka cohort student ID’si, yanlış workspace file version’ı veya sahipsiz assignment `NOT_FOUND`/`INVALID_COMMAND` ile reddedilir.

### WC-06 — Feedback visibility

`student_visible` feedback öğrenci projection’ına uygun alanda görünür; `editor_private` feedback yalnız owner detail’ında görünür. Private text team projection, notification, activity ve audit preview’a girmez. `guardian_visible` ve `open_source` reddedilir.

### WC-07 — Week close

Eksik attendance/homework/feedback varken close reddedilir. Tüm zorunlu işler tamamlanınca yalnız owner week’i kapatır; derived action counts güncellenir; ikinci close idempotent veya açık bir state error döner.

### WC-08 — Timezone

Session `Europe/Istanbul` olarak okunur; response local start/end ve IANA timezone taşır. Geçersiz IANA zone, `endsAt <= startsAt`, offset-only zone veya cohort tarih aralığı dışı zaman reddedilir. UTC değerleri yalnız audit/transport standardında saklanır.

### WC-09 — Conflict

Yeni aralık aynı owner’ın workshop session, private work block, meeting veya delivery event’iyle kesişirse `CALENDAR_CONFLICT` döner. Mesaj başka event ayrıntısı taşımaz. Kontrol ve yazma aynı transaction/lock kapsamındadır; eşzamanlı iki reschedule’dan yalnız biri kazanır.

### WC-10 — Reschedule scope

`only_this_session` yalnız seçilen session’ı taşır. `this_and_following` aynı serideki seçilen ve sonraki planned session’ları taşır; geçmiş/completed session’lar değişmez. Scope seçilmeden mutation yapılamaz; etkilenen session listesi audit’e girer.

### WC-11 — Consent/retention gate

Consent summary yalnız owner’a güvenli purpose/state/retainUntil gösterir. Recording share consent’i valid değilse recording linki veya share command üretilemez. Legal hold ve `delete_after` alanları imha/share işlemlerinde yeniden kontrol edilir.

### WC-12 — Concurrency and audit

Aynı version ile iki attendance/feedback/reschedule mutation’ı yapıldığında biri `VERSION_CONFLICT` alır; sessiz overwrite olmaz. Başarılı işlem ve denial audit’e yazılır. Audit yazılamazsa hassas mutation commit edilmez.

### WC-13 — SQL migration reality

Migration temiz PostgreSQL’de çalışır, rollback provası yapılır, DB role audit UPDATE/DELETE/TRUNCATE yapamaz, iki workspace + iki owner + iki cohort fixture’ı yüklenir ve integration suite tüm WC testlerini çalıştırır. Bu koşullar sağlanmadan migration uygulanmış veya release hazır denmez.

## 10. BLOCKED kapıları

Bu dilim aşağıdakiler tamamlanmadan **BLOCKED** kalır:

1. Workshop Route Handler/Server Action’ları, merkezi policy ve safe projection repository’ye bağlanmadı.
2. Editorial endpoint’in workshop namespace ve `event_kind=workshop` olaylarına hiç katılmadığını kanıtlayan query/route testleri yok.
3. Mevcut SQL migration’ları execute edilmiş, rollback’i denenmiş veya production-ready değildir.
4. Takvim için aynı owner overlap kontrolü DB transaction/lock ile kanıtlanmadı; yalnız UI uyarısı yeterli değildir.
5. `calendar_entry` domain bağlantılarının aynı workspace ve tek resource type ile sınırlı olduğu servis/DB kuralı yok.
6. `Enrollment`/`Guardian` model kararı ve guardian-visible rapor policy’si netleşmedi; ilk dikey bunları açmamalıdır.
7. Consent evidence mutation, recording share, guardian communication ve retention worker için ayrı policy/test yok.
8. Gerçek OIDC, PostgreSQL integration, append-only audit, expired grant ve iki workspace negatif testleri geçmedi.
9. Sentetik fixture dışında gerçek öğrenci/veli verisi kullanılmamalı.

## 11. Geçiş sırası

```text
policy + resource/workspace isolation
  → cohort/session safe reads
    → owner student-sensitive projection
      → attendance/homework/feedback commands
        → week close
          → calendar timezone/conflict/reschedule
            → consent/retention summary gates
              → API + DB + negative tests
                → pilot
```

Her adımda frontend, API sözleşmesi, backend policy, audit, hata durumu ve pozitif/negatif test birlikte ilerler. Görsel ekran veya mock state tek başına tamamlanma kanıtı değildir.

**Son hüküm:** Bu belge uygulanabilir hedef sözleşmedir; mevcut sistemin bu sözleşmeyi gerçekleştirdiğini iddia etmez. Tüm BLOCKED kapıları kapanana kadar Atölyeler gerçek öğrenci/veli operasyonu olarak canlıya alınamaz.
