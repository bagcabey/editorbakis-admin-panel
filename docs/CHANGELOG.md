# Değişiklik günlüğü

## 2026-12-24 — Tek kullanımlık davetle hesap açma ve canlı veritabanı 046

- Davet bağlantısı (`?invite=`) ayrı hesap oluşturma ekranı açıyor; `/api/auth/invitation`
  yolu daveti tüketmeden doğruluyor. Hesap oluşunca, iptal edilince veya süresi dolunca bağlantı kapanıyor.
- İptal edilmiş davetle kayıt sunucu tarafında reddediliyor (`cancelled_at is null`).
- Davet e-postası kurumsal SMTP ve Punycode alan adıyla çalışıyor; açık zemin için okunur logo eklendi.
- Girişte sunucu hatası artık "şifre hatalı" diye gösterilmiyor (`LOGIN_FAILED`).
- Canlı veritabanı 019'dan 046'ya yükseltildi. Önce mantıksal yedek alındı ve canlı verinin yerel
  kopyasında prova edildi; satır sayıları korundu, yönetici girişi canlıda doğrulandı.
- Canlıda `schema_migration` sahibi `eb_owner` olarak bulunduğu için 003'teki tasarıma göre
  `eb_migrator` yapıldı. Migration LF satır sonlu kopyadan koşulmalı; CRLF çalışma kopyası
  `MIGRATION_CHECKSUM_MISMATCH` verir.

## 2026-12-24 — Brif C: kimliksiz smoke ve yerel görsel QA kapısı

- `smoke:public` eklendi: HTTPS zorunluluğu, kök sayfa `200`/`title`, korumalı API'lerde
  kimliksiz `401`, `/api/auth/me` sınırı, güvenli hata gövdesi, hassas anahtar redaksiyonu,
  CSP/HSTS/X-Content-Type-Options/Referrer-Policy/frame-ancestors ve API `no-store` kontrolleri.
- Smoke route manifesti `src/app/api` ağacıyla kontratlandı; yeni veya kaldırılan korumalı
  ana route manifest testi olmadan geçemiyor. Hassas anahtar listesi production verifier ile
  ortak modüle taşındı.
- Next global response headers ile güvenlik başlıkları ve API `Cache-Control: no-store` kapısı
  yerel production build'e bağlandı.
- `qa:visual` eklendi: yerel PostgreSQL seed kullanıcısı, `next build` + `next start`, Playwright,
  1440/820/390 ekran görüntüleri ve yatay taşma, görünür olmayan odak, console error, 4xx/5xx
  istek ve boş düğme kontrolleri `reports/visual/<tarih>/` altına yazılıyor. Bu ortamda DB yokluğu
  nedeniyle rapor `SKIPPED/UNVERIFIED`.
- Canlı kimliksiz smoke sonucu: anonim `401` sınırı geçti; mevcut deploy CSP başlığı taşımadığı
  için güvenlik başlığı kontrolleri geçmedi. Push/deploy yapılmadı.

## 2026-12-24 — EB-005 legacy ekran temizliği

- Aktif Next route import grafiği için `route-tree.contract.test.mjs` eklendi; `/` kökünün
  `WorkspaceApp → EnhancedShell` zincirinde, `/self-service` kökünün `SelfServicePanel`
  zincirinde kaldığı ve legacy importlarının testi kırdığı kilitlendi.
- `workspace-app.tsx` içindeki aktif route ağacına bağlı olmayan `Shell`, `Home`, `LegacyHome`,
  `Works`, `Calendar` ve `Workshops` bileşenleri fiziksel olarak kaldırıldı. Payload kontratları
  aktif `Enhanced*` bileşenlerini okuyacak şekilde güncellendi.

## 2026-12-24 — EB-005 cihaz-başına tema seçicisi

- Ayarlar ekranına Açık, Koyu ve Sistem seçimi eklendi; tercih yalnızca cihazın
  `localStorage` alanında tutuluyor, backend veya migration değişmedi.
- Root layout erken script ile ilk boyamadan önce `data-theme` ve `color-scheme` uyguluyor;
  açık/koyu token kümeleri eksiksiz eşleşiyor ve koyu temel metin/durum çiftleri WCAG AA
  kontrat testiyle doğrulanıyor.
## 2026-12-24 — yazar yönetimi UI yaşam döngüsü

- Yazarlar ekranı manager-only API'ye bağlanan düzenleme drawer'ı, sürüm kontrollü PATCH,
  409 yenileme akışı, soft-archive DELETE ve ayrı idempotent restore POST eylemlerini taşıyor.
- Aktif/Arşiv/Tümü filtresi `authorFilter` URL parametresinde korunuyor; editör görünümü salt-okunur
  açıklaması ve sunucu 403 mesajı içeriyor. Hızlı çift tıklama kilitleri, `aria-busy`, Escape/focus
  geri dönüşü ve zorunlu arşiv gerekçesi dialog akışı eklendi.
- `authors-ui.contract.test.mjs` eklendi. Bu dilimin doğrulaması: 187 test / 165 başarılı /
  0 başarısız / 22 bilinçli skip; `npm run typecheck` ve `npm run next:build` başarılı.
