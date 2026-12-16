# Backend release gate 03 — bağımsız retest

**Kontrol tarihi:** 16 Aralık 2026  
**Kapsam:** Safe projection, response sızıntı testi, PostgreSQL repository, memory rollback/audit-failure, `003_security_enforcement.sql`, migration/session/DB kanıtı.  
**Kod değişikliği:** Yok.

## Karar: VETO / NO-GO DEVAM EDİYOR

Düzeltme turu domain seviyesindeki kanıtı güçlendirmiştir; ancak üretim release gate’i için gerekli gerçek PostgreSQL, gerçek session, migration/rollback ve DB-level append-only kanıtları hâlâ yoktur.

## 1. Retest sonuçları

| Kontrol | Sonuç | Kanıt |
|---|---|---|
| Safe response projection | **PASS — domain** | `http.ts` `visibleFields` ile `safeTaskProjection` kullanıyor. Test `workspaceId` ve `assigneeId` sızıntısını assertion ile reddediyor. |
| Memory rollback | **PASS — test adapterı** | `MemoryEditorTaskRepository` callback exception’ında task snapshot ve audit uzunluğunu geri alıyor. |
| Audit failure → safe 500 | **PASS — test adapterı** | `failAudit=true` testi 500 döndüğünü, task/version değişmediğini ve audit yazılmadığını doğruluyor. |
| PostgreSQL repository | **Kısmi — statik** | `pg` Pool/PoolClient, checked-out client, `BEGIN/COMMIT/ROLLBACK`, parametreli sorgu ve version kontrollü UPDATE mevcut. Gerçek DB’de çalıştırılmadı. |
| Security migration | **Kısmi — taslak** | `003_security_enforcement.sql` roller, REVOKE ve UPDATE/DELETE trigger tanımlıyor; execute edilmedi. |
| Test paketi | **PASS — kapsam sınırlı** | `npm test`: TypeScript build + **9/9 test geçti**. Tüm testler `MemoryEditorTaskRepository` ve sabit `authenticate` callback’i kullanıyor. |
| SQL migration | **FAIL / kanıtsız** | `README.md` ve `003_security_enforcement.sql` migration’ın execute edilmediğini söylüyor. `psql`, `pg_isready`, `docker` ve PostgreSQL servisi yok. |
| Gerçek session | **FAIL / yok** | Route handler’a dışarıdan `authenticate` enjekte ediliyor; cookie/JWT/OIDC doğrulaması, expiry/revocation ve kullanıcı durum kontrolü yok. |
| DB append-only enforcement | **FAIL / kanıtsız** | DDL taslağı var; gerçek DB rol/trigger saldırı testi yok. |

## 2. Kapatılan önceki P0’lar

### 2.1 Response sızıntısı düzeltildi

Önceki turdaki `result.task` ham response sızıntısı giderilmiş. `safeTaskProjection` yalnız policy’nin verdiği alanları taşıyor. Testte başarılı owner response’u şu alanlarla sınırlanıyor:

`blocker`, `id`, `progress`, `progressNote`, `projectId`, `status`, `version`.

`workspaceId` ve `assigneeId` bulunmadığı assertion ile doğrulanıyor. Bu kontrol domain/contract seviyesinde geçmiştir.

### 2.2 Memory rollback ve audit failure davranışı eklendi

Audit yazımı hata verdiğinde mutation’ın rollback olması ve HTTP katmanının correlation ID ile güvenli 500 dönmesi test ediliyor. Bu, atomicity beklentisini netleştiren iyi bir contract testidir.

Sınır: Memory snapshot rollback gerçek DB rollback kanıtı değildir. Gerçek transaction’da bağlantı kopması, COMMIT hatası, audit INSERT hatası ve iki eşzamanlı request ayrıca test edilmelidir.

### 2.3 PostgreSQL repository portu eklendi

`postgres-repository.ts`:

- Pool’dan client alıyor.
- Aynı client üzerinde `BEGIN`/callback/`COMMIT` çalıştırıyor.
- Exception’da `ROLLBACK` ve `release` yapıyor.
- UPDATE sorgusunda sabit kolon allowlist’i ve parameter binding kullanıyor.
- Version kontrollü mutation yapıyor.
- Aynı transaction içinde audit INSERT ediyor.

