# Editör Bakış — Döngü 2 CEO / Mimar Retest ve Release Gate

**Tarih:** 16 Aralık 2026  
**Kapsam:** `prototype/index.html`, `P0-KARAR-KAYDI.md`, `TEKNIK-MIMARI-KARAR-KAYDI.md`, `backend/001_core.sql`, `backend/POLICY-SPEC.md`  
**Sınır:** Kod ve ortak dosyalar değiştirilmedi. Bu dosya yalnız retest kararını kaydeder.

## Net karar

**NO-GO — döngü 2 release gate geçilmedi.**

Prototipte kimlik fixture’ı, yerel sahiplik filtresi, Yayın Yolu için güvenli sonuç ve bazı modal akışları eklenmiş. Ancak bunlar yalnız istemci tarafı ve bellek içi davranış. Teknik karar kaydı Next.js/Route Handler/Drizzle/PostgreSQL/OIDC/policy/audit zincirini seçmiş olsa da bu zincirin uygulanmış kodu, migration runner’ı veya testleri çalışma alanında bulunmuyor. `backend/` altında yalnızca SQL taslağı ve policy metni var.

Bu nedenle “policy hazır”, “ilk dikey dilim çalışıyor” veya “şema canlıya hazır” denemez.

## 1. Döngü 2’de doğrulanan ilerlemeler

### P-01 — Kimlik fixture’ı düzeltildi, fakat yalnız UI seviyesinde

- **Kanıt:** `prototype/index.html:397` `currentUser` tanımlı; `:455-459` dashboard kişisel işleri bu kullanıcıdan filtreliyor; `:481-483` “Bana ait” ve editör filtresi güncel kullanıcıya göre çalışıyor; `:508` kişisel takvim adı güncel kullanıcıdan geliyor.
- **Karar:** Önceki B-01’in görsel/fixture kısmı kapatılmış sayılabilir.
- **Açık veto:** `currentUser` sabit bir demo nesnesidir; session’dan gelmiyor. API ve server policy olmadan gerçek sahiplik kanıtı değildir.
- **Kabul:** En az iki gerçek persona ile Route Handler/Server Action testinde aynı kayıt farklı redakte projeksiyonla dönmeli; client state değiştirilerek sahiplik aşılamamalı.

### P-02 — Yayın Yolu görünür üründen çıkarılmış, route güvenli sonuca dönüyor

- **Kanıt:** `prototype/index.html:406-408` katalogda yalnız editoryal/eğitim alanları var; `:525-546` route `notFoundPage()` ile güvenli çalışma paneli mesajı döndürüyor.
- **Karar:** P0 kapsam kararının UI tarafı büyük ölçüde uygulanmış.
- **Açık veto:** `yayinYoluPage()` ölü kod olarak `:525` civarında hâlâ duruyor; breadcrumb label’ında `yayinyolu` kalmış (`:450`); bu, route/seed temizliğinin tamamen bitmediğini ve yanlışlıkla tekrar bağlanma riskini gösteriyor.
- **Kabul:** Temiz build’de route, test fixture’ı, breadcrumb ve dead renderer kaldırılır; `/yayinyolu` yalnız güvenli 404/redirect olarak test edilir; katalog migration/seed’inde Yayın Yolu kaydı bulunmaz.

## 2. Şema doğruluğu ve model riskleri

### S-01 — “Core schema” P0 kapılarını karşılamıyor

- **Kanıt:** `backend/001_core.sql:17-181` yalnız workspace/user/membership, work/project/service/operation/task, review/quality ve audit tablolarını kuruyor.
- **Eksik bağlam varlıkları:** `CalendarEntry`, `Notification`, `RevisionRound`, `DeliverableDefinition`, `DeliveryEvent`, `OperationDependency`, `RetentionRecord`, erişim grant/break-glass, consent, Program/Cohort/Student/Guardian/Session/Attendance/WeeklyPlan/Feedback.
- **Etki:** `P0-KARAR-KAYDI.md:39-75` ve `TEKNIK-MIMARI-KARAR-KAYDI.md:51-65`te canlı için zorunlu olan takvim, atölye, retention, teslim, dosya ve işletim kapıları şemada temsil edilemiyor.
- **Öncelik:** Blocker.
- **Karar:** Bu migration yalnız ilk iş dilimi için daraltılmışsa adı ve kapsamı açıkça “P0-2 editorial core” olmalı; canlı schema/release kapısı olarak kullanılmamalı. İlk dikey dilime girmeyen varlıklar endpoint açılmadan ayrı migration ve policy ile eklenmeli.
- **Kabul:** Şema matrisi her P0 kapısı için tablo/alan/policy/audit/retention sahibini gösterir; eksik varlık için endpoint veya UI seed’i açılmaz.

