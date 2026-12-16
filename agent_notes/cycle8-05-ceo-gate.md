# Editör Bakış — Cycle 8 CEO / Baş Mimar Release Gate

**Denetçi rolü:** 17 yıllık yüksek ölçekli yazılım şirketi CEO’su + baş mimar  
**Tarih:** 16 Aralık 2026  
**Kapsam:** Güncel frontend, backend/domain, SQL taslakları, Cycle 7 raporları ve lokal UI.  
**Kullanıcı gereksinimi:** Her editör kendi profilini, çalışma gün/saatlerini ve saat dilimini yönetebilmeli; kendi atölyesini/kohortunu oluşturup öğrencilerini ekleyebilmeli; haftalık plan ve oturumlarını yürütebilmeli; ekip herkesin güvenli özetini görebilmeli fakat yalnızca kendi alanına yazabilmeli.  
**Kod değişikliği:** Yapılmadı. Bu dosya yalnızca denetim ve release gate raporudur.

## 1. CEO kararı

## VETO — NO-GO

Bu sürüm gerçek editör ekibinin atölye ve takvim operasyonunu güvenli biçimde devralabileceği bir ürün değildir. Görsel prototip ve saf domain policy ilerlemiştir; ancak profil/uygunluk, owner atölye CRUD’u, öğrenci kaydı, haftalık plan ve takvim oluşturma akışı çalışır, kalıcı ve yetkili bir dikey dilim hâline gelmemiştir.

Gerçek öğrenci, veli, manuscript, müşteri veya finans verisi bu sürüme yüklenmemelidir.

## 2. Denetlenen kanıt ve sınırlar

### 2.1 Cycle 7’den devralınan kanıt

- `cycle7-01-frontend.md`: modal klavye döngüsü, takvim hafta/ay gezinmesi ve filtre boş durumu için GO; backend, kalıcı veri ve gerçek atölye akışı için NO-GO.
- `cycle7-02-workshop-domain.md`: owner/team projection, attendance, homework, feedback, week close, timezone, conflict ve reschedule saf policy testleri var; Route Handler, PostgreSQL, RLS ve gerçek entegrasyon yok.
- `cycle7-03-security-gate.md`: gerçek PostgreSQL testi ortam olmadığı için skip; tenant izolasyonu, trusted context ve audit sınırı production kanıtı değil.
- `cycle7-testers.md`: “Etkinlik ekle” ve etkinlik detayının no-op olduğu; owner atölye akışının UI üzerinden doğrulanamadığı; backend kalıcılığı ve gerçek owner/non-owner yetkisinin kanıtlanmadığı kaydedilmiş.
- `cycle7-05-ceo-gate.md`: 10 maddelik release checklist’in tamamı kapanmadığı için NO-GO.

### 2.2 Cycle 8 lokal UI gözlemi

Lokal uygulama `http://127.0.0.1:4173/` üzerinde, mevcut Chrome oturumundaki sayfa snapshot’ı ve gerçek tıklama ile kontrol edildi.

| Akış | Adım | Beklenen | Gerçekleşen / kanıt | Sonuç |
|---|---|---|---|---|
| Profil | `#/ayarlar` → “Profilim” | Profil ve uygunluk ekranı açılmalı | URL `#/profil` oldu; içerik Ayarlar’da kaldı; tarayıcı konsolu `Uncaught ReferenceError: profilePage is not defined` verdi. Kaynakta `workspace.innerHTML = profilePage()` çağrısı var, fakat `function profilePage` tanımı yok. | **P0** |
| Atölye sahibi | `#/atolyeler` | Kullanıcının kendi cohort’ları, öğrencileri ve haftalık planı açılmalı | Mevcut kullanıcı `omer`; fixture cohort’ları `ownerId: 'omer'`. Buna rağmen `workshopsPage()` satır 705’te `currentUser.id !== 'zeynep'` ise doğrudan team summary döndürüyor. Ekran “Kohort sahibi değilsin” diyor ve öğrenci ayrıntısı göstermiyor. | **P0** |
| Etkinlik oluşturma | `#/takvim` → “＋ Etkinlik ekle” | Tarih, saat, timezone, tür, bağlı cohort ve kaydetme formu açılmalı | Tıklama sonrası modal, toast, hata, URL veya takvim state’i değişmedi. Kaynakta buton yalnızca `type="button"`; `data-action` ve handler yok. | **P0** |
| Güvenli ekip özeti | `#/atolyeler` | Öğrenci/veli/ödev/private note görünmemeli | Mevcut ekip summary snapshot’ında yalnız güvenli program, zaman, kapasite ve redakte erişim metni görüldü. Bu yalnız fixture/UI kanıtıdır; server response ve DB RLS kanıtı değildir. | **P1 doğrulama açığı** |
| Takvim gezinmesi | `#/takvim` | Hafta/ay ve ileri/geri çalışmalı | Cycle 7 retestinde geçmiştir; bu, event yaratma ve persistence’ı kanıtlamaz. | **P1 kapsam eksiği** |