Bu kod iyi bir adapter başlangıcıdır; fakat test edilmediği için release kanıtı değildir.

## 3. Veto’yu sürdüren bulgular

### P0.1 Gerçek PostgreSQL migration hâlâ execute edilmedi

`backend/README.md` migration’ın henüz execute edilmediğini açıkça belirtiyor. `003_security_enforcement.sql` de aynı durumu yazıyor. Retest ortamında:

- `psql`: bulunamadı
- `pg_isready`: bulunamadı
- `docker`: bulunamadı
- PostgreSQL Windows servisi: bulunamadı

Bu nedenle 001 + 002 + 003 için syntax, FK/deferred constraint, rol oluşturma yetkisi, grant/revoke sonucu, indeks ve rollback davranışı doğrulanmış değil. Migration dosyasının var olması migration kanıtı değildir.

**Gate:** Temiz ephemeral PostgreSQL’de üç migration çalıştırılmalı; çıktı, schema dump/checksum ve başarısız migration rollback kaydı release artifact olarak saklanmalı.

### P0.2 Gerçek session ve gerçek Route Handler entegrasyonu yok

`http.ts` framework-agnostic handler sözleşmesi sunuyor; fakat `authenticate(request)` dependency olarak dışarıdan veriliyor. Testte her çağrıda sabit session dönüyor. Şu kanıtlar yok:

- gerçek cookie/JWT/OIDC imza doğrulama,
- expiry ve revocation,
- `app_user.status` ile session’ın kesilmesi,
- rol/membership değişikliğinin açık oturumlara yansıması,
- gerçek framework route wiring,
- session actor/correlation bilgisinin güvenilir biçimde audit’e taşınması.

**Gate:** Gerçek authentication adapter’ı ile route integration testi; expired/revoked/suspended/deactivated ve üyelik değişimi senaryoları.

### P0.3 PostgreSQL adapter’ı gerçek DB’de test edilmiyor

`tests/vertical-slice.test.mjs` yalnız `MemoryEditorTaskRepository` import ediyor. `PostgresEditorTaskRepository` için test, test database bağlantısı, schema setup veya transaction failure fixture’ı yok. Dolayısıyla şu iddialar kanıtlanmamış:

- gerçek `SELECT ... FOR UPDATE`/kilitleme davranışı,
- mutation + audit’in tek commit sınırı,
- audit INSERT hatasında DB rollback,
- iki gerçek client’ın stale version yarışması,
- parameter cast ve UUID davranışı,
- DB constraint/policy ihlalinin HTTP sonucuna dönüşmesi.

**Gate:** Aynı 9 contract testinin gerçek PostgreSQL adapter’ına karşı çalıştırılması; ayrıca DB’ye özgü concurrency ve rollback testleri.

### P0.4 `003_security_enforcement.sql` taslak; enforcement kapsamı eksik/kanıtsız

Migration olumlu olarak roller ve `UPDATE/DELETE` trigger’ı ekliyor; ancak retest için yeterli değil:

- Trigger yalnız `BEFORE UPDATE OR DELETE`; `TRUNCATE` için trigger yok. `eb_app` için REVOKE var, fakat bunun DB’de gerçekten uygulandığı test edilmemiş.
- `eb_audit_writer` ve `eb_retention` için tam tablo/şema sahipliği ve yetki sınırı kanıtlanmamış.
- `eb_retention` `session_user` kontrolünü geçerek UPDATE/DELETE yapabilir; kendi işlemini zorunlu audit event’iyle eşleyen DB kuralı yok.
- `eb_app` doğrudan `audit_event` INSERT edebiliyor; aktör, workspace, allowed, reason ve correlation alanlarının güvenilir session context’ten geldiğini DB doğrulamıyor.
- `eb_app` için `SELECT audit_event` genel tablo erişimi veriliyor; workspace/role bazlı RLS veya güvenli view yok.
- RLS yok; tablo sahibi/superuser bypass davranışı ve migration runner rolü test edilmemiş.
- Gerçek DB’de doğrudan UPDATE, DELETE, TRUNCATE, role escalation ve audit spoofing saldırı testi yok.

