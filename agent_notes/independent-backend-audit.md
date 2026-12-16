# Bağımsız Backend Mimari Baş Denetimi

Tarih: 2026-12-16  
Kapsam: `backend/`, son commit `2671786` ve onun ebeveyni `761b587`, ayrıca denetim sırasında mevcut olan çalışma ağacı değişiklikleri.  
Denetçi kuralı: Bu denetimde uygulama kodu değiştirilmedi.

## Sonuç

Karar: **NO-GO — şu an canlıya hazır değil.**

Mimari niyet güçlü: parola oturumu için scrypt, idempotency, optimistic version, AES-GCM, append-only audit ve redacted team view tasarlanmış. Ancak bu niyetin gerçek çalışma yolu ile migration/RLS katmanı aynı sözleşmede buluşmuyor. En kritik risk, RLS’nin veritabanında tanımlı olmasına karşın Next/`pg` runtime’ının `eb_app` rolüne geçmemesi ve transaction-local request context kurmamasıdır. İkinci kritik risk, auth’ın cookie tabanlı yerel akış ile yalnızca editor-task route’unda kullanılan OIDC akışına bölünmesidir.

## Kanıt ve test sınırı

- `npm test`: **32 test; 26 geçti, 6 skip, 0 fail**. Skip edilenler gerçek PostgreSQL/RLS/calendar/workspace ve deploy smoke testleridir; sebep `EDITORBAKIS_DATABASE_URL` ve `EDITORBAKIS_SMOKE_URL` yokluğu.
- `npm run next:build`: geçti; route manifest oluşturuldu.
- `node scripts/verify-production.mjs`: başarısız; `DATABASE_URL_REQUIRED`.
- `npm run migrate`: başarısız; `EDITORBAKIS_DATABASE_URL_REQUIRED`.
- Neon/PostgreSQL üzerinde migration uygulanması, `set role eb_app`, RLS izolasyonu, gerçek HTTP auth ve Vercel smoke doğrulanamadı.
- Çalışma ağacı temiz değildir: migration, auth, route, UI, test ve production verification değişiklikleri commit edilmemiştir. Bu nedenle build sonucu yalnızca denetim anındaki snapshot için geçerlidir; release adayı olarak kabul edilemez.

## 10 kabul testi / risk maddesi

### 1. Auth, oturum ve tenant seçimi — P0 / release veto

**Kanıt:** `backend/src/auth.ts:146-180,191-289` cookie + parola oturumunu uygular. `backend/src/oidc-session.ts:18-83` Bearer/OIDC doğrular; `backend/src/app/api/editor-tasks/[taskId]/route.ts:12-25` yalnızca bu route’ta OIDC runtime kurar. Diğer route’lar `backend/src/api-utils.ts:5-14` üzerinden cookie auth kullanır. Aynı dosyada `workspaceIdOf()` her zaman `memberships[0]` seçer. Cookie mutasyonlarında `SameSite=Lax` vardır, fakat CSRF token veya Origin/Fetch-Metadata kontrolü yoktur (`auth.ts:280-297`).

**Etki:** Aynı kullanıcı modeli iki ayrı kimlik sözleşmesine bölünmüş durumda. Çok workspace’li kullanıcı aktif tenant’ı seçemiyor; ilk üyelik sessizce kullanılıyor. Cookie kullanan POST/PATCH/DELETE yüzeyleri için CSRF savunması ayrıca kanıtlanmış değil. 30 günlük session TTL ve local password akışı OIDC-only mimari kararıyla çelişiyor.

**Karar:** Auth sınırı ve workspace bağlamı tekilleştirilmeden veto.

**Kabul testi:** İki workspace üyesi bir kullanıcı için her route’ta açık, server-side doğrulanmış workspace seçimi yapılmalı; yanlış workspace 403/404 vermeli. Cookie mutasyonlarında Origin/Fetch-Metadata veya sağlam double-submit CSRF kontrolü çalışmalı. Login lockout, session revoke/expiry, bootstrap tek-seferlikliği ve OIDC/local-auth geçişi gerçek PostgreSQL ile test edilmeli. Her route aynı auth adapter’ını kullanmalı veya ayrım dokümante edilmiş ve entegrasyonla kanıtlanmış olmalı.

### 2. RLS runtime bağlanması — P0 / release veto

