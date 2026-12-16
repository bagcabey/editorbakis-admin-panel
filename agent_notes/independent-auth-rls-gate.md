# Bağımsız Auth / RLS Kapı Denetimi

Tarih: 2026-12-16  
Kapsam: Auth, invitation, session, role, RLS, ownership, private student/profile/calendar leakage ve audit sınırı.  
Kod değişikliği: Yok.

## Karar: NO-GO

Auth ve RLS DDL’i önceki turlara göre belirgin biçimde güçlenmiş olsa da gerçek Route Handler bağlantısı bu güvenlik modeline bağlanmamış. Uygulama ya `eb_app` olarak context olmadan çalışıp auth/domain sorgularını reddedecek ya da tablo sahibi/yüksek yetkili bağlantıyla çalışıp RLS’yi fiilen aşacak. Gerçek PostgreSQL kanıtı da yok. Bu kapı kapanmadan frontend veya production hazır kabul edilmemeli.

## Çalıştırılan kanıt

- `npm test`: build geçti; **38 test, 27 pass, 0 fail, 11 skip**. Auth, RLS, calendar, profile, workspace, works, workshop ve release smoke testlerinin DB/HTTP bölümleri ortam değişkenleri olmadığı için skip kaldı.
- `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1 node --test tests/postgres.integration.mjs tests/rls.multiuser.integration.mjs`: PostgreSQL URL yokluğu nedeniyle **2 fail**; bu doğru davranış, güvenlik kapısının skip edilerek yeşil görünmesini engelliyor.
- `npm run migrate`: `EDITORBAKIS_DATABASE_URL_REQUIRED` ile durdu.
- Ortamda `EDITORBAKIS_DATABASE_URL`/`DATABASE_URL` ve çalışan local PostgreSQL yok.

## Bulgular

### P0 — Runtime RLS/auth zinciri bağlı değil

`backend/src/db.ts:5-32` yalnız connection string ile pool açıyor; `SET ROLE eb_app`, `eb_security.set_request_context(...)` veya request boyunca aynı transaction üzerinde context kuran bir yardımcı yok. Route’lar `backend/src/api-utils.ts:5-19` ile cookie auth yapıp ardından `query()`/`withTransaction()` kullanıyor; örnek kapsamlı yüzey `backend/src/app/api/workspace/route.ts:48-175`.

Bu, migration sözleşmesiyle çelişiyor: `backend/003_security_enforcement.sql:83-108` tabloları `eb_owner` sahibi ve FORCE RLS yapıyor; `backend/004_identity_profiles.sql:481-571` politikaları `app.user_id`/`app.workspace_id` context’ine bağlıyor. Buna rağmen auth kodu context kurulmadan `app_user` okuyor/yazıyor (`backend/src/auth.ts:146-175,191-260,301-332`). `app_user` için `eb_app`’e yazma yetkisi de verilmemiş; son grant listesi `backend/004_identity_profiles.sql:918-925` auth/domain tablolarını kapsasa da `app_user` bootstrap ve password update yolunu kapsamaz.

Sonuç: `eb_app` ile login/bootstrap çalışmaz; owner/migrator benzeri bağlantıyla çalıştırılırsa tenant RLS sınırı anlamsızlaşır. Mevcut `tests/auth.multiuser.integration.mjs` doğrudan pool ile, `tests/rls.multiuser.integration.mjs:31-45` ise test içinde açıkça `set local role eb_app` + context ile çalışıyor; HTTP Route Handler’ın production bağlantı yolunu test etmiyor.

Zorunlu düzeltme/kabul: auth için ayrı ve sınırlı trusted boundary (ör. SECURITY DEFINER auth fonksiyonları veya açıkça ayrılmış auth role), domain için runtime login role → `SET ROLE eb_app`, her authenticated request için tek transaction’da üyelik doğrulamalı `set_request_context`, context kurulmadan sorgunun fail-closed olması ve iki kullanıcı/iki workspace üzerinden gerçek HTTP testleri.

### P0 — Audit append function parametreleri güvenilmiyor

`backend/003_security_enforcement.sql:139-180` içindeki `eb_audit.append_event()` çağırandan `workspace_id`, `actor_id`, `allowed`, `reason`, `changed_fields` ve correlation bilgilerini olduğu gibi alıp yazıyor. Function, actor’ın request context kullanıcısı olduğunu, workspace üyeliğini veya `allowed` sonucunu doğrulamıyor. Doğrudan `audit_event` INSERT yetkisinin kapatılması olumlu (`backend/tests/postgres.integration.mjs:181-201`), ancak `eb_app` function’ı çağırarak sahte actor/workspace/allowed kaydı üretebilir.

Zorunlu düzeltme/kabul: function actor/workspace’i trusted context’ten türetsin veya eşitliği zorunlu kılsın; allowed/denial reason domain kararından gelsin; `eb_app` ile actor spoofing, başka workspace yazımı, denied-event sahteciliği, rollback ve append-only UPDATE/DELETE/TRUNCATE saldırı testleri gerçek DB’de geçsin.

### P0 — PostgreSQL/RLS kapısı canlı kanıt üretmedi

Migration checksum, role attribute, tablo ownership, FORCE RLS, context, private row isolation ve audit grant testleri dosyada mevcut; fakat bu koşuda hiçbir gerçek DB’ye bağlanmadı. `npm test` içindeki 11 skip release kanıtı değildir. `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1` ile kapı bilinçli olarak kırmızıya dönüyor. PASS verilemez.

### P1 — HTTP projection’ları redacted view sözleşmesini kullanmıyor

