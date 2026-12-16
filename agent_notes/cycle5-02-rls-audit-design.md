# Döngü 5 — RLS, trusted DB context ve audit append taslağı

**Durum:** Tasarım sözleşmesi; uygulanmış değildir. Bu dosya SQL veya uygulama kodu değiştirmez.

**Kapsam:** Mevcut `001_core.sql`, `002_calendar_workshop_delivery.sql`, `003_security_enforcement.sql` ve PostgreSQL repository ile uyumlu uygulanabilir tenant isolation ve audit yazım sınırı.

## 1. Varsayımlar ve sınırlar

1. Tek transaction bir **aktif workspace** bağlamında çalışır. Kullanıcının birden çok workspace üyeliği varsa her workspace için ayrı transaction/context açılır; tek transaction’a `workspace_ids[]` verilmez.
2. OIDC doğrulaması uygulama katmanında yapılır; DB, yalnız doğrulanmış ve aktif `app_user` + workspace membership bağlamını kabul eder.
3. Ham `SET LOCAL app.user_id = ...` güvenilir değildir: app rolü bunu kendi başına değiştirebiliyorsa kullanıcı taklidi yapılabilir. Bu taslakta context, yalnız DB’nin doğruladığı imzalı envelope veya eşdeğer trusted connection boundary ile kurulmuş kabul edilir.
4. `eb_app` son kullanıcı rolü değildir. DB bağlantısı uygulama sunucusundan gelir; kullanıcı SQL erişimi almaz. SQL injection’a karşı ayrıca parametreli sorgu ve handler allowlist’i devam eder.
5. Önerilen deployment baseline PostgreSQL **15+**tır. Tasarımın kullandığı RLS, `SET LOCAL`, `current_setting`, `set_config`, `SECURITY DEFINER`, `FORCE ROW LEVEL SECURITY` ve advisory lock özellikleri daha eski sürümlerde de vardır; ancak minimum sürüm CI’da sabitlenmeden “uyumludur” denmemelidir. `pgcrypto` mevcut 001’de zaten gereklidir; imzalı context HMAC seçilirse aynı extension’a dayanır.
6. `security_invoker` view gibi daha yeni sürüm özellikleri bu tasarımın zorunlu parçası değildir; minimum baseline’ı yükseltmeden kullanılmamalıdır.

## 2. Workspace koruma yüzeyi

### 2.1 Workspace’i doğrudan taşıyan tablolar

Bu tabloların RLS policy’si `workspace_id = eb_security.current_workspace_id()` ve gerektiğinde aktif kullanıcı/rol koşulunu kullanır:

| Tablo | RLS görünüm koşulu | Ek tutarlılık |
|---|---|---|
| `workspace_membership` | yalnız aktif context workspace; kullanıcının kendi üyeliği veya yetkili yönetim | `user_id` aktif olmalı |
| `work` | context workspace | `created_by` aynı workspace üyesi |
| `project` | context workspace | `work.workspace_id = project.workspace_id` composite FK/trigger |
| `file_version` | context workspace | `work.workspace_id` ile aynı workspace; storage erişimi ayrıca policy |
| `calendar_entry` | context workspace | project/operation/session varsa ancestor workspace eşleşmeli |
| `notification` | context workspace + `recipient_id = current_user_id()` veya yetkili worker | recipient membership |
| `access_grant` | context workspace; yalnız grant yönetim capability’si | subject/granted_by aynı workspace üyesi |
| `program_template` | context workspace | owner/creator ilişkisi workspace-scoped |
| `cohort` | context workspace + owner/lead kapsamı | `program_template.workspace_id` eşleşmeli |
| `retention_record` | context workspace; retention worker için dar action | resource hedefi ve data class policy ile doğrulanmalı |
| `audit_event` | app için doğrudan read/write yok; audit projection veya güvenli reader function | actor/workspace DB context’ten türetilir |

`workspace` ve `app_user` global yönetim tablolarıdır. App rolü bunları serbestçe listeleyemez; membership/identity sorguları yalnız trusted function veya dar projection üzerinden açılır. `service_catalog_item` katalog global olabilir; `active`, `item_kind` ve internal/client görünürlüğü ayrı policy’dir.

### 2.2 Workspace’i ancestor’dan türeten tablolar

RLS policy’si, doğrudan `workspace_id` eklemek yerine aşağıdaki ancestor zincirini aynı workspace context’e bağlar:

```text
project_service
  → project.workspace_id
project_operation
  → project_operation.project_service → project.workspace_id
editor_task
  → editor_task.project_operation → project_service → project.workspace_id
review / quality_check
  → project_operation → project_service → project.workspace_id
operation_dependency
  → predecessor ve successor operation’larının aynı workspace olması
revision_round / deliverable_definition / delivery_event
  → project_service → project.workspace_id
workshop_session / weekly_plan
  → cohort.workspace_id
homework_assignment
  → weekly_plan → cohort.workspace_id
homework_submission / feedback_entry
  → homework_assignment → weekly_plan → cohort.workspace_id
attendance / consent_record / student_record
  → student_record → cohort.workspace_id
```

Bu tabloların RLS policy’si ancestor `EXISTS` sorgusunu kullanır. `operation_dependency` için iki tarafın da aynı workspace’te ve aynı context’te olması zorunludur; yalnız predecessor’ın görünür olması yeterli değildir.

Mevcut `002_calendar_workshop_delivery.sql`te bazı child tablolar workspace taşımıyor (`:4-48,117-240`). Bu nedenle RLS tek başına yeterli savunma değildir: workspace taşıyan ancestor’a composite FK veya kontrollü trigger ile bağlanmalı, `calendar_entry.workspace_id` ile optional project/operation/session workspace’i çelişirse insert/update reddedilmelidir.

## 3. Trusted DB context sözleşmesi

### 3.1 Transaction context değerleri

Her repository transaction’ı ilk domain sorgusundan önce şu transaction-local context’i kurar:

| GUC | Kaynak | Zorunlu | Kullanım |
|---|---|---:|---|
| `eb.user_id` | OIDC subject’in DB user UUID’si | Evet | RLS actor ve membership |
| `eb.workspace_id` | aktif route/request workspace’i | Evet | Tenant isolation |
| `eb.request_id` | request header veya server UUID | Evet | Teknik korelasyon |
| `eb.correlation_id` | mutation/workflow correlation | Evet | Audit ve log |
| `eb.session_id` | server session identifier | Evet | Audit/incident trace |
| `eb.context_version` | context contract sürümü | Evet | Migration/compatibility |
| `eb.break_glass_id` | dar grant referansı | Hayır | Sadece hassas override |
| `eb.context_signature` | trusted setter’ın doğruladığı imza referansı | İmzalı çözümde evet | Ham GUC spoofing’ini engelleme |

`eb.user_id` ve `eb.workspace_id` client payload’ından değil, server’ın doğruladığı context envelope’dan gelir. `eb.role`, `eb.allowed`, `eb.actor_id` veya `eb.is_admin` client tarafından context olarak kurulmaz; rol `workspace_membership`ten, audit sonucu ise DB command’inden türetilir.

### 3.2 Context initializer

Önerilen arayüz:

```text
eb_security.set_request_context(
  p_user_id,
  p_workspace_id,
  p_request_id,
  p_correlation_id,
  p_session_id,
  p_context_version,
  p_context_signature,
  p_break_glass_id nullable
) returns void
```

Fonksiyon:

1. `p_user_id` aktif `app_user` mı kontrol eder.
2. `p_user_id + p_workspace_id` membership’ini ve rolünü kontrol eder.
3. `p_context_signature` kullanılıyorsa imzayı ve expiry/version’ı DB’de doğrular; imza yoksa yalnız trusted connection boundary’de çalışır.
4. `p_break_glass_id` varsa grant’in subject, workspace, resource/action ve expiry’sini doğrular.
5. Başarılı doğrulamadan sonra `set_config('eb.user_id', ..., true)` ve diğer GUC’leri `is_local=true` ile kurar.
6. Context yoksa veya geçersizse exception ile transaction’ı başlatmadan durdurur.

RLS policy’leri `current_setting('eb.workspace_id', true)` boşsa **false** döner. `current_setting(..., true)` kullanımı missing GUC’te exception yerine null üretir; policy null’ı izin gibi yorumlamamalıdır.

**Güven sınırı:** PostgreSQL’de custom GUC’ler tek başına trusted değildir. `eb_app` doğrudan `set_config` çağırabiliyor ve RLS yalnız bu GUC’e bakıyorsa tasarım spoof edilebilir. Bu yüzden iki kabul edilebilir model vardır:

- **Önerilen:** App rolünün tablo erişimi RLS’li ve context setter/DB function boundary’si üzerinden kontrollüdür; setter signed context doğrular, policy imzalı context olmadan izin vermez.
- **Daha basit fakat daha dar:** App server tamamen trusted kabul edilir; raw GUC yalnız uygulama bağlantısında kullanılır, DB içi kullanıcı impersonation’ına karşı garanti verilmez. Bu model raporlarda “tam DB-level actor güvenliği” diye sunulamaz.

### 3.3 Repository context sırası

Postgres repository transaction akışı şu sırayı izlemelidir:

```text
pool.connect()
→ BEGIN
→ SET LOCAL statement_timeout / lock_timeout
→ eb_security.set_request_context(...)
→ context smoke check (current user/workspace/membership)
→ RLS’li SELECT / SELECT FOR UPDATE
→ domain mutation
→ eb_audit.append_event(...)
→ COMMIT
→ release client
```

Kurallar:

- `set_request_context` başarısızsa domain query çalışmaz.
- Her request tek workspace context kullanır; `workspaceIds[]` ile bir transaction’da tenant listesi taşınmaz.
- `SET LOCAL` transaction sonunda otomatik sıfırlanır; pool’a dönen bağlantıda eski kullanıcı/workspace kalmaz.
- Mutation ve audit aynı transaction’da olmalıdır; audit append başarısızsa mutation da rollback olur.
- Repository’de defense-in-depth olarak ancestor workspace predicate’leri kalabilir; bunlar RLS’nin yerine geçmez.
- `SELECT FOR UPDATE` yalnız RLS-visible satırda çalışır; context/ancestor çözülmeden lock alınmaz.

## 4. App role grant sözleşmesi

### `eb_app` kaybedecekleri

- `audit_event` üzerinde doğrudan `INSERT`, `SELECT`, `UPDATE`, `DELETE`, `TRUNCATE` yok; yalnız `eb_audit.append_event` için `EXECUTE`.
- `schema public` üzerinde `CREATE` yok; DDL, role/grant yönetimi ve extension yönetimi yok.
- `SUPERUSER`, `BYPASSRLS`, `CREATEROLE`, `CREATEDB` yok; `NOINHERIT`/`NOBYPASSRLS` açıkça kontrol edilir.
- `eb_migrator`, `eb_audit_writer` ve `eb_retention` rollerine `IN ROLE` üyeliği yok.
- Global `app_user`, `workspace`, `schema_migration` tablolarına serbest listeleme/yazma yok.

### `eb_app`te kalabilecekleri

`001/002` domain tabloları için yalnız ihtiyaç duyulan `SELECT/INSERT/UPDATE/DELETE` grant’leri; RLS `USING/WITH CHECK` policy’leriyle birlikte. App role tablo sahibi olmamalı; tablo sahibi ayrı `eb_owner`/migration role olmalı ve `FORCE ROW LEVEL SECURITY` kararı buna göre uygulanmalıdır.

### Diğer roller

- `eb_migrator`: yalnız deployment job’ında, kısa ömürlü credential; migration/role/schema sahipliği. Runtime pool bu role bağlanmaz.
- `eb_audit_writer`: `NOLOGIN`, doğrudan tablo DML’i application’a açık değil; yalnız append function owner veya function üzerinden kontrollü yazım.
- `eb_retention`: `NOLOGIN`, yalnız `run_retention_batch()` gibi dar procedure; legal hold, delete_after ve kendi audit event’i doğrulanmadan çalışmaz.
- `eb_audit_reader`: gerekiyorsa yalnız redakte audit projection; ham audit tablosuna genel uygulama SELECT’i verilmez.

`003_security_enforcement.sql:19-22`teki `grant insert on audit_event to eb_app` ve `grant insert, select on audit_event to eb_audit_writer` bu sözleşmeye göre geri alınmalıdır; bu dosya yalnız tasarımdır, uygulanmış değişiklik değildir.

## 5. Audit append function sözleşmesi

Önerilen public API:

```text
eb_audit.append_event(
  p_action text,
  p_resource_type text,
  p_resource_id uuid nullable,
  p_reason text,
  p_changed_fields text[],
  p_before_safe jsonb nullable,
  p_after_safe jsonb nullable,
  p_expected_version integer nullable,
  p_current_version integer nullable
) returns uuid
```

Fonksiyon parametrelerinde `actor_id`, `workspace_id`, `allowed`, `occurred_at`, `request_id`, `correlation_id` ve `session_id` bulunmaz; bunlar trusted context/DB zamanından türetilir. `allowed` yalnız function’ın çağırma/decision path’inden gelir; client’ın “allowed=true” payload’ı kabul edilmez.

Function contract:

1. `SECURITY DEFINER`, owner `eb_audit_writer`, `SET search_path` sabit ve tablo/function referansları schema-qualified.
2. `p_action` + `p_resource_type` allowlist dışındaysa reddet.
3. `p_resource_id` varsa resource’ın mevcut workspace’e ait olduğunu doğrula; görünmeyen resource için güvenli denial event politikası açıkça tanımlı olsun.
4. `p_changed_fields` yalnız domain command’inin izinli alanlarından oluşsun; `actor_id`, `workspace_id`, `role`, `allowed` gibi güvenlik alanları değişen alan listesine alınamasın.
5. `before/after` yalnız redakte güvenli değerler olsun; manuscript, child plaintext, token, signed URL, ödeme veya secret yazılmasın.
6. `occurred_at` `clock_timestamp()`/`current_timestamp` ile DB’den üretilecek; `request_id`, `correlation_id`, `session_id` context’ten alınacak.
7. Insert sonrası UUID döndür; UPDATE/DELETE/TRUNCATE yolu trigger ile reddedilmeye devam etsin.
8. App yalnız `EXECUTE` alır; function owner/table owner ve retention role birbirinden ayrılır.

