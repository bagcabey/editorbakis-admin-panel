# Independent runtime / RLS gate

Tarih: 2026-12-16  
Kapsam: `backend/src/db.ts`, `backend/src/api-utils.ts`, `backend/src/auth.ts`, `backend/004_identity_profiles.sql`, `backend/003_security_enforcement.sql`, PostgreSQL integration testleri ve ilgili route yüzleri.  
Kod değişikliği: Yok. Bu dosya yalnızca bağımsız denetim çıktısıdır.

## Karar

**FAIL / NO-GO.** Runtime/RLS release gate geçmedi. Deploy şu kanıtlar tamamlanmadan serbest bırakılmamalı:

1. Gerçek PostgreSQL üzerinde `eb_app` request transaction’ı ve trusted auth transaction’ı çalıştırılmalı.
2. Core editorial tablolar için gerçek grant/policy/route testi tamamlanmalı.
3. Audit append fonksiyonu request context ile doğrulanmalı; çağıranın actor/workspace/allowed değerlerini spoof etmesi engellenmeli.
4. Uygulama runtime hesabının `SET ROLE eb_app` ve trusted sınırının açık deployment sözleşmesi kanıtlanmalı.

## Test kanıtı

- `backend`: `npm test` **PASS**, ancak 39 testten 27 pass, 0 fail, 12 skip. PostgreSQL auth, RLS, release gate, works, calendar/workshop ve deploy smoke testleri ortam değişkenleri olmadığı için çalışmadı.
- `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1 node --test tests/postgres.integration.mjs tests/rls.multiuser.integration.mjs`: **FAIL**; 1 statik migration testi pass, 2 gerçek DB testi `EDITORBAKIS_DATABASE_URL` yokluğu nedeniyle fail-closed oldu.
- Sonuç: başarı yalnız bellek/domain testleri ve migration runner statik kontrolü için geçerlidir; gerçek DB, RLS ve HTTP route kanıtı yoktur.

## Bulgular

### BLOCKER

#### B1 — Core editorial runtime yüzeyi `eb_app` için erişimsiz

Kanıt:

- `backend/003_security_enforcement.sql:83-108` bütün core tabloları (`work`, `project`, `project_service`, `project_operation`, `editor_task`, `review`, `quality_check`, `revision_round`, `deliverable_definition`, `delivery_event`, `notification`, `access_grant` vb.) `eb_owner` sahibi/`FORCE ROW LEVEL SECURITY` yapıyor ve `eb_app` için tüm erişimi revoke ediyor.
- `backend/004_identity_profiles.sql:589-594` seçili identity/workshop tabloları için revoke’u tekrarlıyor.
- `backend/004_identity_profiles.sql:918-925` `eb_app` grant’larını identity/calendar/workshop tablolarıyla sınırlıyor; core editorial tablolar için grant veya `eb_app` policy yok.
- Buna karşılık `backend/src/app/api/workspace/route.ts:67-132` doğrudan `project`, `work`, `project_service`, `project_operation`, `editor_task` sorguluyor; works route’ları da aynı core yüzeyi kullanıyor.

Gerçek uygulama transaction’ı `eb_app` olarak çalıştığında bu route’lar permission denied/RLS nedeniyle çalışmayacak. `eb_owner` ile çalıştırmak ise tenant sınırını aşan trusted fallback olur. Bu nedenle release blocker’dır.

#### B2 — Runtime rol üyeliği/deployment sözleşmesi kanıtlanmamış

`backend/src/db.ts:34-40` her app transaction’ında `set local role eb_app`, trusted transaction’ında `backend/src/db.ts:43-45` `set local role eb_owner` yapıyor. Ancak `backend/003_security_enforcement.sql:53-69` yalnız migration bağlantısının mevcut kullanıcısına `eb_owner` ve `eb_migrator` üyeliği veriyor; runtime bağlantısına `eb_app` üyeliği veren bir grant veya ayrı runtime role sözleşmesi yok.

Bu yüzden gerçek Neon/PostgreSQL bağlantısında `SET ROLE eb_app` ve `SET ROLE eb_owner` yetkisinin hangi kullanıcıda bulunduğu doğrulanamıyor. `npm test` bu yolu çalıştırmadı. Runtime kimliği netleştirilip gerçek bağlantıyla kanıtlanmadan RLS gate PASS sayılamaz.

#### B3 — Audit SECURITY DEFINER fonksiyonu çağıran parametrelerine güveniyor

