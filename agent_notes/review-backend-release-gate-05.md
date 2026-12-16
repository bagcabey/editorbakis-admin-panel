# Backend release gate 05 — CEO/mimar son durum denetimi

**Kontrol tarihi:** 16 Aralık 2026  
**Kod değişikliği:** Yok.  
**Karar:** **VETO / NO-GO**

## 1. Kanıt özeti

| Alan | Durum | Kanıt ve sınır |
|---|---|---|
| Domain/policy | **PASS — contract seviyesi** | EditorTask read/PATCH/transition policy, safe projection, mass-assignment, safe 404, optimistic conflict ve audit contract testleri geçiyor. |
| Test sonucu | **14 geçti / 1 atlandı** | `npm test`: 15 toplam test; PostgreSQL integration testi `EDITORBAKIS_DATABASE_URL` olmadığı için skip. Bu skip production kanıtı değildir. |
| TypeScript | **PASS** | `npm run typecheck` başarılı. |
| Next Route Handler | **PASS — build seviyesi** | `src/app/api/editor-tasks/[taskId]/route.ts` GET/PATCH/POST export’ları mevcut; `npm run next:build` başarılı ve dynamic route üretildi. Gerçek istek kanıtı yok. |
| OIDC adapter | **PASS — statik/adapter seviyesi** | `jose` ile bearer JWT, issuer, audience, JWKS, algoritma ve `sub/exp` kontrolü; aktif membership DB’den okunuyor. Gerçek provider/JWKS/DB oturum testi yok. |
| Workspace scope | **PASS — domain/statik** | Memory adapter ve PostgreSQL `getTask` sorgusu workspace listesiyle sınırlandırılmış; cross-workspace test geçiyor. Gerçek DB’de kanıt yok. |
| Row lock | **PASS — statik** | PostgreSQL sorgusunda `FOR UPDATE` var. İki gerçek DB client’ı ile yarış testi yok. |
| Migration runner | **Kısmi** | Checksum, transaction ve mevcut migration rollback akışı var. Gerçek PostgreSQL’de çalıştırılmadı; advisory lock ve down migration yok. |
| Append-only audit | **Kısmi** | `003_security_enforcement.sql` role/revoke ve UPDATE/DELETE/TRUNCATE trigger tanımlıyor. DDL execute edilmedi; gerçek role saldırı testi yok. |
| Gerçek DB/OIDC | **FAIL / kanıtsız** | `psql`, `pg_isready`, `docker` ve PostgreSQL servisi yok; gerçek issuer/JWKS ve database URL ile test çalıştırılmadı. |

## 2. CEO/mimar değerlendirmesi

Bu teslim artık yalnız taslak değildir: domain sınırı, read projection, Next route wiring’i, OIDC adapter’ı ve migration runner kodu mevcut. Ancak release gate “kod var” ile değil, kritik üretim davranışının gerçek bağımlılıklar üzerinde kanıtlanmasıyla geçilir.

Şu anda test paketi bilinçli olarak gerçek PostgreSQL testini atlıyor. Bu nedenle aşağıdaki iddialar yalnız derleme veya memory contract seviyesindedir:

- `PostgresEditorTaskRepository` transaction’ı gerçek DB’de mutation + audit’i atomik yapıyor.
- `SELECT ... FOR UPDATE` iki gerçek bağlantıda doğru kilitleme davranışı veriyor.
- 001→002→003 migration zinciri temiz DB’de çalışıyor.
- `003_security_enforcement.sql` roller, trigger ve revoke’ları beklenen biçimde etkinleştiriyor.
- OIDC JWT doğrulaması gerçek issuer/JWKS ile çalışıyor ve aktif DB membership’i doğru session’a dönüştürüyor.
- Next Route Handler gerçek HTTP isteğinde OIDC + PostgreSQL ile 200/401/404/409/500 sözleşmesini koruyor.

Bu kanıtlar yokken GO kararı vermek, güvenlik ve veri bütünlüğünü üretimde ilk kez denemek olur. Bu kabul edilemez.

