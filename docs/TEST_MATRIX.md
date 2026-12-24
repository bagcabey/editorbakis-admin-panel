# Test matrisi

| Alan | Test | Son durum |
|---|---|---|
| Domain/route/frontend kontratları | `npm test` | TESTED: 203 test, 181 başarılı, 0 başarısız, 22 bilinçli skip; public smoke route manifesti, yazar UI, work-file, arşiv/kurtarma, özel rol, UI bakım ve concurrency kontratları dahil |
| Tek komut gerçek PostgreSQL hattı | `cd backend && npm run test:db` | TESTED: benzersiz geçici DB, 001–046 migration, 203 test / 199 başarılı / 0 başarısız / 4 ortam skip'i; koşu sonunda otomatik temizlik |
| Domain/route/frontend kontratları | `npm test` | TESTED: 200 test, 178 başarılı, 0 başarısız, 22 bilinçli skip; Brif F ayar/oturum, archive/restore, katalog, yazar UI, work-file, özel rol, UI bakım ve concurrency kontratları dahil |
| Tek komut gerçek PostgreSQL hattı | `cd backend && npm run test:db` | TESTED: benzersiz geçici DB, 001–045 migration, 200 test / 196 başarılı / 0 başarısız / 4 ortam skip'i; arşiv/restore ve katalog idempotency/RLS dahil, koşu sonunda otomatik temizlik |
| Yerel artık test DB temizliği | `cd backend && npm run test:db:temizle [-- --evet]` | TESTED: `editorbakis_` öneki listeleniyor, `editorbakis_test` korunuyor, düşürme yalnız `--evet` ile yapılabiliyor |
| TypeScript/domain build | `npm run build` | TESTED |
| Next.js production build | `npm run next:build` | TESTED |
| UI visual contracts | `tests/visual-qa.contract.test.mjs` | TESTED |
| İş/atölye audit geçmişi | güvenli migration + route + UI kontratları | TESTED; 001–046 yerel migration ve audit güvenlik testleri geçti |
| RBAC ve sahiplik | kaynak + route kontratları | TESTED; yerel PostgreSQL ve RLS senaryoları geçti |
| PostgreSQL RLS/optimistic concurrency | gerçek PostgreSQL senaryoları | TESTED local: 001–046 migration zinciri, RLS, trusted audit, auth, sahiplik, özel rol ve concurrency geçti; production DB UNVERIFIED |
| SMTP davet teslimi | hosting SMTP entegrasyonu | UNVERIFIED: SMTP env yok |
| Canlı deploy unauth/auth smoke | `EDITORBAKIS_SMOKE_URL` + authenticated smoke env | UNVERIFIED: public smoke çalıştı; bearer token ile authenticated projection bu koşuda çalıştırılmadı |
| Kimliksiz canlı smoke | `npm run smoke:public` | TESTED: 16 PASS; UNVERIFIED/FAIL: canlı deployda 15 güvenlik başlığı/cache kontrolü CSP başlığı eksikliği nedeniyle başarısız |
| Responsive gerçek tarayıcı | `npm run qa:visual:db` | TESTED local: taze DB + 4 rol hesabı + 534 koşul, 534/534 PASS ve 534 screenshot; production browser UNVERIFIED |
| Native dialog, release projection ve iletişim durumları | `visual-qa.contract.test.mjs`, `release-smoke.mjs` | TESTED: Action/Prompt dialog, hassas response reddi, bildirim focus/dış tıklama/retry, mesaj ve yardım bağımsız durumları |
| İletişim formu yarışları | `visual-qa.contract.test.mjs` | TESTED: mesaj/yardım/duyuru/kütüphane oluşturma busy kilitleri ve bildirim/duyuru okundu kilitleri |
| Profil uygunluk ve responsive shell | `visual-qa.contract.test.mjs`, PostgreSQL profile testleri | TESTED: etiket/aktif-pasif/24:00/versiyon hata sözleşmesi ve 820 px drawer sınırı |
| Hizmet kataloğu yönetimi | `catalog-management.contract.test.mjs`, `catalog-management.integration.mjs` | TESTED local: route/RLS/migration/UI ve yönetici CRUD/editör salt-okur senaryosu geçti; production DB UNVERIFIED |
| Arşiv/kurtarma | `archive-recovery.contract.test.mjs`, `archive-recovery.integration.mjs`, `ui-regression.matrix.test.mjs` | TESTED local: action route, owner/admin, optimistic version, idempotency, audit, migration, nested guard ve iş/atölye filtre-drawer UI sözleşmeleri geçti; production DB/browser UNVERIFIED |
| Brif F ayar/arşiv yüzeyi | `platform-settings-archive-ui.contract.test.mjs` | TESTED contract: settings + session route envanteri, CEO/owner RBAC, iş/atölye/yazar/katalog archive/restore UI, idempotency, busy/aria-busy, 409 yenileme ve 403 açıklaması |
| Yazar yönetimi UI yaşam döngüsü | `authors-ui.contract.test.mjs`, `authors-tasks.contract.test.mjs` | TESTED contract: PATCH version, DELETE/restore idempotency, 409/403, zorunlu arşiv gerekçesi, Aktif/Arşiv/Tümü URL filtresi, busy/focus/aria-busy akışları; production DB/browser UNVERIFIED |
| Özel rol ve yetki ataması | `custom-roles.contract.test.mjs`, `custom-role-assignment.integration.mjs`, `role-authority.contract.test.mjs` | TESTED local: CRUD, izin allow-list'i, davet/üyelik bağlama, arşiv, tenant sınırı, RLS duyuru yazımı, temel iş/takvim/atölye route permission kapıları ve stale-version geçti |
| Üyelik admin yarışları | `team-membership.authority.integration.mjs` | TESTED local: beş ardışık koşuda eşzamanlı karar sonucu `[200, 409]`; deactivation sonrası yanlış 404 kapatıldı |
| Tek kullanımlık davetle hesap açma | `auth.multiuser.integration.mjs`, `email.delivery.test.mjs` | TESTED local: davet doğrulama, hesap açma, ikinci kullanım/iptal/süre reddi ve kurumsal SMTP ile uçtan uca deneme geçti; `test:db` 206 geçti, 0 kaldı, 4 atlandı. Canlı yayında UNVERIFIED |
| UI SSR/legacy route sınırı | `ui-maintenance.contract.test.mjs` | TESTED: URL state sabit SSR başlangıcından hydration sonrası senkronlanıyor; legacy ekranlar aktif route ağacında çağrılmıyor |

Skip sayısı başarı olarak sayılmaz. DB'siz `npm test` içindeki 22 skip gerçek PostgreSQL,
SMTP, authenticated deploy projection ve workshop HTTP smoke için gerekli ortam değişkenleri
verilmediği için bilinçli atlandı. `npm run test:db` ile DB gerektirenler açıldı; kalan 4 skip
UI URL, deploy/auth smoke ve workshop dış yönetici kimliği gerektiren ortamlardır.
