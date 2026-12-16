# Döngü 3 retest — Atölyeler, Takvim ve workshop izolasyonu

**Tarih:** 16 Aralık 2026  
**İncelenen ekranlar:** /atolyeler, /takvim, Takvim ekip görünümü  
**Karşılaştırılan sözleşmeler:** agent_notes/next-02-workshop-slice.md, agent_notes/03-workshop-calendar.md, backend/EDITORIAL-SLICE-CONTRACT.md, backend/002_calendar_workshop_delivery.sql ve backend/README.md  
**Yöntem:** Chrome’da taze prototip sekmesi, a11y snapshot ve tekil tıklama sonrası snapshot; ardından güncel route/render ve backend sözleşmesi statik incelemesi. Kod değiştirilmedi.

## Nihai hüküm

**NO-GO — Atölye operasyonu ve child-sensitive backend izolasyonu kabul edilemez.**

Takvim tarafında iki iyileşme korunmuş:

- currentUser bağlamı Takvim’de Ömer B. olarak gösteriliyor.
- Ekip görünümü gerçek event setini değiştiriyor ve “Teslim” / “Meşgul · ekip özeti” gibi redakte özetler döndürüyor; öğrenci adı veya özel başlık görünmüyor.
- Genel Takvim yedi gün gösteriyor.

Bunlar Atölyeler alanına taşınmamış. /atolyeler hâlâ sabit öğrenci adlarını ve durumlarını Ömer B. · Yönetici bağlamında gösteriyor; kohort/öğrenci/haftalık plan/oturum bağlantısı yok. Takvimde etkinlik ekleme, tarih gezinmesi ve event açma hâlâ no-op. Backend tarafında workshop tabloları migration taslağında bulunsa da gerçek handler/policy adaptörü yok; contract açıkça Cohort/StudentRecord/veli/yoklama/ödev/feedback/consent/retention join’lerini bu dilimin dışında bırakıyor. README migration’ların PostgreSQL’de henüz çalıştırılmadığını söylüyor.

## Tarayıcı retest bulguları

### C3-01 — Atölyeler child verisini yanlış kimlik bağlamında basıyor

- **Rota:** /atolyeler
- **Adımlar:** Profil, başlık ve çocuk kohortu birlikte okundu.
- **Beklenen:** Aktif kullanıcı Ömer B. · Yönetici ise varsayılan görünüm ekip özeti olmalı; çocuk adları, yoklama, ödev ve özel notler görünmemeli. Owner persona ancak açık bir owner fixture/switch ile ayrıntı görmeli.
- **Gerçekleşen:** Profil Ömer B. · Yönetici. Sayfa “Sahibi olduğun kohortları...” diyor ve Deniz A., Ela K., Arda T., Nil E. adlarını; “çalışması tamamlandı”, “geri bildirim bekliyor”, “bu hafta yok” gibi öğrenci durumlarını gösteriyor.
- **Önem:** Kritik.
- **Politika sonucu:** Takvim’deki currentUser düzeltmesi Atölyeler view model’ine uygulanmamış. İsimlerin baş harfiyle kısaltılması role-based redaction değildir.
- **Kabul:** owner/team/admin fixture’larıyla render edilen veri seti ayrışmalı; team/admin response ve DOM içinde student id/ad/yaş/yoklama/ödev/feedback/guardian ref bulunmamalı.

### C3-02 — Öğrenci, veli, yoklama, ödev ve özel not akışı yok

- **Rota:** /atolyeler
- **Adımlar:** Öğrenci satırları, plan satırları ve “Öğrencileri gör” çevresindeki akış incelendi; önceki retestte öğrenci satırlarına ve düğmeye tıklanmıştı.
- **Beklenen:** Kohort → hafta → oturum → AttendanceGrid → HomeworkBoard → öğrenciye açık FeedbackEditor + özel not; veli/rıza özeti ayrı ve yetkili olmalı.
- **Gerçekleşen:** Öğrenci satırları yalnız metin. “4 / 5 öğrenci”, “6 / 8” ve “Geri bildirim bekliyor” sabit ekran metinleri; form, mutation, session state, öğrenci detayı veya geri bildirim kuyruğu yok. Veli, rıza, saklama ve özel not rotası yok.
- **Önem:** Kritik.
- **Kabul:** Bir haftanın tüm öğrencileri için yoklama/ödev/feedback state’e yazılmadan hafta kapanmamalı; privateEditorNote student-visible feedback’e veya ekip özetine karışmamalı.

### C3-03 — Kohort ve oturum linkleri yok; CTA’lar no-op

