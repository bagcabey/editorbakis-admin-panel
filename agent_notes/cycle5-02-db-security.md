# Döngü 5 — DB ve güvenlik denetimi

**Kapsam:** `001_core.sql`, `002_calendar_workshop_delivery.sql`, `003_security_enforcement.sql`, migration runner ve PostgreSQL repository.

**Doğrulama:** `backend/npm test` çalıştırıldı: 14 test geçti, PostgreSQL testi 1 test olarak **skip** edildi (`EDITORBAKIS_DATABASE_URL` yok). Bu nedenle aşağıdaki DB bulguları gerçek PostgreSQL ortamında henüz kanıtlanmış değildir.

## P0-01 — Database-level tenant isolation yok

**Kanıt:**

- `backend/001_core.sql:33-40,42-65,79-94,111-137` yalnız `workspace_id`/ancestor FK’leri ve `app_user` FK’leri kuruyor; `ENABLE ROW LEVEL SECURITY`, `CREATE POLICY`, `FORCE ROW LEVEL SECURITY` yok.
- `backend/002_calendar_workshop_delivery.sql:4-10,13-23,25-48,90-104,117-240` içinde de RLS veya workspace-scope policy yok. Bazı tablolar workspace taşımıyor (`operation_dependency`, `revision_round`, `deliverable_definition`, `delivery_event`); bunlar yalnız üst kayıt FK’sine güveniyor.
- `backend/src/postgres-repository.ts:38-64,69-112` workspace filtresini uygulama sorgusundaki `p.workspace_id = any($2)` koşuluna bırakıyor. Bu koruma yalnız bu repository yolunda geçerli; DB rolü veya yeni bir sorgu yolu için zorunlu değil.
- `backend/src/app/api/editor-tasks/[taskId]/route.ts:20-22` pool’u oluşturuyor; connection’da `SET ROLE`, transaction-local tenant context veya RLS context kurulumu yok.

**Etki:** Yanlış/unutulmuş bir query, export, worker veya DB sahibi bağlantısı başka workspace’in eserini, görevi, dosyayı veya çocuk verisini okuyabilir. FK’ler kaydın varlığını doğrular; `owner_id`, `assignee_id`, `reviewer_id`, `recipient_id`, `created_by` gibi kullanıcıların aynı workspace üyesi olduğunu doğrulamaz. `access_grant.resource_type/resource_id` ve `retention_record.resource_type/resource_id` de hedefe gerçek FK taşımıyor.

**Düzeltme ve kabul:**

1. DB’nin çalıştırdığı role göre RLS context sözleşmesini belirle (`SET LOCAL eb.workspace_ids` veya tek workspace context); tüm workspace’li tablolarda RLS + uygun `USING/WITH CHECK` policy ve yüksek yetkili role karşı `FORCE ROW LEVEL SECURITY` kararı uygulanmalı.
2. Workspace’siz child tablolarda composite FK veya trigger/policy ile ancestor workspace eşleşmesi zorunlu olmalı.
3. Atama/grant/recipient/created-by ilişkileri aktif workspace üyeliğiyle transaction içinde doğrulanmalı.
4. İki workspace fixture’ı ile aynı ID üzerinden GET/PATCH/export/worker sorguları çapraz veri döndürmemeli; DB rolüyle doğrudan SQL negatif testi geçmeli.

## P0-02 — Audit append-only, fakat audit actor ve içeriği spoof edilebilir

**Kanıt:**

- `backend/003_security_enforcement.sql:19-22` `eb_app` rolüne doğrudan `INSERT ON audit_event` veriyor; `eb_audit_writer`a hem `INSERT` hem `SELECT` veriyor.
- `backend/003_security_enforcement.sql:24-43` yalnız `UPDATE`, `DELETE` ve `TRUNCATE`ı trigger ile reddediyor; `INSERT` için actor, workspace, action, `allowed`, reason veya correlation doğrulaması yok.
- `backend/001_core.sql:163-176` audit satırının `actor_id`, `workspace_id`, `action`, `allowed`, `reason`, `before_data` ve `after_data` alanlarını uygulama yazabiliyor; insert trigger’ı veya session actor bağlama mekanizması yok.
- `backend/src/postgres-repository.ts:136-161` `AuditEvent` içindeki actor/workspace/sonuç alanlarını doğrudan parametre olarak insert ediyor. `backend/src/postgres-repository.ts:174-186` transaction’da session actor’ını DB’ye bind etmiyor.

**Etki:** Uygulama hesabı ele geçirilirse veya bir handler hatalı veri gönderirse başka bir aktör adına izinli/ret edilmiş olay üretilebilir. UPDATE/DELETE engeli olayın sonradan silinmesini önler; sahte INSERT’i önlemez. Audit güvenlik kanıtı olarak güvenilemez.