`backend/003_security_enforcement.sql:139-180` içindeki `eb_audit.append_event` `SECURITY DEFINER` ve `eb_app` execute yetkili; `p_workspace_id`, `p_actor_id`, `p_allowed`, `p_reason`, sürüm ve before/after verilerini request context ile karşılaştırmadan doğrudan `audit_event` içine yazıyor.

Doğrudan audit table DML’inin revoke edilmesi tek başına yeterli değil. `eb_app` yüzeyinden çağrılabilen fonksiyon, actor/workspace/allowed değerlerini spoof edebiliyor. Fonksiyon, `eb_security.request_user_id()` / `request_workspace_id()` ile eşleşmeyi ve resource/workspace sahipliğini zorunlu kılmalı; reddedilen olaylarda da gerçek çağıranı kendisi üretmeli. Trusted audit boundary bu haliyle doğrulanmış değil.

### HIGH

#### H1 — Trusted transaction içine app sorgusu sızmasına helper izin veriyor

`backend/src/db.ts:49-52` mevcut transaction trusted olduğunda `withTransaction()` çağrısını reddetmiyor; aynı `eb_owner` client’ını callback’e veriyor. `backend/src/db.ts:86-88` içindeki `query()` de mevcut transaction client’ını trusted/app ayrımı yapmadan kullanıyor.

Mevcut route call graph’ında `withTrustedTransaction` esas olarak auth içinde kullanılıyor ve callback’ler doğrudan client sorguluyor; bu nedenle canlı exploit bu denetimde kanıtlanmadı. Fakat exported helper sözleşmesi app sorgusunun trusted role altında çalışmasına izin veriyor. `withTransaction` trusted state içindeyse kesin olarak fail etmeli veya trusted/app transaction API’leri birbirinden ayrılmalı.

#### H2 — Multi-workspace kullanıcı için aktif workspace seçimi yok

`backend/src/api-utils.ts:14-17` `context.memberships[0]` değerini workspace kabul ediyor. `backend/src/auth.ts:146-173` üyelikleri `created_at, id` sırasıyla döndürüyor; session veya request header’dan seçilmiş workspace doğrulanmıyor. `requireAuth()` da bu ilk üyeliği `enterRequestDbContext()` içine koyuyor.

Birden fazla workspace üyesi kullanıcı her zaman ilk workspace’e bağlanır; ikinci workspace’e güvenli seçim yapılamaz. Tenant bağlamı explicit seçilmeli, üyelik DB context kurulmadan önce doğrulanmalı ve seçilmeyen workspace hiçbir route’a ulaşmamalı.

#### H3 — Safe team view’ları var, HTTP route’ları base table kullanıyor

`backend/004_identity_profiles.sql:929-1106` redacted `team_*_summary` view’ları tanımlıyor ve `eb_app` için grant ediyor. Ancak `backend/src/app/api/team/route.ts:11` doğrudan `app_user.email`, `editor_profile.headline` ve diğer base alanları döndürüyor; `backend/src/app/api/workspace/route.ts:67-174` de base table join’leriyle team/load/workshop verisi üretiyor.

`backend/tests/rls.multiuser.integration.mjs:305-351` view’ları doğrudan SQL ile test ediyor, HTTP response projection’ını test etmiyor. View güvenliği ile route sözleşmesi arasında boşluk var; route’lar güvenli view/explicit allowlist projection’a geçirilip iki workspace HTTP testi eklenmeli.

### MEDIUM

#### M1 — Integration fixture temizliği izole değil

`backend/tests/rls.multiuser.integration.mjs:75-203` random UUID’li fixture oluşturup test sonunda best-effort delete yapıyor. Test tek transaction/schema içinde izole değil; cleanup hata verirse paylaşılan DB’de fixture kalabilir. Diğer PostgreSQL integration testlerinde de doğrudan `Pool` ve ayrı cleanup akışı var.

Gerçek test DB’si/Neon branch’i veya test başına isolated schema kullanılmalı; cleanup başarısızlığı test failure olmalı ve test verisi deterministik biçimde geri alınmalı.

#### M2 — `npm test` varsayılanı gerçek güvenlik kapılarını skip ediyor

DB URL yokken integration testleri bilinçli skip ediyor; bu davranış lokal domain testleri için doğru, ancak release CI’da zorunlu DB profili yoksa `npm test` yeşil görünürken RLS/audit/ownership kanıtı üretmiyor. CI release profili skip’i fail’e çevirmeli ve auth smoke + real DB gate’i koşmalı.

#### M3 — Request context yaşam döngüsü için negatif test eksik