### S-02 — Workspace bütünlüğü veritabanında garanti edilmiyor

- **Kanıt:** `work.workspace_id` ve `project.workspace_id` ayrı alanlar (`:42-64`); `project.work_id` yalnız `work(id)`ye FK. `project_service` yalnız `project(id)`ye FK (`:79-93`); owner/assignee/reviewer kullanıcı FK’ları workspace üyeliğiyle birleşmiyor.
- **Etki:** Uygulama hatasıyla başka workspace’e ait Work, Project veya kullanıcı ilişkilendirilebilir. Policy uygulama açığı olduğunda cross-workspace veri sızıntısı oluşur.
- **Öncelik:** Blocker.
- **Karar:** Ya composite FK/unique anahtarlarıyla workspace zinciri DB’de zorlanacak ya da transaction içindeki merkezi policy + DB RLS ile aynı invariant kanıtlanacak. Yalnız route handler kontrolü yeterli kabul edilmeyecek.
- **Kabul:** Cross-workspace insert/update denemesi hem servis hem DB seviyesinde reddedilir; negatif testte farklı workspace ID kombinasyonları güvenli red verir.

### S-03 — Proje yaşam döngüsü yanlış kısıtlanmış olabilir

- **Kanıt:** `project:53-65` `unique (workspace_id, work_id)` ile bir Work için workspace başına tek Project’e izin veriyor. Oysa kanonik model `Work → Project` ve önceki raporlar bir eserin zaman içinde birden fazla operasyonel/ticari dönemi olabileceğini söylüyor.
- **Etki:** Aynı eser için yeni teklif/operasyon dönemi açılamaz; arşivlenmiş proje sonrası yeni proje veya yeniden çalışma migration zorlar.
- **Öncelik:** High; migration uygulanmadan blocker.
- **Karar:** Tek proje kararı bilinçli ve yazılı değilse unique kaldırılmalı; `project_number`/`lifecycle` veya aktif dönem kuralı ayrı modellenmeli.
- **Kabul:** Aynı Work için arşivlenmiş eski ve yeni aktif Project oluşturulur; yanlışlıkla ikinci aktif dönem gerekiyorsa business rule ile reddedilir, DB unique ile tüm tarihsel dönemler engellenmez.

### S-04 — Dosya ve operasyon ilişkileri eksik/uyumsuz

- **Kanıt:** `file_version:96-109` Work’e bağlı ama `project_operation.input_file_version_id` ve `output_file_version_id` (`:111-124`) herhangi bir FK’ye bağlı değil. `file_version` için sürüm numarası, retention/delete state, signed URL revocation veya project service kapsamı yok.
- **Etki:** Var olmayan dosya referansı yazılabilir; dosya hangi operasyon çıktısı olduğu, hangi sürümün teslim edildiği ve imha kapsamı ispatlanamaz.
- **Öncelik:** Blocker dosya/review/teslim endpoint’i için.
- **Karar:** Input/output alanları gerçek FK olmalı; `FileVersion` project operation/service, version number, scan result, storage generation, retention ve revocation ilişkilerini taşımalı.
- **Kabul:** Yetkisiz/var olmayan/file-scope dışı input-output bağlama reddedilir; temizlenmemiş dosya review/teslim girdisi olamaz; download audit ve expired signed URL testleri geçer.

### S-05 — Status enum var, transition policy yok