**Kanıt:** `backend/003_security_enforcement.sql:25-65` rollerin `NOLOGIN` olduğunu, doğrudan tablo erişiminin kapatıldığını gösteriyor. `backend/004_identity_profiles.sql:177-203,472-562` request context ve `eb_app` politikalarını kuruyor. Buna karşılık `backend/src/db.ts:5-32` yalnızca connection string ile pool açıyor; `SET ROLE eb_app`, `eb_security.set_request_context(...)` veya transaction-local context çağrısı yok. Route’lar `backend/src/app/api/workspace/route.ts:52-174` gibi doğrudan public tabloları sorguluyor. `004` ayrıca work/project/editor_task zincirine uygulama grant/policy’si vermiyor; buna rağmen bu tablolar `works` ve editor-task route’larında kullanılıyor.

**Etki:** Runtime rolü ve context kurulmadığı için iki kötü sonuçtan biri oluşur: normal DB kullanıcısı tablo/grant yüzünden çalışamaz veya geniş yetkili kullanıcı RLS’nin amaçladığı tenant/owner sınırlarını uygulama SQL’ine bırakır. RLS migration’ı varmış gibi görünürken request başına güvenlik sınırı fiilen devreye girmemiştir.

**Karar:** RLS’nin gerçek bağlantı yoluna bağlanması olmadan canlıya çıkış yok.

**Kabul testi:** Her request transaction başında `eb_app` rolü ve doğrulanmış user/workspace context kurmalı; request sonunda context temizlenmeli. İki kullanıcı/iki workspace fixture’ında hem HTTP route hem doğrudan SQL ile cross-tenant ve owner dışı okuma/yazma reddedilmeli. `current_user`, `current_setting`, tablo grant’leri ve tüm kullanılan tablo zinciri gerçek DB’de assert edilmeli. Auth bootstrap/login için ayrı, güvenli trusted boundary tanımlanmalı.

### 3. Owner-only yetki ve erişim modeli — P0

**Kanıt:** Workshop öğrencisi için `backend/src/app/api/workshops/[cohortId]/students/route.ts:15-27,31-52` owner sorgusu var; öğrenci güncellemesi de owner filtresi kullanıyor. Calendar update/delete `backend/src/app/api/calendar/[eventId]/route.ts:55-83` owner + version filtresi kullanıyor. Work update/delete `backend/src/app/api/works/[workId]/route.ts:50-61,194-248` primary editor kontrolü yapıyor. Buna rağmen erişim kuralları route’lara dağılmış; `access_grant` tablosu (`backend/002_calendar_workshop_delivery.sql:90-104`) HTTP owner/policy akışına bağlanmış değil. `workspaceIdOf()` first-membership varsayımı tüm bu kontrollerin tenant temelini zayıflatıyor.

**Etki:** Bugün bazı owner kontrolleri iyi görünse de aynı domain için DB/RLS, route ve in-memory policy farklı kurallar taşıyor. Lead/admin erişimi ile owner erişimi tek bir karar kaynağından gelmiyor; bir route’un düzeltmesi diğer route’ta garanti değil.

**Karar:** Merkezi policy + DB sınırı eşleşmeden kabul edilmez.

**Kabul testi:** Her kaynak için matris çalıştırılmalı: owner, aynı workspace editor, lead/admin, explicit grant sahibi, grant süresi geçmiş kullanıcı, başka workspace kullanıcısı. GET/PATCH/DELETE ve direct SQL aynı sonucu vermeli; owner reassignment, version race ve TOCTOU senaryoları reddedilmeli. `access_grant` kullanılacaksa kaynak, data class, action, expiry ve revoke testi olmalı; kullanılmayacaksa şemadan çıkarılmalı.

### 4. Team summary mahremiyeti — P0

**Kanıt:** `backend/src/app/api/workspace/route.ts:64-76` ekip özetini base tablolar üzerinden kuruyor; `:136-155` calendar başlığını redakte etse de bu sözleşme yalnız route SQL’ine bağlı. `:158-183` workshop için team kullanıcısına `title`, `capacity`, tarih, owner adı, `studentCount`, `sessionCount` veriyor. `backend/src/app/api/team/route.ts:7-12` herhangi bir authenticated workspace üyesine email, headline ve timezone döndürüyor. `004_identity_profiles.sql:906-1040` daha dar redacted view’ler tanımlıyor, fakat HTTP route’lar bu view’leri kullanmıyor. `workspace.visibility.integration.mjs` gerçek DB olmadığı için skip edildi.