### 2.3 Backend/domain kanıtı

- Next altında gerçek route yalnız `src/app/api/editor-tasks/[taskId]/route.ts` içinde GET/PATCH/transition olarak bulunuyor. Workshop, profile, availability, cohort, student veya calendar event Route Handler’ı yok.
- `src/workshop-policy.ts` mevcut haliyle projection ve davranış policy’si ile `recordAttendance`, `recordHomeworkSubmission`, `recordFeedback`, `closeWeeklyPlan`, `rescheduleSession` fonksiyonlarını içeriyor. `createEditorProfile`, `updateEditorAvailability`, `createCohort`, `addStudent`, `createSession`, `createCalendarEvent` veya `createWeeklyPlan` command’ları yok.
- `001_core.sql` ve `002_calendar_workshop_delivery.sql` cohort/student/session/weekly-plan tablolarını taslak olarak içeriyor; fakat `editor_profile`, `editor_availability`, `availability_exception` ve owner’ın çalışma programını yöneten bir model yok.
- SQL migration’ları çalışma veritabanına uygulanmış değil. Cycle 7 testindeki PostgreSQL integration gate’i DB yokluğu nedeniyle skip edilmiştir.
- `003_security_enforcement.sql` mevcut hâliyle app rolüne audit tablosuna doğrudan INSERT yetkisi veriyor; Cycle 7’de tasarlanan trusted append function sınırı uygulanmış değildir.
- Workshop saf domain testlerinin yeşil olması UI/API/DB/persistence kanıtı değildir. Yenileme, ikinci oturum, iki workspace ve gerçek saldırı senaryosu kanıtlanmamıştır.

## 3. Kullanıcı gereksinimi matrisi

| Gereksinim | Mevcut durum | Kabul kanıtı | Öncelik |
|---|---|---|---:|
| Editör kendi profilini açar ve düzenler | Rota runtime hatası; backend profile endpoint/model yok | `/api/me/profile` GET/PATCH; yalnız kendi kimliği; refresh sonrası değer korunur; audit ve optimistic version geçer | **P0** |
| Çalışma günleri/saatleri ve IANA timezone | UI’da yalnız fixture state; DB/API yok | Haftanın her günü için birden çok interval, timezone, kapasite, buffer ve istisna kaydı; DST testi; çakışan interval reddi | **P0** |
| Kendi takvimi üzerinde yazma | UI event create no-op; workshop calendar route yok | Owner yalnız kendi event/session’ını oluşturur, günceller, iptal eder; başka editör ID’si güvenli 404/403 alır | **P0** |
| Kendi atölye/kohortunu oluşturma | UI owner ekranı unreachable; create command/route yok | Program türü, tarih, tekrar, saat, süre, timezone, kapasite ve konumla cohort oluşturulur; DB’ye yazılır ve refresh sonrası gelir | **P0** |
| Öğrenci ekleme ve kohorta bağlama | UI öğrenci listesi fixture; add form/route yok | Öğrenci + enrollment + guardian/consent minimum alanlarıyla eklenir; duplicate ve kapasite kontrolü çalışır | **P0** |
| Haftalık plan | UI plan statik; backend yalnız close policy | Week objective, session, assignment, due date, material, student-specific status ve feedback kaydedilir; close gate çalışır | **P0** |
| Yoklama / ödev / feedback | Saf domain command var; route/UI/persistence yok | Owner haftayı yürütür; yoklama ve ödev tamamlanmadan hafta kapanmaz; private feedback team projection’a sızmaz | **P0** |
| “Tümünü gör” ekip özeti | Fixture redaction var; gerçek route/DB projection yok | Tüm editörler safe summary görür; öğrenci/veli/private note/meeting link/consent evidence response, DOM, a11y, notification ve export’a girmez | **P0** |
| Yalnız kendi alanına yazma | EditorTask için sınırlı policy var; workshop namespace’inde API/DB sınırı yok | Owner A’nın tüm workshop mutation’ları Owner B ve cross-workspace denemelerinde güvenli şekilde reddedilir; DB RLS/FORCE RLS ve audit kanıtı geçer | **P0** |
| Kalıcı veri / iki oturum | Frontend in-memory fixture | Oturum A oluşturur, oturum B güvenli summary görür; sayfa yenileme ve yeniden girişte state aynı kalır | **P0** |

