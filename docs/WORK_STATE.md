# Çalışma durumu

## Aktif hedef

Editör Bakış için 33 modüllü, çok kullanıcılı, sahiplik ve rol sınırları sunucu
tarafında uygulanan çalışma merkezini gerçek işlevleri ve kanıtlı UI sistemiyle
tamamlamak.

## Son doğrulama — Brif G2 — 2026-12-24

- Güçlü görsel dedektör; alfa-kompozit arka plan kontrastı, form kontrolü/placeholder metni,
  koyu tema kontrol zemini, 72 px sütun ve çok satırlı dikey akış ölçütlerini denetliyor.
- Eski UI hedef probe'u `reports/visual/20261224-024354.752Z/` içinde 52 PASS / 44 FAIL verdi
  ve Belgelerim, Eserler/İşlerim, Mesajlar kusur ailelerini yakaladı.
- Belgeler satırı grid düzenine, koyu tablo başlığı ve form kontrolü tokenlarına, kapalı details
  görünürlük filtresine ve katalog/üye metriklerinin kök layout kurallarına bağlandı.
- Final `npm run qa:visual:db`: `reports/visual/20261224-034815.396Z/` — 534 PASS / 0 FAIL.
- Kabul komutları son koşuda: `npm test` 210 testte 188 PASS / 0 FAIL / 22 SKIPPED,
  `npm run test:db` 210 testte 206 PASS / 0 FAIL / 4 SKIPPED, `npm run typecheck` ve
  `npm run next:build` çıkış kodu 0.

## Son doğrulama — 2026-12-24

- `npm test`: TESTED — 203 test keşfedildi, 181 geçti, 0 başarısız, 22 `SKIPPED/UNVERIFIED`; PostgreSQL/SMTP ve canlı ortam gerektiren senaryolar bu ortamda kanıtlanmadı.
- `cd backend && npm run test:db`: TESTED — benzersiz geçici yerel PostgreSQL üzerinde 001–046 migration zinciri ve gerçek DB/RLS testleri çalıştı; 203 test, 199 geçti, 0 başarısız, 4 `SKIPPED/UNVERIFIED`. Skip'ler UI URL, deploy/auth smoke ve workshop dış yönetici kimliği gerektiren senaryolarla sınırlı kaldı; koşu sonunda DB otomatik düşürüldü.
- `npm test`: TESTED — 200 test keşfedildi, 178 geçti, 0 başarısız, 22 `SKIPPED/UNVERIFIED`; PostgreSQL/SMTP ve canlı ortam gerektiren senaryolar bu ortamda kanıtlanmadı.
- `cd backend && npm run test:db`: TESTED — benzersiz geçici yerel PostgreSQL üzerinde 001–045 migration zinciri ve gerçek DB/RLS testleri çalıştı; 200 test, 196 geçti, 0 başarısız, 4 `SKIPPED/UNVERIFIED`. Skip'ler UI URL, deploy/auth smoke ve workshop dış yönetici kimliği gerektiren senaryolarla sınırlı kaldı; koşu sonunda DB otomatik düşürüldü.
- `cd backend && npm run test:db:temizle`: TESTED — varsayılan listeleme `editorbakis_` artıklarını `editorbakis_test` hariç gösteriyor; silme yalnız `--evet` ile etkinleşiyor ve yalnız yerel host/izin verilen port kabul ediliyor.
- `npm run typecheck`: TESTED — TypeScript kontrolü başarılı, çıkış kodu 0.
- `npm run next:build`: TESTED — Next.js production build başarılı; derleme, TypeScript, statik sayfa üretimi ve route optimizasyonu tamamlandı, çıkış kodu 0.
- `npm run smoke:public`: TESTED against live deployment — 16 PASS, 15 FAIL. Kimliksiz korumalı
  API sınırları ve `/api/auth/me` `401 + authenticated:false` geçti; canlı deployment CSP
  başlığı taşımadığı için CSP/frame-ancestors bağımlı güvenlik kontrolleri geçmedi. Token veya
  canlı URL rapora yazılmadı; bu nedenle canlı smoke `UNVERIFIED` kaldı.
