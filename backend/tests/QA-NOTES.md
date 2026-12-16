# QA Notu — 16 Aralık 2026

## Kapsam

Üretim route, migration ve frontend dosyalarına dokunulmadan şu akışlar denetlendi:

- atölye oluşturma ve idempotency replay;
- takvim sahipliği, çakışma ve salt-okunur ekip özeti;
- öğrenci ve haftalık plan sahipliği;
- ekip görünürlüğü ve özel alanların redaksiyonu;
- `UNKNOWN_FIELD` regresyon sözleşmesi.

Bu QA turunda değiştirilen dosyalar yalnızca `tests/qa.unknown-field.regression.integration.mjs` ve bu not dosyasıdır.

## Ortam ayrımı ve kanıt kaynağı

### Local / integration harness

Kırmızı entegrasyon sonuçları şu local PostgreSQL ve build harness üzerinde üretildi:

- `EDITORBAKIS_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/editorbakis_release_test`
- `EDITORBAKIS_DATA_ENCRYPTION_KEY` test için process ortamından verildi;
- domain testleri `backend/dist` çıktısını kullandı;
- HTTP sahiplik testleri `next start` ile local ephemeral portta çalıştı;
- `npm test` içindeki testler aynı local/integration veritabanı üzerinde çalıştı.

Bu bölümdeki `eb_security` izin ve migration checksum bulguları yalnızca local/integration ortamına aittir. Production DB hakkında kanıt veya değişiklik gerekçesi olarak kullanılmadı.

### Production Chrome kanıtı

Ömer’in bildirdiği aynı production oturumundaki Chrome page29 kanıtı ayrı tutuldu:

- `/api/workspace` → `200`;
- `/api/profile` `PATCH` → `200`;
- `/api/works` `POST` → `201`.

Bu production sonuçlarına dayanarak production DB değiştirilmedi. Bu smoke kanıtı atölye `location`/`description` POST akışını tek başına doğrulamaz; o akış için QA testindeki ayrı regresyon testi korunmuştur.

## Çalıştırılan kontroller

| Kontrol | Sonuç |
|---|---|
| `npm run typecheck` | PASS |
| `npm run build` | PASS |
| `npm run next:build` | PASS |
| `npm test` | FAIL: 43 test; 31 PASS, 9 FAIL, 3 SKIP |
| `node --test tests/qa.unknown-field.regression.integration.mjs` | 2 PASS, 1 FAIL |
| `node --test tests/calendar-workshops.ownership.integration.mjs` | FAIL |

## Kritik bulgular

### QA-001 — Local/integration DB güvenlik migration/izin durumu uyumsuz

Gerçek uygulama transaction'ları `set local role eb_app` sonrasında `eb_security` şemasına erişemiyor:

```text
permission denied for schema eb_security
```

Aynı local koşulda atölye oluşturma, takvim, profil, works ve workspace entegrasyonları 500 `INTERNAL_ERROR` ile kesiliyor. PostgreSQL gate ayrıca local/integration veritabanındaki 003/004 migration checksum'lerinin mevcut dosyalarla uyuşmadığını gösterdi. Bu bulgu production’a taşınmadı.

Sonuç: sahiplik, salt-okunur ekip görünürlüğü, öğrenci/plan ve idempotency akışları uygulama katmanına ulaşmadan bloke oluyor.

### QA-002 — `UNKNOWN_FIELD` canlı regresyon testi altyapı hatasıyla maskeleniyor

Yeni testin iki sözleşme kontrolü geçti:

- gerçekten bilinmeyen alan tekil `UNKNOWN_FIELD` olarak reddediliyor;
- frontend'in gönderdiği atölye alanları route allow-list'inde mevcut.

Local route entegrasyonu beklenen 201 yerine DB yetki hatası nedeniyle 500 döndü. Bu nedenle `UNKNOWN_FIELD` için local canlı olumlu akış henüz kanıtlanamadı; test bilerek kırmızı kalıyor. Frontend’in `location`/`description` gönderdiği ve route allow-list’inde ikisinin de bulunduğu pozitif regresyon kontrolleri geçti; entegrasyon testi ayrıca bu iki alanın cohort’a kaydedilmesini bekliyor.

### QA-003 — Atölye/takvim kapsam testi ilk POST'ta duruyor

İzole `calendar-workshops.ownership.integration.mjs` çalışmasında Next sunucusu açıldı; ilk atölye oluşturma isteği `INTERNAL_ERROR` ile sonuçlandı. Bu yüzden sonraki sahiplik, öğrenci/plan ve idempotency adımları çalıştırılamadı.

## Sonraki QA önkoşulu

Üretim koduna veya production DB’ye dokunmadan, local/integration test veritabanı mevcut 003/004 güvenlik migration checksum’leri ve `eb_app` → `eb_security` izinleriyle hizalanmalıdır. Sonrasında kırmızı local entegrasyon testleri yeniden çalıştırılmalıdır. Production smoke sonuçları bu local bulgudan bağımsız kabul edilmelidir.