**Gate:** Rol matrisi + sahiplik devri + RLS/view kararı yazılmalı; doğrudan SQL saldırı testleri geçmeli. “Trigger dosyada var” append-only kanıtı sayılmaz.

### P1.1 Repository sorgusu policy kapsamını DB’ye indirmiyor

`getTask(taskId)` yalnız task ID ile sorguluyor; workspace veya session kapsamı SQL’e taşınmıyor. Domain policy sonradan reddediyor. Bu mevcut güvenli 404 testini geçebilir, ancak savunma derinliği sağlamaz ve hassas satırı uygulama katmanına gereğinden erken getirir.

**Kontrol:** Repository transaction API’sine workspace scope/session policy context eklenmeli; SQL sorgusu nesneyi doğrudan yetkili workspace ile sınırlandırmalı. Cross-workspace ID testinde DB’nin kendisi satır döndürmemeli.

### P1.2 Migration ve domain contract drift’i yeniden doğrulanmalı

`postgres-repository.ts` `audit_event.changed_fields`, `correlation_id`, `expected_version`, `current_version` alanlarını bekliyor; bunlar şu an 001’de mevcut. Ancak bu ilişkiyi otomatik doğrulayan schema contract testi yok. `data_class`, `task_status` ve UUID cast’leri de gerçek PostgreSQL testinden geçmedi.

**Kontrol:** CI’da temiz schema’dan generated/query contract kontrolü ve migration checksum zorunlu olmalı.

## 4. Retest sonrası zorunlu kanıt paketi

### A. SQL ve rollback

1. Temiz PostgreSQL’de 001 → 002 → 003 çalıştır.
2. İkinci çalıştırma/idempotency veya açık migration-runner davranışını kanıtla.
3. Schema dump, role/grant dump ve migration checksum sakla.
4. Başarısız 003, audit INSERT hatası ve COMMIT hatası için rollback tatbikatı yap.
5. Backup/restore sonrası tüm policy ve audit testlerini tekrar çalıştır.

### B. Gerçek session ve integration

1. Gerçek auth adapter’ı bağla.
2. Route handler’ları gerçek uygulama wiring’iyle çalıştır.
3. İki workspace + iki editör + admin + kohort + private takvim + dosya fixture’ı PostgreSQL’e yükle.
4. 9 domain testini gerçek repository ve gerçek session ile tekrar çalıştır.
5. BOLA, mass assignment, cross-workspace, deactivation, expired grant ve signed URL testlerini ekle.

### C. Append-only DB saldırı testi

1. `eb_app` ile UPDATE/DELETE/TRUNCATE dene.
2. `eb_audit_writer` ile izin dışı mutation dene.
3. `eb_retention` işlemini dar prosedür ve kendi audit kaydıyla doğrula.
4. Uygulama rolüyle actor/workspace/allowed spoofing dene.
5. Audit SELECT’in workspace/role kapsamını doğrula.
6. Superuser/owner istisnasını operasyonel olarak sınırla ve logla.

## 5. Veto kaldırma sırası

1. Gerçek PostgreSQL ortamı ve migration runner sağlanır.
2. 001–003 temiz DB’de uygulanır; schema/role/grant/rollback kanıtı alınır.
3. Gerçek session ve Route Handler integration bağlanır.
4. PostgreSQL repository testleri, concurrency ve transaction-failure testleri geçer.
5. Append-only DB saldırı paketi ve audit projection testleri geçer.
6. Bağımsız reviewer artifact’ları imzalar.

**Son hüküm:** Safe projection, response leakage assertion’ı, memory rollback/audit-failure ve PostgreSQL repository taslağı bu turda doğrulanmıştır; `npm test` 9/9 geçmiştir. Ancak gerçek PostgreSQL migration/rollback, gerçek session, PostgreSQL integration ve DB-level append-only enforcement hâlâ kanıtlanmamıştır. `003_security_enforcement.sql` ayrıca TRUNCATE, rol kapsamı ve audit spoofing açısından yalnız taslaktır. CEO/mimar VETO/NO-GO kararı devam eder.
