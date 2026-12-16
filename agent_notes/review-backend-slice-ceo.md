# Backend ilk dikey dilim — CEO/mimar release gate incelemesi

**İnceleme kapsamı:** `backend/README.md`, `backend/POLICY-SPEC.md`, `backend/001_core.sql`, `backend/002_calendar_workshop_delivery.sql`.

## Karar: VETO / NO-GO

Mevcut teslim bir backend dikey dilimi değil; uygulanmamış migration taslağı ve Route Handler/Server Action’a bağlanmamış bir policy sözleşmesidir. Üretim geçişi veto edilmiştir.

Bu veto kodun kötü olduğu anlamına gelmiyor; release gate için gerekli kanıtların bulunmadığı ve şemanın policy sözleşmesiyle bazı noktalarda ayrıştığı anlamına geliyor. `backend/README.md:12` SQL’in henüz execute edilmediğini ve `psql` bulunmadığını açıkça söylüyor. `backend/POLICY-SPEC.md:76-78` da policy gerçek handler ve integration testlerine bağlanmadan hassas endpoint’lerin canlıya açılmamasını şart koşuyor.

## 1. İlk dikey dilimin mevcut durumu

Mevcut artefaktlar:

- `001_core.sql`: workspace, kullanıcı, proje/hizmet/operasyon/görev, dosya, review, kalite ve audit tabloları.
- `002_calendar_workshop_delivery.sql`: takvim, bildirim, grant, atölye, consent/retention, teslim ve revizyon tabloları.
- `POLICY-SPEC.md`: deny-by-default, alan whitelist’i, redaksiyon projeksiyonları ve negatif test niyeti.
- `README.md`: migration önkoşulları ve henüz yapılmamış uygulama işlerinin listesi.

Eksik olanlar:

- `backend/src` veya eşdeğer Route Handler/Server Action/service katmanı.
- Policy kararını her istekte çalıştıran merkezi enforcement kodu.
- Migration runner, uygulanmış şema kanıtı ve CI içindeki temiz PostgreSQL testi.
- Sentetik seed ve iki workspace’li negatif yetki fixture’ı.
- Audit append-only DB rolü/trigger/revoke uygulaması.
- Retention worker, dosya erişim servisi, notification outbox/worker ve restore tatbikatı.
- Otomatik test planının çalışan karşılığı.

## 2. P0 bulgular — düzelmeden release mümkün değil

### P0.1 Policy enforcement yok

`POLICY-SPEC.md` karar şeklini tanımlıyor; fakat bunu uygulayan kaynak kod yok. UI gizleme veya SQL yorumları güvenlik kontrolü değildir. Özellikle nesne, alan ve fonksiyon düzeyi kontroller olmadan şu riskler açıktır:

- Editör A, Editör B’nin ID’siyle görevi okuyabilir/değiştirebilir.
- İstemci `owner_id`, `workspace_id`, `classification`, reviewer veya deadline enjekte edebilir.
- Arama, dashboard, export, bildirim ve dosya URL’si ana endpoint’ten farklı bir redaksiyon uygulayabilir.
- Admin rolü yanlışlıkla hassas içeriğe sınırsız erişim sağlayabilir.

**Zorunlu kontrol:** Kimlik → workspace üyeliği → rol/capability → kayıt ilişkisi → data class → action/field → transition sırasını tek policy servisinde uygula. Her sorgu nesne kapsamını policy ile filtrelemeli; sonradan `if` ile gizlemek kabul edilmemeli. Policy unit test ve gerçek integration test aynı karar tablosunu kullanmalı.

### P0.2 Workspace bütünlüğü DB’de korunmuyor

Tablolarda `workspace_id` bulunması tek başına tenant izolasyonu sağlamıyor. Örnekler:

- `project.work_id` yalnızca `work(id)`’ye referans veriyor; `project.workspace_id` ile `work.workspace_id` aynı olmak zorunda değil.
- `project_service.owner_id`, `project_operation.assignee_id/reviewer_id`, `editor_task.assignee_id`, `review.reviewer_id` için workspace üyeliği veya aktif kullanıcı kuralı yok.
- `file_version.work_id` ile `project_operation.input_file_version_id/output_file_version_id` arasında gerçek FK yok; dosya başka iş/workspace ile bağlanabilir.
- Takvim, cohort, öğrenci ve grant tablolarındaki ilişki ID’leri workspace sınırını DB düzeyinde doğrulamıyor.