- **Rota:** /atolyeler
- **Adımlar:** “Çarşamba grubum”, “＋ Yeni program”, “Öğrencileri gör” ve plan satırları kontrol edildi.
- **Beklenen:** CohortCard gerçek kohort rotasına; plan satırı week rotasına; yaklaşan oturum session rotasına gitmeli.
- **Gerçekleşen:** “Takvime git” dışında görünür kohort/öğrenci/hafta/oturum linki yok. Yeni program ve Öğrencileri gör düğmeleri tıklanınca modal, URL veya state değişmiyor.
- **Önem:** Kritik.
- **Kabul:** /atolyeler/kohortlar/:cohortId, /atolyeler/kohortlar/:cohortId/haftalar/:weekId ve /atolyeler/oturumlar/:sessionId doğrudan açılmalı; geçersiz/yetkisiz rota dashboard’a düşmemeli.

### C3-04 — Atölye mini takvimi gerçek takvim sözleşmesinden kopuk

- **Rota:** /atolyeler
- **Adımlar:** “Hafta/Ay” kontrolü ve mini takvim incelendi.
- **Beklenen:** Gerçek week/list görünümü veya /takvim?scope=workshop bağlantısı; oturum kartı sessionId ile açılmalı.
- **Gerçekleşen:** Mini takvim Pazartesi–Cuma sabit grid; “Hafta” ve “Ay” düğmeleri action/state üretmiyor. Oturumlar dekoratif DIV olarak basılıyor; timezone, owner, recurrence, conflict veya sessionId yok.
- **Önem:** Yüksek.
- **Kabul:** Çocuk operasyonunda hafta sonu kapsamı kaybolmamalı; çalışan olmayan görünüm düğmesi kaldırılmalı veya açıkça pasif etiketlenmeli.

### C3-05 — Takvim ekip redaksiyonu geçti, oturum mutation’ı geçmedi

- **Rota:** /takvim
- **Adımlar:** “Ekip özeti” ve “Benim ayrıntım” arasında geçiş yapıldı; “＋ Etkinlik ekle”, ileri ok ve event metni tıklandı.
- **Beklenen:** Team yalnız busy/delivery summary göstermeli. Owner oturum açabilmeli; timezone, conflict ve yalnız bu oturum / bu ve sonraki oturumlar seçimi olmalı.
- **Gerçekleşen:** Team görünümü “Teslim” ve “Meşgul · ekip özeti” gösteriyor; bu redaction iyileşmesi. Ancak “＋ Etkinlik ekle”, ileri ok ve event title tıklanınca modal, tarih veya detay açılmadı. “14–20 Aralık 2026” aynı kaldı.
- **Önem:** Kritik — takvim operasyonu hâlâ dekoratif.
- **Kabul:** SessionDetail + TimezoneBadge + RescheduleDialog; conflict reddi ve audit event olmadan Takvim P0 kapanmış sayılmamalı.

### C3-06 — Saat dilimi ve atölye oturumu görünür değil

- **Rota:** /takvim, /atolyeler
- **Adımlar:** Oturum/event metinleri incelendi.
- **Beklenen:** IANA timezone, yerel saat, UTC anı ve gerekiyorsa katılımcı yerel saati.
- **Gerçekleşen:** Genel Takvim yalnız iş başlığı ve “Başlangıç/Ara kontrol” gösteriyor. Atölye mini takviminde 15:00/18:00 gibi çıplak saatler var; Europe/Istanbul, UTC veya DST uyarısı yok.
- **Önem:** Yüksek.
- **Kabul:** startsAtUtc kanonik kalmalı; UI timezone badge göstermeli; kaydetme timezone değişiminde gerçek anı bozmamalı.

## Backend workshop izolasyonu denetimi

### C3-07 — Schema var, çalışan workshop API/policy adaptörü yok

- **Kanıt:** backend/002_calendar_workshop_delivery.sql içinde cohort, student_record, workshop_session, weekly_plan, homework_assignment, feedback_entry, attendance, consent_record ve retention_record tabloları tanımlı.
- **Sözleşme:** backend/EDITORIAL-SLICE-CONTRACT.md “Workshop izolasyonu” bölümünde bu tabloların bu dilimde join edilmediği, workshop calendar entry policy aktif değilse isteğin reddedileceği ve atölye dikey diliminin ayrı release gate olduğu yazıyor.
- **Çalışan kod:** backend/dist/http.js yalnız EditorTask GET/PATCH/transition handler’larını içeriyor; workshop cohort/session/student/attendance/homework/consent handler’ı bulunmuyor. backend/README.md migration’ların PostgreSQL’de henüz execute edilmediğini ve canlıya hazır kanıt sayılamayacağını söylüyor.
- **Önem:** Kritik release blocker.
- **Sonuç:** UI’nin redakte görünmesi gerçek backend izolasyonunu kanıtlamıyor. Cross-workspace ve cross-cohort ID sorgusu, field-level projection, owner/team policy, audit ve retention runtime’da test edilemiyor.
- **Kabul:** Gerçek session + workspace membership + owner relation ile Cohort/Student/Guardian/Enrollment/Session/Attendance/WeeklyPlan/Consent endpoint’leri bağlanmalı; owner A, owner B, admin ve iki workspace negatif testleri geçmeli.

