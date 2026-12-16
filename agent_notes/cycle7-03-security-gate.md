# Döngü 7 — Baş güvenlik/DB mimarı release gate

## Karar

**VETO / NO-GO.** Cycle 5 ve Cycle 6’daki RLS/audit tasarımları doğru riskleri tarif ediyor; ancak mevcut migration bunları uygulamıyor. Gerçek PostgreSQL kanıtı da yok. Bu nedenle tenant izolasyonu, actor bütünlüğü ve migration güvenliği üretime hazır kabul edilemez.

Bu döngüde üretim veritabanına dokunulmadı. Yalnız izin verilen dört dosya kapsamına uyuldu.

## Bu döngüde yapılan güvenli iyileştirmeler

### Migration runner

`backend/scripts/migrate.mjs` içinde geri alınabilir, veri değiştirmeyen runner sertleştirmeleri yapıldı:

- Migration dosyaları veritabanına bağlanmadan okunup SHA-256 ile hazırlanıyor (`:27-31`); bu, çalışma sırasında dosyanın değişmesi riskini azaltıyor.
- İki tamsayılı advisory lock korunuyor (`:14-16`). Bekleyen runner’ın sonsuza kadar kilitlenmemesi için sınırlandırılabilir `EDITORBAKIS_MIGRATION_LOCK_TIMEOUT_MS` eklendi (`:17-20,37`). Varsayılan 30 saniye, izin verilen aralık 1–300 saniye.
- `schema_migration` içindeki bilinmeyen dosya, checksum değişikliği ve sıralama boşluğu fail-closed reddediliyor (`:50-71`).
- Her migration’ın transaction rollback’i korunuyor; rollback’in kendisi hata verirse asıl migration hatası kaybolmuyor (`:86-107`).
- Lock alınamadan bağlantı kurulumu veya timeout hatası oluştuğunda client/pool temizliği güvenli hale getirildi (`:109-120`).

Bu değişiklikler RLS veya audit açığını kapatmıyor; yalnız runner’ın yanlış/yarım migration’ı sessizce kabul etmesini zorlaştırıyor.

### PostgreSQL integration release gate

`backend/tests/postgres.integration.mjs` artık iki seviyeli kapı taşıyor:

- Gerçek DB yoksa normal geliştirici çalıştırmasında açık gerekçeyle skip eder; `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1` ile aynı test DB yokluğunda fail eder (`:62-69`). Böylece CI release job’ı skip ile yeşile dönemez.
- Runner’ın advisory lock, unknown migration, order gap, checksum ve lock timeout davranışını DB olmadan statik olarak doğrular (`:52-60`).
- DB varsa migration satırlarını lokal dosya checksum’larıyla birebir karşılaştırır (`:73-79`).
- Roller için `NOLOGIN`, `NOINHERIT`, `NOBYPASSRLS`, `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE` ve beklenen `eb_owner`/`eb_migrator` ayrımını sorgular (`:98-120`).
- Public schema CREATE, tüm workspace/ancestor tablolarında RLS + FORCE RLS + en az bir policy (`:122-146`), audit trigger’ları (`:148-160`), doğrudan audit DML yetkileri (`:162-182`), trusted context/append function (`:184-200`) ve tablo ownership’ini (`:202-218`) release koşulu yapar.

Testler bilinçli olarak mevcut güvensiz şemayı başarı gibi göstermeyecek şekilde yazıldı. DB yokluğu nedeniyle bu sorguların gerçek sonucu henüz alınmış değildir.

## Uygulanmamış güvenlik iddiaları ve kanıtları

### P0 — Doğrudan audit DML ve actor spoofing

**NO-GO.** `backend/003_security_enforcement.sql:19-22` hâlâ `eb_app` için `audit_event INSERT`, `eb_audit_writer` için `INSERT, SELECT` veriyor. Migration’da `eb_audit.append_event` yok; INSERT actor/workspace/correlation/allowed alanlarını trusted context’ten türeten bir sınır yok.

Mevcut runtime da bunu doğruluyor: `backend/src/postgres-repository.ts:136-161` uygulama payload’ındaki `workspace_id`, `actor_id`, `allowed` ve diğer audit alanlarını doğrudan tablo INSERT’ine gönderiyor; `:174-186` transaction başında trusted DB context kurmuyor.

Bu nedenle yalnız 003 içinde doğrudan INSERT’i kaldırmak mevcut backend’i kırar. Backend repository’si aynı döngüde izin verilen dosyalar arasında olmadığı için bu döngüde kısmi ve uyumsuz bir SQL enforcement uygulanmadı. Gerekli kapanış: trusted context setter + yalnız function EXECUTE + app/writer’a tablo DML’inin kapatılması + spoof/rollback negatif testleri.

### P0 — Database-level tenant isolation / FORCE RLS