- `npm run qa:visual:db`: TESTED — taze geçici PostgreSQL + 001–046 göçleri + örnek veri + `next start`; 1 CEO, 1 baş editör ve 2 editör gerçek giriş yaptı. 23/22 aktif route, üç genişlik ve iki temada 534/534 PASS, 0 taşma/console/network/focus/loading bulgusu ve 534 PNG üretildi. Final rapor: `reports/visual/20261223-234053.292Z/` (gitignore).
- Brif G dedektör baseline: TESTED — güçlendirilmiş `qa:visual:db` eski UI üzerinde 534 senaryonun 24’ünü PASS, 510’unu FAIL verdi. İlk koşu; kırpılma, ham ISO tarih, çevrilmemiş durum/hizmet kodu, WCAG AA kontrast ve başlıkta kimlik bulgularını rapora yazdı. Rapor: `reports/visual/20261224-000647.328Z/` (gitignore).
- Brif G final: TESTED — dedektör; overflow clipping, ham ISO, kaynak enum sözlüğü, WCAG AA (4.5/3), dikey harf akışı ve başlık kimliği kontrolleriyle 534/534 PASS, 0 FAIL verdi. Ortak `tr-TR`/`Europe/Istanbul` tarih ve enum etiket katmanı, 390/820 responsive düzenleri ve koyu tema kontrast tokenları doğrulandı. Final rapor: `reports/visual/20261224-012546.942Z/` (gitignore).
- Brif G kabul testleri: `npm test` TESTED — 210 test, 188 geçti, 0 başarısız, 22 `SKIPPED/UNVERIFIED`; `cd backend && npm run test:db` TESTED — geçici yerel PostgreSQL üzerinde 210 test, 206 geçti, 0 başarısız, 4 `SKIPPED/UNVERIFIED`; `npm run typecheck` ve `npm run next:build` TESTED — çıkış kodu 0.
- `npm run qa:visual`: IMPLEMENTED — harici DB yoksa bilinçli `SKIPPED/UNVERIFIED` davranışı korunuyor; gerçek yerel kanıt için `qa:visual:db` kullanılmalı.
- EB-005 legacy temizliği: TESTED — aktif route import grafiği kontratı geçti; `Shell`, `Home`, `LegacyHome`, `Works`, `Calendar` ve `Workshops` kaldırıldı.
- EB-005 tema seçicisi: TESTED — cihaz-başına `system/light/dark`, erken SSR tema script'i, açık/koyu token sözleşmesi ve kontrast kontrolleri geçti; backend/migration değişmedi.

## Son doğrulama — 2026-12-18