### C3-08 — SQL şeması child-sensitive policy’yi tek başına güvencelemiyor

- **Kanıt:** cohort workspace_id ve owner_id taşıyor; student_record cohort_id ve guardian_ref taşıyor; feedback visibility student_visible/editor_private; consent purpose/state ve retention delete_after mevcut.
- **Eksik kanıt:** Bu tablolar için RLS, workspace/cohort scope’lu güvenli view, owner/team redacted projection ve gerçek session context’iyle handler sorgusu gösterilmedi. Migration runner/role/grant ve rollback de çalıştırılmamış.
- **Önem:** Kritik.
- **Kabul:** DB’ye nesne scope’u SQL seviyesinde indirilmeli; yetkisiz satır uygulama policy’sine ulaşmadan dönmemeli. Team projection ham student_record, guardian_ref, feedback body, consent evidence ve private note kolonlarını hiç seçmemeli. Yetki reddi güvenli 404 ve audit olayı üretmeli.

### C3-09 — Rıza ve retention veri modeli UI’da ve runtime’da kapıya bağlanmamış

- **Kanıt:** SQL’de recording_consent_state, consent_record ve retention_record alanları var.
- **Gerçekleşen:** UI’da consent gate, purpose list, missing/withdrawn uyarısı, kayıt paylaşım kilidi, retainUntil veya imha kuyruğu yok. Contract ise retention’ın bu dilimin dışında kaldığını söylüyor.
- **Önem:** Yüksek/Kritik — çocuk verisi için “şema var” kabul kriteri değildir.
- **Kabul:** Eksik/withdrawn recording_share rızasında link üretilmemeli; veli iletişimi purpose rızası olmadan gönderilmemeli; delete_after/legal_hold/status audit’e yazılmalı; bu davranış gerçek API testinde kanıtlanmalı.

## İlk kodlanacak tek gerçek akış

Bu retestten sonra ilk uygulanabilir akış değişmiyor, fakat backend kapısı ekleniyor:

1. Aktif kullanıcı ve workspace membership ile owner fixture’ını seç.
2. /atolyeler → /atolyeler/kohortlar/cohort-child-winter-2026 → /haftalar/week-child-04 → /oturumlar/session-child-week-04 deep-link zincirini kur.
3. Owner için yoklama, ödev teslimi, student-visible feedback, private editor note ve consent summary’yi aynı haftanın gerçek state/API kayıtlarına bağla.
4. /takvim event’ini sessionId’ye bağla; timezone + conflict + reschedule scope + audit ile kaydet.
5. Team/admin için ayrı safe projection üret; öğrenci, veli, yoklama, ödev, geri bildirim, özel not, rıza kanıtı, meeting link ve retention ayrıntısını response/DOM/a11y ağacına sokma.
6. Aynı fixture’ı iki workspace ve iki owner ile API seviyesinde negatif test et: owner A, owner B’nin öğrenci/yoklama/özel not/consent kaydını ID bilse bile alamaz; admin otomatik hassas içerik açamaz; team calendar yalnız summary döndürür.

## Kabul kapısı

- /atolyeler artık currentUser + scope ile render ediliyor; admin görünümünde çocuk adları yok.
- Kohort/hafta/oturum rotaları gerçek ve doğrudan açılabilir.
- Yoklama/ödev/feedback/private note state ve API’ye yazılıyor; visibility ayrımı korunuyor.
- Ekip görünümünde hassas alanlar yalnız CSS ile değil response projection ile yok.
- Rıza/retention kapısı kayıt linki ve veli iletişimini gerçekten kilitliyor.
- Calendar event add/open/reschedule/timezone/conflict/audit çalışıyor.
- Temiz PostgreSQL migration + rollback + gerçek session + iki workspace negatif entegrasyon testleri geçiyor.
- Contract dokümanındaki “workshop join yapılmaz” sınırı kaldırılmadan Atölyeler canlı release’e alınmıyor.

## Doğrulama sınırı

Chrome’da ortak sekmeler başka test akışlarıyla eşzamanlı yönlenebildiği için taze sekmede /atolyeler ve /takvim okundu; tekil tıklama sonrası snapshot’lar yalnız bu sekmede kanıt sayıldı. Browser üzerinden gerçek backend endpoint testi yapılmadı; backend README’si zaten PostgreSQL migration’larının çalıştırılmadığını bildiriyor. Bu nedenle backend maddeleri schema/contract/runtime wiring karşılaştırmasıdır, canlı API güvenlik geçişi değildir.
