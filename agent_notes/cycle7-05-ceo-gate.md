# Editör Bakış — Cycle 7 CEO / Mimari Release Gate

**Denetçi:** 17 yıllık yüksek ölçekli şirket CEO’su ve yazılım/mimari mühendisi perspektifi  
**Tarih:** 16 Aralık 2026  
**Kapsam:** Güncel proje dokümanları, Cycle 6 raporları, frontend, backend, SQL migration taslakları, testler, typecheck ve Next build kanıtları.  
**Kod değişikliği:** Yapılmadı. Bu dosya yalnızca release gate raporudur.

## 1. CEO kararı

## VETO — NO-GO

Bu sistem gerçek editör ekibinin bir hafta boyunca güvenli ve kesintisiz kullanabileceği üretim sistemi değildir. Görsel prototip belirgin biçimde güçlenmiş, ilk `EditorTask` domain dilimi ve atölye saf-domain sözleşmesi oluşmuş; fakat bunlar birlikte çalışan, kalıcı, yetkili ve denetlenebilir bir ürün değildir.

Canlıya çıkış şu nedenlerle yasaktır:

- Frontend hâlâ fixture/in-memory state kullanıyor; yenileme, başka oturum veya başka kullanıcı için kanonik veri garantisi yok.
- Backend’de yalnız sınırlı `EditorTask` Route Handler’ı var. İş/eser, dosya sürümü, kalite, bağımsız review, revizyon, teslim, atölye ve takvim uçtan uca bağlı değil.
- PostgreSQL migration’ları uygulanmış değil; gerçek PostgreSQL release gate’i ortam olmadığı için skip ediliyor.
- SQL’de RLS, `FORCE ROW LEVEL SECURITY`, trusted context veya audit append function uygulanmış değil.
- `003_security_enforcement.sql`, `eb_app` rolüne doğrudan `audit_event` INSERT yetkisi veriyor; bu, tasarlanan trusted audit sınırıyla çelişiyor.
- Güncel `npm test` sonucu **27 test: 26 pass, 0 fail, 1 skip**. Tek skip gerçek PostgreSQL release gate’idir; test paketi domain/static kapsamda yeşildir, production güvenlik kapısı değildir.

Gerçek çocuk/öğrenci, veli, manuscript, müşteri veya finans verisi bu sürüme yüklenmemelidir.

## 2. İncelenen kanıt kümesi

İncelenen ana kaynaklar:

- `PROJE-NOTLARI.md`, `SISTEM-PLANI.md`, `DERIN-ARASTIRMA-RAPORU.md`, `MVP-TASARIMI.md`
- `SISTEM-TASARIM-BRIFI.md`, `UI-UX-KONTROL-SISTEMI.md`, `UI-UX-TASARIM-STANDARTLARI.md`
- `P0-KARAR-KAYDI.md`, `TEKNIK-MIMARI-KARAR-KAYDI.md`, `DENETIM-DONGUSU.md`, `AGENT-SENTEZ-RAPORU.md`
- Cycle 5 güvenlik/frontend raporları ve Cycle 6 atölye, reviewer, operasyon ve RLS gate raporları
- `backend/README.md`, `POLICY-SPEC.md`, `OIDC-SESSION-CONTRACT.md`, `WORKSHOP-CALENDAR-SLICE-CONTRACT.md`
- `backend/001_core.sql`, `002_calendar_workshop_delivery.sql`, `003_security_enforcement.sql`
- Backend `src/`, migration runner, testler ve Next Route Handler
- `prototype/index.html` ve yerel `4173` frontend / `4174` backend HTTP yüzleri

### Çalıştırılan son kontroller

| Kontrol | Sonuç | Yorum |
|---|---:|---|
| `npm run typecheck` | PASS | Tip kontrolü geçiyor; üretim entegrasyonu kanıtı değil |
| `npm run next:build` | PASS | Yalnız `/api/editor-tasks/[taskId]` dinamik route’u derleniyor |
| `npm test` | PASS (domain/static) | 26 geçiş, 0 hata, 1 PostgreSQL gate skip |
| `GET http://127.0.0.1:4173/` | 200 | Statik prototip sunucusu ayakta |
| `GET http://127.0.0.1:4174/` | 200 | Next kabuğu ayakta |
| PostgreSQL integration | SKIP | `EDITORBAKIS_DATABASE_URL` yok; gerçek DB kanıtı yok |

Statik migration beklentisi düzeltildi ve test paketi yeşile döndü. PostgreSQL kapısının skip edilmesi yine de gerçek güvenlik kapısının açılmadığı anlamına gelir; `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1` ile CI’da DB yokluğu başarısızlık olmalıdır.

## 3. Kanıt ile varsayım ayrımı

### Doğrudan kanıtlananlar