- Production DB, gerçek browser smoke ve deploy kanıtı hâlâ UNVERIFIED.

## 2026-12-18 — özel rol izinlerinin çalışma yüzeylerine bağlanması

- `work`, `calendar` ve `workshop` listeleme/oluşturma/güncelleme/arşivleme yüzeyleri
  merkezi `requirePermission` kapısından geçiyor; özel rol izinleri artık temel
  çalışma mutasyonlarında yalnızca kaydedilmiş bir metadata değil, gerçek karar.
- İzin kapıları için kaynak sözleşmesi eklendi. Temiz yerel PostgreSQL `editorbakis_release_test_033`
  üzerinde 001–045 zinciri baştan uygulandı: 186 test / 182 başarılı / 0 başarısız / 4 bilinçli skip.
- Production Neon/Vercel DB, kimlikli deploy smoke ve gerçek SMTP teslimi hâlâ UNVERIFIED.

## 2026-12-18 — yetki ve concurrency kapanışı

- Özel rol sistemi derinleştirildi: güvenli izin allow-list'i, admin-only rol/izin CRUD'u,
  ekip projeksiyonu, davet kabulü ve üyelik ataması tenant/RLS sınırlarıyla bağlandı.
- Özel rol arşivlendiğinde yeni yetki kullanımı kapanıyor; mevcut üyelik kaydı unrelated
  güncellemelerde bozulmadan korunuyor ve istenirse temizlenebiliyor.
- Duyuru oluşturma için route-level `requirePermission` ile veritabanı RLS arasında security-
  definer köprüsü kuruldu; INSERT/RETURNING creator görünürlüğü ayrı policy ile sınırlandı.
- Takvim PATCH audit çağrısındaki action/UUID parametre sırası düzeltildi. Takvim ve atölye
  sahiplik, seri, timezone, çakışma ve idempotency entegrasyonları tekrar doğrulandı.
- Eşzamanlı admin üyelik güncellemelerinde deaktive satırların RLS okuma kaybı 045 policy ve
  optimistic-version fallback ile güvenli `MEMBER_VERSION_CONFLICT` sonucuna bağlandı.
- Yerel doğrulama: 185 test / 181 başarılı / 0 başarısız / 4 bilinçli skip; `npm run typecheck`,
  `npm run next:build` ve 001–045 migration runner başarılı. Production DB, SMTP ve deploy smoke
  hâlâ UNVERIFIED.

## 2026-12-18

