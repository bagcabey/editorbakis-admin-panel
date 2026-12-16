# Backend migration planı

Bu klasör canlı backend’in veri ve policy sözleşmesini taşır. Henüz veritabanına uygulanmış değildir.

## Migration sırası

1. `001_core.sql` — workspace, kullanıcı, iş/proje, hizmet, operasyon, görev, review, kalite ve audit çekirdeği.
2. `002_calendar_workshop_delivery.sql` — takvim, bildirim, grant, atölye, consent/retention, teslim/revizyon.
3. `003_security_enforcement.sql` — audit append-only trigger/rol başlangıcı; gerçek DB’de
   role ownership, RLS, trusted audit context ve saldırı testleri tamamlanmadan güvenlik
   kanıtı sayılmaz.

## Uygulama kapısı

Migration’lar ancak PostgreSQL ortamı, backup/restore prosedürü, environment secret seti ve rollback planı hazırlandıktan sonra test veritabanında çalıştırılacak. Bu çalışma alanında `psql` bulunmadığı için SQL henüz execute edilmedi; canlıya hazır kanıtı olarak gösterilemez.

## Zorunlu sonraki işler

- Drizzle schema/migration wrapper’ı oluştur.
- Domain policy’yi Route Handler/Server Action katmanına bağla.
- Seed yalnız sentetik kullanıcı/iş/atölye verisi içersin.
- İki workspace + iki editör + bir kohort + private takvim + bir dosya ile negatif yetki test fikstürü kur.
- Audit append-only rolü, retention worker’ı ve restore tatbikatını ekle.

## İlk çalışan domain dikey dilimi

`src/` altında ilk güvenli EditorTask diliminin framework-bağımsız domain portu
bulunur:

- `policy.ts`: workspace üyeliği ve görev assignee sahipliği; default-deny.
- `task-service.ts`: yalnız `progress` ve `progressNote` PATCH whitelistesi,
  mass-assignment reddi, `If-Match` zorunluluğu, optimistic conflict ve audit.
- `transition-service.ts`: durum geçişlerini genel PATCH’ten ayıran command;
  çıktı/DoD kanıtı oluşana kadar `in_progress → ready_for_review` kapısı kapalıdır.
- `postgres-repository.ts`: aynı checked-out client üzerinde PostgreSQL
  transaction, parametreli sorgu, version kontrollü update ve audit insert.
- `read-service.ts`: owner ve ekip rolü için safe detail GET projection’ı.
- `http.ts`: Next.js Route Handler/uygulama adaptörünün çağıracağı GET/PATCH/transition
  Request/Response sözleşmesi; yetkisiz nesne erişimi güvenli 404 döner.
- `tests/vertical-slice.test.mjs`: sentetik adapter ile 401, güvenli 404,
  mass-assignment, 428, 409, audit projection, rollback ve ayrı transition testleri.
- `tests/postgres.integration.mjs`: `EDITORBAKIS_DATABASE_URL` verildiğinde
  migration checksum, role/ownership, RLS/FORCE RLS, trusted context ve audit şema
  kapısını gerçek PostgreSQL’de kontrol eder; ortam yokken bilinçli olarak skip olur.
- `003_security_enforcement.sql`: audit UPDATE/DELETE/TRUNCATE reddi için DB rolü
  ve trigger sözleşmesi; henüz çalıştırılmadı.
- `scripts/migrate.mjs`: `EDITORBAKIS_DATABASE_URL` ile migration checksum,
  advisory lock, transaction ve hata rollback’i yürüten operasyon komutu.
- `oidc-session.ts`: provider-bağımsız OIDC JWT doğrulaması; JWKS, issuer,
  audience, exp ve aktif DB kullanıcısı/workspace üyeliği kontrolü.
- `src/app/api/editor-tasks/[taskId]/route.ts`: gerçek Next.js Route Handler;
  GET, PATCH ve ayrı transition POST komutlarını domain handler’a bağlar.

Bu domain portu PostgreSQL yerine geçmez. `MemoryEditorTaskRepository` yalnız
contract test adapterıdır; canlı adaptör `SELECT ... FOR UPDATE`, aynı transaction
içinde mutation + audit ve append-only DB yetkisiyle yazılmadan release kanıtı
sayılmaz.

### Çalıştırma

```text
cd backend
npm install
npm test
# Next.js API wiring:
npm run dev
# http://127.0.0.1:4174
# PostgreSQL ortamı hazır olduğunda:
EDITORBAKIS_DATABASE_URL="postgres://..." npm run migrate
```

Son doğrulama: 27 testten 26’sı geçti, 1 PostgreSQL testi DB yokluğu
nedeniyle bilinçli olarak atlandı; `next build` ve gerçek dinamik
`/api/editor-tasks/[taskId]` route üretimi başarılı. Yapılandırma eksikken route
güvenli 500 döndürüyor. Üretim kararı yine **NO-GO**; gerçek OIDC sağlayıcı,
PostgreSQL migration/rollback, DB-level append-only testleri ve negatif
integration suite henüz tamamlanmadı.
