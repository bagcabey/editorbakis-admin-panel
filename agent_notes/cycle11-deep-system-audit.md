# Cycle 11 — Derin Sistem Denetimi ve Uygulama Brifi

Tarih: 17 Aralık 2026  
Kapsam: Editör Bakış ortak çalışma/admin paneli  
Denetim tipi: üç bağımsız, salt-okunur uzman taraması + yerel typecheck/test/build kontrolü

## 1. Karar

Sistem çekirdeği ilerlemiş durumda; ancak “tamamlandı” veya “production güvenli” denemez. Yerel doğrulama `typecheck` ve `next:build` için temiz, test matrisi 96 testte 78 pass / 0 fail / 18 skip verdi. Skip’lerin tamamı gerçek PostgreSQL, SMTP veya authenticated production UI ortamı bulunmadığı için gerçekleşti. Bu nedenle release durumu: **NO-GO — canlı kapıları açık**.

## 2. Kullanıcı gereksinimleri → mevcut kanıt → açık karar

| Kullanıcı ihtiyacı | Mevcut durum | Açık iş / kabul ölçütü |
| --- | --- | --- |
| Her editör kendi iş, takvim ve atölyesini düzenler; ekip ortak özeti görür | Owner kontrolleri, safe projection ve view-as çekirdeği var | Gerçek PostgreSQL’de iki editör/iki workspace negatif testleri; grant’in tüm resource/action uçlarına bağlanması |
| Baş yönetici gerektiğinde denetler ama kişisel veriye varsayılan erişmez | Süreli, salt-okunur, PII kapalı view-as var | Break-glass için gerekçe, MFA/step-up, süre, ikinci yönetici onayı ve audit |
| Eser bazında birden çok hizmet ve operasyon takip edilir | İş/hizmet/operasyon/takvim/task çekirdeği var | Dosya, kalite, review, revizyon ve teslim sekmelerinin gerçek UI ve güvenli mutation akışı |
| Atölye gerçek eğitim sistemi gibi çalışır | Cohort, öğrenci, oturum, yoklama, haftalık plan API çekirdeği var | Ödev, teslim, feedback, consent, incident ve hafta kapatma zincirinin API + UI’da uçtan uca bağlanması |
| Editör davet edilir, e-posta gider, başarısızlık yönetilir | Fail-closed SMTP ve teslimat alanları var | Davet listesi/iptal/resend, audit, başarısız token iptali ve gerçek SMTP smoke |
| Profil, fotoğraf ve uygunluk kişiye aittir | Owner-only avatar/profile/availability var | Fotoğrafın hero/ekip kartlarına yayılması; gerçek medya depolama/scan sınırlarının production doğrulaması |
| Takvim günlük çalışma sistemi gibi kullanılır | API’de owner/version/overlap/recurrence temelleri var | UI’da ay/hafta/gün, düzenle/sil ve seri kapsamı (only-this/following/all) |
| Yönetim paneli günlük denetim sağlar | Incident API/merkezi ve audit çekirdeği var | Timeline/evidence append-only, retention/legal hold ve raporlar |
| Tasarım renkli, canlı, masaüstü sistemi gibi ve erişilebilir olur | Marka SVG/semantic token/form durumları var | URL tabanlı navigasyon, tam sekmeler, aria/focus trap, mobil kart görünümü ve gerçek canlı UI smoke |

## 3. P0 — canlıyı bloke eden bulgular

1. `vercel.json` tüm yolları `prototype/index.html`’e rewrite ediyor. Next uygulamasının canlı giriş noktası açıkça korunmalı; eski prototip/Yayın Yolu canlıya sızmamalı.
2. Gerçek PostgreSQL/RLS ve iki kullanıcı/iki workspace izolasyonu kanıtlanmadı. Testler bağlantı yoksa skip oluyor.
3. `project_service`, `project_operation` ve `editor_task` RLS koşullarında owner/assignee kollarının workspace koşulları ayrıca doğrulanmalı.
4. Uygulama DB kullanıcısının `eb_owner` rolüne geçebilmesi kabul edilemez; migration principal ile runtime principal ayrılmalı.
5. Öğrenci `guardianRef` alanı ham metin olarak tutuluyor/döndürülebiliyor; team projection, audit, notification ve genel response’lardan redakte edilmeli.
6. Dosya→kalite→teslim zinciri güvenli biçimde tamamlanamıyor: upload/scan/download route’u yok; delivery mutation’ı version/idempotency olmadığı için kapalı.
7. Break-glass öğrenci/veli PII erişimi için gerekçe, step-up MFA, süre ve ikinci yönetici onayı yok.

