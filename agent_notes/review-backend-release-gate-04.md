# Backend release gate 04 — bağımsız son gate retesti

**Kontrol tarihi:** 16 Aralık 2026  
**Kapsam:** GET/read-service, safe projection, workspace-scoped repository, `FOR UPDATE`, cross-workspace testleri, `003_security_enforcement.sql`, `scripts/migrate.mjs`, gerçek DB/session kanıtı.  
**Kod değişikliği:** Yok.

## Karar: VETO / NO-GO KORUNDU

Bu tur domain ve statik release kanıtlarını anlamlı biçimde güçlendirmiştir. Buna rağmen gerçek PostgreSQL migration/rollback, gerçek authentication session’ı, PostgreSQL integration ve DB-level append-only saldırı testi çalıştırılmadığı için üretim onayı verilemez.

## 1. Bağımsız retest sonucu

| Kontrol | Sonuç | Kanıt |
|---|---|---|
| Owner safe GET | **PASS — domain** | `handleGetEditorTask` + `read-service` safe projection kullanıyor; owner testinde `workspaceId`, `assigneeId`, `reviewerId` yok. |
| Lead/team summary | **PASS — domain** | Lead testinde yalnız `id`, `progress`, `projectId`, `status`, `version` dönüyor; private note/blocker dönmüyor. |
| Ordinary editor denial | **PASS — domain** | Başkasının task GET’i güvenli 404 ve denial audit üretiyor. |
| Cross-workspace filtering | **PASS — memory contract** | Workspace-2 kullanıcısının Workspace-1 task ID’si repository scope’unda filtreleniyor; mutation/audit oluşmuyor. |
| PostgreSQL `FOR UPDATE` | **PASS — statik tasarım** | `postgres-repository.ts` scoped `getTask` sorgusunda `FOR UPDATE` kullanıyor. Gerçek DB kilit testi yok. |
| Migration runner | **Kısmi — statik** | `migrate.mjs` checksum, transaction ve current migration rollback akışı içeriyor. Gerçek PostgreSQL’de çalıştırılmadı; concurrency/advisory lock/down migration kanıtı yok. |
| Append-only DDL | **Kısmi — taslak** | `003` UPDATE/DELETE/TRUNCATE trigger ve `eb_app` revoke içeriyor. DB’de execute edilmedi; rol/trigger saldırı testi yok. |
| Test paketi | **PASS — kapsam sınırlı** | Güncel `npm test`: build + **14 domain testi geçti / 1 PostgreSQL testi atlandı**. `npm run typecheck`: geçti. Domain testleri Memory repository ve sabit authenticate callback’i kullanıyor. |
| Local HTTP 200 | **PASS — in-process handler** | GET/owner ve PATCH başarıları Request/Response handler testlerinde 200. Gerçek dinleyen HTTP server/route wiring kanıtı yok. |
| Gerçek PostgreSQL | **FAIL / yok** | `psql`, `pg_isready`, `docker` bulunamadı; PostgreSQL servisi yok. |
| Gerçek session | **FAIL / yok** | Cookie/JWT/OIDC doğrulaması, session expiry/revocation ve gerçek kullanıcı durumu bağlantısı yok. |

## 2. Bu turda doğrulanan düzeltmeler

### 2.1 Read ve projection katmanı doğru yönde

`read-service.ts` session membership’lerinden workspace ID listesini çıkarıyor, repository’ye aktarıyor ve karar sonrası `safeTaskProjection` uyguluyor. Owner, lead/team summary ve ordinary editor senaryoları ayrı testlerle doğrulanmış.

Önceki P0 response leakage bu domain katmanında kapatılmıştır. Bu sonuç gerçek DB sorgusu, gerçek session ve tüm liste/arama/export projeksiyonları için otomatik olarak genellenemez.

### 2.2 Repository scope ve row lock eklendi

PostgreSQL `getTask` sorgusu `p.workspace_id = any($2::uuid[])` ve `FOR UPDATE` kullanıyor. Memory adapter da workspace ID filtresini simüle ediyor. Cross-workspace testinde policy projection’a ulaşmadan güvenli yok sonucu alınıyor.