## 4. Dört editör personası ile bir haftalık kullanım denetimi

### Persona 1 — Atölye sahibi editör (Ömer)

| Adım | Beklenen | Gerçekleşen | Kabul testi |
|---|---|---|---|
| 1. Profiline girer | Ad, unvan, hizmetler, bio, timezone ve bildirim ayarları görünür | `/profil` runtime hatası; ekran kullanılabilir değil | Profil GET 200; yalnız aktörün alanları; bilinmeyen alanlar reddedilir |
| 2. Salı/Çarşamba/Cuma günlerini ve saat aralıklarını girer | Birden çok interval, kapasite, buffer ve istisna kaydedilir | Uygunluk formu ve backend command yok | DST ve overlap testleri; refresh sonrası aynı saatler |
| 3. Çocuk cohort’u açar | Yaş bandı, kapasite, süre, 12 hafta, tekrar günü, local saat, timezone, konum ve iletişim politikası kaydedilir | Owner ekranı zeynep kontrolü nedeniyle team summary; yeni program butonu da gerçek handler’a bağlı değil | Owner create → DB transaction → audit → safe/team projection |
| 4. Öğrencileri ekler | Öğrenci, enrollment, guardian ve consent minimumları doğrulanır | Statik fixture isimleri var; ekleme/düzenleme yok | Duplicate, kapasite, withdrawn ve consent negatif testleri |
| 5. Haftalık plan/yoklama/ödev/feedback yürütür | Her öğrenci için durum işlenir, private note ayrılır, hafta güvenli biçimde kapanır | UI’da owner planına ulaşamıyor; route ve kalıcılık yok | Eksik yoklama/ödevde close 409; tamamlanınca close + audit |

**Karar:** Bu persona ilk gün temel kurulumu yapamadığı için akış **P0’da duruyor**.

### Persona 2 — İkinci atölye editörü / ekip özeti kullanıcısı

| Adım | Beklenen | Gerçekleşen | Kabul testi |
|---|---|---|---|
| 1. Atölyeler ekranını açar | Tüm aktif cohort’ların güvenli zaman/kapasite özeti görünür | Fixture UI safe summary gösteriyor | Gerçek API safe projection; öğrenci sensitive alanları response’ta yok |
| 2. Başka editörün etkinliğine tıklar | Busy/detail sınırı görünür; öğrenci ve özel not açılmaz | Etkinlik kartları tıklanabilir detail akışına bağlanmamış; güvenlik yalnız statik metinle gösteriliyor | Non-owner GET yalnız safe summary; IDOR güvenli 404 |
| 3. Kendi olmayan öğrenciyi güncellemeyi dener | Yazma engellenir ve audit oluşur | Workshop mutation route olmadığı için gerçek sınır test edilemiyor | Owner B / expired grant / cross-workspace POST negatifleri |
| 4. Takvimi görür | Zaman ve iş yoğunluğu görünür, özel başlık/hassas alan görünmez | Hafta/ay görünümü var; gerçek event projection yok | Response, DOM, a11y, export ve notification leakage scan |

**Karar:** Güvenli özet tasarım niyeti doğru; server-side kanıt olmadığı için **P0 release gate kapanmıyor**.

### Persona 3 — Baş editör / reviewer