- **Kanıt:** `backend/001_core.sql:10-15` enum’lar oluşturuyor; ancak geçiş tablosu, transition actor/reason/audit bağlantısı, quality prerequisite veya state-specific constraint yok. `prototype/index.html:570-605` kullanıcıya tüm `statusClassMap` değerlerini seçtiriyor ve geçişi doğrudan local state’e yazıyor.
- **Etki:** `draft → delivered`, `completed → active` veya review/quality kapısını atlayan geçişler mümkün; P0 karar kaydındaki “kalite kapısı geçmeden review/teslim açılamaz” kuralı uygulanmıyor.
- **Öncelik:** Blocker.
- **Karar:** Her aggregate için transition matrix ve policy command kurulmalı; enum yalnız sözlük, güvenlik kontrolü değildir. UI yalnız policy’nin izin verdiği geçişleri göstermeli; server aynı kuralı yeniden kontrol etmeli.
- **Kabul:** Yetkisiz ve önkoşulsuz geçişler 403/409 ile reddedilir; önce/sonra/actor/reason audit’e yazılır; aynı version ile ikinci mutation conflict verir.

### S-06 — Policy ile SQL alan sözleşmesi uyuşmuyor

- **Kanıt 1:** `backend/POLICY-SPEC.md:39-45` editör görevinde izinli `output_file_id` ve reddedilecek `owner_id` tanımlıyor; `editor_task:126-137`de `output_file_id` veya `owner_id` kolonu yok, yalnız `assignee_id` var.
- **Kanıt 2:** Policy’nin `:68` mass-assignment örneği `project_id` diyor; SQL’de EditorTask ilişkisi `project_operation_id` üzerinden. Test payload adı ile handler/schema adı aynı değil.
- **Kanıt 3:** Policy `student_sensitive`, `private_note` gibi sınıfları kullanıyor; önceki sözleşmelerde `child_sensitive`, `team_summary`, `public_content`, `audit_only` gibi sınıflar da tanımlanmıştı. SQL enum `:9` bu sözlüğün tamamını taşımıyor.
- **Etki:** Policy testi yeşil görünse bile gerçek mutation alanını kontrol etmeyebilir; hassasiyet sınıfları farklı katmanlarda farklı yorumlanır.
- **Öncelik:** Blocker.
- **Karar:** Tek IDL/şema kaynağı üretilecek; policy field whitelist’i doğrudan domain command/input schema’dan türetilecek. `owner` ile `assignee` ayrımı ve data-class canonical sözlüğü yazılıp migration’a yansıtılacak.
- **Kabul:** Her policy alanı gerçek request schema ve DB kolonu/ilişkisiyle birebir eşleşir; bilinmeyen alanlar 400, yasak alanlar 403; tüm negatif testler gerçek handler’a karşı çalışır.

### S-07 — Audit append-only yalnız yorum olarak kalmış

- **Kanıt:** `backend/001_core.sql:163-184` audit tablosu ve yorum var; trigger, `REVOKE`, app role, `request_id`, session/device, denial reason standardı veya controlled retention procedure yok.
- **Etki:** Uygulama rolü audit geçmişini değiştirebilir/silebilir; olay korelasyonu ve gerçek aktör/override kanıtı eksik kalır.
- **Öncelik:** Blocker.
- **Karar:** Audit yazma yolu uygulama tablosundan ayrılmalı; append-only DB grant/trigger/RLS, correlation/request/session alanları, safe before/after redaction ve retention prosedürü uygulanmalı. Audit yazılamıyorsa hassas mutation başarıyla dönmemeli.
- **Kabul:** App role update/delete yapamaz; reddedilen erişim, hassas okuma, download, role/grant değişimi, restore ve retention olayları correlation ID ile sorgulanır; audit tamper testi geçer.

### S-08 — Null sahiplik ve reviewer invariants zayıf