- `backend/README.md` migration’ların henüz veritabanına uygulanmadığını açıkça söylüyor.
- `backend/003_security_enforcement.sql:19-22` doğrudan audit INSERT yetkileri veriyor; `CREATE POLICY`, RLS enable/force, trusted context setter ve append function içermiyor.
- `backend/src/postgres-repository.ts:139` audit’i doğrudan `audit_event` tablosuna INSERT ediyor.
- `prototype/index.html:516` kullanıcıyı sabit `Ömer B. / Yönetici` olarak tanımlıyor.
- `prototype/index.html:531` işleri fixture olarak tutuyor; `:846` yeni işi `Date.now()` ile yalnız tarayıcı state’ine ekliyor.
- `prototype/index.html:627-632` iş detayını düz `job.items` listesi, genel checkbox ve tek progress yüzeyi olarak render ediyor; `FileVersion`, `QualityCheck`, `Review`, `RevisionRound` ve `DeliveryEvent` zinciri yok.
- `prototype/index.html:645` ve `:650` takvim hafta/ay state’ini render ediyor; buna karşılık `＋ Etkinlik ekle` butonu backend mutation veya event detail akışına bağlı değil.
- `backend/src/app/api/editor-tasks/[taskId]/route.ts` yalnız `EditorTask` GET/PATCH/transition route’larını açıyor.
- `backend/src/workshop-policy.ts` saf domain state üzerinde çalışıyor; Route Handler, PostgreSQL repository, OIDC ve gerçek audit sınırıyla bağlı değil.
- Cycle 6 tester raporları owner atölye route’u, dosya/kalite/review/teslim kapıları, takvim mutation’ı, mobil operasyon ve server-side policy’nin kanıtlanmadığını söylüyor.
- Son test paketi 26 geçiş, 0 hata ve 1 PostgreSQL skip ile tamamlanıyor; domain/static kapsamı yeşil olsa da gerçek DB güvenliği kanıtlanmadığı için “release hazır” iddiası doğrulanamaz.

### Henüz varsayım / karar olarak kilitlenmesi gerekenler

- Gerçek OIDC sağlayıcısı, domain/tenant sayısı ve workspace seçme UX’i.
- Dosya depolama, virüs tarama, signed URL, maksimum dosya boyutu ve dosya saklama süresi.
- RPO/RTO hedefi, yedekleme sağlayıcısı ve felaket kurtarma sorumlusu.
- Admin break-glass yetkisinin hangi veri sınıflarında ve hangi süreyle kullanılacağı.
- Çocuk/veli verisi için hukuki saklama, silme ve legal-hold prosedürü.
- Gerçek kullanıcı sayısı, eşzamanlı kullanım seviyesi ve pilot kabul metriği.

Bu belirsizlikler ürün kararlarıdır; ancak mevcut NO-GO hükmünün nedeni değildir. Mevcut kanıtlar, bu kararlar kesinleşse bile sistemin henüz üretim güvenliği ve operasyon yeterliliğinde olmadığını gösteriyor.

## 4. Gerçek ekip bir hafta kullanırsa nerede takılır?

### Editör

Editör kendi görevinin progress/not alanını saf domain diliminde güncelleyebilir; fakat işi eser → hizmet → operasyon → görev zincirinde açamaz. Dosyanın hangi sürümünü işlediğini, temiz tarama durumunu veya teslim için seçilen çıktıyı kanıtlayamaz. Yenileme sonrası local değişikliklerin kalacağı garanti edilmez.

### Baş editör / bağımsız reviewer

“Kontrolde” etiketi gerçek review kaydı değildir. Reviewer ataması, separation-of-duty, seçilmiş `FileVersion`, quality checklist, karar notu, `changes_requested` sonrası revizyon turu ve onaylı teslim sürümü yoktur. Baş editör teslim kararını güvenilir biçimde veremez.

### Atölye editörü

Mevcut ekran çoğunlukla güvenli ekip özetidir. Kohort sahibi kendi kohortunu açıp haftalık plan, oturum, öğrenci, yoklama, ödev, feedback, consent ve kapanış akışını canlı veriyle yürütemez. Öğrenci/veli hassasiyetinin backend response, notification, export ve audit düzeyinde korunması kanıtlanmamıştır.

### Operasyon koordinatörü

Takvimin hafta/ay görünümü ve tarih gezinmesi kaynakta state’e bağlanmış olsa da event oluşturma, event detail, çakışma, saat dilimi, reschedule scope ve version conflict akışı yoktur. İş tablosunda sıralama, gerçek backend filtreleme ve loading/error/409 yüzleri de tamamlanmamıştır.

### Yönetici / CEO