**Etki:** SQL view’deki “başlık, açıklama, konum, öğrenci verisi ve linked resource id yok” sözleşmesi ile uygulamanın actual response sözleşmesi farklı. Team route email/headline gibi kişisel verileri gereğinden geniş yayıyor. Bir sonraki kolon eklemesi route projection’ı güncellenmezse sessiz leak yaratabilir.

**Karar:** Tek bir allowlist projection kullanılmadan veto.

**Kabul testi:** Non-owner response schema’sı sabit ve negatif assert’lerle doğrulanmalı: email, bio, availability saatleri, private title/description, location, linked project/task/student id ve onay/guardian alanları bulunmamalı. Owner response ayrı schema olmalı. HTTP route’lar yalnız redacted DB view veya merkezi projection kullanmalı; iki kullanıcı ve iki workspace ile snapshot testleri gerçek DB’de geçmeli.

### 5. Workshop, çocuk verisi ve yaşam döngüsü — P0

**Kanıt:** `backend/002_calendar_workshop_delivery.sql:134-142` `display_name_ciphertext` yanında `guardian_ref text` tutuyor. `students/route.ts:26-27,46-52` guardian reference’ı plaintext okuyor/döndürüyor; öğrenci POST’unda yalnız isim uzunluğu doğrulanıyor, `consent_record` kontrolü yok. `backend/src/data-crypto.ts:3-23` AES-256-GCM kullanıyor, fakat ciphertext formatında key id/version yok. `consent_record` ve `retention_record` tabloları var (`002:215-240`), fakat bu route akışında consent/retention worker kanıtı yok. Workshop için gerçek DB testlerinin tamamı çalıştırılmadı.

**Etki:** Çocuk/veli ilişkilendirme verisi plaintext kalıyor; şifreleme anahtarı rotasyonu ve eski anahtarla okuma sözleşmesi yok. Eğitim/recording/guardian consent olmadan öğrenci kaydı ve veri yaşam döngüsü işletilebiliyor. Bu, sadece teknik bug değil, yüksek mahremiyet ve işletim riski.

**Karar:** Çocuk verisi için P0 data-protection veto.

**Kabul testi:** Workshop owner dışındaki tüm aktörler öğrenci ayrıntısında güvenli redaction almalı. Öğrenci oluşturma/güncelleme consent policy ve purpose ile ilişkilendirilmeli; recording/share için geçerli consent yoksa işlem reddedilmeli. Guardian reference ve tüm hassas metinler encrypt/tokenize edilmeli. Key version/rotation, restore, archive/erase, legal hold ve retention job gerçek DB ile test edilmeli; team summary hiçbir student/guardian id üretmemeli.

### 6. Calendar doğruluğu ve yarış koşulları — P1, ancak release gate’e bağlı

**Kanıt:** `backend/src/app/api/calendar/route.ts:49-60,77-98` overlap sorgusu, timezone/window doğrulaması ve idempotent audit replay kullanıyor. `backend/src/app/api/calendar/[eventId]/route.ts:25-30,55-63,70-83` owner/version/conflict/audit kontrolleri var. Ancak conflict kontrolü yalnız uygulama sorgusu; `calendar_entry` şemasında (`002:54-73`) PostgreSQL exclusion constraint veya transaction locking yok. PATCH’te `visibility` ve `status` için route-level allowlist yok (`[eventId]/route.ts:49-61`); geçersiz değerler DB hata davranışına kalıyor. Cross-resource FK’ler (`002:58-61,159-161`) workspace composite constraint değil.

**Etki:** Eşzamanlı iki istek aynı boşluğu görüp çakışan etkinlik yaratabilir. Gelecekte project/operation/session link’i ekleyen bir path cross-workspace resource bağlayabilir; güvenlik yalnız uygulama kontrolüne kalır. Hatalı enum girdileri kontrollü 4xx yerine 500’e dönüşebilir.

**Karar:** Tek kullanıcı akışları iyi yönde, fakat concurrency ve DB invariant kanıtı yok.

**Kabul testi:** Aynı owner için eşzamanlı overlap POST/PATCH testinde tam bir kayıt kazanmalı. Adjacency, DST/timezone, cancelled event, recurrence ve workshop event testleri geçmeli. Invalid enum 400 dönmeli. DB direct insert ile cross-workspace project/session link’i reddedilmeli. Delete/cancel audit, If-Match ve replay testleri gerçek PostgreSQL’de geçmeli.

