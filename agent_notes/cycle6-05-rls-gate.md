# Döngü 6 — RLS ve audit release gate denetimi

## Karar

**VETO / NO-GO.** `cycle5-02-rls-audit-design.md` iyi bir güvenlik sözleşmesi ve doğru sınırları tarif ediyor; fakat uygulanmış RLS, trusted context, append function veya PostgreSQL kanıtı değil. Bu nedenle tasarımın varlığı üretim tenant izolasyonu ve değiştirilemez audit garantisi olarak kabul edilemez.

## Denetim kanıtı

- Taslak açıkça “uygulanmış değildir” diyor.
- `backend/003_security_enforcement.sql` yalnız rol oluşturma, grant/revoke ve `audit_event` UPDATE/DELETE/TRUNCATE trigger’ı içeriyor. `CREATE POLICY`, `ENABLE/FORCE ROW LEVEL SECURITY`, `eb_security.set_request_context` veya `eb_audit.append_event` uygulaması görünmüyor.
- Aynı migration’da `eb_app` için doğrudan `INSERT` (`003_security_enforcement.sql:21`), `eb_audit_writer` için doğrudan `INSERT, SELECT` (`:22`) veriliyor. Bu, taslağın “app yalnız EXECUTE, audit writer tabloya doğrudan DML yapmaz” sözleşmesiyle çelişiyor.
- Migration runner’da checksum, transaction ve iki-int advisory lock yaklaşımı olumlu; ancak gerçek PostgreSQL koşusu, iki runner yarışı, kontrollü migration hatası ve restore sonrası yeniden doğrulama kanıtı yok.
- Çalışma ortamında PostgreSQL/`psql` yok; entegrasyon testi gerçek `EDITORBAKIS_DATABASE_URL` bulunmadığı için skip oluyor. 14 domain testinin geçmesi bu gate’i kapatmaz.

## 1. Trusted context

Uygulanabilir kısım: tek transaction–tek workspace kuralı, `SET LOCAL` kullanımı, eksik context’te deny-by-default, rolün membership’ten türetilmesi, mutation ile audit’in aynı transaction’da olması ve pool bağlantısının transaction sonunda temizlenmesi doğru kararlar.

Kritik açık: taslak doğru biçimde **GUC tek başına trusted değildir** diyor; ancak bu uyarıyı çalışır bir kontrol kanalına bağlamıyor. `eb_app` doğrudan `set_config`/`SET LOCAL` ile `eb.user_id` veya `eb.workspace_id` yazabiliyor ve policy yalnız bu değerlere bakıyorsa kullanıcı taklidi mümkündür. `set_request_context` de app rolünün keyfi parametrelerle çağırabildiği bir fonksiyonsa aynı sorun farklı bir kapıdan devam eder.

Release için zorunlu seçim şudur: imzalı ve süreli context envelope’ı DB’de doğrulayan, anahtarı app SQL erişimine açmayan bir setter **veya** impersonation garantisi vermeyen dar “trusted app server” modeli. İkinci model tam DB-level actor güvenliği diye sunulamaz. Setter için `PUBLIC` execute kaldırılmalı, yalnız kontrollü çağrı yolu açılmalı; context version/expiry, membership, break-glass kapsamı ve pool reset doğrulanmalıdır.

Negatif kanıt zorunludur: context yok, Alice context–Bob workspace, raw `SET LOCAL` ile actor spoof, imzasız/eski context, yanlış break-glass ve transaction sonrası aynı pool client’ında eski GUC kalması reddedilmelidir.

## 2. RLS ve ancestor kapsamı

Taslağın doğrudan `workspace_id` taşıyan tabloları ve `project → service → operation → editor_task` gibi ancestor zincirlerini envanterlemesi güçlüdür. `operation_dependency` için iki ucun da aynı workspace’te aranması, yalnız predecessor görünürlüğüne güvenilmemesi özellikle doğrudur.

Eksik/tehlikeli noktalar:

- Workspace taşımayan child tablolar yalnız ancestor `EXISTS` policy’sine bırakılırsa çapraz-workspace ID bağlama riski kalır. Composite FK veya güvenilir, atomik trigger ile ancestor workspace tutarlılığı zorunlu olmalıdır.
- `calendar_entry` gibi optional ancestor ilişkilerinde project/operation/session workspace çelişkisi insert ve update’te birlikte reddedilmelidir.
- Policy sorgusunun ancestor tablo RLS’si, tablo sahipliği ve `BYPASSRLS` ile nasıl etkileştiği kanıtlanmamıştır. Ayrı owner/migrator rolü, gerektiğinde `FORCE ROW LEVEL SECURITY` ve runtime rolünün tablo sahibi olmaması şarttır.
- Mutation, version-conflict ve `FOR UPDATE` sorguları hem RLS’ye hem context scope’una tabi olmalıdır; repository filtresi RLS’nin yerine geçemez.
- Global `workspace`/`app_user` tabloları yalnız dar, güvenli projection/function ile açılmalıdır. `SECURITY DEFINER` fonksiyonlarda sabit `search_path`, schema-qualified referans ve parametre kapsamı yoksa projection da veri sızıntısı kapısı olur.

