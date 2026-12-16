# Bağımsız Release Gate Denetimi

Tarih: 2026-12-16  
Kapsam: Mevcut backend, auth/onboarding UI, migration/deploy sözleşmesi ve release testleri.  
Kural: Kod değiştirilmedi; yalnız bu rapor oluşturuldu.

## Karar

**NO-GO — release için gerçek Neon/PostgreSQL, migration, production secret ve deploy smoke kanıtı eksik.**

Yerel statik derleme sağlıklı; bu, production güvenlik ve veri izolasyonu kanıtı değildir.

## Komut kanıtları

| Kontrol | Sonuç | Kanıt |
|---|---|---|
| `npm run typecheck` | PASS | exit 0 |
| `npm run next:build` | PASS | Next.js 16.5.2 derlendi; auth, workspace, works, calendar, workshops, profile route’ları manifestte oluştu |
| `npm test` | CONDITIONAL | 38 test: 27 pass, 0 fail, 11 skip |
| `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1 npm test` | FAIL-closed | 27 pass, 7 fail, 4 skip; DB zorunluluğu gerçekten gate’i durduruyor |
| `npm run migrate` | FAIL | `EDITORBAKIS_DATABASE_URL_REQUIRED` |
| `npm run vercel-build` | FAIL | `migrate` adımında `EDITORBAKIS_DATABASE_URL_REQUIRED`; Next build’e geçemedi |
| `node scripts/verify-production.mjs` | FAIL | `DATABASE_URL_REQUIRED` |
| Local HTTP auth smoke | CONDITIONAL | çalışan 4174 snapshot’ında `/` 200, `/api/auth/me` 401 `authenticated:false`, geçersiz login 401 `INVALID_CREDENTIALS` |

Normal test çalışmasındaki 11 skip’in tamamı ortam eksikliğinden kaynaklandı: `EDITORBAKIS_DATABASE_URL` / `DATABASE_URL`, workshop admin fixture ve `EDITORBAKIS_SMOKE_URL` yok. Bu skip’ler release PASS sayılamaz.

Zorunlu integration modunda fail olan testler PostgreSQL migration/RLS, calendar ownership, profile, works, workshop privacy ve workspace visibility kapılarını kapsıyor. Bu sonuç beklenen fail-closed davranışını gösterir; gerçek DB testi yerine geçmez.

## Ortam ve secret denetimi

Denetim sürecinde aşağıdaki değişkenlerin hiçbiri set değildi:

- `DATABASE_URL`, `EDITORBAKIS_DATABASE_URL`
- `EDITORBAKIS_OIDC_ISSUER`, `EDITORBAKIS_OIDC_AUDIENCE`, `EDITORBAKIS_OIDC_JWKS_URL`
- `EDITORBAKIS_DATA_ENCRYPTION_KEY`, `EDITORBAKIS_BOOTSTRAP_KEY`
- `EDITORBAKIS_SMOKE_URL`, `EDITORBAKIS_SMOKE_TASK_ID`, `EDITORBAKIS_SMOKE_BEARER_TOKEN`

`backend/.env.example` server-only değişkenleri ve `.gitignore` `.env` / `.env.*` korumasını içeriyor. Gerçek değerlerin repoda olmadığı doğrulandı; ancak Vercel Project Settings kapsamı, Production/Preview ayrımı ve Neon secret’larının gerçek bağlantısı bu workspace’ten doğrulanamadı.

## Migration / Neon kapısı