**Zorunlu kontrol:** Aynı workspace’i taşıyan composite FK’ler veya DB policy/RLS ile savunma derinliği kur. Atama yapılan her kullanıcı için aktif üyelik, izinli rol ve aynı workspace kontrolü yap. Cross-workspace mutation integration testi release blocker olsun.

### P0.3 Audit yalnızca yorumla append-only

`001_core.sql:183-184` append-only davranışı yorum olarak yazıyor; UPDATE/DELETE reddeden trigger, role revoke veya ayrı yazma yetkisi yok. Ayrıca `before_data` ve `after_data` ham JSON olarak tutulduğu için çocuk, finans, özel not veya dosya içeriğinin audit’e kopyalanma riski var.

Audit şeması policy sözleşmesinin gerektirdiği `reasonCode`, request/correlation ID, session/device, denial nedeni, grant/break-glass ID ve gerçek aktör/override aktörü ayrımını da taşımıyor.

**Zorunlu kontrol:** Uygulama rolünün audit UPDATE/DELETE yetkisini kaldır; yalnız kontrollü audit writer/retention rolü kullan. Trigger veya güvenilir append-only mekanizmasıyla doğrudan değişikliği engelle. Payload allowlist’i uygula; hassas alanlar hash/redacted metadata olarak tutulmalı. Audit yazılamazsa hassas işlem başarıyla tamamlanmamalı. Audit tamper ve denied-access testleri zorunlu.

### P0.4 Şema ile policy sözleşmesi drift etmiş

Somut uyuşmazlıklar:

- Policy görev için `progress_note` ve izinli `output_file_id` kabul ediyor; `editor_task` bu alanları taşımıyor.
- Policy PATCH’te `project_id` diyor; şemadaki görev ilişkisi `project_operation_id`.
- Policy’deki `dataClass` adları tasarım belgelerindeki `team_summary`, `work_restricted`, `private_editor`, `child_sensitive`, `financial_legal`, `public_content` sınıflarıyla eşleşmiyor; SQL enum’unda `internal`, `manuscript`, `student_sensitive`, `private_note`, `finance` var.
- Policy rollerinde admin/lead/editor/coordinator bulunuyor; üst tasarım belgelerindeki operations, finance, workshop_owner, content_editor ve viewer kapsamı yok.
- Takvim policy’si `team_summary`, `project_shared`, `safe_label`, `is_system_deadline` bekliyor; SQL’de `workspace`, ham `title` ve bu kanonik deadline ayrımı var.

**Zorunlu kontrol:** Tek bir versioned domain contract üret; enum, alan whitelist’i, DTO, policy ve test fixture aynı kaynaktan türesin veya CI drift testiyle eşleşsin. Drift varsa migration uygulanmadan önce release durur.

### P0.5 Migration uygulanabilirliği ve rollback kanıtı yok

SQL henüz çalıştırılmamış. `CREATE TYPE`, FK döngüsü, enum değişiklikleri, extension yetkisi, transaction davranışı, temiz kurulum ve tekrar çalıştırma idempotency’si doğrulanmamış. Down migration veya expand/contract rollback prosedürü bulunmuyor.

**Zorunlu kontrol:** Temiz ephemeral PostgreSQL’de migration’ı CI’da çalıştır; schema dump ve migration checksum sakla. Her migration için geri dönüş planı yaz. Büyük veya veri kaybı riski taşıyan değişikliklerde expand → backfill → enforce → contract sırası kullan. Uygulama başarısız olursa hangi noktada ileri/geri alınacağı runbook’ta komut ve sorumluyla yazılı olsun.

## 3. P1 bulgular — üretim öncesi kapatılacak

### 3.1 İlişkisel ve durum bütünlüğü

- `updated_at` alanları var ancak otomatik güncelleyen trigger yok.
- Durum geçişleri enum ile sınırlı; hangi geçişin kim tarafından yapılacağı ve önkoşulları DB/policy seviyesinde görünmüyor.
- `operation_dependency` döngüleri engellemiyor; successor için indeks de yok.
- `project_service` üzerindeki `(project_id, catalog_item_id)` tekilliği aynı katalog hizmetinin paralel/tekrarlı kalem ihtiyacını yasaklıyor; bu iş kuralı bilinçli karara bağlanmalı.
- `review` ve kalite kararlarının geçmişi append-only event olarak tutulmuyor; mevcut satırın güncellenmesi karar zincirini kaybettirebilir.
- Dosyanın proje/hizmet/operasyon bağlamı FK ile sabitlenmediği için yanlış dosya teslimi mümkün.