**Düzeltme ve kabul:**

1. `eb_app`ın audit tablosuna serbest INSERT yetkisini kaldır; yalnız `SECURITY DEFINER` ve sabit `search_path` kullanan dar bir append fonksiyonu üzerinden yazdır.
2. Fonksiyon actor, workspace, request/correlation ve session bağlamını `SET LOCAL`/güvenilir DB context’ten almalı; client payload’ındaki `actor_id`, `workspace_id`, `occurred_at`, `allowed` ve hassas before/after değerlerini kabul etmemeli.
3. Audit yazarı ile retention rolünü ayır; `eb_audit_writer`a gereksiz SELECT veya uygulama erişimi verme.
4. DB integration testinde doğrudan sahte actor/workspace ile INSERT denemesi reddedilmeli; gerçek session context ile olay yazılmalı; UPDATE/DELETE/TRUNCATE de reddedilmeli.

## P1-03 — Migration lock ve DB role ownership güvenceye alınmamış

**Kanıt:**

- `backend/scripts/migrate.mjs:23,65` advisory lock ve unlock için `hashtextext('editorbakis:migration-runner', 0)` çağrısını kullanıyor. Migration integration testi skip edildiği için bu iki argümanlı fonksiyon çağrısının hedef PostgreSQL’de çalıştığı kanıtlanmamış; lock alınmadan migration başlatılamama riski var.
- `backend/scripts/migrate.mjs:23-66` session-level lock kullanıyor; `lock_timeout`, `statement_timeout`, lock sahibi/versiyonu ve yarım kalmış runner recovery gözlemi yok. Her migration kendi `BEGIN/COMMIT` döngüsünde çalışıyor (`:49-60`), ancak runner’ın kullandığı DB role açıkça belirlenmiyor.
- `backend/003_security_enforcement.sql:5-17` `eb_app`, `eb_audit_writer`, `eb_retention` rollerini oluşturuyor; `:19-22` yalnız audit tablosu için birkaç grant veriyor. Tablo/schema sahipliği, `REVOKE CREATE ON SCHEMA public`, role membership, `NOINHERIT`, migration owner ve uygulama bağlantısının bu role düşmesi tanımlı değil.
- `backend/src/app/api/editor-tasks/[taskId]/route.ts:20-22` pool bağlantısı yalnız `EDITORBAKIS_DATABASE_URL` ile açıyor; `SET ROLE eb_app` veya role assertion yok.
- `backend/README.md:5-8` migration sırasını yalnız `001_core.sql` ve `002_calendar_workshop_delivery.sql` olarak anlatıyor; script `003_security_enforcement.sql`ı da çalıştırıyor (`backend/scripts/migrate.mjs:13`). Operasyon dokümanı ile gerçek runner ayrışmış.

**Etki:** Lock çağrısı çalışmazsa iki runner aynı anda migration uygulayabilir. Çalışsa bile app bağlantısı tablo sahibi/superuser ise 003’ün hedeflediği deny/grant modeli fiilen devre dışı kalır. 003’ün role tanımı var, fakat role ownership ve bağlantı kullanımı yok.

**Düzeltme ve kabul:**

1. Lock anahtarını PostgreSQL’de doğrulanmış biçime sabitle (`pg_advisory_lock(bigint)` için tek hash veya iki `int`); lock acquisition testini iki paralel runner ile kanıtla.
2. Migration role, app role, audit append role ve retention role için owner/membership/schema/table grant matrisi yaz; app bağlantısının gerçek role’ü DB’de sorgulanabilir olsun.
3. `public` schema oluşturma yetkisini sınırla; migration’lar beklenen owner/role ile çalışmadığında fail closed etsin.
4. 001→002→003 sırasını README, checksum tablosu ve CI fixture’ında birebir aynı tut; gerçek PostgreSQL üzerinde lock yarış testi geçmeden P1 kapanmasın.

## P1-04 — Rollback yalnız mevcut transaction; backup/restore ve migration geri alma kanıtı yok

**Kanıt:**

- `backend/scripts/migrate.mjs:49-60` yalnız o an çalışan migration’ın transaction’ını `ROLLBACK` ediyor; uygulanmış migration için down migration, backup noktası, restore command’i veya checksum geri alma prosedürü yok.
- `backend/src/postgres-repository.ts:174-186` yalnız request transaction’ı hata alırsa rollback yapıyor; backup/restore, migration failure recovery veya committed DDL geri alma sağlamıyor.
- `backend/README.md:12` backup/restore prosedürü ve rollback planı hazır olmadan çalıştırılmaması gerektiğini söylüyor; `:20` restore tatbikatını henüz sonraki iş olarak bırakıyor; `:69-73` PostgreSQL migration/rollback ve restore kanıtının tamamlanmadığını açıkça belirtiyor.
- `backend/003_security_enforcement.sql:45-46` retention’ın kontrollü prosedür ve kendi audit olayı olmadan etkin olmadığını yazıyor; bu prosedür dosyada yok.

