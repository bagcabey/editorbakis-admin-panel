# QA Notu — 16 Aralık 2026

## Kapsam

Üretim route, migration ve frontend dosyalarına dokunulmadan şu akışlar denetlendi:

- atölye oluşturma ve idempotency replay;
- takvim sahipliği, çakışma ve salt-okunur ekip özeti;
- öğrenci ve haftalık plan sahipliği;
- ekip görünürlüğü ve özel alanların redaksiyonu;
- `UNKNOWN_FIELD` regresyon sözleşmesi.

Bu QA turunda değiştirilen dosyalar yalnızca QA alanındadır: `tests/qa.unknown-field.regression.integration.mjs`, `tests/ui-regression.matrix.test.mjs` ve bu not dosyasıdır. Üretim source, route ve migration dosyalarına dokunulmadı.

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

## Production Chrome page29 — Lighthouse canlı snapshot

Kaynak: aynı production oturumundaki Chrome page29, Lighthouse `mode=snapshot`, desktop. URL: `https://editorbakis-admin-panel.vercel.app/`. Bu sonuçlar yalnızca raporlandı; production source veya veritabanı değiştirilmedi.

| Kategori | Skor |
|---|---:|
| Accessibility | 90 |
| Best Practices | 100 |
| SEO | 50 |
| Agentic Browsing | 0 |

### QA-004 — Düşük kontrast metinler — P1 erişilebilirlik

Lighthouse `color-contrast` audit’i 9 node bildirdi. Beklenen oran 4.5:1 iken ölçülen oranlar aşağıdaki gibi:

- `body > div.app-shell > aside.sidebar > div.sidebar-caption` — `ÇALIŞMA ALANI`, 3.94:1
- `aside.sidebar > nav > button > small` — `canlı`, 3.70:1
- `main.main-area > header.topbar > div > span.top-date` — tarih satırı, 2.92:1
- `div.content > div.page-head > div > span.eyebrow` — `ROL & GÖRÜNÜRLÜK`, 2.92:1
- `section.panel > div.panel-head > div > span.eyebrow` — `ORTAK ÖZET`, 3.21:1
- `div.load-list > div.load-row > div > small` — planlı/uygunluk satırı, 3.21:1
- `div.member-grid > article.member-card > div.member-stats > span` — `1 iş`, 3.26:1
- `div.member-grid > article.member-card > div.member-stats > span` — `1 atölye`, 3.26:1
- `div.member-grid > article.member-card > div.member-foot > small` — `Aktif`, 3.26:1

Önerilen kök çözüm: ortak `--faint`/yardımcı metin renklerini yüzey bazında yeniden eşleştirip en az 4.5:1 oranını tasarım token’ı seviyesinde sağlamak; tek tek selector yamalarıyla renk dağınıklığı oluşturmamak.

### QA-005 — Document title ve meta description eksik — P2 SEO/metadata

- `document-title`: `<html>` içinde boş/eksik `<title>` tespit edildi.
- `meta-description`: sayfada `<meta name="description">` yok.

Önerilen kök çözüm: uygulamanın root metadata/layout katmanına anlamlı Türkçe `title` ve kısa `description` eklemek; bunu yalnız client ekranına değil SSR document head sözleşmesine koymak.

### QA-006 — Agentic accessibility tree 0 — P2 keşfedilebilirlik

`agent-accessibility-tree` audit’i 0 döndü; `html` node’u için accessibility tree’nin iyi biçimlenmediği raporlandı.

Önerilen kök çözüm: root HTML/SSR çıktısında geçerli landmark ve başlık hiyerarşisini doğrulamak, interaktif öğelerin erişilebilir adlarını ve form label ilişkilerini agentic tree snapshot’ında yeniden denetlemek. Bu bulgu düşük contrast veya SEO metadata ile aynı düzeltme olarak varsayılmamalı; ayrı tree regresyon testi eklenmeli.

### QA-007 — Mobil 390px yatay nav görünümü — Minor responsive

Page29’un 390px snapshot’ında içerik tek kolona düşüyor. Yatay navigation erişilebilir durumda; ancak yatay scrollbar görünür ve menü viewport dışına yatay taşıyor.

Kaynak kontrolünde bunun bilinçli bir davranış olduğu doğrulandı: `backend/src/app/globals.css` içindeki `@media(max-width:800px)` altında `.sidebar nav { display:flex; overflow:auto }` ve `.sidebar nav button { min-width:max-content }` tanımlı. Bu nedenle mevcut bulgu işlevsel kırılma değil, responsive polish seviyesinde **Minor** olarak sınıflandı.

Önerilen kök çözüm: yatay kaydırmayı koruyarak scrollbar görünümünü platforma uygun biçimde azaltmak veya sağda hafif bir overflow/fade ipucu vermek; klavye odağı ve dokunmatik kaydırılabilirlik korunmalı, nav zorla ikinci satıra sarılmamalı.

## QA-008 — Tek komut gerçek PostgreSQL test hattı — 24 Aralık 2026

### Yeni komutlar

`backend` dizininde:

```text
npm run test:db
npm run test:db -- --keep
npm run test:db:temizle
npm run test:db:temizle -- --evet
```

`test:db`, yalnız `127.0.0.1` veya `localhost` ve `55432` (ya da
`EDITORBAKIS_TEST_PG_PORT`) bağlantılarını kabul eder. Her koşuda `editorbakis_t_...`
adında benzersiz geçici veritabanı açar, mevcut migration runner ile 001–046'yı uygular,
gerekli DB/şifreleme ortamını yalnız alt süreçlere verir ve varsayılan olarak veritabanını
sonunda düşürür. `--keep` yalnız hata ayıklama içindir. Herhangi bir uzak host fail-closed
reddedilir; `.env` dosyası veya production veritabanı kullanılmaz.

`test:db:temizle` `editorbakis_` ile başlayan veritabanlarını `editorbakis_test` hariç
listeler. Düşürme işlemi yalnız `--evet` ile yapılır ve aynı yerel host/port güvenlik kapısı
uygulanır.

### Doğrulama sonucu

| Kontrol | Sonuç |
|---|---|
| `npm run test:db -- --keep` | PASS — 001–046 uygulandı; 203 testte 199 PASS, 0 FAIL, 4 SKIP |
| `npm run test:db` | PASS — aynı sonuç; geçici DB koşu sonunda otomatik düşürüldü |
| Uzak host güvenlik kontrolü | PASS — `EDITORBAKIS_TEST_ADMIN_DATABASE_URL` uzak host ile çalıştırıldığında DB açılmadan `HOST_NOT_LOCAL` ile durdu |
| `npm run test:db:temizle` | PASS — artık DB'leri listeledi, `--evet` olmadan hiçbirini düşürmedi |

Kalan 4 skip UI URL, deploy/auth smoke ve workshop dış yönetici kimliği gerektiren
ortamlardır; PostgreSQL/RLS testlerinde başarısızlık kalmadı. Test anahtarı ve bağlantı
değerleri belgeye yazılmadı.