## 4. P1 — günlük operasyon başlamadan kapanacak işler

- Atölye: ödev, submission, feedback, consent, incident ekranları ve route’ları; hafta kapatma önkoşulları uçtan uca.
- Atölye detay drawer’ı: Program, Oturumlar, Öğrenciler, Yoklama, Haftalık Plan, Ödev, Feedback, Consent, Olaylar, Audit.
- İş detay drawer’ı: Genel, Hizmet kapsamı, Operasyonlar, Görevler, Dosyalar, Kalite, Review/Revizyon, Teslimatlar, Audit.
- Davet kuyruğu: pending/sent/failed/expired listeleme, iptal, resend, audit; SMTP başarısızlığında token iptali veya güvenli retry.
- Üyelik/rol: askıya alma, rol değişimi, grant CRUD ve expiration/revoke.
- Bildirim merkezi ve kullanıcı tercihleri; SMTP retry kuyruğu / delivery görünürlüğü.
- Ayarlar: aktif oturum listesi, tekil/tümü logout, rol/suspension sonrası session invalidation, güvenlik ve retention ayarları.
- Takvim: etkinlik düzenleme/silme, month/week/day, recurrence kapsamı ve mobil akış.
- Incident timeline/evidence append-only; düzeltmeler yeni olay olarak eklenmeli.
- Login için IP+hesap rate limit; CSRF origin/token kontrolü.

## 5. P2 — verimlilik ve ölçek

- URL tabanlı navigation/deep-link/back-forward; admin-only denetim merkezi.
- Global arama, filtreler, kayıtlı görünümler.
- SLA, gecikme, kapasite ve atölye devamlılık raporları.
- Mobil 320/375/768/1280 görünüm; tabloların erişilebilir kompakt karta dönüşmesi.
- `aria-current`, `aria-live`, `role=tab`, `aria-selected`, `aria-controls`, `aria-modal`, Escape ve focus geri dönüşü.
- Sabit tarih, ölü LegacyHome ve Unicode ikon kalıntıları temizliği.
- Profil fotoğrafının hero/team card bileşenlerine yayılması.

## 6. Beş uygulama dilimi ve çakışmasız yazma kapsamı

### A — Güvenlik, veri izolasyonu ve release temeli

Yazma alanı: yeni migration dosyaları `backend/009_security_hardening.sql` ve testleri; `backend/src/db.ts`, güvenlik yardımcıları ve yalnız güvenlik testleri. Çapraz workspace RLS, runtime/migrator role ayrımı, guardian redaction, append-only incident, CSRF/rate-limit ve break-glass sözleşmesini uygular. Mevcut feature UI dosyalarına dokunmaz.

### B — Editoryal zincir

Yazma alanı: `backend/src/app/api/works/**`, `backend/010_editorial_chain.sql`, editorial contract/integration testleri. Dosya upload/scan/download, quality, review/revision/delivery version/idempotency ve audit akışını tamamlar. Workshop/team/UI dosyalarına dokunmaz.

### C — Atölye yaşam döngüsü

Yazma alanı: `backend/src/app/api/workshops/**`, `backend/011_workshop_lifecycle.sql`, workshop contract/integration testleri. Sessions/attendance/plans üstüne homework/submission/feedback/consent/incidents ve kapatma kurallarını bağlar. Team, works ve ana UI dosyalarına dokunmaz; UI sözleşmesini raporlar.

### D — Ekip, davet, bildirim, ayarlar ve yönetici işlemleri