Migration’ın güvenli team view’leri özel başlık/açıklama, öğrenci kimliği, availability saatleri ve linked resource id’lerini dışarıda bırakıyor. Ancak:

- `backend/src/app/api/team/route.ts:7-12` her authenticated workspace üyesine `email`, `headline` ve `timezone` döndürüyor.
- `backend/src/app/api/workspace/route.ts:158-174` team workshop satırlarında tüm üyelere `title` ve öğrenci/oturum sayıları taşıyan base-table projection kuruyor; `004_identity_profiles.sql:1017-1037` tanımlı `team_workshop_summary` view’ı kullanılmıyor.
- Takvim route’u başlık/açıklamayı redakte ediyor (`backend/src/app/api/calendar/route.ts:101-125`), fakat bu yalnız handler SQL’ine bağlı; DB context zinciri çalışmadığı için savunma katmanı kanıtlanmış değil.

Zorunlu kabul: owner ve non-owner response schema’ları ayrı; non-owner’da email, bio, availability saat/etiketi, özel workshop title/location/description, öğrenci/guardian/opaque alanları ve linked project/task id’leri negatif assert ile yok; iki kullanıcı/iki workspace gerçek HTTP testinde doğrulanmalı.

### P1 — Workspace seçimi ve cookie mutasyonlarında ek sınır eksik

`backend/src/api-utils.ts:11-15` her zaman `context.memberships[0]` seçiyor. Çok workspace’li kullanıcı için server-side seçilebilir, doğrulanabilir aktif workspace sözleşmesi yok; yanlışlıkla ilk üyelikte çalışma riski var. Ayrıca cookie `SameSite=Lax` olsa da `backend/src/auth.ts:280-297` CSRF token, Origin veya Fetch-Metadata kontrolü içermiyor; POST/PATCH/DELETE yüzeyi yalnız cookie’ye dayanıyor.

Zorunlu kabul: aktif workspace açıkça seçilmeli ve üyelik/role ile doğrulanmalı; seçilmeyen veya cross-workspace istek 403/404 olmalı; cookie tabanlı mutation’larda Origin/Fetch-Metadata veya sağlam double-submit CSRF kontrolü ve negatif test bulunmalı.

### P1 — Kimlik bütünlüğü ve audit kapsamı eksik

- `backend/001_core.sql:23-30` email’i case-sensitive `unique` tutuyor; auth ise email’i lowercase normalize edip `lower(email)` ile arıyor (`backend/src/auth.ts:48-54,206`). Case varyantları DB’ye doğrudan girerse tek kimliğe birden fazla satır oluşabilir; `lower(email)` unique index/constraint yok.
- `backend/src/app/api/team/route.ts:16-37` admin/coordinator’ın doğrudan password’lü kullanıcı oluşturma yolunu açıyor; davet akışından ayrılıyor ve `team.member.created` dışında auth/audit politika kapsamı açık değil.
- `backend/src/app/api/team/invitations/route.ts:7-18` invitation üretip token’ı response’a veriyor fakat audit append etmiyor. Login başarısızlığı/lockout, logout, bootstrap ve invitation accept de `audit_event`’e yazılmıyor (`backend/src/auth.ts:191-392`).

Zorunlu kabul: lowercase email için DB unique index; invitation create/accept/revoke, role/membership değişimi, login success/failure/lockout, logout, bootstrap ve session revoke olayları correlation/actor/resource/reason ile audit’lenmeli. Hassas plaintext audit’e kopyalanmamalı.

## Olumlu, fakat yalnız kaynak/test-adapter düzeyinde kalanlar

- `auth.ts:85-108`: scrypt hash, sabit uzunluklu salt/derived key ve timing-safe doğrulama.
- `auth.ts:191-264`: normalize email, advisory lock, 5 hatada 15 dakika lockout, başarılı girişte sayaç sıfırlama ve session oluşturma.
- `auth.ts:335-391`: invitation token hash, expiry, `FOR UPDATE`, tek kullanım ve transaction rollback sınırı.
- `auth.ts:276-297`: HttpOnly, production Secure, SameSite=Lax, Max-Age ve no-store cookie davranışı.
- `004_identity_profiles.sql:641-728,754-916`: auth session/profile/calendar/student/workshop child ownership ve redacted view niyeti güçlü.

Bunlar gerçek PostgreSQL role/context ve HTTP entegrasyonu geçmeden release kanıtı sayılmaz.

## PASS için zorunlu kapılar

1. Temiz gerçek PostgreSQL’de migration çalıştır; role catalog, `current_user`, ownership, grants, FORCE RLS ve migration checksum artifact’ı al.
2. Auth HTTP testini runtime role ile çalıştır: bootstrap yalnız bir kez, normalize email, lockout, invitation expiry/single-use/concurrency, session expiry/revoke/logout ve inactive user.
3. İki workspace + iki kullanıcıyla doğrudan `eb_app` ve Route Handler cross-tenant/private-row read/write saldırılarını çalıştır.
4. Audit function actor/workspace spoofing, direct DML, append-only trigger ve mutation+audit atomic rollback testlerini çalıştır.
5. Team/profile/workshop/calendar/student response’larında non-owner negatif projection şemasını gerçek HTTP ile doğrula.
6. Multi-workspace seçim, CSRF ve revoked membership/session senaryolarını ekle.

**Kısa hüküm:** Auth/RLS/audit kapısı şu an **NO-GO**. Önce runtime DB role + request context + trusted auth/audit boundary bağlanmalı; ardından gerçek PostgreSQL ve HTTP integration suite skip olmadan geçmeli.