Taslakta bu kapsam iyi tarif edilmiş, fakat SQL policy ve gerçek çapraz-workspace testleri yoktur.

## 3. Audit append function

Doğru tasarım kararları: actor/workspace/allowed/zaman/request bilgilerini client parametresi yapmamak; DB context ve DB saatinden üretmek; `SECURITY DEFINER`, sabit `search_path`, schema-qualified referans, action/resource allowlist’i ve redakte `before/after` payload kullanmak.

Release blocker’ları:

- `eb_audit.append_event` mevcut migration’da yok.
- `003` doğrudan app INSERT yetkisi vererek actor/workspace alanlarının payload ile spoof edilmesine izin verecek bir yüzey bırakıyor.
- `eb_audit_writer` için doğrudan INSERT/SELECT verilmesi append function sınırını zayıflatıyor.
- Başarısız/izin verilmeyen işlemde kaynak RLS görünmez olabilir; denial event’in resource ID’yi sızdırmadan null/hash/safe metadata ile nasıl yazılacağı kesinleştirilmemiş.
- “Allowed” değeri için taslakta p_allowed yok; fakat izinli ve reddedilmiş kararların aynı audit modelinde nasıl ayrılacağı uygulanabilir bir command/result sözleşmesine bağlanmalı.
- Mevcut append-only trigger yalnız UPDATE/DELETE/TRUNCATE’ı engeller; güvenilir actor üretimi, doğrudan INSERT’in kapatılması, function owner’ı ve audit okuma projection’ı olmadan append-only tek başına bütünlük sağlamaz.

Audit append başarısız olduğunda domain mutation’ın da rollback olması ve app’in `audit_event` tablosuna `INSERT/SELECT/UPDATE/DELETE/TRUNCATE` alamaması testte permission-denied olarak kanıtlanmalıdır.

## 4. Rol sahipliği ve yetki sınırı

`eb_app`, `eb_migrator`, `eb_audit_writer` ve `eb_retention` ayrımı doğru yöndür; runtime’ın migration rolüyle bağlanmaması gerekir. Ancak mevcut migration yalnız bazı rolleri yaratıyor. Şunların uygulanmış kanıtı yok:

- tablo/function sahipliğinin ayrı `eb_owner`/migrator rolüne devri;
- runtime rolünde `NOBYPASSRLS`, `NOINHERIT`, `NOCREATEDB`, `NOCREATEROLE`, `NOSUPERUSER` ve güvenilmeyen `IN ROLE` üyeliklerinin kontrolü;
- `public` ve `PUBLIC` default privilege’lerinin kapatılması;
- `FORCE ROW LEVEL SECURITY` ve runtime rolünün tablo sahibi olmadığının doğrulanması;
- audit writer’ın `NOLOGIN` ve yalnız append function owner’ı olması;
- retention işleminin dar procedure, legal-hold kontrolü ve kendi audit olayıyla sınırlandırılması.

Rol isimlerinin SQL’de bulunması, bu ownership ve privilege kapanışının yapıldığı anlamına gelmez.

## 5. Migration runner

Checksum, sıralı migration listesi, her migration için transaction ve advisory lock tasarımı uygulanabilir başlangıçtır. Fakat release gate için runner’ın temiz PostgreSQL üzerinde şu davranışları çalıştırdığı görülmelidir:

1. Paralel iki runner’dan yalnız birinin ilerlemesi ve lock’un kesin bırakılması.
2. 003/role/policy/function adımında kontrollü hata sonrası transaction rollback ve tekrar çalıştırmada deterministik sonuç.
3. Checksum değişikliğinde durma; sessizce mevcut şemayı kabul etmeme.
4. RLS, function, grants, ownership ve trigger’ların `information_schema`/`pg_catalog` üzerinden doğrulanması.
5. Temiz fixture restore sonrası aynı güvenlik kontrollerinin yeniden geçmesi.

Migration listesine role/bootstrap, composite workspace consistency, context function, RLS policies, append function/grants ve force-RLS adımları açık ve bağımlılıkları belirli şekilde eklenmeden runner “security migration tamamlandı” kanıtı veremez.

## Zorunlu kapanış sırası

1. Gerçek, izole PostgreSQL fixture’ı kur; migration’ı çalıştır; rol/ownership/default privilege kanıtını al.
2. Trusted context modelini seç ve raw GUC spoofing’i DB testiyle reddet.
3. Bütün ancestor zincirlerinde composite consistency + RLS + `FORCE RLS` kapsamını uygula.
4. Direct audit DML’i kaldır; append function, redaction ve allowed/denied command sözleşmesini uygula.
5. Cross-workspace, missing-context, pool reuse, concurrent version, audit-failure rollback ve restore testlerini CI’da zorunlu yap.
6. Gerçek OIDC + PostgreSQL ile Next Route Handler smoke testinden sonra yeniden release gate çalıştır.

## Son hüküm

**GUC tek başına trusted değildir; taslak bunu doğru söylüyor ama henüz bunu enforce eden DB sınırı yoktur. RLS ancestor kapsamı ve audit append sözleşmesi uygulanmadan, migration gerçek PostgreSQL’de koşup negatif testleri geçmeden ve ownership/grant kanıtı alınmadan Editör Bakış backend’i üretime çıkamaz: VETO / NO-GO.**