`backend/src/db.ts:30-32` `AsyncLocalStorage.enterWith()` ile context kuruyor; request sonunda açık bir `exit`/scope wrapper yok. Pool client transaction sonunda release ediliyor, dolayısıyla bu denetimde connection pool contamination kanıtlanmadı; yine de background promise veya aynı async execution zincirinde sonraki işin önceki kullanıcı/workspace context’ini taşıyamadığını test eden negatif test yok. Request scope explicit wrapper ile sınırlandırılmalı.

## Olumlu kontroller

- `backend/src/db.ts:57-70` app/trusted transaction’ı aynı client üzerinde begin → role/context → query → commit/rollback yapıyor; context’in `set_config(..., true)` transaction-local olması açısından doğru yön bu.
- `backend/004_identity_profiles.sql:177-203` membership doğrulamalı `set_request_context` tanımlıyor ve `FORCE RLS` kullanıyor.
- `backend/004_identity_profiles.sql:929-1106` private alanları dışarıda bırakan redacted team/calendar/load/workshop view’ları mevcut.
- `backend/tests/rls.multiuser.integration.mjs:33-73` doğrudan SQL seviyesinde context’li, context’siz, forged context ve cross-workspace senaryolarını hedefliyor.
- `npm test` içindeki 27 bellek/domain testi geçti; bu testler auth/ownership/conflict/policy davranışlarının bir bölümünü doğruluyor, fakat gerçek PostgreSQL runtime yetki kanıtı yerine geçmiyor.

## Kapatma kriterleri

1. Uygulama DB kullanıcısı, `eb_app` ve gerekli trusted auth role’lerine hangi koşulla `SET ROLE` yapabildiğini migration/deploy smoke ile kanıtla; migration kullanıcısını web runtime credential’ı olarak kullanma.
2. Core editorial tablolar için explicit `eb_app` grants + context/owner/member policies veya kontrollü SECURITY DEFINER repository fonksiyonları ekle; workspace/works/work-detail route’larını gerçek HTTP ile çalıştır.
3. `eb_audit.append_event` actor/workspace/allowed/resource bağlamını DB’de doğrulasın; forged direct call testi ekle.
4. `withTransaction()` ve `withTrustedTransaction()` nested role crossing’i reddetsin; request context lifecycle ve pool reuse testleri ekle.
5. Aktif workspace seçimi ve üyelik doğrulamasını API sözleşmesine al.
6. Redacted view sözleşmesini team/workspace/calendar HTTP response testleriyle kanıtla.
7. İzole gerçek PostgreSQL/Neon test ortamında tüm integration suite’i skip olmadan çalıştır; migration, auth, RLS, audit, ownership ve deploy smoke çıktısını release artifact’ına koy.

**Son hüküm: FAIL / NO-GO.** Mevcut kanıtla deploy onayı verilemez.

## Follow-up: temiz DB sonucu ve mevcut çalışma ağacı

Yönetici tarafından bildirilen temiz migration + test sonucu: **41 test, 34 pass, 4 fail**. Dört failure’ın üç ayrı kök nedeni aşağıdadır; çözüm ajanının değişiklikleri varsayılmadan kaynakla karşılaştırılmıştır.

Bu makinede DB URL olmadan yeniden çalıştırılan `backend/npm test` sonucu: **41 test, 28 pass, 0 fail, 13 skip**. Bu yalnızca skip davranışını ve TypeScript build’i doğrular; temiz DB’deki dört failure’ın yerine geçmez.

### Mevcut snapshot’ta kapanmış önceki bulgular

İlk rapordaki bazı bulgular çözüm ajanının mevcut çalışma ağacındaki değişikliklerle artık güncel değildir:

- Core work graph için `backend/004_identity_profiles.sql:1227-1292` artık `eb_app` grant/policy tanımlıyor.
- Runtime aktörüne `eb_app` üyeliği `backend/003_security_enforcement.sql:53-69` içinde veriliyor; yine de temiz DB smoke testinde gerçekten hangi runtime hesabının kullanıldığı doğrulanmalı.
- Audit actor/workspace eşleşmesi `backend/004_identity_profiles.sql:1133-1183` ile bağlanmış; replay için de `eb_audit.find_replay_resource()` `:1185-1222` eklenmiş.
- Nested trusted/app transaction crossing `backend/src/db.ts:49-52` içinde `DB_TRANSACTION_ROLE_CROSSING` ile reddediliyor.
- Workspace seçimi `backend/src/api-utils.ts:34-52` içinde explicit `x-workspace-id`/selection sözleşmesine taşınmış.
- Dashboard okumalarının büyük bölümü `backend/src/app/api/workspace/route.ts:60-96` ve ilgili `workspace_*_summary` view’larına geçirilmiş.