| Adım | Beklenen | Gerçekleşen | Kabul testi |
|---|---|---|---|
| 1. Ekip yükünü ve teslimleri görür | Tüm ekipte safe workload ve deadline görünür | Fixture iş tablosu bunu gösteriyor | Server-side pagination/filter ve redaction testi |
| 2. Atölye detayına erişir | Varsayılan olarak yalnız safe metadata; hassas veri için süreli açık grant gerekir | Gerçek workshop route ve grant enforcement yok | Admin/lead rolü otomatik bypass etmez; grant expiry/revoke negatifleri |
| 3. Editoryal incelemeyi yönetir | Atölye özel alanına müdahale etmeden review ve assignment işlemleri yapılır | EditorTask dışında kanonik review/file/delivery zinciri tamam değil | Separation-of-duty ve audit transition testleri |
| 4. Olayı denetler | Kim, neyi, hangi workspace/versiyonda değiştirdiği görünür | Audit UI ve trusted DB append sınırı yok | Actor/workspace spoof, rollback ve append-only permission testleri |

**Karar:** Rol görünürlüğü prototipte var; yönetici yetkisi ile hassas veri arasında üretim güvenlik sınırı kanıtlanmamış.

### Persona 4 — Operasyon koordinatörü

| Adım | Beklenen | Gerçekleşen | Kabul testi |
|---|---|---|---|
| 1. Haftalık takvimi açar | Tüm güvenli event’leri ve kendi ayrıntısını ayırır | Hafta/ay ve ileri/geri gezinme çalışıyor | Owner/team scope ve timezone projection testi |
| 2. Bir atölye oturumu oluşturur | Cohort, gün, saat, duration, timezone ve recurrence ile event/session oluşur | “＋ Etkinlik ekle” no-op | Geçerli POST 201; refresh sonrası görünür; audit oluşur |
| 3. Çakışan zaman girer | Kaydetme reddedilir; başka etkinliğin başlığı sızmaz | UI formu olmadığı için kontrol yok; yalnız saf reschedule policy’si var | Half-open overlap + DB transaction/lock + redakte `CALENDAR_CONFLICT` |
| 4. Seriyi taşır | Yalnız bu oturum veya bu ve sonrakiler seçilebilir | UI reschedule/detail yok | `only_this_session` ve `this_and_following` gerçek DB testi |
| 5. Gün sonunda raporlar | Takvim yükü, tamamlanan oturum ve eksik kayıtlar güvenilir | Fixture sayılar; kalıcı aggregation/audit yok | İki oturum aynı veriyi görür; idempotent outbox/aggregation |

**Karar:** Takvim gezinmesi geçiyor; operasyonun kritik mutation’ı **P0/P1 olarak bloklu**.

## 5. Bulgular

### P0 — Üretime çıkışı doğrudan veto edenler

#### C8-P0-01 — Profil rotası runtime hatası ve kendi profil yönetimi yok

- **Adım:** Sidebar veya Ayarlar üzerinden “Profilim”e gir.
- **Beklenen:** Profil, hizmet yetkinlikleri, timezone, gün/saat uygunluğu ve kapasite formu açılır; yalnız aktör düzenler.
- **Gerçekleşen:** `#/profil` URL’si açılıyor; eski Ayarlar içeriği kalıyor; konsolda `profilePage is not defined`. Kaynakta `profilePage()` çağrısı var, fonksiyon tanımı yok. Backend’de profile/availability route ve tablo modeli yok.
- **Kabul testi:** Profil ve uygunluk GET/PATCH gerçek API’ye bağlı; IANA timezone ve DST senaryoları geçer; başka kullanıcı kimliğiyle yazma güvenli 404/403; refresh ve ikinci oturum sonrası veri korunur; audit + `If-Match` geçer.

#### C8-P0-02 — Editör sahibi kendi atölyesine ulaşamıyor

- **Adım:** Cohort sahibi editör `Atölyeler` ekranını açar.
- **Beklenen:** Kendi cohort’ları, öğrencileri, oturumları ve haftalık planı; ekiptekiler için safe summary.
- **Gerçekleşen:** `currentUser.id` `omer` ve fixture cohort’ları `omer` sahibi olmasına rağmen `workshopsPage()` koşulu yalnız `zeynep` için owner ekranını açıyor; Ömer team summary alıyor ve “Kohort sahibi değilsin” görüyor.
- **Kabul testi:** Owner, kimliğine göre dinamik olarak kendi detail projection’ını alır; owner olmayan safe summary alır; statik kullanıcı adı/özel case kalmaz; iki farklı kullanıcı oturumuyla pozitif/negatif test geçer.

