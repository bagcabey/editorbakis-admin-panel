# Editör Bakış backend release prosedürü

Bu klasör Next.js Route Handler, PostgreSQL migration runner, OIDC oturum adaptörü ve güvenli EditorTask domain dilimini taşır. `MemoryEditorTaskRepository` yalnız contract test adapterıdır; üretim kanıtı değildir.

## Vercel + Neon kurulumu

### Editör davet e-postası

Ekip daveti, davet kaydı açıldıktan sonra Güzel Hosting SMTP üzerinden gerçek bir
transaksiyonel e-posta gönderir. Vercel Production ortamına şu server-only değişkenleri
eklemeden davet işlemi `EMAIL_PROVIDER_NOT_CONFIGURED` ile durur:

- `EDITORBAKIS_SMTP_HOST`: Paket türüne göre SMTP sunucusu. Alan adı üzerindeki hosting e-postasında
  `mail.xn--editrbak-q4a80d0p.com`; Güzel Hosting Kurumsal E-posta hizmetinde `mail.guzel.net.tr`.
- `EDITORBAKIS_SMTP_PORT`: SSL için `465` (alternatif STARTTLS `587`).
- `EDITORBAKIS_SMTP_SECURE`: SSL için `true`, STARTTLS için `false`.
- `EDITORBAKIS_SMTP_USER`: Tam posta adresi; IDN alan adını punycode biçiminde kullanmak güvenlidir:
  `iletisim@xn--editrbak-q4a80d0p.com`.
- `EDITORBAKIS_SMTP_PASSWORD`: Posta kutusunun parolası; yalnız Vercel Secret olarak tutulur.
- `EDITORBAKIS_EMAIL_FROM`: `Editör Bakış <iletisim@xn--editrbak-q4a80d0p.com>`.
- `EDITORBAKIS_PUBLIC_URL`: Davet bağlantılarında kullanılacak kanonik admin paneli URL’si.

Gönderim sonucu `workspace_invitation.delivery_status`, deneme sayısı, sağlayıcı mesaj
ID’si ve güvenli hata koduyla kaydedilir. SMTP gönderimi veritabanı transaksiyonu açıkken
yapılmaz; başarısız gönderim kullanıcıya başarı gibi dönmez.

Vercel proje ayarlarında:

1. **Root Directory:** `backend`
2. **Framework Preset:** Next.js
3. **Build Command:** `npm run vercel-build`
4. **Output Directory:** Next.js varsayılanı; özel output girilmez.
5. Secret değerlerini yalnız Vercel Project Settings → Environment Variables altında Production/Preview kapsamına ekleyin. `NEXT_PUBLIC_` adı kullanmayın.

Güzel Hosting’in paket e-posta ayarlarında SMTP sunucusu `mail.alanadiniz.com`, port 465
SSL/TLS (alternatif 587 STARTTLS) ve tam posta adresiyle kimlik doğrulamasıdır. Kurumsal
E-posta hizmetinde sunucu `mail.guzel.net.tr` olur. Bu nedenle Vercel’e değer girmeden önce
Güzel Hosting’de kullanılan hizmet türünü ve “Cihazları Bağla” ekranındaki sunucu adını
doğrulayın; doğru değerler olmadan davet ekranı güvenli biçimde `EMAIL_PROVIDER_NOT_CONFIGURED`
veya teslimat hatası verir.

Vercel runtime için Neon connection string’ini server-only olarak ekleyin:

- `EDITORBAKIS_DATABASE_URL`: Route Handler ve runtime PostgreSQL bağlantısı için.

`vercel-build` migration çalıştırmadığı için Vercel build’in `DATABASE_URL` değişkenine ihtiyacı yoktur. `DATABASE_URL` yalnız ayrı, onaylı migration shell/job’ında kullanılmalıdır. Migration için mümkünse Neon’un doğrudan endpoint’ini, `sslmode=require` ile kullanın. Pooler kullanılıyorsa migration lock ve DDL davranışı temiz bir Neon branch’inde doğrulanmadan Production’a alınmamalıdır.

Gerekli değişkenler:

| Değişken | Kullanım |
|---|---|
| `EDITORBAKIS_DATABASE_URL` | Route Handler/runtime bağlantısı |
| `DATABASE_URL` | Yalnız ayrı onaylı migration shell/job bağlantısı; Vercel build için gerekmez |
| `EDITORBAKIS_OIDC_ISSUER` | JWT issuer doğrulaması |
| `EDITORBAKIS_OIDC_AUDIENCE` | JWT audience doğrulaması |
| `EDITORBAKIS_OIDC_JWKS_URL` | İmza anahtarları |
| `EDITORBAKIS_DATA_ENCRYPTION_KEY` | AES-256-GCM hassas veri şifreleme; 32 byte base64url |

`EDITORBAKIS_BOOTSTRAP_KEY` yalnız ilk kullanıcı/workspace bootstrap’i için geçici olarak eklenir; bootstrap tamamlandıktan sonra kaldırılır veya döndürülür. `EDITORBAKIS_MIGRATION_LOCK_TIMEOUT_MS` isteğe bağlıdır ve varsayılanı 30000 ms’dir. Örnek değişkenler için [.env.example](.env.example) dosyasına bakın.

## Build ve migration davranışı

`npm run vercel-build` şu sırayı çalıştırır:

```text
npm run next:build
```