Hangi kullanıcının hangi workspace ve veri sınıfına eriştiği DB seviyesinde zorlanmıyor. Audit actor/workspace bilgisinin client veya app rolü tarafından spoof edilemeyeceği kanıtlanmıyor. Backup/restore, retention, alarm, incident ve gerçek DB saldırı testleri yoktur. Bir olaydan sonra “kim, neyi, hangi yetkiyle, hangi önceki sürümden hangi sonraki sürüme değiştirdi?” sorusuna üretim kanıtı verilemez.

## 5. P0 — üretime çıkışı yasaklayan açıklar

| Sıra | P0 açık | Kapanış kanıtı |
|---:|---|---|
| P0-1 | Gerçek kalıcı veri ve API dikey dilimi yok | UI → Route Handler → policy → PostgreSQL transaction → audit → refresh akışı çalışan test |
| P0-2 | Tenant izolasyonu ve trusted context yok | Tüm tenant tablolarında RLS + FORCE RLS, runtime rolü owner/BYPASSRLS değil, spoof negatif testleri |
| P0-3 | Audit sınırı yanlış | `eb_app` doğrudan audit DML alamaz; `SECURITY DEFINER` append function, redaction, allowed/denied, rollback ve permission testleri |
| P0-4 | Editoryal kanonik zincir yok | `ProjectService → Operation → Task → FileVersion → QualityCheck → Review → RevisionRound → DeliveryEvent` server-side geçiş kapıları |
| P0-5 | Atölye hassas veri ve owner akışı yok | Gerçek workshop route/policy/projection; owner pozitif, başka owner/cross-workspace/expired grant negatif testleri |
| P0-6 | Dosya güvenliği yok | Upload/scan/immutable version/signed access/retention; clean olmayan dosya review veya delivery’ye giremez |
| P0-7 | Kimlik kanıtı üretim seviyesinde değil | Gerçek OIDC issuer/JWKS + aktif DB membership + workspace context + token spoof negatif testleri |
| P0-8 | CI release paketi kırık | Tüm testler yeşil; PostgreSQL testi skip edilemez; temiz DB fixture’ı zorunlu |

## 6. P1 — P0 kapanınca sırasıyla kapanacaklar

1. Takvim event oluşturma/detail, IANA timezone, half-open overlap, yalnız bu oturum / bu ve sonrakiler reschedule ve redakte conflict mesajı.
2. İş listesinde teslim/öncelik/durum/sorumlu sıralaması; server-side filtre, pagination ve yoğun veri performansı.
3. Frontend’i gerçek DTO, `allowedActions`, `visibleFields`, `version` ve `ETag/If-Match` ile bağlama; local mock mutation’larını kaldırma.
4. Her route ve alt panel için `loading`, `empty`, `error`, `401`, `403`, `404`, `409`, validation ve retry state’i.
5. Reviewer atama, quality checklist, DoR/DoD, bağımlılık grafiği ve hizmet kataloğu snapshot/version akışı.
6. 390×844 ve tablet gerçek emülasyonu; focus trap/restore, mobil takvim agenda görünümü, tablo taşması ve klavye akışları.
7. Notification/outbox idempotency, correlation ID, structured logging, alert sahibi ve audit sorgu görünümü.
8. Backup/restore tatbikatı, RPO/RTO, retention/legal hold, silme kanıtı ve pilot/rollback runbook’u.

## 7. Zorunlu kapanış sırası

### Faz 0 — Sözleşme ve kırmızı testler

Önce mevcut test hatasını kapatın; domain enum/transition, DTO, field whitelist, `allowedActions`, redaction, version, audit ve error sözleşmelerini tek kaynakta dondurun. Testi gevşeterek yeşile çevirmek kabul edilmez.

### Faz 1 — DB güvenlik omurgası

İzole gerçek PostgreSQL fixture’ı kurun. Role ownership, `NOBYPASSRLS`, default privilege, RLS/Force RLS, workspace/ancestor consistency, trusted context ve append-only audit function’ı uygulayın. İki workspace, iki kullanıcı, pool reuse, raw GUC spoof, missing context, audit failure rollback, concurrent version ve restore testlerini CI’da zorunlu yapın.

### Faz 2 — Kimlik ve ilk kalıcı dikey dilim

Gerçek OIDC + DB membership ile tek workspace context oluşturun. Önce tek bir editoryal işi tam zincirden geçirin: kabul edilmiş hizmet snapshot’ı, operasyon, görev, dosya sürümü, kalite, bağımsız review, revizyon ve teslim. Her mutation aynı transaction’da audit’lenmeli ve yenileme sonrası aynı projection dönmelidir.

### Faz 3 — Atölye ve takvim dikey dilimi

Kohort owner route’u, haftalık plan, session, attendance, homework, feedback, consent/retention ve calendar reschedule aynı policy sınırında bağlanmalı. Team projection hiçbir hassas alanı üretmemeli; owner ve explicit grant akışları gerçek DB’de negatif test edilmelidir.

