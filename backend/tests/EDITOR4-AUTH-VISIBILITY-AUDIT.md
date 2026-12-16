# Editör 4 — auth/RLS ve gerçek kullanıcı akışı denetimi

Denetim kapsamı: giriş, profil, ekip daveti, yetki görünürlüğü, ortak özet,
hata durumları, SMTP daveti, token/özel veri sızıntısı ve temel kullanılabilirlik.
Bu denetim kapsamında yalnız ekip daveti route/UI ve legacy compatibility route’u
patch’lendi; SMTP secret ve migration dosyalarına dokunulmadı. Kanıt kapısı:
`editor4.auth-visibility.audit.contract.test.mjs`.

## Akış kanıtları

| Akış | Sonuç | Kanıt |
|---|---|---|
| Giriş / çıkış | PASS | `src/auth.ts:280-298` cookie `HttpOnly`, `SameSite=Lax`, production’da `Secure`, `no-store`; logout session’ı revoke ediyor. |
| Davetli kayıt | PASS | `src/auth.ts:350-390` token hash + normalize edilmiş e-posta + expiry + `accepted_at is null` ile eşleştiriyor; kabul transaction içinde tek kullanımlı. |
| Profilim | PASS | `src/app/api/profile/route.ts:129-139,178-236` yalnız oturum kullanıcısının profilini okuyor/yazıyor; alan ve optimistic-version kontrolü var. |
| Ortak ekip özeti | PASS | `004_identity_profiles.sql:1351-1369` yalnız ad/rol/durum/sayaçları yayıyor; bio, e-posta, availability ve öğrenci ayrıntıları view’a alınmıyor. |
| Takvim/atölye ortak görünümü | PASS | `004_identity_profiles.sql:1404-1453` başlık, açıklama, konum, owner id ve öğrenci ayrıntılarını sahip olmayan kullanıcı için redakte ediyor. |
| SMTP hata davranışı | PASS | `src/email.ts:59-113` eksik/geçersiz SMTP ayarında fail-closed; TLS 1.2 ve sertifika doğrulaması zorunlu; ham hata kullanıcıya dönmüyor. |
| UI hata/boş durumları | PASS / kısmi | Login, profil, takvim, işler ve atölyeler için form/error/empty görünümleri var. Davet başarısızlığında UI güvenli hata kodunu gösteriyor; ayrıntılı retry/outbox UX’i yok. |

## Üretim riski bulguları

### P1 — Koordinatör rol atamasıyla yönetici yetkisi verebiliyordu — FIXED

Kanıt:

- `src/app/api/team/invitations/route.ts:13,17` koordinatörün davet açmasına izin
  veriyor ve gelen `admin` rolünü kabul ediyor.
- `src/app/api/team/route.ts:24,29,35-38` aynı yetkiyle doğrudan aktif kullanıcı,
  parola ve membership oluşturuyor.
- `004_identity_profiles.sql:607-639,719-734` koordinatörü membership/app-user/
  invitation yöneticisi olarak kabul ediyor; hedef rolün `admin` olmasını
  sınırlamıyor.

Etki: Koordinatör, yönetici yetkisine sahip yeni hesap üretebiliyordu. Bu iş
biçimi privilege escalation’dı.

Uygulanan çözüm: `admin` hedef rolü yalnız mevcut admin için server-side kabul
ediliyor; legacy `/api/team` POST artık davet route’una compatibility alias olarak
bağlanıyor. Negatif kontrat testi koordinatör→admin guard’ını ve doğrudan
`app_user`/membership/profile insert’lerinin kaldırıldığını doğruluyor. Gerçek
PostgreSQL iki-kullanıcı `403` kanıtı için integration fixture ayrıca çalıştırılmalı.

### P1 — Ham davet token’ı API cevabı ve UI DOM’undan geçiyordu — FIXED

Kanıt:

- Token yalnız server-side e-posta gövdesine veriliyor; başarılı 201 JSON cevabı
  `email`, `role`, `emailSent` ve `deliveryStatus` taşıyor.
- UI yalnız teslimat başarı mesajını gösteriyor; raw URL state, DOM veya clipboard’a
  alınmıyor.

Kök çözüm uygulandı. E-posta gövdesi server-side kalıyor.

### P1/P2 — Eski `/api/team` POST davetli kayıt güvenliğini bypass ediyordu — FIXED

Uygulama öncesi kanıt: `src/app/api/team/route.ts:21-42` yönetici/koordinatör
isteğiyle e-posta doğrulaması olmadan `active` kullanıcı, parola hash’i ve
membership oluşturuyordu. Yeni UI zaten `/api/team/invitations` kullanıyordu.

Uygulanan çözüm: Route, eski payload’dan yalnız e-posta/rol alanlarını alıp
`/api/team/invitations` route’una yönlendiriyor; parola ve displayName artık
hesap oluşturma için kullanılmıyor. Aktivasyon `registerWithInvitation` ile tek.

### P2 — Takvim bağlantısı aynı workspace içindeki başka editörün işine bağlanabiliyor

Kanıt: `src/app/api/calendar/route.ts:112-117,180-187` `projectId` için yalnız
workspace üyeliğini kontrol ediyor. `004_identity_profiles.sql:224-240,738-758`
`calendar_context_valid` da owner/assignee kontrolü yapmadan aynı workspace
bağını kabul ediyor.

Etki: İçerik cevaptan redakte edilse bile editör kendi takvim kaydını başka
editörün project/project-operation kaydına iliştirebilir; bütünlük ve metadata
izolasyonu bozulur.

Kök çözüm: linked resource için owner/primary-editor/explicit grant kontrolü
eklemek veya editör endpoint’inde bu bağlantıyı kaldırmak. Cross-editor UUID
negatif testi zorunlu.

### P2 — Davet teslimatı migration’a sıkı bağlı; deploy sırası hatası 500/tekrar doğurur

Kanıt: route `delivery_status`, `delivery_attempts`, `provider_message_id` ve
diğer kolonları kullanıyor (`src/app/api/team/invitations/route.ts:39-56`);
kolonlar `005_invitation_delivery.sql:8-16` ile geliyor. Migration runner sıralı
olsa da source deploy’u migration’dan önce yapılırsa e-posta gönderildikten sonra
durum yazımı patlayabilir; kullanıcı tekrar deneyince duplicate davet oluşabilir.

Kök çözüm: Production release gate’inde önce migration, sonra source deploy ve
post-deploy invite smoke testi; uzun vadede transactional outbox/idempotent
delivery worker.

### P2 — Ekip kartı e-posta alanı kullanılabilirlik sözleşmesiyle uyuşmuyor

`workspace-app.tsx:9,255` `Member.email` gösteriyor; `workspace_team_summary`
ve `/api/workspace` (`004_identity_profiles.sql:1351-1369`,
`src/app/api/workspace/route.ts:60-65`) e-posta döndürmüyor. Sonuç: kartta boş
e-posta alanı. Bu, gizlilik açısından güvenli ama gerçek kullanıcı için yanıltıcı
ve davet/iletişim akışını eksik bırakıyor. Kök çözüm: ya UI alanını kaldırmak ya
da e-postayı açık bir ürün kararı ve privacy sınıfıyla ayrı, sınırlı bir manager
projection’da sağlamak.

## Açık testler

`editor4.auth-visibility.audit.contract.test.mjs` içinde bir açık TODO kapısı var:

1. cross-editor linked calendar resource.

PostgreSQL integration kanıtı için
`EDITORBAKIS_DATABASE_URL` ve `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1`
gereklidir; bağlantı yoksa testlerin skip olması üretim kanıtı sayılmaz.