- **Kanıt:** `project_service.owner_id`, `project_operation.assignee_id`, `editor_task.assignee_id` nullable (`:85,116,130`); yalnız reviewer-owner/assignee eşitliği check’i var (`:93,123`). `POLICY-SPEC.md:25-49` ise owner/relation tabanlı karar veriyor.
- **Etki:** “sahipli” akışlar sahipsiz kayıtla açılabilir; policy’nin owner scope’u null durumunda belirsizleşir; zorunlu reviewer/assigned scope DB’de karşılanmaz.
- **Öncelik:** High; ilk dikey dilim için blocker.
- **Karar:** Draft/proposed ile accepted/active durumların zorunlu alanları ayrılmalı; transition command accepted/active kayıt için owner/assignee/reviewer/workspace membership invariant’ını transaction içinde doğrulamalı.
- **Kabul:** Sahipsiz kayıt yalnız açık draft durumunda mümkündür; active/accepted/ready_for_review geçişi gerekli sahiplik ve reviewer olmadan reddedilir.

## 3. Auth ve policy uygulama açığı

### A-01 — Uygulanmış auth/policy/handler/test yok

- **Kanıt:** `backend/` içinde yalnız `001_core.sql` ve `POLICY-SPEC.md` var; `TEKNIK-MIMARI-KARAR-KAYDI.md:11-18,28-42,51-65` Next.js/Route Handler/Server Action, OIDC, Drizzle ve testleri hedef olarak tanımlıyor ama repo’da bu uygulama dosyaları yok.
- **Etki:** Policy “implementation contract” değil, tasarım metni olarak kalmış. Auth, default-deny, session revocation, RLS, audit ve negative authorization gerçekte çalışmıyor.
- **Öncelik:** Blocker.
- **Karar:** İlk dikey dilim, gerçek server boundary ve integration test olmadan release adayı sayılamaz.
- **Kabul:** En az `getSession → workspace scope → policy decision → projection/command → audit` akışı çalışan handler’larda görünür; iki persona ile Playwright/API negatif testleri CI’da geçer.

### A-02 — Prototip mutation’ları kalıcı değil ve policy’siz

- **Kanıt:** `prototype/index.html:397-421` state bellekte; `:598-618` edit/status/new-job işlemleri yalnız `state.jobs`/`state.activities` değiştiriyor. `fetch`, storage veya backend çağrısı yok.
- **Etki:** Sayfa yenilenince iş, durum, sahiplik ve geçmiş kaybolur; kullanıcı UI policy’sini aşan değişikliği server reddedemez.
- **Öncelik:** Blocker.
- **Karar:** Prototip yalnız UX fixture olarak kalmalı; ilk dikey dilim gerçek API’ye bağlanmadan “çalışıyor” kabul edilmemeli.
- **Kabul:** Yeni iş ve status mutation sayfa yenilemesinden sonra korunur; ikinci kullanıcı aynı sonucu policy’ye göre görür; reddedilen mutation DB’de değişiklik oluşturmaz ve audit’e yazılır.

### A-03 — UI policy ile gerçek domain kuralları hâlâ uyuşmuyor

- **Kanıt:** `prototype/index.html:570-574` editör sahibi için tüm demo status’larını seçenek olarak açıyor; `:603-606` review/quality/transition kontrolü olmadan yazıyor. `:499-500` checkbox’lar gerçek görev kaydı değil, progress’e göre türetilen statik markup. `:513-514` ekip yükü sabit fixture.
- **Etki:** UI, P0 karar kaydındaki kanonik durum/quality/review ayrımını yanlış öğretir; canlı API’ye bağlandığında yeniden tasarım gerekir.
- **Öncelik:** High; backend dikey dilimi öncesi blocker.
- **Karar:** UI transition seçeneklerini server capability’den almalı; görev, operation, review ve quality ayrı kaynaklardan gelmeli. Static checkbox yalnız tasarım örneği ise açıkça fixture olarak etiketlenmeli.
- **Kabul:** Her status option geçerli transition matrix’ten gelir; önkoşulsuz teslim/review gösterilmez; görev güncellemesi gerçek EditorTask ID/version ile yapılır.

### A-04 — Atölye hassas veri hâlâ genel prototype yüzeyinde