### Faz 4 — Frontend üretim bağlantısı

Mock state kaldırılmalı. Tüm liste/detail/mutation yüzleri gerçek API’ye bağlanmalı; loading/error/permission/conflict/unsaved durumları görünür olmalı. Masaüstü, 390 px mobil ve klavye persona testleri aynı release fixture’ında koşmalıdır.

### Faz 5 — Operasyonel hazırlık ve kontrollü pilot

Backup/restore, monitoring, incident response, retention/legal hold, secret rotation, RPO/RTO ve rollback runbook’u prova edilmeden gerçek veriyle pilot açılmaz. Pilot yalnız sentetik veya açıkça onaylanmış düşük riskli veriyle başlar; dört persona bir hafta senaryosunu tamamlamadan genel kullanıma geçilmez.

## 8. CEO veto release gate — 10 maddelik acceptance checklist

Her madde için yalnız çalışan kod değil, test çıktısı ve kanıt linki gerekir. Bir madde kırmızıysa release kararı otomatik **NO-GO**’dur.

- [ ] **Kimlik ve workspace:** Gerçek OIDC/JWKS doğrulaması, aktif kullanıcı ve güncel membership; token içindeki sahte rol/workspace dikkate alınmıyor; workspace context tek transaction’da sabit.
- [ ] **Migration ve veritabanı:** Temiz PostgreSQL’de tüm migration’lar sırayla çalışıyor; checksum/order/lock/rollback geçiyor; `schema_migration` ve restore sonrası şema doğrulanıyor.
- [ ] **Tenant izolasyonu:** Tüm doğrudan ve ancestor bağlı tablolarda RLS + FORCE RLS var; runtime tablo sahibi veya `BYPASSRLS` değil; iki workspace çapraz okuma/yazma testleri geçiyor.
- [ ] **Trusted audit:** App rolünde audit tablo DML’i yok; yalnız güvenli append function çalışıyor; actor/workspace/clock DB güven sınırından geliyor; audit hatası domain mutation’ını rollback ediyor.
- [ ] **Editoryal zincir:** Çoklu hizmetli sentetik bir eser, service → operation → task → file version → quality → independent review → revision → delivery zincirini server-side gate’lerle tamamlıyor; üretici kendini reviewer yapamıyor.
- [ ] **Atölye gizliliği:** Owner kendi cohort/week/session/attendance/homework/feedback akışını tamamlıyor; diğer editör/admin yalnız izinli projection görüyor; hassas alan response, DOM, a11y, notification, export ve audit preview’a sızmıyor.
- [ ] **Takvim doğruluğu:** IANA timezone, UTC transport, overlap/conflict, version conflict, `only_this_session` ve `this_and_following` akışları gerçek DB transaction’ında çalışıyor; conflict başka etkinliğin hassas bilgisini sızdırmıyor.
- [ ] **Frontend persistence:** Tüm kritik ekranlar gerçek API/DTO’ya bağlı; refresh, iki farklı oturum ve tekrar giriş sonrası state korunuyor; no-op ve local-only kritik mutation kalmıyor.
- [ ] **Kalite ve persona testi:** 4 editör persona’sı owner, team summary, reviewer ve coordinator akışlarını pozitif/negatif tamamlıyor; desktop + 390 px mobil; console error 0; test paketi tamamen yeşil ve PostgreSQL testi skip değil.
- [ ] **Operasyon:** Backup/restore tatbikatı, RPO/RTO, secret yönetimi, structured log/correlation ID, alarm/incident runbook’u, retention/legal hold ve pilot rollback kanıtı mevcut; canlı veri yükleme sorumlusu atanmış.

## 9. Son hüküm ve çıkış şartı

Bu sürüm için CEO olarak release’i veto ediyorum: **NO-GO**.

Görsel dil prototip kapısını geçebilir; bu, veri güvenliği veya operasyon release’i değildir. İlk kabul edilebilir hedef “daha fazla ekran” değil, tek bir dört-hizmetli sentetik işi ve tek bir workshop cohort’unu gerçek DB üzerinde, yetki–audit–version–refresh–restore kanıtlarıyla uçtan uca tamamlamaktır.

Yukarıdaki 10 madde kanıtlı biçimde yeşile dönmeden:

- gerçek öğrenci/veli veya manuscript verisi kullanılmayacak,
- ortak ekip kullanımı pilot dışına açılmayacak,
- “MVP tamamlandı”, “backend hazır” veya “canlıya hazır” ifadesi kullanılmayacak.

**Bir sonraki CEO gate:** P0-1–P0-3 DB güvenlik omurgası, P0-8 tamamen yeşil test paketi ve gerçek PostgreSQL negatif testleri kapanınca yeniden çalıştırılmalıdır.