- `backend/scripts/migrate.mjs` advisory lock, checksum/order ve transaction kullanıyor; bu statik sözleşme testte PASS.
- Gerçek `001 → 004` migration uygulaması, ikinci çalıştırma/no-op, `schema_migration` privilege, RLS/FORCE RLS, `eb_app` rolü ve request context doğrulanamadı.
- `backend/package.json` içindeki `vercel-build` migration’ı doğrudan Vercel build sırasında çalıştırıyor. Bu, Preview build’in yanlış DB’ye DDL uygulaması ve migration tamamlanıp Next build’in daha sonra düşmesi riskini taşıyor.
- README `Root Directory=backend`, `Build Command=npm run vercel-build` diyor. Repo kökündeki `vercel.json` ise bütün root isteklerini `/prototype/index.html`’e rewrite ediyor; backend root directory ayarının gerçekten bu dosyadan bağımsız uygulandığı veya frontend/backend’in ayrı Vercel projeleri olduğu doğrulanmadı. Aynı proje root’tan deploy edilirse API route’ları için kritik çakışma riski var.

## Deploy smoke

`EDITORBAKIS_SMOKE_URL` ve sentetik task/token yok. Bu nedenle aşağıdakiler gerçek deployment üzerinde kanıtlanamadı:

1. Bearer olmadan `401 UNAUTHENTICATED`.
2. Bearer ile safe projection ve hassas alanların yokluğu.
3. Owner mutation, non-owner denial, session expiry/logout.
4. Gerçek Vercel deployment URL’sinde frontend auth/onboarding akışı.

Local 4174 HTTP kontrolü yalnız route sınırının ve güvenli auth hata kodunun çalıştığını gösterir; Neon/Vercel kanıtı değildir.

## Frontend auth/onboarding incelemesi

`backend/src/app/workspace-app.tsx` içinde login, davetli kayıt, bootstrap, logout, `/api/auth/me` kontrolü ve session-expiry sonrası login ekranına dönüş akışı mevcut. UI, 401 ve API error code’larını kullanıcı mesajlarına çeviriyor; owner olmayan atölye kullanıcılarına öğrenci/plan mutation formu açılmıyor.

Ancak geçerli hesap, davet kabulü, bootstrap tek-seferlikliği, logout sonrası cookie invalidation ve session expiry davranışı gerçek DB/HTTP fixture’ı ile çalıştırılamadı. Bu nedenle auth UI için karar **CONDITIONAL**, release için yeterli değil.

## Önceliklendirilmiş release engelleri

### Blocker / P0

- Gerçek Neon/PostgreSQL bağlantısı ve migration uygulanmış şema yok.
- RLS, owner/tenant izolasyonu ve DB privilege kapıları gerçek integration testte geçmedi; zorunlu mod DB yokluğu nedeniyle fail etti.
- Vercel/Neon secret ve Environment scope doğrulanmadı.
- `vercel-build` mevcut haliyle DB migration’ını build’e bağlıyor; release ortamında migration rehearsal ve kontrollü migration yolu kanıtlanmadı.
- Gerçek deploy URL’sinde unauthenticated/authenticated smoke yok.

### High / P1

- Root `vercel.json` static prototype rewrite’ı ile README’deki `backend` Root Directory sözleşmesinin aynı Vercel proje bağlamında nasıl ayrıldığı doğrulanmalı.
- Preview ve Production DB/secret ayrımı, migration rolü/runtime rolü, Neon SSL/pooling ve rollback/restore tatbikatı kanıtlanmalı.
- Auth/onboarding owner/non-owner journeys gerçek HTTP fixture’larıyla tamamlanmalı.

### Medium / P2

- `npm test` skip’leri release ortamında sıfırlanmalı veya release raporunda açıkça kanıtlanmış izole DB/URL fixture’larına bağlanmalı.
- Production verifier gerçek HTTPS smoke URL ve kısa ömürlü token ile çalıştırılmalı.

### Low / P3

- Yok; mevcut eksikler release kararını doğrudan etkiliyor.

## Son hüküm

**NO-GO.** Yerel typecheck ve Next build PASS olsa da gerçek DB/migration/RLS, Vercel secret/root yapılandırması, authenticated deploy smoke ve frontend auth journeys kanıtlanmadan production release verilemez. En yakın kabul kriteri: izole Neon branch’inde migration + RLS + multi-user integration, ardından backend Root Directory ayrımı ve gerçek HTTPS smoke.