### 7. Vercel/Neon deploy sözleşmesi — P0 / release veto

**Kanıt:** `backend/package.json:5-13` `vercel-build` doğrudan `npm run migrate && npm run next:build` çalıştırıyor. Migration script `backend/scripts/migrate.mjs:7-26` production DB URL ile bağlantı kuruyor. Auth bazı yerlerde `EDITORBAKIS_DATABASE_URL ?? DATABASE_URL`, editor-task OIDC route’u yalnız `EDITORBAKIS_DATABASE_URL` kullanıyor (`editor-tasks/[taskId]/route.ts:12-22`), production verifier ise env yokluğunda `DATABASE_URL_REQUIRED` ile durdu. Deploy smoke testi `EDITORBAKIS_SMOKE_URL` olmadan skip edildi.

**Etki:** Vercel build aşaması production şemasını değiştiren DDL çalıştırıyor; preview build yanlışlıkla production DB’ye dokunabilir. Aynı anda iki deploy migration çalıştırabilir. Build, DB credential ve application runtime credential ayrımı yok. Migration geçip Next build başarısız kalırsa release durumu belirsizleşir.

**Karar:** Build-time migration kaldırılmadan canlı deploy yok.

**Kabul testi:** Vercel build DB erişimi olmadan deterministik çalışmalı; migration ayrı, tekil ve korumalı release job’ında çalışmalı. Preview/production env ayrımı test edilmeli. Neon connection pooling, SSL, timeout, role ve secret kapsamı doğrulanmalı. Deploy sonrası unauthenticated 401, authenticated safe projection, owner mutation ve rollback/previous deployment smoke testleri gerçek URL’de geçmeli.

### 8. Migration sırası, privilege ve veri modeli bütünlüğü — P0

**Kanıt:** `backend/scripts/migrate.mjs:13-18,20-113` sıralı checksum, advisory lock ve her migration için transaction sağlıyor; bu olumlu. Fakat `backend/003_security_enforcement.sql:69-75` `schema_migration` tablosunun sahibini `eb_migrator` yapıyor. Script aynı bağlantıyla sonraki migration’ı kaydetmeye devam ediyor (`migrate.mjs:78-100`); migration runner için `eb_migrator` üyeliği/grant’i tanımlanmamış. `002` içindeki `calendar_entry.project_id`, `project_operation_id`, `workshop_session_id` ve workshop çocuk FK’leri yalnız tekil id’ye bağlı; workspace eşleşmesi DB constraint’i değil. Down migration/rollback prosedürü yok.

**Etki:** Temiz Neon kurulumunda 003 sonrası aynı migration bağlantısının `schema_migration` üzerinde select/insert yetkisini kaybetme riski var; 004’ün uygulanması gerçek DB’de kanıtlanmadı. Migration başarılı görünse bile cross-workspace ilişkisel bütünlük uygulama koduna kalıyor. Şema geri alma ve yarım deploy kurtarma yolu yok.

**Karar:** Empty DB + second run + privilege doğrulaması olmadan migration kabul edilmez.

**Kabul testi:** Boş Neon DB’de 001→004 tek seferde uygulanmalı; ikinci run no-op olmalı; checksum/order değişikliği fail-closed olmalı. Migration runner’ın gerçek rolü `schema_migration` üzerinde açıkça tanımlı olmalı. 003 sonrası 004 kaydı ve rollback/forward-fix senaryosu test edilmeli. Workspace composite FK/trigger veya eşdeğer DB invariant’ları cross-tenant fixture ile kanıtlanmalı.

### 9. Encryption ve anahtar yaşam döngüsü — P1/P0 data-protection gate

**Kanıt:** `backend/src/data-crypto.ts:3-23` tek `EDITORBAKIS_DATA_ENCRYPTION_KEY` env değeriyle 32-byte AES-256-GCM anahtarı kullanıyor; key id, version, KMS/Vault envelope veya rotation metadata yok. `002:138-140` guardian reference plaintext. `homework_assignment.instructions_ciphertext`, `homework_submission.text_ciphertext`, `feedback_entry.body_ciphertext` alanları şifreli tasarlanmış olsa da bunların HTTP/runtime key lifecycle kapsamı bu denetimde tamamlanmış değil. `retention_record` tablosu var, çalışan retention consumer yok.