- UI bakım diliminde `view` ve drawer `id` state'lerinin SSR başlangıcı deterministik hale getirildi; URL senkronu hydration sonrasına taşındı ve UI bakım kontratı eklendi. Aktif route ağacına bağlı legacy bileşenler tespit edildi; fiziksel temizlik ve tam tema seçicisi sonraki P2 adımı olarak bırakıldı.
- Bu dilimin doğrulaması: `npm test` 177 test / 156 başarılı / 0 başarısız / 21 bilinçli skip; `npm run typecheck` ve `npm run next:build` başarılı.
- Yazar API yaşam döngüsü sıkılaştırıldı: duplicate isim çakışmaları 409 olarak sınıflandırılıyor; fiziksel silme yerine version/idempotency kontrollü soft-archive DELETE, ayrı restore POST ve audit olayları eklendi; arşivli yazarlar normal PATCH ile değiştirilemiyor. Kontrat testi güncellendi; gerçek production DB/browser kanıtı UNVERIFIED.
- Arşiv/kurtarma dilimi eklendi: work ve atölye archive action'ları genel PATCH'ten ayrıldı; owner/admin yetkili, optimistic version ve idempotency kontrollü restore route'ları, ayrı audit olayları, kalıcı atölye sürümü ve 031 migration zinciri eklendi. Temiz yerel PostgreSQL kanıtı geçti; production DB kanıtı ayrıca UNVERIFIED.
- İş ve atölye listelerine arşiv filtreleri, drawer içinde sürüm durumu ve sahip/yönetici koşullu Arşivle/Arşivden geri al eylemleri eklendi; UI regresyon kontratıyla doğrulandı.
- Arşiv/kurtarma ve UI kontratları eklendi; kontrat-only koşusu `npm test` ile 167 toplam / 147 başarılı / 0 başarısız / 20 bilinçli skip olarak kaydedildi; güncel temiz yerel DB koşusu 167 toplam / 163 başarılı / 0 başarısız / 4 bilinçli skip.
- Temiz yerel `editorbakis_release_test_031` veritabanında 001–031 migration zinciri uygulandı; RLS, auth, takvim/atölye sahipliği, katalog, arşiv-kurtarma ve nested guard entegrasyonları geçti. Tam yerel koşu: 167 toplam / 163 başarılı / 0 başarısız / 4 bilinçli skip.
- Atölye HTTP smoke testine gerçek tarayıcı CSRF provenance başlıkları eklendi; hosting SMTP sağlanmadığı için davet teslimi ve bu smoke'ın mail bağımlı kısmı bilinçli olarak UNVERIFIED bırakıldı.
- Eser dosyası kapsamı kökten kapatıldı: work-file upload/metadata/download/scan route'ları ortak 403 fail-closed kapısından geçiyor, tüm upload sınıfları parse/storage/audit öncesi reddediliyor ve UI Dosyalar sekmesi kaldırıldı; kişisel/kurumsal belgeler `/api/documents` alanında tutuldu.
- Hizmet kataloğu bağımsız bir Kurum dilimine ayrıldı: aktif katalog okuma projeksiyonu korunurken CEO/baş editör için 030 migration, RLS, ekleme/düzenleme/pasifleştirme/arşivleme, optimistic concurrency, audit ve gerçek yönetim formu eklendi; editörler salt-okur kaldı.
- Katalog route/UI kontratları, typecheck ve Next production build başarılı; gerçek PostgreSQL katalog CRUD/RLS testi yerel DB portu kapalı olduğu için doğrulanamadı.
- Migration runner clean database bootstrap ve rol geçişleri düzeltildi; 001–029 zinciri checksum/idempotency ile yerel PostgreSQL’de doğrulandı.
- 029 audit context hardening ile açık audit kolonları, aktif üyelik sınırı ve payload redaksiyonu eklendi; 028 immutable bırakıldı.
- Works katalog cevabı geriye uyumlu `services` listesi taşıyor; workspace katalog görünürlüğü ve atölye öğrenci mahremiyeti sıkılaştırıldı.
- İş operasyonlarında PostgreSQL nullable outer-join kilidi düzeltildi; sahiplik kontrolü gövde doğrulamasından önceye alındı ve task concurrency fail-closed yapıldı.
- Antigravity fallback UI denetimi sonrası iş/atölye sekmelerine WAI-ARIA klavye modeli, dashboard ekip empty state’i ve semantik renk token’ı düzeltmesi eklendi.
- Yerel PostgreSQL test sonucu 155 toplam / 151 başarılı / 0 başarısız / 4 bilinçli skip; typecheck ve Next.js production build başarılı.
- Native confirm/prompt akışları erişilebilir ActionDialog/PromptDialog bileşenlerine taşındı; workspace hata ekranı sonsuz loading riskinden çıkarıldı.
- Bildirim merkezi için responsive popover yüzeyi eklendi; authenticated release smoke hassas projection alanlarına karşı fail-closed yapıldı.
- View-as grant'leri aktif üyelik, kullanıcı durumu, güncel rol ve kapsamla yeniden doğrulanıyor; iş/atölye audit yanıtları `no-store` olarak sınırlandı.
- Bildirim popover'ı gerçek etkileşim durumlarına taşındı: dış tıklama, Escape, odak geri dönüşü, retry yarış kilidi ve hata yeniden dene eylemi eklendi. Mesaj detayları ile yardım makale/talep bölümleri bağımsız loading/error/empty durumlarını yönetiyor.
- Güncel yerel doğrulama: 157 toplam / 153 başarılı / 0 başarısız / 4 bilinçli skip; typecheck, Next.js production build ve iletişim durum kontratları başarılı.
- Profil uygunlukları etiketlenebilir ve aktif/pasif yönetilebilir hâle getirildi; `24:00` bitişi, erişilebilir alan adları, sürüm/çakışma hata mesajları ve kayıt busy kilidi eklendi.
- İletişim formlarında (mesaj, yardım, duyuru, kütüphane) çift gönderim kilidi; bildirim ve duyuru okundu işlemlerinde kayıt başına busy durumu eklendi.
- EnhancedShell responsive sınırı CSS drawer ile 820 px’de hizalandı; sidebar kimliği ve `aria-controls` sözleşmesi eklendi.
- Güncel yerel doğrulama: 160 toplam / 156 başarılı / 0 başarısız / 4 bilinçli skip; typecheck, Next.js production build ve diff kontrolü başarılı.

## 2026-12-17

- `SharedCalendarView` eklendi; ortak takvim kişisel mutasyonlardan ayrıldı.
- Ortak takvim kaynak kontratı eklendi.
- Proje kapsamı, yetki, tasarım, UX/UI, bug, test ve iyileştirme dokümanları
  başlangıç kanıtlarıyla oluşturuldu.
- Strict visual QA ve resource retry davranışı mevcut testlerle doğrulandı.

## 2026-12-16

- Mürekkep Masası tasarım token'ları, uzun menü scroll/drawer ve responsive
  toolbar kuralları uygulandı.
- Gerçek logo asset'i ve profil avatar doğrulaması eklendi.
## 2026-12-17

- Kişisel takvim Ay/Hafta/Gün seçimleri gerçek responsive layout sınıflarına bağlandı; ortak takvim boş durumu SPA yönlendirmesi kullanıyor.
- Atölye izinleri sekmesine sahip editör için öğrenci, amaç, politika sürümü ve saklama tarihi ile kayıt oluşturma akışı eklendi.
- İş ve atölye denetim geçmişi için 028 güvenli audit projeksiyon migration'ı, owner/team sınırları, API route'ları ve gerçek UI sekme bağlantıları eklendi.
- Görsel sözleşme testleri genişletildi; test sonucu 146 toplam / 128 başarılı / 0 başarısız / 18 bilinçli skip.