Önemli sınır: append function güvenlik olayını “doğru” yapar; uygulamanın yanlış `p_action` seçmesini tamamen çözmez. Bu yüzden action/resource allowlist’i DB function + domain command testlerinde birlikte tutulmalıdır.

## 6. Failure ve negative test matrisi

| Senaryo | Beklenen DB sonucu | Audit sonucu |
|---|---|---|
| Context hiç kurulmadan SELECT | RLS 0 satır veya güvenli denial function | Kayda değer denial event; actor yoksa güvenli system/unknown biçimi |
| Alice context, Bob workspace | Context initializer reddeder | Domain mutation yok; denial audit yalnız güvenli metadata ile |
| Alice workspace A, task/work B ID’si | RLS/ancestor policy 0 satır; 404 eşdeğeri | ID/resource sızıntısı yok |
| Client raw `SET LOCAL eb.user_id = Bob` | Signed context doğrulaması yoksa policy reddetmeli; trusted boundary ihlali alarmı | Context tamper olayı |
| `eb_app` doğrudan `INSERT audit_event` | Permission denied | Mutation yok |
| App payload’ında `actor_id=Bob`, gerçek actor Alice | Function actor’ı context’ten Alice üretir veya payload’ı reddeder | Spoofed actor oluşmaz |
| Audit `UPDATE/DELETE/TRUNCATE` | Permission/trigger denied | Mevcut olay değişmez |
| Cross-workspace child FK | Composite FK/trigger/policy reddeder | Mutation rollback; gerekirse denial event |
| Audit append fail | Aynı transaction mutation’ı rollback | Başarılı mutation audit’i oluşmaz |
| İki aynı workspace transaction’ı aynı version | Biri success, diğeri conflict | İkisi de correlation ID ile izlenir |
| İki migration runner | Biri advisory lock bekler; schema_migration duplicate/partial olmaz | Runner lock log’u |
| Migration 003 ortasında kontrollü hata | Migration transaction rollback; önceki migration durumu bilinir | Migration failure log’u; audit şeması yarım uygulanmış kabul edilmez |
| Backup restore | Temiz DB’de şema, RLS, trigger, grants ve fixture yeniden doğrulanır | Restore olayı operasyon log’unda |
| Retention legal hold | Silme reddedilir; resource audit event’i yazılır | Hold nedeni ve actor görünür |

## 7. Migration ve PostgreSQL sürüm bağımlılığı

- `001_core.sql` için `pgcrypto` extension ve UUID üretimi gerekir; extension oluşturma migration role’üne bırakılmalıdır.
- RLS policy, `FORCE ROW LEVEL SECURITY`, `current_setting`, `set_config`, `SECURITY DEFINER` ve `pg_advisory_lock` temel PostgreSQL özellikleridir; deployment minimumu CI image ile pinlenmelidir.
- Advisory lock anahtarı için iç/kararsız hash çağrısı kullanılmamalı; doğrulanmış tek `bigint` veya iki `int` anahtar kullanılmalıdır. Runner bu nedenle iki `int` anahtara geçirildi; gerçek DB yarışı hâlâ test edilmelidir.
- HMAC imzalı context seçilirse `pgcrypto` ve secret yönetimi gerekir. Secret SQL function source’unda veya normal tablo SELECT’inde tutulmamalıdır.
- Retention procedure ve role transferleri için deployment’ın desteklediği PostgreSQL sürümünde ayrıca restore/test koşusu yapılmalıdır.

**Açık varsayım:** Bu taslak, PostgreSQL’e bağlı uygulama rolünün son kullanıcıya açılmadığını ve trusted context setter’ın ayrıca kimlik doğrulama kanıtı taşıdığını varsayar. Bu varsayım sağlanamıyorsa GUC tabanlı RLS context tek başına güvenlik çözümü değildir; repository ancestor filtreleri yalnız defense-in-depth olarak kalır.

## Son karar

Bu taslak uygulanmış RLS veya audit enforcement kanıtı değildir. Uygulama sırası: önce role/context sözleşmesi ve composite workspace tutarlılığı, sonra RLS policy’leri, sonra append function ve grant revocation, en son gerçek PostgreSQL fixture/restore testidir. Bu zincir tamamlanmadan `003_security_enforcement.sql`ın audit trigger’ı “güvenlik tamamlandı” anlamına gelmez.