Bu düzeltmeler olumlu; ancak aşağıdaki yeni runtime failure’ları release gate’i hâlâ **NO-GO** yapıyor.

### Yeni BLOCKER — Calendar/workshop create’ın ortak 500 kökü: audit replay tablosuna doğrudan SELECT

Kanıt:

- `backend/src/app/api/calendar/route.ts:171-189` transaction’ın ilk adımında doğrudan `select ... from audit_event` çalıştırıyor.
- `backend/src/app/api/workshops/route.ts:52-58` aynı şekilde doğrudan `audit_event` replay sorgusu çalıştırıyor.
- `backend/003_security_enforcement.sql:98-107` `audit_event` dahil tüm kullanıcı tablolarında `eb_app` erişimini revoke ediyor.
- `backend/004_identity_profiles.sql:1185-1222` doğrudan tablo erişimi açmak yerine `eb_audit.find_replay_resource()` kontrollü fonksiyonunu zaten tanımlıyor ve yalnız ona execute grant ediyor.

Bu nedenle her iki POST, insert/audit adımına gelmeden permission denied alıp `errorResponse()` üzerinden 500 `INTERNAL_ERROR` dönüyor. Bu bir veri sızıntısından çok create/idempotency kullanılabilirlik blocker’ıdır; ayrıca hata semantiği DB yetki konfigürasyonunu API istemcisine 500 olarak yansıtıyor.

Düzeltme: iki route’taki doğrudan `audit_event` replay SELECT’i kaldırılıp `eb_audit.find_replay_resource(...)` çağrısına geçirilmeli. Fonksiyon aynı transaction ve `eb_app` context içinde kullanılmalı. Testler ilk create için 201, replay için 200 + `idempotent-replay: true`, permission denial için de 500 yerine güvenli kontrollü sonuç kanıtlamalı. `audit_event` için geniş `SELECT` grant verilmemeli.

### HIGH — Workshop create’ta audit düzeltmesinden sonra ikinci RLS/policy failure’ı kalıyor

`backend/src/app/api/workshops/route.ts:56-58` mevcut `program_template` yoksa editor request’i içinde yeni template insert ediyor. Fakat `backend/004_identity_profiles.sql:733-753` `program_template_app_manager` policy’si insert/update/delete’i yalnız `admin`, `coordinator`, `lead_editor` rollerine açıyor. Temiz ownership fixture’ı `calendar-workshops.ownership.integration.mjs:82-96` kullanıcıları `editor` rolünde oluşturuyor ve önceden template seed etmiyor.

Dolayısıyla audit replay SELECT düzeltildikten sonra sıradaki hata ordinary editor’ın template insertinde `permission denied` olacaktır. Bu, editor’ın kendi workshop’unu oluşturma akışını bloke eder; policy’yi genişletmeden ürün kararına uygun çözüm seçilmeli: default template’leri trusted bootstrap/migration ile seed etmek veya template provisioning’i manager kontrollü ayrı komuta taşımak. Editor’a genel template yönetim yetkisi verilmemeli.

### HIGH — Workspace team response’unda `editorId`/`id` contract kırığı nested projection’ı undefined yapıyor

`backend/004_identity_profiles.sql:1303-1321` `workspace_team_summary` view’ı kimliği `"editorId"` adıyla döndürüyor. `backend/src/app/api/workspace/route.ts:60-65` bu alanı aynen response’a geçiriyor. Buna karşılık `backend/tests/workspace.visibility.integration.mjs:170-177` public contract olarak `member.id` arıyor. Bu yüzden `find()` `undefined` döndürüyor ve devamındaki nested assertion çöküyor.

`/api/team` route’u aynı view’ı `"editorId" as id` ile map ediyor (`backend/src/app/api/team/route.ts:11`); workspace route da aynı public şekli korumalı. Düzeltme: route’ta `team.rows.map(({ editorId, ...row }) => ({ ...row, id: editorId }))` veya view’da public contract’a uygun alias kullanmak. Testte response shape açıkça doğrulanmalı.

### HIGH — Workspace work projection `authorDisplayName` alanını route SELECT’inde düşürüyor

`backend/004_identity_profiles.sql:1323-1354` `workspace_work_summary` güvenli biçimde `"authorDisplayName"` üretir; owner için değer, diğer editör için `null` döndürür. Ancak `backend/src/app/api/workspace/route.ts:80-84` bu alanı SELECT listesine almıyor. Sonuçta `runtime-request-context.integration.mjs:200-204` satırında beklenen `null`, gerçek response’ta `undefined` oluyor.