#### C8-P0-03 — Atölye yaşam döngüsü ve takvim oluşturma çalışmıyor

- **Adım:** Takvimde “＋ Etkinlik ekle”ye bas; atölyelerde “＋ Yeni program”ı kullan; öğrenci eklemeyi dene.
- **Beklenen:** Form → validation → transaction → audit → calendar/cohort/session görünümü.
- **Gerçekleşen:** Takvim butonu no-op; yeni program butonu gerçek handler’a bağlı değil; owner ekranı Ömer için erişilemez; öğrenci/weekly-plan CRUD UI ve route yok.
- **Kabul testi:** Cohort, enrollment, session, calendar entry ve weekly plan tek yetki sınırında oluşturulur; overlap, capacity, date range, timezone ve duplicate validation geçer; refresh sonrası kalır.

#### C8-P0-04 — Workshop namespace’i gerçek API ve DB yetki sınırına bağlı değil

- **Adım:** Owner B veya başka workspace kullanıcısı cohort/student/session ID’siyle okuma/yazma dener.
- **Beklenen:** Owner/grant/workspace politikası ve DB RLS aynı sonucu zorlar; hassas kayıt enumeration sızdırmaz.
- **Gerçekleşen:** Workshop Route Handler yok; policy saf in-memory state üzerinde; SQL uygulanmış değil; `FORCE ROW LEVEL SECURITY` ve trusted context kanıtı yok.
- **Kabul testi:** İki workspace + iki owner fixture’ında GET/POST/PATCH/DELETE/IDOR, expired grant, revoked grant ve pool reuse negatifleri; runtime rolü owner/BYPASSRLS değil; audit actor/workspace client’tan spoof edilemez.

#### C8-P0-05 — Kalıcı veri ve iki oturum sözleşmesi yok

- **Adım:** Editör cohort/öğrenci/takvim kaydı oluşturur, sayfayı yeniler; ikinci editör aynı alanı açar.
- **Beklenen:** Kanonik DB kaydı, güvenli projection ve optimistic conflict.
- **Gerçekleşen:** Frontend fixture/in-memory state; workshop policy memory adapter; PostgreSQL migration skip; UI mutation’larının çoğu yok veya local-only.
- **Kabul testi:** Oturum A yaratır; Oturum B safe summary görür; aynı version ile iki mutation’dan biri 409 alır; audit yazılamazsa transaction rollback olur.

### P1 — P0 kapanınca zorunlu tamamlanacaklar

#### C8-P1-01 — Etkinlik detail, reschedule ve conflict yüzü eksik

- **Adım:** Hafta görünümündeki event’e tıkla veya zamanını değiştir.
- **Beklenen:** Safe/owner detail, edit, `only_this_session`/`this_and_following`, çakışma ve iptal akışı.
- **Gerçekleşen:** Event kartı düz metin; detail ve reschedule yok. Saf domain `rescheduleSession` mevcut olsa da API/UI/DB transaction’a bağlı değil.
- **Kabul testi:** Başka event’in hassas başlığı sızmadan `CALENDAR_CONFLICT`; IANA timezone, half-open overlap ve version conflict geçer.

#### C8-P1-02 — Öğrenci operasyonu ekranları yok

- **Adım:** Owner öğrenci ekler, enrollment durumunu değiştirir, yoklama/ödev/feedback işler.
- **Beklenen:** Student record + enrollment + consent + attendance + homework + feedback ayrı projection ve form akışları.
- **Gerçekleşen:** UI’da fixture isimleri; CRUD, guardian/consent, attendance correction, homework submission ve feedback formu yok.
- **Kabul testi:** Active/paused/withdrawn/completed geçişleri; duplicate student; capacity; consent/retention; private feedback redaction; audit ve close prerequisites.

#### C8-P1-03 — Haftalık plan gerçek yaşam döngüsüne bağlı değil