- **Kanıt:** `prototype/index.html:517-522` genel `/atolyeler` ekranında öğrenci isimleri/statusları, yaş bandı ve Zoom kanalını statik olarak gösteriyor; “Öğrencileri gör” ve “Yeni program” kontrolleri handler’sız; workshop için SQL tablosu yok.
- **Etki:** Ekip özeti görünümünde çocuk verisi sızıntısı riski; owner/read-only, consent, retention ve session lifecycle test edilemiyor.
- **Öncelik:** Blocker, Atölyeler P0’da tutuluyorsa.
- **Karar:** Atölyeler ya P0 release’ten çıkarılacak ya da ayrı güvenlik dilimi olarak tamamlanacak. Statik çocuk isimleri genel dashboard/prototype route’unda tutulamaz.
- **Kabul:** Owner persona dışında response/DOM öğrenci adı, veli, yoklama, ödev, rıza kanıtı içermez; cohort/session/consent/retention handler ve negatif testleri geçer.

## 4. İlk dikey dilim için zorunlu sıra

1. **G0 — Sözleşme eşleme:** Policy field/state/data-class sözlüğünü SQL ve request schema ile birebir eşleştir; ölü Yayın Yolu kodunu temizle; Project çoklu dönem kararını kilitle.
2. **G1 — Gerçek auth boundary:** OIDC adapter, session/revocation, workspace membership ve test persona fixture’ları.
3. **G2 — DB integrity:** workspace composite invariant/RLS, membership FK yaklaşımı, owner/assignee state rules, real file FK, transition tables, append-only audit grants/triggers.
4. **G3 — Policy engine + projections:** `PolicyDecision`, field whitelist, redacted team projections, denial audit; unit + integration negative tests.
5. **G4 — İlk vertical slice:** login → workspace → jobs list → new Project + ProjectService → detail → EditorTask update → audit → refresh persistence. Gerçek Route Handler/Server Action ve transaction.
6. **G5 — Takvim:** CalendarEntry, timezone/recurrence/conflict, mine/team redaction, canonical deadline protection, notification outbox/idempotency.
7. **G6 — Atölye veya çıkarma:** Atölye tutuluyorsa cohort/session/student/attendance/feedback/consent/retention; aksi halde route/fixture/seed kaldırma.
8. **G7 — Dosya/review/teslim:** FileVersion FK/scope/scan/signed URL, QualityCheck prerequisite, Review/Revision/Delivery, retention/legal hold.
9. **G8 — Operasyon ve release:** restore, RPO/RTO, monitoring/alerts, incident/runbook, migration rollback, accessibility/mobile/pilot journeys.

Bu sıra içinde G0–G4 geçmeden G5–G8’e ilerlenmez. Atölye ve dosya endpoint’leri G3 policy testlerinden bağımsız açılmaz.

## 5. Açık release veto koşulları

Aşağıdakilerden biri varsa karar **NO-GO** kalır:

- `backend/` yalnız taslak SQL/policy metni içeriyor; gerçek auth, handler, policy engine veya integration test yok.
- Policy alanları SQL/domain/request schema ile birebir eşleşmiyor (`output_file_id`/`owner_id`/`assignee_id` örneği).
- Cross-workspace bağlar DB/policy ile reddedilemiyor.
- Status enum var fakat transition matrix, quality/review prerequisite ve auditli command yok.
- Kalıcı olmayan prototype mutation’ı canlı akış gibi sunuluyor.
- Audit append-only teknik grant/trigger/procedure ile kanıtlanmıyor.
- Atölye öğrenci/çocuk verisi owner/read-only/consent/retention olmadan genel route’ta görünüyor.
- Dosya FK, scan, signed URL, download audit, retention ve restore testi yok.
- Aynı Work için Project dönemleri kararı yazılı değil veya yanlış unique ile engelleniyor.
- P0-KARAR-KAYDI.md’deki yedi kapının herhangi biri kanıtla geçmemiş.

## Son hüküm

**Döngü 2 sonucu: NO-GO.** UI yönü ve karar kayıtları ilerlemiş olsa da sistem henüz uygulama değil; şema ile policy arasında sözleşme kırıkları ve gerçek server enforcement yok. İlk kabul edilebilir sonraki adım yeni ekran eklemek değil, G0–G4 sırasıyla gerçek auth/policy/DB integrity/ilk kalıcı dikey dilimi kanıtlamaktır. Bu kanıtlar olmadan canlı release, güvenli bir ürün değil yalnız güvenli görünen bir demo olur.