**Etki:** 003 veya sonraki migration kısmen/yanlış uygulanırsa güvenli biçimde önceki şemaya dönülemez. Audit append-only rol değişikliği, RLS ve retention gibi güvenlik migration’larında “rollback yok” doğrudan uzun süreli kilitlenme veya veri kaybı riski yaratır.

**Düzeltme ve kabul:**

1. Her migration için uygulanabilir rollback stratejisi yaz: transaction rollback sınırı, destructive change için expand/contract, down migration veya restore’dan dönme kararı.
2. Migration öncesi şifreli backup/snapshot, migration failure sonrası restore ve backup’tan temiz ortama restore tatbikatı CI/operasyon runbook’unda kanıtlanmalı.
3. Restore sonrası `schema_migration`, audit append-only, RLS, role grants ve iki-workspace negatif testleri yeniden çalıştırılmalı.
4. RPO/RTO, backup retention, encryption key erişimi ve restore sorumlusu belirlenmeden production migration “uygulanabilir” sayılmamalı.

## P1-05 — Gerçek PostgreSQL integration fixture’ı yok; test kapısı yalnız şema varlığını kontrol ediyor

**Kanıt:**

- `backend/tests/postgres.integration.mjs:5-8` `EDITORBAKIS_DATABASE_URL` yoksa testi otomatik skip ediyor; mevcut çalıştırmada tam olarak bu oldu.
- `backend/tests/postgres.integration.mjs:10-18` yalnız `schema_migration` satırlarının 001/002/003 olduğunu; `:20-35` yalnız `audit_event`ta dört kolon bulunduğunu kontrol ediyor.
- Aynı testte RLS/policy, role ownership, app role, actor spoofing, cross-workspace read/write, advisory lock yarışması, rollback/restore veya backup doğrulaması yok.
- `backend/README.md:18-20` sentetik seed ve iki workspace/iki editör negatif fikstürünü sonraki iş olarak listeliyor; `:37-45` domain testlerini adapter/migration sözleşmesi olarak tanımlıyor ama gerçek DB’nin çalıştığını varsaymıyor.

**Etki:** 14 memory/domain testinin yeşil olması, 001–003’ün gerçek PostgreSQL’de parse edildiğini, rollerin uygulandığını veya tenant isolation sağlandığını göstermiyor. En kritik güvenlik iddiaları şu anda skip edilebilir.

**Düzeltme ve kabul:**

1. CI’da disposable PostgreSQL (container veya izole test instance) zorunlu hale getir; `EDITORBAKIS_DATABASE_URL` yokken güvenlik integration suite skip değil fail olsun.
2. Fixture iki workspace, iki editör, farklı roller, görev/dosya/child kayıtları ve audit satırları üretmeli; seed yalnız sentetik veri kullanmalı.
3. Test matrisi: RLS çapraz okuma/yazma, doğrudan app-role SQL, audit actor spoofing, append-only, role ownership/grants, iki paralel migration runner, migration failure rollback ve backup restore.
4. Migration checksum yalnız tablo satırı değil, beklenen RLS policy, trigger, role grant ve owner sorguları ile doğrulanmalı.

## Son karar

En acil iki güvenlik açığı database-level tenant isolation’ın yokluğu ve audit INSERT’inin spoof edilebilir olmasıdır. Migration lock/role ownership, rollback/restore ve gerçek PostgreSQL fixture’ı çözülmeden migration’lar uygulanmış veya backend güvenli kabul edilmemelidir.

**Hüküm:** En fazla beş görev sınırı içinde P0/P1 kapıları yukarıdaki sırayla ele alınmalı; P0-01 ve P0-02 geçmeden, P1-03–05 gerçek PostgreSQL’de kanıtlanmadan production migration için **NO-GO** korunmalıdır.

## Yönetici takip notu

P1-03’teki lock belirsizliği kapatılmak üzere runner, hash fonksiyonu yerine
PostgreSQL’in belgelenmiş iki-tamsayılı `pg_advisory_lock` / `pg_advisory_unlock`
imzasına geçirildi. Bu yalnız kod/parse düzeltmesidir; gerçek PostgreSQL’de paralel
runner testi yapılana kadar P1 açık kalır.