**Etki:** Anahtar değişiminde eski kayıtlar okunamaz veya operasyon manuel ve izsiz kalır. Backup restore için hangi key version’ın gerektiği bilinmez. Plaintext guardian reference, DB dump/backup/DB yetki sızıntısında doğrudan açığa çıkar.

**Karar:** Tek env secret + plaintext sensitive field canlı veri standardını karşılamıyor.

**Kabul testi:** Envelope encryption veya versioned ciphertext formatı; key rotation sırasında eski/yeni kayıt okuma ve re-encryption; KMS/secret rotation/restore tatbikatı; loglarda plaintext yokluğu; guardian/contact ve tüm student-sensitive alanların DB dump’ında okunamaz olması; retention/legal hold sonrası silme ve audit kanıtı.

### 10. Audit, gözlemlenebilirlik ve operasyonel hesap verebilirlik — P0 gate

**Kanıt:** `backend/003_security_enforcement.sql:96-137` SECURITY DEFINER `eb_audit.append_event()` kuruyor; `:139-159` update/delete/truncate trigger’ı append-only yapıyor. Route’ların çoğu create/update/cancel audit yazıyor. Ancak `backend/src/app/api/team/invitations/route.ts:7-18` invite oluştururken audit çağırmıyor; auth login/logout/bootstrap/failed-login olayları audit_event’e bağlanmış değil. `api-utils.ts:31-44` beklenmeyen hatayı `console.error` ile logluyor, fakat merkezi structured event/alert/correlation sözleşmesi yok. Audit şemasında correlation var, fakat request IP/session/device/approval context alanları yok; retention için yalnız şema yorumu var, çalışan kontrollü prosedür yok.

**Etki:** Yetki değişikliği, davet, auth saldırısı ve bazı denial olayları sonradan eksiksiz araştırılamaz. Append-only DB tasarımı runtime role/context kurulmadığında çalışmayabilir. Log/alert yokluğu operasyon ekibinin brute-force, cross-tenant deneme veya audit failure olayını zamanında görmesini engeller.

**Karar:** Audit sadece tablo ve trigger seviyesinde; production observability seviyesi değil.

**Kabul testi:** Login success/failure/lockout/logout, bootstrap, invitation create/accept/revoke, role change, owner mutation, denial, conflict, delete/cancel ve audit failure olaylarının tamamı correlation/actor/resource/reason ile kaydedilmeli. `audit_event` update/delete/truncate DB testleri geçmeli; sensitive before/after redacted olmalı. Audit write failure mutation’ı rollback etmeli. Denied burst, auth lockout, migration failure ve RLS violation için alert/runbook bulunmalı.

## Ardışık canlıya çıkış kapıları

1. **Gate 0 — çalışma ağacı ve sözleşme:** Uncommitted/unstable route ve migration değişiklikleri tek release commit’inde birleşecek; auth, workspace seçimi, data-class ve team summary response contract’ları dondurulacak.
2. **Gate 1 — migration rehearsal:** Boş Neon clone’da 001–004, ikinci run, checksum/order, privilege ve rollback/forward-fix kanıtı.
3. **Gate 2 — runtime RLS:** `eb_app` + transaction-local request context + tüm kullanılan tablo/view grant’leri gerçek connection path’e bağlanacak; iki kullanıcı/iki workspace izolasyonu geçecek.
4. **Gate 3 — auth/tenant:** Auth adapter tekilleşecek; workspace seçimi server-side olacak; CSRF, session revoke/expiry, lockout, OIDC/local kararları gerçek HTTP ile geçecek.
5. **Gate 4 — privacy/workshop:** Team summary allowlist’i DB view ile aynı olacak; student/guardian encryption, consent, retention, key rotation ve owner/grant matrisleri geçecek.
6. **Gate 5 — calendar/domain:** Concurrent overlap, DST, recurrence, version, delete audit ve cross-workspace FK/invariant testleri geçecek.
7. **Gate 6 — deploy/operate:** Build-time migration kaldırılacak; ayrı migration job, Vercel/Neon env/secret/SSL/pooling kontrolü, production smoke, alert ve rollback tatbikatı tamamlanacak.
8. **Gate 7 — final veto review:** `npm test`te skip kalmayacak veya her skip için release ortamında koşmuş kanıt olacak; gerçek deploy URL’sinde unauthenticated/authenticated/owner/non-owner smoke geçecek. Bu kapı geçilmeden GO verilmeyecek.