Yazma alanı: `backend/src/app/api/team/**`, yeni `backend/src/app/api/notifications/**`, `backend/src/app/api/settings/**`, `backend/012_admin_operations.sql`, ilgili auth/session testleri. Davet kuyruğu/iptal/resend, üyelik/rol/grant, bildirim, session yönetimi ve ayar sözleşmesini tamamlar. Ana UI’ya dokunmaz; UI veri sözleşmesini raporlar.

### E — UI, IA, responsive ve yayın QA

Yazma alanı: `backend/src/app/workspace-app.tsx`, `backend/src/app/globals.css`, `backend/src/app/icons.tsx`, `vercel.json`, UI contract/QA testleri. URL navigation, gerçek sekmeler, edit/delete kontrolleri, erişilebilir dialog/tabs, mobil görünüm ve Next canlı giriş noktasını tamamlar. API migration dosyalarına dokunmaz.

## 7. Ortak kabul testleri

1. `npm run typecheck`, `npm test`, `npm run next:build` temiz.
2. PostgreSQL bağlantısı ile hiçbir P0 izolasyon testi skip olmadan geçer.
3. İki workspace’e ortak kullanıcı diğer workspace’in iş/operasyon/görev/öğrenci detayını okuyamaz veya yazamaz.
4. Admin view-as actor’ı değiştirmez, PII redacted’dır, süreli ve revoke edilebilirdir.
5. Davet success/fail/retry/cancel/expired akışları audit ve SMTP delivery state ile görünür.
6. Atölye: öğrenci→oturum→yoklama→ödev→submission→feedback→hafta kapatma zinciri çalışır; eksik önkoşul 409’dur.
7. İş: dosya→scan→quality→review/revision→delivery zinciri quality olmadan teslim edilemez; mutation’lar version/idempotency/audit taşır.
8. UI 320, 375, 768, 1280 px; yatay taşma, hydration/console hatası yok.
9. Dialog ve tabs klavye, Escape, focus trap/restore ve ARIA sözleşmesini geçer.
10. Canlı kök `/` Next shell, `/api/workspace` anonim 401, authenticated smoke güvenli projection verir; prototip rewrite edilmez.

## 8. Release kapısı

Gerçek production DB migration checksum, ayrı runtime/migrator principal, SMTP secret ve authenticated UI smoke kanıtı gelmeden durum **NO-GO** kalır. Bu rapor tamamlanacak işlerin ana kaydıdır; ajanların kod çıktıları bu maddelere göre denetlenir.

## 9. Cycle 12 denetim ekleri

İkinci bağımsız denetim turunda typecheck/build temiz olsa da aşağıdaki gerçek açıklar bulundu:

- Runtime/trusted DB role ayrımı env düzeyinde var; runtime principal’ın `SET ROLE eb_owner` yapamadığı production’da kanıtlanmadı.
- CSRF ve rate-limit yardımcıları mevcut fakat mutation/login route’larına bağlanmamış.
- Break-glass yalnız helper/SQL seviyesinde; gerçek PII tüketim route’u, MFA ve ikinci yönetici onayı yok.
- Grant API action sözleşmesi workshop action’larıyla uyuşmuyor; genel `read` öğrenci hassas verisi için kullanılmamalı.
- Görev endpoint’i cookie/session hattından ayrı OIDC/Pool kullanıyor.
- Dosya endpoint’i byte/storage işletmiyor; download bilinçli fail-closed, scan sonucu istemci beyanına güvenmemeli.
- `010_editorial_chain.sql` kendi transaction’ını açıyor; migration runner transaction modeliyle uyumu ayrıca güvenceye alınmalı.
- Consent route/UI yok; homework submission fileVersion aynı workspace/scan ile doğrulanmıyor; attendance `xmin` yerine kalıcı version taşımalı.
- Workshop session read grant/safe projection kullanmıyor; incident status geçişleri state machine olmadan serbest.
- UI hâlâ iş/atölye yaşam döngülerini, davet kuyruğunu, bildirimleri ve ayar/session API’lerini bağlamıyor.

Cycle 12 kabul ölçütü: Bu maddelerden biri gerçek kod/test kanıtı olmadan kapatılmış sayılmaz; production DB/SMTP/authenticated UI kapıları ayrıca NO-GO olarak kalır.