Kalan teknik nokta: `updateTask` UPDATE sorgusunun `WHERE` koşulunda workspace scope’u yok; akış önce scoped `getTask` ve aynı transaction lock’una dayandığı için contract testi güvenli davranıyor, fakat DB savunma derinliği için mutation WHERE’inde de workspace kapsamı açıkça bulunmalı. Conflict için yapılan mevcut version SELECT’i de scope’suz.

### 2.3 Migration checksum/transaction runner eklendi

`migrate.mjs`:

- `EDITORBAKIS_DATABASE_URL` zorunlu tutuyor.
- Migration dosyalarının SHA-256 checksum’ını saklıyor.
- Aynı dosya değişirse checksum mismatch ile duruyor.
- Her yeni migration’ı transaction içinde uyguluyor.
- Hata durumunda o migration transaction’ını rollback ediyor.

Bu, operasyon komutu için doğru temel. Fakat bu çalışma alanında gerçek URL/DB olmadığı için komut başarıyla çalıştırılmış değil. Ayrıca runner’da paralel migration süreçlerini engelleyen advisory lock yok; mevcut işlem rollback’i daha önce uygulanmış migration’ları geri alan bir down migration sistemi de değil.

## 3. NO-GO’yu sürdüren zorunlu bulgular

### P0.1 Gerçek PostgreSQL migration kanıtı yok

README ve `003_security_enforcement.sql` migration’ın execute edilmediğini açıkça belirtiyor. Retest ortamında `psql`, `pg_isready`, `docker` ve PostgreSQL servisi yok. Dolayısıyla 001→002→003 zinciri için şu kanıtlar mevcut değil:

- temiz kurulum başarı log’u,
- gerçek FK/deferred constraint ve enum davranışı,
- rol oluşturma/grant/revoke sonucu,
- schema dump/checksum,
- gerçek rollback,
- backup/restore sonrası policy ve audit doğrulaması.

Migration dosyasının ve runner’ın varlığı, migration’ın uygulanmış olduğunun kanıtı değildir.

### P0.2 Gerçek session ve framework Route Handler entegrasyonu yok

`http.ts` hâlâ framework-agnostic handler ve dependency olarak `authenticate(request)` alıyor. Test helper’ı bunu her çağrıda sabit bir Session ile karşılıyor. Gerçek kimlik doğrulama ve oturum yaşam döngüsü kanıtlanmamış:

- token/cookie imza doğrulaması,
- expiry ve revocation,
- suspended/deactivated kullanıcı kesintisi,
- rol/membership değişiminin mevcut session’a etkisi,
- gerçek HTTP server/router wiring,
- session actor/correlation bilgisinin güvenilir audit’e taşınması.

Test paketinde 401 senaryosu olması authentication adapter’ının gerçek olduğunu kanıtlamaz.

### P0.3 PostgreSQL integration ve concurrency testi yok

Test dosyası yalnız `MemoryEditorTaskRepository` import ediyor; `PostgresEditorTaskRepository` için test database fixture’ı, migration setup’ı veya gerçek Pool kullanılmıyor. Bu nedenle şu davranışlar yalnız statik olarak iddia ediliyor:

- iki gerçek DB client’ının `FOR UPDATE` yarışması,
- mutation + audit’in tek COMMIT sınırı,
- audit INSERT hatasında gerçek rollback,
- connection/COMMIT hatasında rollback ve client release,
- UUID cast, enum cast ve DB constraint hatalarının HTTP sözleşmesine dönüşmesi.

### P0.4 Append-only enforcement hâlâ çalıştırılmadı

`003_security_enforcement.sql` bu turda TRUNCATE trigger’ı da içeriyor; bu olumlu. Ancak gerçek DB’de doğrulama yok. Ayrıca:

- `eb_app` doğrudan `audit_event` INSERT edebiliyor; actor/workspace/allowed/reason spoofing’i DB context ile engellenmiş değil.
- `eb_audit_writer` SELECT/INSERT yetkisine sahip; workspace/role kapsamı için RLS veya güvenli view kanıtı yok.
- Trigger’ın sahibi, `SECURITY DEFINER` search path’i, role ownership ve superuser/table-owner istisnası test edilmedi.
- `eb_retention` için kontrollü prosedür, kendi audit olayı ve dar yetki zinciri migration’da yok.
- `revoke` ve trigger’ın gerçek roller üzerinde etkisi doğrudan SQL saldırı testiyle kanıtlanmadı.

“TRUNCATE trigger dosyada var” append-only release kanıtı değildir; `eb_app` UPDATE/DELETE/TRUNCATE denemelerinin gerçek DB’de reddedildiği görülmelidir.

## 4. Zorunlu son kanıt paketi

### A. PostgreSQL ve migration

1. Temiz PostgreSQL ortamı sağla ve `EDITORBAKIS_DATABASE_URL` ile `npm run migrate` çalıştır.
2. 001→002→003 başarı log’u, schema dump, role/grant dump ve checksum artifact’ı sakla.
3. Aynı migration’ı tekrar çalıştır; skip/checksum davranışını kanıtla.
4. Paralel iki runner test et veya advisory lock ekle.
5. Başarısız migration ve backup/restore tatbikatını kayda al.

### B. Gerçek session/HTTP

1. Gerçek auth adapter’ını ve framework route wiring’ini bağla.
2. Expired, revoked, suspended, deactivated ve membership değişimi testlerini çalıştır.
3. İki workspace + iki editör + lead + admin + private task/takvim + hassas dosya fixture’ı gerçek DB’ye yükle.
4. GET/PATCH/transition için aynı negatif yetki paketini gerçek HTTP üzerinden çalıştır.

### C. Gerçek repository ve DB security

1. 14 domain contract testini PostgreSQL adapter’ına karşı da çalıştır.
2. İki gerçek client ile stale version ve row-lock yarışını test et.
3. Audit INSERT hatasında task mutation’ın rollback olduğunu doğrula.
4. `eb_app`, `eb_audit_writer`, `eb_retention` ile UPDATE/DELETE/TRUNCATE ve actor spoofing denemeleri yap.
5. Audit SELECT’in workspace/role kapsamını doğrula.
6. `updateTask` ve conflict SELECT workspace scope’unu da SQL WHERE’ine indir.

## 5. Veto kaldırma sırası

1. Gerçek PostgreSQL ortamı ve migration runner çalıştırılır.
2. 001–003 migration/role/grant/rollback/restore kanıtı alınır.
3. Gerçek session ve framework HTTP entegrasyonu bağlanır.
4. PostgreSQL repository, concurrency ve failure-injection testleri geçer.
5. Append-only DB saldırı paketi ve audit scope testleri geçer.
6. Bağımsız reviewer tüm artifact’ları imzalar.

**Son hüküm:** Read-service, safe projection, workspace filtering, `FOR UPDATE` tasarımı, checksum/transaction runner ve 14 domain test sonucu bu turda doğrulanmıştır. Ancak gerçek PostgreSQL migration/rollback, gerçek session/HTTP entegrasyonu, PostgreSQL integration/concurrency ve DB-level append-only enforcement hâlâ kanıtlanmamıştır. CEO/mimar VETO/NO-GO kararı açıkça devam eder.

## Yönetici takip notu — 16 Aralık 2026

Bu raporun ilk yazımından sonra test paketi 14 domain testi + 1 bilinçli DB skip
olarak güncellendi; tablo ve hükümler bu güncel sayıya göre düzeltilmiştir.

Rapordaki savunma derinliği bulgusu da uygulandı: `PostgresEditorTaskRepository`
artık hem `UPDATE` hem conflict-version sorgusunda workspace kapsamını SQL
`WHERE`/`EXISTS` koşuluyla taşır. `npm test` sonucu 15 testte 14 geçti / 1 atlandı;
`npm run next:build` başarılıdır. Gerçek PostgreSQL olmadığı için bu düzeltme
statik/derleme kanıtıdır, production gate’i açmaz.