**NO-GO.** `003_security_enforcement.sql` içinde `CREATE POLICY`, `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, `eb_security.set_request_context` veya context helper yok. Cycle 5 raporundaki `001_core.sql` ve `002_calendar_workshop_delivery.sql` kanıtları da bu tablolarda RLS olmadığını gösteriyor.

Mevcut repository filtresi (`backend/src/postgres-repository.ts:59-62,101-108,127-131`) yalnız o sorgu yolunu sınırlar; database-level policy değildir. Yeni query, export, worker veya yanlış role karşı tenant izolasyonu kanıtlanmış sayılmaz.

### P0 — Trusted context / GUC spoof

**NO-GO.** Cycle 6 raporunun açık uyarısı geçerlidir: ham `SET LOCAL`/`set_config` değerleri app rolüne açıksa actor ve workspace taklit edilebilir. Mevcut 003’te bu GUC’leri güvenilir biçimde kuran, üyelik/expiry/signature doğrulayan bir function veya rol sınırı yok. App route yalnız pool oluşturuyor (`backend/src/app/api/editor-tasks/[taskId]/route.ts:20-22`); transaction context initializer çağrılmıyor.

Gerekli negatif kanıtlar henüz yok: context yok, Alice–Bob workspace uyuşmazlığı, raw GUC spoof, eski/imzasız context ve pool client reuse sonrası eski context kalması.

### P0 — Ancestor workspace consistency

**NO-GO.** `project_service → project → work`, `project_operation → project_service`, `editor_task → project_operation`, workshop child kayıtları ve `operation_dependency` için workspace eşleşmesini zorlayan composite FK/trigger/policy mevcut 001/002/003’te görünmüyor. FK’ler kaydın varlığını doğruluyor; farklı workspace ancestor’larının bağlanmasını tek başına engellemiyor.

Özellikle workspace kolonu taşımayan child tabloların ancestor `EXISTS` policy’siyle korunması bile henüz uygulanmış değil. İki workspace fixture’ı ile çapraz okuma/yazma ve ID bağlama reddi gerçek PostgreSQL’de geçmeden kapı kapanmaz.

### P1 — Role ownership ve yetki matrisi

**NO-GO.** `003_security_enforcement.sql:5-17` yalnız üç `NOLOGIN` rolü koşullu oluşturuyor. `eb_owner`/`eb_migrator`, tablo/function ownership transferi, runtime rolünün tablo sahibi olmaması, `NOINHERIT`, `NOBYPASSRLS`, `PUBLIC` default privilege kapanışı ve üyelik denetimi uygulanmış değil.

Rol adlarının katalogda bulunması ownership veya privilege ayrımının kanıtı değildir. Yeni integration gate bu ayrımı doğrudan `pg_roles`, ACL ve `pg_class.relowner` üzerinden arıyor; gerçek DB’de çalıştırılmadı.

### P1 — Migration lock/checksum

**Kısmi iyileştirme, release kanıtı yok.** İki-int advisory lock mevcut ve runner artık lock timeout, unknown migration, order gap ve checksum mismatch durumlarında fail-closed davranıyor. Ancak gerçek PostgreSQL’de:

1. iki paralel runner yarışması,
2. lock timeout sonrası lock bırakılması,
3. kontrollü 003 hatası ve tekrar çalıştırma,
4. gerçek checksum mismatch

kanıtlanmadı. Bu nedenle runner tasarım kapısı iyileşti, fakat operasyonel release kapısı kapanmadı.

### P1 — Gerçek PostgreSQL kanıtı

**NO-GO.** Çalışma ortamında `psql`, `pg_isready`, Docker ve Podman bulunamadı; `EDITORBAKIS_DATABASE_URL` tanımlı değil. Bu yüzden integration testi gerçek DB’ye bağlanamadı ve test raporunda PostgreSQL kapısı skip kaldı. `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1` release/CI işinde kullanılmalıdır; DB yoksa job başarısız olmalıdır.

## Kontroller

- `npm run typecheck`: **geçti**.
- `node --check scripts/migrate.mjs`: **geçti**.
- `npm test`: **26 geçti, 0 başarısız, 1 skip** (toplam 27). Skip yalnız gerçek PostgreSQL release gate’idir ve `EDITORBAKIS_DATABASE_URL` yokluğu açık gerekçeyle raporlanır. Workshop consent politika/test uyuşmazlığı Cycle 7 domain ajanı tarafından kapatıldı.
- PostgreSQL integration: **skip / kanıt yok**; DB yokluğu dürüstçe görünür bırakıldı.

## Release kapanış şartları

1. Trusted context modelinin seçilip DB’de uygulanması; raw GUC spoof’unun reddedilmesi.
2. `eb_app`/audit writer doğrudan audit DML’inin kapatılması; tek append function, redaction ve aynı transaction rollback’i.
3. Tüm workspace ve ancestor tablolarında RLS + FORCE RLS; runtime’ın tablo sahibi/BYPASSRLS olmaması.
4. Composite workspace consistency ve optional ancestor uyuşmazlık testleri.
5. `eb_owner`/`eb_migrator`/runtime/audit/retention privilege matrisi ve default privilege kanıtı.
6. Disposable gerçek PostgreSQL fixture’ında migration, iki-workspace negatif testleri, lock yarışı, checksum mismatch ve rollback/restore tatbikatı.
7. Workshop pure-domain hata kodu uyuşmazlığı çözüldü; kalan kapı bunun gerçek Route Handler/PostgreSQL/RLS entegrasyonunda aynı sözleşmeyle kanıtlanmasıdır.

**Son hüküm:** Runner sertleştirmesi ve release test kapısı hazırlandı; security migration’ın kendisi hâlâ RLS’siz ve doğrudan audit DML’li. Gerçek PostgreSQL kanıtı ve yukarıdaki P0/P1 koşulları olmadan production migration veya backend için **NO-GO** korunur.