Vercel build artık migration çalıştırmaz. Bu, Preview build’inin Production Neon şemasını değiştirmesini ve Production build’inin yanlış Preview veritabanına migration uygulamasını engelleyen zorunlu ayrımdır. Bu checkout’ta `backend/vercel.json` yoktur; Vercel projesinin Root Directory’si gerçekten `backend` olmalı ve Dashboard’daki Custom Build Command, package script’ini override etmemelidir. Dashboard ayarı burada okunamadığı için son doğrulama Vercel build log’unda `migration lock acquired` satırının bulunmadığı kontrol edilerek yapılmalıdır.

Migration runner:

- `001_core.sql` → `002_calendar_workshop_delivery.sql` → `003_security_enforcement.sql` → `004_identity_profiles.sql` → `005_invitation_delivery.sql` → `006_calendar_link_integrity.sql` sırasını korur.
- PostgreSQL advisory lock alır; checksum ve migration sırası değişirse fail-closed olur.
- Her migration’ı ayrı transaction’da çalıştırır; hata olursa rollback yapar.
- Runtime bağlantısı migration rolüyle çalıştırılmamalıdır.

Migration komutu fail-closed guard’ları olmadan çalışmaz: Vercel ortamını reddeder, `EDITORBAKIS_MIGRATION_APPROVED=1`, `EDITORBAKIS_MIGRATION_TARGET=production` ve Neon host eşleşmesini ister. Bu guard değişkenleri ve `DATABASE_URL` Vercel Project Environment Variables’a eklenmemelidir; yalnız tek seferlik, izole migration shell/job’ında set edilmelidir. Runtime rolüne DDL yetkisi vermeyin.

## İlk kurulum ve release sırası

Yerel veya izole Neon branch’inde:

```powershell
cd backend
npm ci
$env:EDITORBAKIS_MIGRATION_APPROVED = '1'
$env:EDITORBAKIS_MIGRATION_TARGET = 'production'
$env:EDITORBAKIS_EXPECTED_DATABASE_HOST = 'ep-your-neon-host.eu-central-1.aws.neon.tech'
npm run migrate:production
$env:EDITORBAKIS_MIGRATION_APPROVED = $null
$env:EDITORBAKIS_MIGRATION_TARGET = $null
$env:EDITORBAKIS_EXPECTED_DATABASE_HOST = $null
$env:EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION = '1'
npm test
npm run next:build
```

Migration komutunu Vercel build hook’undan, Preview deploy’dan veya uygulama runtime’ından çalıştırmayın. Her hedef için ayrı Neon branch/connection string ve ayrı onaylı migration job’ı kullanın; Production hedefi dışındaki değerler bilinçli olarak reddedilir.

Gerçek PostgreSQL entegrasyon testi `EDITORBAKIS_DATABASE_URL` yoksa skip olur; bu başarı değildir. Release için gerçek Neon/PostgreSQL bağlantısı ve `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1` zorunludur. Test; migration checksum, rol sınırları, RLS/FORCE RLS, trusted context, audit function, ownership ve append-only grant’lerini kontrol eder.

Şema değişikliğinden önce Neon backup/branch alın ve restore tatbikatında migration, RLS, trigger, grant ve ownership kontrollerini yeniden çalıştırın. Uygulama rollback’i Vercel’de önceki deployment’a dönmekle yapılır; veritabanı rollback’i rastgele `down` SQL çalıştırmak değildir. Hatalı migration için kontrollü forward migration veya onaylı backup restore planı kullanılır.

## Post-deploy smoke check

Deployment URL’si, bilinen sentetik bir task UUID’si ve kısa ömürlü test Bearer token’ı ile server-only değişkenleri ayarlayın:

```powershell
$env:EDITORBAKIS_SMOKE_URL = 'https://your-deployment.vercel.app'
$env:EDITORBAKIS_SMOKE_TASK_ID = 'known-fixture-task-uuid'
$env:EDITORBAKIS_SMOKE_BEARER_TOKEN = '<server-only-short-lived-token>'
$env:EDITORBAKIS_REQUIRE_AUTH_SMOKE = '1'
node --test tests/release-smoke.mjs
node scripts/verify-production.mjs
```

Smoke kontrolü:

- Bearer olmadan `GET /api/editor-tasks/:taskId` için `401 UNAUTHENTICATED` bekler.
- Authenticated smoke etkinse aynı endpoint için `200` ve safe projection bekler; `workspaceId`/`assigneeId` sızıntısını reddeder.
- `verify-production.mjs` migration checksum/sırasını ve HTTP auth sınırını kontrol eder.
- Token, connection string, OIDC URL içeriği veya ham PostgreSQL hatası yazdırılmaz. Başarısızlık yalnız güvenli bir hata koduyla raporlanır.

Smoke için kullanılan kullanıcı ve task yalnız sentetik fixture olmalıdır. Test token’ını iş bitince iptal edin; Production verisini task ID veya token olarak loglamayın.

## Uygulama yüzeyi

- `src/app/api/editor-tasks/[taskId]/route.ts`: GET, PATCH ve ayrı transition POST Route Handler.
- `src/oidc-session.ts`: JWKS, issuer, audience, exp ve aktif DB membership doğrulaması.
- `src/http.ts`: 401, güvenli 404, whitelist, `If-Match` ve safe projection sözleşmesi.
- `src/postgres-repository.ts`: parametreli sorgu, transaction, `FOR UPDATE`, optimistic version ve audit portu.
- `003_security_enforcement.sql`: audit append-only başlangıç rol/trigger sözleşmesi.

Gerçek PostgreSQL migration’ı, OIDC sağlayıcısı, DB-level append-only enforcement ve negatif integration suite kanıtı yoksa release kararı **NO-GO** olarak kalır.