- **Adım:** Cohort için hafta 1–12 planla, session’a bağla, öğrenci görevi ata, haftayı kapat.
- **Beklenen:** Objective, materials, assignment, due date, per-student status, feedback ve close gate.
- **Gerçekleşen:** UI statik “Bu haftanın planı”; domain’de yalnız close davranışı var; create/update route yok.
- **Kabul testi:** Eksik kayıtla 409; tüm zorunlu kanıtla close; idempotent close; sonraki hafta kopyalama audit’li.

#### C8-P1-04 — Loading/error/permission/conflict state’leri yok

- **Adım:** Ağ kesintisi, 401, 403, 404, 409, validation ve audit failure senaryolarını çalıştır.
- **Beklenen:** Kullanıcı ne olduğunu anlayıp retry/geri alma yapar; gizli veri hata metnine girmez.
- **Gerçekleşen:** UI ağırlıklı in-memory fixture; gerçek hata response’ları ve retry yüzleri kritik atölye akışında yok.
- **Kabul testi:** Her mutation için typed error mapping; no silent overwrite; correlation/request ID; redacted error snapshot.

### P2 — Kalite ve operasyon katmanı

- **C8-P2-01:** Profilde hizmet yetkinlikleri, görünür bio, default session duration, buffer, bildirim tercihleri ve görünürlük seviyelerinin ayrıştırılması.
- **C8-P2-02:** Atölye kartlarında agenda/ay görünümü, mobil sticky action, klavye ile event detail, erişilebilir focus ve tablo taşması.
- **C8-P2-03:** Reminder/outbox idempotency, attendance reminder, missed homework notification ve güvenli ekip digest.
- **C8-P2-04:** Capacity waitlist, cancellation/no-show policy, make-up session ve geçmiş/completed session düzenleme sınırı.
- **C8-P2-05:** Retention/legal hold, consent withdrawal, recording share, export/delete kanıtı, backup/restore ve pilot rollback runbook’u.

## 6. Gerçek atölye sistemi için zorunlu veri ve ekran sözleşmesi

Bu bölüm yeni özellik listesi değil, P0 dikey diliminin eksik bırakılmaması gereken alan sözleşmesidir.

### 6.1 Editör profili ve uygunluk

**Profil:** `userId`, display name, role/workspace membership, title, bio, hizmet/yetkinlik katalog snapshot’ı, profil görünürlük sınıfı, locale, week-start preference, notification preference, version, updatedAt. Kimlik sağlayıcıdan gelen email/name uygulama tarafından güvenilmez biçimde overwrite edilmemeli; değişiklik audit’lenmelidir.

**Uygunluk:** `editorId`, IANA `timezone`, haftanın günü, local start/end, interval sırası, default session duration, buffer, weekly capacity, effective date, recurrence, version. `availability_exception` ile izin, tatil, kapalı aralık ve tek seferlik değişiklik tutulmalıdır. UTC saklama/transport ile local gösterim ayrılmalı; DST geçişleri test edilmelidir.

**Kural:** Editör kendi profil ve uygunluk alanlarını yazar. Admin/lead kimlik alanlarını ancak ayrı, süreli ve audit’li yetkiyle değiştirebilir; student-sensitive alanlar bu yetkiyle açılmaz.

### 6.2 Program şablonu ve cohort

Program türleri en az `child`, `adult`, `one_to_one` olmalıdır. Cohort alanları:

- title, kind, description/objective, age band veya adult/one-to-one audience;
- owner editor, workspace, service/program template snapshot ve template version;
- capacity, waitlist policy, enrollment status;
- startsOn, endsOn, numberOfWeeks;
- recurrence day(s), local start/end, duration, buffer, IANA timezone;
- location mode (`online`, `in_person`, `hybrid`), safe location label, meeting-link access class;
- cancellation/no-show/make-up policy, recording policy, consent/retention policy;
- planned/active/completed/archived state, version, created/updated/audit metadata.

**Kural:** Cohort create/update yalnız owner’ın kendi workspace üyeliği ve yetkisiyle yapılır. Cohort sahibi değişimi generic PATCH ile yapılamaz; ayrı reassignment command ve audit gerekir. Capacity ile enrollment transaction içinde kilitlenir.

### 6.3 Öğrenci, enrollment, guardian ve consent

Student bir cohort’a gömülmüş kopya olmamalı; tekrar kullanım gerekiyorsa student + enrollment ayrılmalıdır. Minimum alanlar:

- student opaque id, display/preferred name, iletişim kanalı ve iletişim izni;
- çocuk akışında guardian reference, guardian iletişim kanalı ve iletişim amacı;
- age band / gerekli eğitim bilgisi; gereksiz doğum tarihi gibi alanlar varsayılan toplanmamalı;
- enrollment status, enrolledAt, paused/withdrawn/completedAt, reason;
- learning goal/accommodation yalnız gerekliyse ve ayrı hassas sınıfla;
- consent purpose/state/policyVersion/retainUntil; ham rıza metni projection ve audit preview’a girmemeli;
- owner-only private note ve student-visible feedback ayrı veri sınıflarında.

**Kural:** Öğrenci eklemek `student_record + enrollment + gerekli consent/retention` doğrulamasından geçer. Aynı email/opaque reference ile yanlış workspace veya cohort’a bağlama reddedilir. Ekip özeti öğrenci adı, guardian, attendance, homework, feedback, private note, meeting/recording linki dönmez.

### 6.4 Oturum ve takvim

Oturum `cohortId`, `weekNumber`, `startsAt`, `endsAt`, local timezone, status, series/recurrence, calendar entry, recording consent state ve version taşımalıdır. Calendar event; owner, resource type/id, event kind, visibility, title/safe label, UTC aralık, IANA timezone, recurrence series, location access class, status, version ve audit metadata taşımalıdır.

**Zorunlu davranış:**

1. Create form cohort/session bağını, local tarih-saat ve timezone’u açıkça gösterir.
2. `endsAt > startsAt`, cohort tarih aralığı, uygunluk ve buffer kontrol edilir.
3. Aynı owner’ın private work/meeting/delivery/workshop aralıkları half-open interval olarak kontrol edilir.
4. Kontrol ve yazma aynı DB transaction/lock kapsamındadır.
5. Çakışma mesajı başka event başlığı/öğrenci/veli/private note açığa çıkarmaz.
6. Reschedule kapsamı açıkça `only_this_session` veya `this_and_following` seçilmeden kaydetmez.
7. Silme yerine cancellation/archival; geçmiş/completed session değişmez.

### 6.5 Haftalık plan ve oturum sonrası akış

Her hafta için `objective`, session bağlantısı, materials, cohort assignment, student-specific assignment, due date, status, completion evidence, feedback visibility, blocker ve close metadata tutulmalıdır. Akış:

`planned → session_ready → attendance_recorded → homework_pending/submitted → feedback_ready → completed → closed`.

Hafta kapanışı; aktif öğrenciler için gerekli yoklama, zorunlu homework state’i, student-visible feedback ve açık blocker kontrolünü yapar. Eksik veri otomatik tamamlanmaz; güvenli eksik listesi döner. Private feedback yalnız owner/izinli grant detail’ında kalır.

## 7. Zorunlu API yüzeyi

Route isimleri uygulama kararına göre değişebilir; aşağıdaki yeteneklerin tamamı tek bir policy/repository/audit sınırında bulunmalıdır:

- `GET/PATCH /api/me/profile`
- `GET/PUT /api/me/availability`
- `GET/POST /api/calendar/events`
- `GET/PATCH/POST-cancel /api/calendar/events/:id`
- `GET/POST /api/workshops/cohorts`
- `GET/PATCH /api/workshops/cohorts/:id`
- `GET/POST /api/workshops/cohorts/:id/students` ve enrollment ayrıntısı
- `GET/POST /api/workshops/cohorts/:id/sessions`
- `GET/POST /api/workshops/cohorts/:id/weeks`
- attendance, homework submission, feedback ve week-close command’ları
- safe team summary ve owner detail projection’ları ayrı response sözleşmeleri.

Her mutation: OIDC + aktif membership + workspace context + owner/grant policy + field whitelist + `If-Match` + audit transaction kullanır. Hata sınıfları en az 401, güvenli 404, 403/şema kararı, 409 version/conflict, 422 validation, 503 audit failure olmalıdır.

## 8. Güncellenmiş CEO release veto checklist’i

Bir madde kırmızıysa release otomatik **NO-GO**’dur. “Saf domain testi geçti” maddesi “ürün geçti” yerine kullanılamaz.