**Kontrol:** FK ve check constraint’leri güçlendir; status transition tablosu/policy’si ekle; optimistic locking mutation’da zorunlu olsun; her karar yeni event üretmeli; dosya bağlamı aynı workspace ve iş zinciriyle doğrulanmalı.

### 3.2 Hassas veri ve consent/retention

- `student_record.guardian_ref` açık `text`; bunun kimliklendirme, şifreleme ve erişim modeli tanımlı değil.
- Ciphertext alanları için key version, nonce/algorithm, key rotation ve decrypt audit alanları yok.
- `consent_record` aynı öğrenci/amaç için tek satır tutuyor; yenileme, geri çekilme geçmişi, kanıt, veren kişi ve zaman çizgisi kaybolabilir.
- `retention_record` legal hold nedeni, imha kanıtı, backup kopyası durumu ve başarısız imha/retry bilgisi taşımıyor.
- Hassas tabloların çoğu `workspace_id` taşımıyor; kapsam cohort üzerinden türese de RLS/policy uygulanmadan güvenli olduğu kanıtlanmış değil.

**Kontrol:** Consent event geçmişi ve kanıt referansı ekle; encryption envelope/key version standardını belirle; retention worker ve legal-hold akışını gerçek veritabanı/dosya yedekleriyle test et; imha işlemini doğrulanabilir sonuç ve audit ile kapat.

### 3.3 Dosya, teslim ve bildirim

- `file_version` scan durumunu tutuyor fakat tarama servisi, quarantine, MIME sniffing, boyut politikası ve signed URL/expiry mekanizması yok.
- `delivery_event.recipient_ref` serbest metin; alıcı kimliği, iletişim izni ve teslim kanıtı modellemesi yok.
- Notification tablosunda kanal, sent_at, error code, retry schedule ve delivery attempt geçmişi yok. `status=sent` tek başına teslim edildiği anlamına gelmez.
- `access_grant.actions` serbest `text[]`; izinli action sözlüğü, read-only default, ikinci onay ve grant kapsamı/işlemi için DB check yok.

**Kontrol:** Dosya erişimini ayrı policy + kısa ömürlü signed URL servisine bağla; her download/preview audit olsun. Notification outbox/worker, idempotency, retry ve hassas payload redaksiyonu ekle. Grant action’larını enum/allowlist yap; break-glass ve revocation testlerini ekle.

## 4. Zorunlu test planı

### Gate A — migration ve veri bütünlüğü

1. Temiz PostgreSQL kurulumunda 001 + 002 başarıyla çalışır.
2. Migration tekrar çalıştırma davranışı ve checksum doğrulanır.
3. Her foreign key, check, unique ve enum sınırı için negatif DB testi vardır.
4. Cross-workspace work/project/service/file/assignment/grant ilişkisi reddedilir.
5. Pasif/suspended kullanıcıya yeni atama ve mutation reddedilir.
6. Optimistic-lock çatışmasında ikinci yazma 409/conflict döner; veri kaybı olmaz.
7. Durum geçişleri geçersiz sıçrama ve yetkisiz aktörle reddedilir.

### Gate B — policy/API integration

Her test API/Route Handler seviyesinde gerçek auth context ile çalışmalı; yalnız mock policy testi kabul edilmez.

- Editör A, Editör B’nin görevini GET/PATCH/arama/export ile alamaz.
- Alan enjeksiyonu `owner_id`, workspace, classification, deadline, reviewer ve review kararını değiştiremez.
- Admin, break-glass olmadan manuscript, çocuk gözlem, öğrenci metni ve dosya açamaz.
- Break-glass tek kaynak/işlem/süre ile çalışır; süresi dolunca GET/preview/download reddedilir.
- Workshop owner A, B’nin cohort/student/guardian/attendance/homework/feedback kaydını ID veya filtre ile alamaz.
- Koordinatör güvenli özet dışında öğrenci/özel not verisi alamaz.
- Arama, dashboard, notification, export ve pagination hiçbir hassas ID/alanı sızdırmaz.
- Üretici kendini zorunlu reviewer yapamaz; review kararını geri dönük ezemez.
- Pasif kullanıcı eski token, açık session ve signed URL ile erişemez.