Bu hata redaction mantığının kendisini owner’dan veri sızdıracak şekilde genişletmiyor; fakat response sözleşmesini bozuyor ve null/absent ayrımını kaybettiriyor. Düzeltme: route SELECT’ine `"authorDisplayName"` eklenmeli, owner/team için null-present contract korunmalı ve hem owner hem cross-editor HTTP assertion’ı eklenmeli.

## Güncel karar

**FAIL / NO-GO.** Önceki statik RLS bulgularının bir bölümü kapanmış olsa da temiz DB’de iki create route’un ortak audit replay yetki hatası, workshop template policy sırası ve iki dashboard response contract failure’ı çözülmeden runtime/RLS release gate PASS değildir.

## Final verification: güncel çözüm ajanı snapshot’ı

Yukarıdaki follow-up’tan sonra çözüm ajanının son değişiklikleri yeniden denetlendi:

- Calendar ve workshop replay sorguları artık `eb_audit.find_replay_resource()` kullanıyor (`backend/src/app/api/calendar/route.ts:171-178`, `backend/src/app/api/workshops/route.ts:50-55`).
- Editor’ın ilk workshop oluşturma akışı için `program_template_app_member_insert` policy’si mevcut (`backend/004_identity_profiles.sql:768-775`); template update/delete hâlâ manager-only.
- Workspace team response’u `"editorId" as id` döndürüyor (`backend/src/app/api/workspace/route.ts:60-65`).
- Workspace work response’u `"authorDisplayName"` seçiyor ve owner/team için null-present redaction sözleşmesini koruyor (`backend/src/app/api/workspace/route.ts:80-84`, `:107-112`).

### Gerçek temiz PostgreSQL kanıtı

Güncel migration hash’i ile hazırlanmış temiz DB’de aşağıdaki iki koşu yapıldı:

1. Yalnız `DATABASE_URL` + `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1 npm test`: **34 pass, 4 fail**. Dört failure uygulama hatası değil; `calendar.ownership.integration.mjs`, `postgres.integration.mjs`, `works.services.integration.mjs` ve `workspace.visibility.integration.mjs` dosyaları yalnız `EDITORBAKIS_DATABASE_URL` okuyor. Bu, test env sözleşmesi tutarsızlığıdır.
2. Aynı exact DB URL hem `DATABASE_URL` hem `EDITORBAKIS_DATABASE_URL` olarak + `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1 npm test`: **41 test, 38 pass, 0 fail, 3 skip**.

Geçen gerçek PostgreSQL kapıları: auth, calendar/workshop ownership, calendar ownership, migration/RLS release gate, profile, RLS multi-user, request runtime context, works/service chain, workspace visibility ve workshop privacy. 3 skip yalnızca deploy smoke (`EDITORBAKIS_SMOKE_URL`, authenticated smoke) ve özel workshop admin credential gerektiren testtir.

Ek doğrulama:

- `npm run typecheck`: **PASS**.
- `npm run next:build`: **PASS**; Next.js production build ve route compilation tamamlandı.

### Kalan gate bulgusu

#### MEDIUM — Integration DB env adı tutarsız

Uygulama `EDITORBAKIS_DATABASE_URL ?? DATABASE_URL` destekliyor; ancak dört integration test dosyası yalnız `EDITORBAKIS_DATABASE_URL` assert ediyor. CI yalnız standart `DATABASE_URL` verdiğinde zorunlu integration gate gerçek DB olmasına rağmen false-fail üretir. Testlerin ortak `databaseUrl` fallback’i kullanması veya CI sözleşmesinin tek isimde sabitlenmesi gerekir. Bu bir runtime RLS açığı değil, release gate güvenilirliği problemidir.

#### BLOCKER — Production deploy smoke kanıtı yok

`EDITORBAKIS_SMOKE_URL` ve authenticated smoke env’i bu oturumda yoktu. Bu nedenle canlı/deployed unauthenticated boundary, authenticated projection, session expiry ve production DB bağlantısı doğrulanmadı. Local clean-DB runtime/RLS sonucu PASS olsa da production deploy kararı bu kanıt olmadan verilemez.

## Final hüküm

**Runtime/RLS local clean-DB gate: PASS.** 41 testte 38 pass, 0 fail; gerçek RLS, auth, audit, ownership, projection ve request-context senaryoları geçti.

**Production release gate: NO-GO / CONDITIONAL.** Production smoke ve deployed route doğrulaması yapılmadı; `EDITORBAKIS_SMOKE_URL` ile unauthenticated + authenticated smoke tamamlanmadan canlı deploy onayı verilemez. Kod değişikliği yapılmadı; yalnız bu rapor güncellendi.