## 3. Veto gerekçeleri

### P0 — Gerçek PostgreSQL integration yok

`tests/postgres.integration.mjs` doğru kapıyı tanımlıyor; fakat DB URL yoksa skip ediyor. Skip edilen test “geçti” sayılmamalı. Migration execute log’u, schema dump, role/grant dump, rollback ve restore çıktısı bulunmuyor.

### P0 — Gerçek OIDC session yok

OIDC adapter kodu mevcut olsa da testler sabit `authenticate: async () => session` kullanıyor. Gerçek issuer, JWKS erişimi, imza rotasyonu, expired/revoked token, suspended/deactivated kullanıcı ve membership değişimi test edilmedi.

### P0 — DB-level append-only enforcement çalıştırılmadı

`003_security_enforcement.sql` UPDATE/DELETE/TRUNCATE trigger’ı ve `eb_app` revoke’larını tanımlıyor; fakat uygulama rolüyle doğrudan mutation saldırısı yapılmadı. Audit INSERT spoofing’i, SELECT kapsamı, retention istisnası, owner/superuser sınırı ve gerçek trigger davranışı kanıtlanmamış.

### P1 — Migration runner operasyonel olarak eksik

Runner mevcut migration’ı transaction içinde rollback ediyor; ancak:

- paralel runner’ları engelleyen advisory lock yok,
- daha önce uygulanmış migration için down/forward recovery planı yok,
- backup/restore tatbikatı yok,
- `CREATE ROLE` ve grant işlemlerinin kullanılan transaction/runner yetkileriyle uyumu gerçek PostgreSQL’de doğrulanmadı.

### P1 — DB kapsamı savunma derinliği

`getTask` workspace scope’u ve `FOR UPDATE` ile güçlendirilmiş. Mutation ve conflict sorgularının workspace kapsamı da uygulanmışsa bunun gerçek DB’de assertion’ı yok; schema/policy/query contract testi gerçek PostgreSQL üzerinde çalıştırılmalı.

## 4. Veto kaldırma için kritik sıra

1. **İzole PostgreSQL ortamı sağla.** Temiz DB, backup/restore noktası, migration runner yetkileri ve `EDITORBAKIS_DATABASE_URL` hazırlanmalı.
2. **001→002→003’ü çalıştır.** Başarı log’u, schema dump, checksum ve role/grant dump saklanmalı; aynı migration tekrar çalıştırılmalı.
3. **Gerçek OIDC sağlayıcısını bağla.** Issuer/JWKS/audience/algorithms, token expiry/revocation ve aktif membership senaryoları gerçek HTTP üzerinden test edilmeli.
4. **Next route’u gerçek DB/OIDC ile çalıştır.** GET/PATCH/POST için 200, 401, 404, 409, 428 ve 500 sözleşmeleri doğrulanmalı.
5. **PostgreSQL integration/concurrency paketini çalıştır.** 14 domain senaryosunun DB adapter karşılığı, iki-client row-lock yarışı, audit failure rollback ve cross-workspace izolasyonu geçmeli.
6. **Append-only saldırı paketini çalıştır.** `eb_app`, `eb_audit_writer` ve retention prosedürüyle UPDATE/DELETE/TRUNCATE, actor spoofing ve audit scope denemeleri reddedilmeli.
7. **Bağımsız reviewer imzası alınmalı.** Skip kalmamalı; tüm release artifact’ları ve rollback/restore kanıtı imzalanmalı.

## 5. Son hüküm

Domain ve build seviyesi güçlüdür: 14 test geçmiştir, 1 DB testi bilinçli olarak atlanmıştır; workspace scope, Next Route Handler ve OIDC adapter kodu mevcuttur. Fakat gerçek PostgreSQL, gerçek OIDC session, migration/rollback ve append-only DB enforcement kanıtı yoktur.

**CEO/mimar kararı: VETO / NO-GO.** Önce gerçek PostgreSQL + OIDC integration kanıtı, sonra DB güvenlik saldırı testi; bu iki kapı geçmeden canlıya çıkış onayı verilemez.