### Gate C — audit, dosya ve operasyon

- İzinli ve reddedilen her hassas işlem doğru aktör, kaynak, sonuç, reason code ve correlation ID ile audit’e girer.
- Uygulama rolü audit UPDATE/DELETE yapamaz; doğrudan DB denemesi reddedilir.
- Audit payload’ında plaintext çocuk/finans/manuscript içeriği yoktur.
- Zararlı dosya, sahte MIME, boyut aşımı, expired URL, başka workspace file ID ve download replay reddedilir.
- Notification retry aynı bildirimi iki kez eyleme dönüştürmez; başarısız teslim alarm üretir.
- Retention worker legal hold’da silmez; silme sonrası uygulama, dosya deposu ve yedek kopyası için kanıt üretir.
- Backup restore sonrası kayıt, dosya referansı, audit zinciri ve policy testleri yeniden geçer.

### Gate D — performans ve erişilebilirlik

- Yetki filtreleri pagination ve arama altında da tam uygulanır; veri seti büyüdüğünde bellek içi filtreye düşmez.
- Hassas listelerde erişim sızıntısı olmayan indeks planı ve kabul edilen p95 sınırı ölçülür.
- 401/403/404 ayrımı enumeration riski yaratmayacak şekilde kararlaştırılır.
- Kritik hata, audit writer, queue, retention ve backup alarmı gözlemlenir.

## 5. Rollback ve üretime geçiş kapısı

### Rollback runbook zorunlulukları

- Migration öncesi doğrulanmış backup, restore noktası ve checksum.
- Şema değişikliğinin geri alınabilir ve veri kaybı yaratmayan yolu.
- Uygulama sürümü ↔ migration uyumluluk matrisi.
- Queue/outbox durdurma, tekrar başlatma ve idempotency prosedürü.
- Signed URL, grant ve oturum iptalinde geri dönüş davranışı.
- Restore sonrası policy, audit, dosya ve retention doğrulama komutları.
- Tek bir teknik sahip ve başarısızlıkta eskalasyon süresi.

### Release checklist

- [ ] Temiz PostgreSQL migration kanıtı ve schema dump var.
- [ ] Policy gerçek handler/service katmanında enforce ediliyor.
- [ ] Domain contract ile SQL/policy/test fixture drift etmiyor.
- [ ] Cross-workspace, BOLA, mass assignment, BFLA, SoD ve deactivation testleri CI’da yeşil.
- [ ] Audit append-only DB yetkisi/trigger ile kanıtlı.
- [ ] Dosya scan, signed URL, preview/download ayrımı ve audit tamam.
- [ ] Consent/retention/legal hold/imha kanıtı tamam.
- [ ] Backup restore tatbikatı RPO/RTO içinde başarıyla tamamlandı.
- [ ] Notification outbox/retry/redaction/alerting çalışıyor.
- [ ] Rollback provası test ortamında yapıldı.
- [ ] Sentetik seed dışına çıkılmadı; gerçek veri aktarımı için geri dönüş planı var.
- [ ] İzleme, alarm, on-call ve olay müdahale sorumluları tanımlı.

## 6. Veto kaldırma koşulu

Veto ancak aşağıdaki sırayla kaldırılabilir:

1. Schema/policy drift kararları kilitlenir ve migration düzeltilir.
2. Temiz PostgreSQL’de migration + rollback doğrulanır.
3. Merkezi policy gerçek ilk endpoint’lere bağlanır.
4. İki workspace’li sentetik fixture ile negatif integration suite çalışır.
5. Audit append-only, dosya erişimi, retention ve restore kanıtı eklenir.
6. Release checklist’inin tüm maddeleri bağımsız bir reviewer tarafından imzalanır.

**Son hüküm:** Mevcut backend teslimi tasarım yönü olarak ilerlenebilir, fakat `backend/src` ve çalışan test kanıtı bulunmadığı için üretime alınamaz. Güvenlik enforcement, workspace veri bütünlüğü, append-only audit ve restore/rollback kanıtı tamamlanmadan bu release’e CEO/mimar onayı verilmemelidir.