- `npm test`: TESTED — 187 test keşfedildi, 165 geçti, 0 başarısız, 22 bilinçli skip. Skip'ler gerçek PostgreSQL, production UI/deploy smoke, SMTP ve atölye yönetici kimlik bilgileri içindir.
- `npm run next:build`: TESTED — Next.js production build başarılı.
- `npm run typecheck`: TESTED — TypeScript domain kontrolü başarılı.
- Yerel PostgreSQL: TESTED — `editorbakis_release_test_031` üzerinde 001–046 migration zinciri uygulandı; migration checksum/manifest kapıları geçti.
- Özel roller ve yetkiler: TESTED — özel rol CRUD, güvenli izin allow-list'i, üyelik/davet ataması, arşiv sonrası etkisizleşme, tenant sınırı, RLS announcement yazma ve sürüm yarışı kanıtlandı.
- Özel rol yönetimi UI: TESTED — CEO ekip ekranında rol kodu/adı, açıklama, aktif/arşiv durumu ve izin checkbox'ları sürüm kontrollü `/api/admin/roles` akışına bağlandı; editör davet/üyelik seçimleri yalnız aktif rolleri gösteriyor.
- Özel rol izinlerinin temel çalışma yüzeyleri: TESTED — işler, takvim ve atölye listeleme/oluşturma/güncelleme/arşivleme route'ları merkezi `requirePermission` kapısından geçiyor; özel rol izni yoksa fail-closed 403, sabit rollerin mevcut davranışı korunuyor.
- Takvim concurrency: TESTED — takvim PATCH audit parametre sırası düzeltildi; sahiplik, seri, timezone, çakışma ve idempotency entegrasyonları geçti.
- Üyelik concurrency: TESTED — admin okuma RLS politikası ve stale-version fallback ile eşzamanlı admin güncellemeleri deterministik `[200, 409]` sonucuna getirildi.
- Ortak takvim: TESTED — UI mutasyonu olmayan ayrı projection ve kaynak kontratı.
- Drawer erişilebilirliği: TESTED — Escape, focus trap, odak geri dönüşü, canlı hata/loading duyuruları ve mobil `inert` sınırı eklendi.
- Ayarlar ve belge indirme: TESTED — yerel PostgreSQL/RLS senaryoları geçti; canlı storage sonucu UNVERIFIED.
- İş ve atölye denetim geçmişi: TESTED — güvenli, resource-scoped audit endpoint, UI bağlantısı ve 001–046 migration zinciri yerel veritabanında geçti.
- Hizmet kataloğu yönetimi: IMPLEMENTED — `/api/works/catalog` editörler için salt-okunur projeksiyon olarak korunuyor; CEO/baş editör için `/api/admin/catalog` ekleme, düzenleme, pasifleştirme/arşivleme, sürüm çakışması, audit ve RLS politikaları ile gerçek yönetim formu eklendi. 030 migration zincire bağlandı.
- Hizmet kataloğu kanıtı: TESTED — temiz yerel PostgreSQL üzerinde 030 migration, yönetici CRUD, editör salt-okur, sürüm ve RLS entegrasyonu geçti; production DB UNVERIFIED.
- Gerçek DB/RLS: TESTED (yerel) — temiz veritabanında 001–046 migration zinciri, RLS, trusted audit, auth, sahiplik ve concurrency kanıtı geçti; production Neon/Vercel DB UNVERIFIED.
- Uygulama içi onay/metin dialogları: TESTED — native `window.confirm/prompt` kaldırıldı; Escape, odak geri dönüşü, iptal ve zorunlu gerekçe akışları kontratla doğrulandı.
- View-as güvenliği ve audit cache sınırı: TESTED — aktif üyelik/rol yeniden doğrulaması ve audit route’larında `no-store` kontratı eklendi.
- Bildirim, mesaj ve yardım merkezi durumları: TESTED — bildirim popover’ında dış tıklama, Escape, odak geri dönüşü, retry kilidi; mesaj detayında bağımsız loading/error/empty; yardım makalesi ve taleplerinde ayrı loading/error/yeniden dene akışları eklendi.
- İletişim formları: TESTED — mesaj, yardım, duyuru ve kütüphane oluşturma akışlarında senkron busy kilidi, disabled durumu ve hata sonrası tekrar deneme; bildirim/duyuru okundu işlemlerinde kayıt başına kilit eklendi.
- Profil uygunlukları: TESTED — etiket, aktif/pasif durumu, erişilebilir alan adları, `24:00` bitişi ve sürüm/çakışma hata mesajları; kayıt sırasında busy kilidi eklendi.
- Responsive shell: TESTED — CSS drawer sınırı ile JS `matchMedia` 820 px’de hizalandı; 821–900 px aralığında erişilemez inert sidebar riski kapatıldı.
- Yerel UI başlangıcı: TESTED — Next dev HMR için `allowedDevOrigins` eklendi; mobil menü odağı drawer içine taşınıp kapanışta tetikleyiciye dönüyor; auth ve genel API başlangıç istekleri timeout ile sonsuz loading'e kapatıldı.
- Production release gate: TESTED local — verifier artık `schema_migration` dışındaki tüm public tabloların `eb_owner`, RLS, FORCE RLS ve en az bir policy koşullarını kontrol ediyor; production sonucu hâlâ UNVERIFIED.
- Authenticated release smoke projection: TESTED — hassas response anahtarlarını fail-closed reddeden verifier kontratı eklendi; gerçek deploy hâlâ UNVERIFIED.
- Eser dosyası kapsamı: TESTED — work-file upload/metadata/download/scan route'ları tüm upload sınıflarını ortak 403 kapısıyla reddediyor; Dosyalar sekmesi kaldırıldı; kişisel/kurumsal belgeler `/api/documents` altında korunuyor.
- Arşiv/kurtarma: TESTED — temiz yerel PostgreSQL üzerinde 030/031 migration, work/atölye archive-restore, owner/admin, sürüm, idempotency, audit ve nested archive guard entegrasyonları; sahiplik/sürüm kontrollü listeleme-filtreleme-drawer UI'sı doğrulandı. Production DB/browser UNVERIFIED.
- Brif F platform ayarları ve arşiv/kurtarma: TESTED — `/api/settings` kişisel/CEO sürüm akışı, üç session route'u, iş/atölye/yazar/katalog route → yetenek → UI matrisi, idempotency-key, busy/`aria-busy`, 409 yenileme ve 403 açıklamaları tamamlandı; temiz yerel PostgreSQL ve production build geçti. Production DB/browser hâlâ UNVERIFIED.
- UI SSR sınırı: TESTED — URL görünümü ve drawer `id` state'leri sabit SSR başlangıcından hydration sonrası senkronlanıyor; UI bakım kontratı eklendi.
- Yazar API yaşam döngüsü ve UI: TESTED contract — manager-only listeleme/oluşturma/güncelleme, duplicate 409, version kontrollü soft-archive DELETE, ayrı restore POST, idempotency ve audit olayları; yazar UI düzenleme drawer'ı, 409 yenileme, 403 açıklaması, arşiv/restore, Aktif-Arşiv-Tümü URL filtresi, busy ve focus akışlarıyla bağlı. Production DB/browser kanıtı UNVERIFIED.
- SMTP ve authenticated canlı deploy projection: UNVERIFIED — gerekli hosting SMTP/token değişkenleri sağlanmadı.
- Canlı browser screenshot: TESTED local — Playwright, taze DB seed’i ve `next start` ile 534/534 PASS; production deploy browser kanıtı ayrı kapsamda UNVERIFIED.
- Tek kullanımlık davetle hesap açma: TESTED local — canlı veritabanı 046'da ve yönetici girişi canlıda doğrulandı; davet ekranı bu dal yayınlanınca canlıda kendi kutumuzla doğrulanacak.
- Kimliksiz smoke: IMPLEMENTED; canlı deploy güvenlik başlıkları hâlâ ayrı doğrulama kapısı.
- Yerel görsel QA runner'ı: TESTED; `qa:visual:db` ile gerçek screenshot koşusu tamamlandı.

## Açık sıra

1. Güvenlik başlıkları içeren build'i deploy edip kimliksiz smoke'u yeniden doğrulamak; ardından production veritabanı ve Güzel Hosting SMTP'yi doğrulamak.
2. Platform ayarları ile arşiv/katalog/özel rol/mesajlaşma migration'larını gerçek production PostgreSQL ve RLS kanıtıyla doğrulamak.
3. Performans/personel/ödeme ve canlı ortam doğrulama kapılarını tamamlamak.

## Definition of Done

Bir modül ancak normal, boş, loading, hata, yetkisiz ve eşzamanlı durumları;
server-side yetkisi; otomatik testleri; ilgili doküman kanıtı ve gerekiyorsa gerçek
ortam smoke sonucu birlikte bulunduğunda `VERIFIED` sayılır.