- [ ] **Profil:** Her editör kendi profilini açıp düzenleyebiliyor; profil rotası konsol hatasız; refresh/ikinci oturum kanıtı var.
- [ ] **Uygunluk:** Gün, birden çok saat aralığı, IANA timezone, duration, buffer, kapasite ve exception/DST testleri gerçek DB’de geçiyor.
- [ ] **Atölye owner CRUD:** Owner kendi program/cohort’unu oluşturuyor, düzenliyor, arşivliyor; başka owner’ın alanı güvenli biçimde salt okunur.
- [ ] **Öğrenci ve enrollment:** Öğrenci ekleme, guardian/consent minimumları, kapasite, duplicate, pause/withdraw ve retention testleri geçiyor.
- [ ] **Oturum/takvim:** Create/detail/cancel/reschedule; week/month; timezone; overlap; `only_this_session`/`this_and_following`; version conflict geçiyor.
- [ ] **Haftalık plan:** 1–N hafta objective/assignment/homework/feedback/close akışı owner tarafından tamamlanıyor; eksikte 409.
- [ ] **Ekip özeti:** Tüm editörler safe time/capacity/busy summary görüyor; hassas alan response/DOM/a11y/notification/export’a sızmıyor.
- [ ] **Yalnız kendi alanına yazma:** Owner A, Owner B ve cross-workspace tüm workshop/profile/calendar mutation’larında reddediliyor; explicit grant expiry/revoke geçiyor.
- [ ] **Kalıcılık:** UI → API → policy → PostgreSQL transaction → audit → refresh → ikinci oturum aynı kanonik state’i üretiyor; local-only kritik mutation yok.
- [ ] **Tenant/audit:** RLS + FORCE RLS, `NOBYPASSRLS` runtime rolü, trusted context ve app’in doğrudan audit DML’siz çalıştığı kanıtlanıyor.
- [ ] **Kimlik:** Gerçek OIDC issuer/JWKS, aktif DB membership, token claim spoof negatifleri ve workspace seçimi geçiyor.
- [ ] **Test:** Dört persona bir haftalık akışı owner/team/reviewer/coordinator olarak tamamlıyor; desktop + 390 px; console error 0; PostgreSQL testi skip değil.
- [ ] **Operasyon:** Backup/restore, RPO/RTO, secret rotation, retention/legal hold, incident ve pilot rollback runbook’u prova edilmiş.

## 9. Uygulama sırası

1. **Kırmızı testleri ve sözleşmeleri dondur:** Profil/availability, workshop command DTO’ları, safe projection, field whitelist, version ve error codes.
2. **DB güvenlik omurgası:** Gerçek PostgreSQL fixture; role ownership, RLS/FORCE RLS, trusted context, append-only audit ve iki workspace negatifleri.
3. **İlk atölye dikey dilimi:** Profile/availability → cohort → student/enrollment/consent → session/calendar → week plan → attendance/homework/feedback/close. Her adım API, audit ve persistence ile birlikte.
4. **Frontend’i bağla:** Profil ve owner atölye ekranını gerçek DTO’lara bağla; no-op buton bırakma; loading/empty/error/permission/conflict state’lerini tamamla.
5. **Dört persona retesti:** Bir haftalık sentetik fixture; owner, non-owner, reviewer ve coordinator akışları; leakage/IDOR/concurrency/reschedule testleri.
6. **Pilot gate:** Yalnız sentetik veya açıkça onaylanmış düşük riskli veri; restore ve rollback provası olmadan gerçek öğrenci verisi yok.

## 10. Son hüküm

Cycle 8 itibarıyla karar **VETO / NO-GO**’dur. Görsel prototipteki güvenli ekip özeti niyeti korunmalı; fakat kullanıcı gereksiniminin çekirdeği olan “editör kendi profilini ve çalışma saatini yönetir, kendi atölyesini/öğrencisini/haftalık planını ve takvimini yürütür” akışı mevcut sistemde çalışmamaktadır.

Bu gate; profile route runtime hatası, owner ekranının yanlış kullanıcı koşuluyla kilitlenmesi, takvim event create no-op’u, workshop API/DB eksikliği ve gerçek tenant/audit kanıtının yokluğu kapanmadan yeniden GO’ya çevrilemez.

