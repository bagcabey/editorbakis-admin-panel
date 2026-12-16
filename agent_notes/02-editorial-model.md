# Editör Bakış — hizmet kataloğu ve editoryal iş akışı denetimi

**Kapsam:** `Work → Project → selected service item → operation → editor task` modelinin; hizmet adları, alanları, durumları, bağımlılıkları, kalite kapıları, teslimatlar, revizyonlar ve yetki sınırları açısından denetimi.

**Kaynaklar:** [SISTEM-TASARIM-BRIFI.md](C:\Users\omerb\OneDrive\Desktop\editörbakış admin paneli\SISTEM-TASARIM-BRIFI.md), [DERIN-ARASTIRMA-RAPORU.md](C:\Users\omerb\OneDrive\Desktop\editörbakış admin paneli\DERIN-ARASTIRMA-RAPORU.md), [service_catalog.md](C:\Users\omerb\OneDrive\Desktop\editörbakış admin paneli\research_notes\Yayın Yolu Operasyon Mimarisi\service_catalog.md), [permissions_agile.md](C:\Users\omerb\OneDrive\Desktop\editörbakış admin paneli\research_notes\Yayın Yolu Operasyon Mimarisi\permissions_agile.md).

## 1. Karar özeti

Mevcut tasarımın ana fikri doğrudur: eser kalıcı kimliktir; proje ticari/operasyonel dönemdir; bir proje birden fazla hizmet kalemi içerebilir. Ancak backend’e aktarılmadan önce şu terminoloji ve sınırlar kilitlenmelidir:

1. Kanonik zincir `Work → Project → ProjectService → ProjectOperation → EditorTask` olmalıdır.
2. `ProjectItemSelection` ve `ProjectService` aynı varlık olarak birleştirilmelidir. Kanonik tablo/nesne adı `ProjectService`, arayüz adı **Seçili hizmet** olsun.
3. `WorkItem` genel backlog görünümü/projeksiyonu olabilir; editoryal çekirdek varlık olarak `EditorTask` kullanılmalı, aynı işi temsil eden ikinci bir tablo açılmamalıdır.
4. Katalog hizmeti, projede seçilen hizmet, fiilî operasyon, görev, teslim kalemi, teslim olayı, kalite kontrolü ve revizyon turu ayrı nesnelerdir. Bunların tek bir “hizmet durumu” alanında toplanması engellenmelidir.
5. “Bu hafta” durum değildir; haftalık plana ait planlama ilişkisidir. “Teslim edildi”, “yazar kabul etti” ve “baskıya hazır” da aynı durum değildir.

## 2. Kanonik iş modeli

```text
Work (kalıcı eser/manuscript)
└── Project (tek ticari/operasyonel dönem)
    └── ProjectService (projede seçilmiş katalog hizmeti)
        └── ProjectOperation (somut tur, kontrol veya teslim çalışması)
            └── EditorTask (tek kişiye atanabilir iş)
```

Ortak yan ilişkiler:

```text
ProjectService ── OperationDependency ── ProjectOperation
ProjectOperation ── Input/Output FileVersion
ProjectOperation ── QualityCheck / Review
ProjectService ── DeliverableDefinition ── DeliveryEvent
DeliveryEvent ── RevisionRound
```

### Varlıkların kesin anlamı

| Varlık | Cevapladığı soru | Tutmaması gereken bilgi |
|---|---|---|
| `Work` | Bu eser/manuscript hangisi? | Teklif fiyatı, bu döneme ait teslim tarihi |
| `Project` | Bu eser için hangi ticari/operasyonel dönem? | Tek bir hizmete ait görev ayrıntısı |
| `ServiceCatalogItem` | Genel olarak hangi hizmeti sunuyoruz? | Projeye özel fiyat, sahip, gerçek tarih |
| `ProjectService` | Bu projede hangi kapsamı kabul ettik? | Günlük mikro görev ayrıntısı |
| `ProjectOperation` | Şu anda hangi tur/kontrol/teslim çalışıyor? | Katalogdaki genel tanım |
| `EditorTask` | Bir kişinin tamamlayacağı somut iş nedir? | Proje kapsamını, müşteri teslim tarihini veya sahipliği değiştirme yetkisi |
| `DeliverableDefinition` | Bu hizmet hangi çıktıları gerektiriyor? | Gerçekte ne zaman gönderildiği |
| `DeliveryEvent` | Hangi sürüm kime ne zaman gönderildi? | Beklenen teslim listesinin kendisi |
| `RevisionRound` | Teslim sonrası hangi geri dönüş turu açıldı? | Genel proje durumu |
| `QualityCheck` / `Review` | Çıktı kalite kapısından geçti mi? | Editörün üretim görevleri |

`ProjectService` kapsamın sözleşme/teklif anlık görüntüsünü taşır. `ProjectOperation` aynı hizmetin birden çok turunu temsil eder; örneğin redaksiyon için `pass_1`, `author_query_review`, `pass_2`, `clean_copy_review`. Aynı iş için yeni proje açılmaz.

## 3. Hizmet kataloğu düzeltmesi

### 3.1 Kanonik müşteri hizmetleri

| Kod | Kanonik ad | MVP | Not |
|---|---|---:|---|
| `initial_reading` | İlk okuma ve eser değerlendirme | Evet | Yazılı değerlendirme/rapor; düzeltilmiş dosya üretmez |
| `developmental_editing` | Gelişim / geliştirici editörlük | Evet | Yapı, kurgu, bölüm, karakter, tempo ve yeniden yazım öncelikleri |
| `copyediting` | Redaksiyon / kapsamlı metin düzenleme | Evet | İmla, noktalama ve dil bilgisi bu kapsamın içindedir |
| `proofreading` | Son okuma / tashih | Evet | Dizgi veya baskıya yakın PDF üzerinde çalışır |
| `publication_preparation` | Yayına hazırlık | Evet | Birden fazla metin/teslim kaleminden oluşan paket |
| `author_consulting` | Yazar danışmanlığı / yazma koçluğu | Evet | Süreklilik, görüşme ve haftalık geri bildirim akışı |

`flow_line_edit` (akış/üslup/line edit) varsayılan olarak `copyediting` kapsam özelliğidir. Ancak ayrı fiyat, ayrı sahip, ayrı teslim veya ayrı sıra varsa `ServiceCatalogItem` olarak etkinleştirilebilir. Bu karar teklif snapshot’ında `scope.flow_tone` ile saklanır.

`spelling_grammar` (imla/dil bilgisi) seçilebilir müşteri hizmeti değildir; güncel kamu hizmet tanımına göre `copyediting` alt kapsamı ve eski adlar için `ServiceItemAlias` kaydıdır.

### 3.2 Eğitim ve Yayın Yolu

Bunlar aynı katalogda bulunabilir; fakat `item_kind` ile ayrılmalıdır:

- `client_service`: müşteriye/yazara teklif edilen editoryal hizmet.
- `internal_platform_operation`: Editör Bakış’ın kendi Yayın Yolu operasyonu.
- `education_program`: cohort/session/participant/rıza verileri gerektiren eğitim işi.

Yayın Yolu için kanonik iç operasyonlar: `publisher_source_verification`, `publication_content`, `publication_issue`, `author_submission_review`, `moderation`. Bunlar kitap manuscript hizmetleri gibi zorlanmamalıdır. Atölye item’ları katalogda tanımlı olabilir; kendi domain tabloları hazır olmadan aktif genel proje formuna sokulmamalıdır.

### 3.3 Katalog alanları

`ServiceCatalogItem` en az şunları taşımalıdır:

- `code`, `canonical_name`, `aliases`, `domain_id`, `item_kind`, `active` ve görünürlük (`public` / `internal`)
- kısa ve uzun açıklama, kapsam dahil/hariç tanımı
- desteklenen uzmanlıklar ve gerekli editör yetkinlikleri
- ölçüm birimi (`word`, `page`, `hour`, `session`, `content_record`) ve hacim girdileri
- `workflow_template_version`, varsayılan operasyon şablonları
- beklenen teslim tanımları ve kalite/DoD şablonu
- varsayılan review politikası ve zorunlu rol ayrımı
- veri sınıfı, dosya politikası ve arşivleme/retention referansı
- geçerlilik sürümü, `effective_from`, `effective_to`; katalog güncellendiğinde eski teklifleri değiştirmeme kuralı

Fiyat, gerçek süre, müşteri revizyon hakkı ve taahhüt edilen tarih katalogda sabitlenmez. Bunlar kabul edilen teklifin `ProjectService` snapshot’ında tutulur.

## 4. Alan modeli

### `Project`

`work_id`, müşteri/yazar ilişkisi, kabul edilen teklif/sözleşme referansı, proje yöneticisi, birincil baş editör, gizlilik sınıfı, planlanan başlangıç, türetilmiş genel teslim görünümü, `lifecycle_status`, cancellation/archive bilgisi ve audit ilişkisini taşır.

Proje durumu hizmetlerin durumundan türetilen bir özet olmalıdır; bir hizmeti `Revizyonda` diye proje kaydına yazmak yerine proje görünümünde hangi `ProjectService`ın beklediği gösterilmelidir.

### `ProjectService`

Zorunlu alanlar:

- `project_id`, `service_catalog_item_id`, katalog sürümü ve benzersiz kod
- kabul edilen kapsam snapshot’ı: dahil/hariç, ölçüm birimi, hacim, uzmanlık ve varsayımlar
- `sequence` veya sıralama anahtarı; görüntüleme sırası bağımlılığın yerine geçmez
- `owner_id`, gerekiyorsa reviewer ve `required_review_policy`
- planlanan başlangıç, kanonik taahhüt teslimi, gerçek başlangıç/bitiş
- beklenen teslim tanımları, teslim paketi ve dosya erişim sınıfı
- revizyon politikası snapshot’ı: tur limiti, sayım birimi, pencere başlangıç/bitiş, kapsam dışı kural
- `lifecycle_status`, `blocked_reason`, iptal/kapsam değişikliği referansı
- `specialization_id`, özel notlar, oluşturma/değiştirme/audit bilgisi

Kapsam, sıra, sahip, kanonik deadline ve kabul kararı editör görevinin sahibi tarafından değiştirilemez.

### `ProjectOperation`

Her operasyon tek bir üretim, kontrol veya teslim amacına sahip olmalıdır:

- `project_service_id`, `operation_type`, `operation_code`, şablon sürümü ve sıra
- giriş kayıtları/sürümleri, beklenen çıktı ve bağlı `DeliverableDefinition`
- birincil assignee, destekleyenler ve `reviewer_id`; reviewer üreticiden ayrı tutulur
- planlanan/gerçek başlangıç-bitiş, operasyon deadline’ı ve çalışma alanı
- `lifecycle_status`, bekleme/blokaj nedeni, `revision_round_id`
- operasyonun DoD/quality set’i ve karar geçmişi

Operasyon “hizmetin kendisi” değildir; aynı `ProjectService` altında birden çok operasyon olabilir.

### `EditorTask`

Bir görev tek bir yapılabilir işi ve bir operasyonu temsil eder:

- `project_operation_id`, başlık, görev türü ve açıklama
- tek sorumlu `assignee_id`; gerekiyorsa destek ilişkileri
- öncelik, tahmin, plan dönemi, görev due date’i ve çalışma zamanı
- `lifecycle_status`, `progress_note`, blocker bağlantısı, sonraki adım
- izinli input/output dosya veya kayıt referansları
- görev DoD’si, tamamlanma zamanı ve tamamlayan

Editör yalnız kendi görevindeki durum, ilerleme, blokaj, tahmin ve tamamlanma alanlarını değiştirir. `owner_id`, `project_id`, `project_service_id`, müşteri deadline’ı, sınıflandırma, kapsam ve review kararı alan enjeksiyonu ile dahi değiştirilemez.

`WorkItem` adı yalnızca domain’ler arası backlog projeksiyonu olarak kullanılmalı; `EditorTask` ile aynı kaydı temsil eden ikinci kalıcı tablo açılmamalıdır.

## 5. Kanonik durum makineleri

Planlama durumu ile yaşam döngüsü durumu ayrıdır. Her geçişte aktör, UTC zamanı, önceki/yeni değer ve gerekçe audit’e yazılır.

### Proje

`draft → awaiting_acceptance → planned → active → waiting_on_client → completed → archived`

Yan geçişler: `draft/awaiting_acceptance/planned/active → cancelled`; `active ↔ blocked` yalnız gerçekten proje seviyesinde dış engel varsa. `review`, `revision` ve `delivered` proje durumu değildir; hizmet/operasyon/teslim seviyesinde tutulur.

### Seçili hizmet (`ProjectService`)

`proposed → accepted → scheduled → ready → in_progress → internal_review → client_review → revision → approved → delivered → closed`

Her normal üretim durumundan `blocked` veya `waiting_for_input` açılabilir; `cancelled` kontrollü son durumdur. `accepted` tekrar etmez. “Aktif”, “review”, “düzeltme”, “tamamlandı” gibi serbest eş anlamlılar yerine bu sözlük kullanılır.

### Operasyon

`planned → ready → in_progress → internal_review → client_review → revision → approved → delivered → closed`

Girdi eksikliği için `waiting_for_input`, dış engel için `blocked`, vazgeçilen iş için `cancelled` kullanılır. Proof operasyonunda `proof_review` ve `press_ready` domain checkpoint’idir; bunlar genel `approved` ile eş anlamlı değildir.

### Editör görevi

`backlog → planned → in_progress → ready_for_review → completed`

Yan durumlar: `waiting_for_input`, `blocked`, `cancelled`. `Bu hafta` durum değildir; `WeekPlanItem` ile görevin haftaya seçilmesi planlanır. Görev tamamlanması operasyonun veya teslimin otomatik olarak kabul edildiği anlamına gelmez.

### Review ve kalite kontrolü

- Review: `requested → assigned → in_review → changes_requested → approved` veya `waived`.
- Quality check: `pending → passed | failed | not_applicable`.
- Zorunlu kalite maddesi `passed` olmadan ilgili operation `approved` veya `delivered` olamaz.
- Reviewer, zorunlu ikinci kontrol kuralı varsa üreticiyle aynı kullanıcı olamaz.

### Teslim ve müşteri kabulü

Teslimat için iki nesne ayrılmalıdır:

1. `DeliverableDefinition`: hizmetin beklenen çıktı kalemi; ör. rapor, değişiklik izlemeli Word, temiz kopya, PDF düzeltme listesi, biyografi.
2. `DeliveryEvent`: belirli `FileVersion` veya metin çıktısının belirli alıcıya gönderilmesi; kanal, zaman, not ve audit kaydı.

`DeliveryEvent` durumları: `prepared → sent → acknowledged → accepted` veya `changes_requested`; gerektiğinde `superseded`. `sent` müşteri kabulü, `accepted` de baskıya hazır anlamına gelmez.

## 6. Hizmet bazlı operasyon şablonları

### İlk okuma

`intake_and_scope → assessment → report_review → delivery`.

Beklenen çıktılar: yazılı değerlendirme, güçlü/zayıf yönler, somut örnekler, öncelikli gelişim alanları ve sonraki hizmet önerisi. Düzeltilmiş manuscript beklenen çıktı değildir.

### Gelişim editörlüğü

`structural_read → chapter_structure_notes → author_discussion → rewrite_priority_plan → re_assessment → delivery`.

Editör mektubu, yapısal notlar ve yeniden yazım öncelikleri ayrı teslim kalemleri olabilir. Yazarın kararları ayrı kayıt olarak tutulur; tek bir “revizyon” notuna gömülmez.

### Redaksiyon / copyediting

`intake → tracked_changes_pass → query_resolution → author_review → revision_pass → clean_copy → style_sheet_review → delivery`.

`flow_tone` kapsam özelliği açıksa ilgili akış/üslup kalite maddeleri eklenir. Track Changes dosyası, temiz kopya, sorgu yanıtları ve stil notu birbirinden ayırt edilir.

### Son okuma / tashih

`typeset_proof_intake → page_proof_review → correction_list → corrections_applied → final_proof_check → press_ready_review → delivery`.

Girdi dizgili/baskıya yakın PDF olmalıdır. Büyük yapısal değişiklik bu aşamada kabul edilmez; kapsam dışı değişiklik yeni kapsam/review kararı doğurur.

### Yayına hazırlık

`brief → deliverable_item_production → internal_review → package_check → delivery`.

Arka kapak, kısa/uzun biyografi, tanıtım metni, sinopsis, yayınevine sunum dosyası ve künye/dosya hazırlığı ayrı `DeliverableDefinition` satırlarıdır. Tek bir dosya alanına indirgenmez.

### Yazar danışmanlığı

`program_setup → weekly_plan → session_or_feedback → author_submission_review → next_step_decision → cycle_close`.

Bu hizmet dosya düzeltme işi gibi modellenmez. Haftalık teslimler, görüşmeler, geri bildirimler ve hizmet geçişi ayrı operasyon/teslim kayıtlarıdır.

## 7. Bağımlılık modeli

Sadece `sequence` alanı yeterli değildir. `OperationDependency` en az şu alanları taşımalıdır:

- `predecessor_operation_id` veya `predecessor_project_service_id`
- `successor_operation_id` veya `successor_project_service_id`
- bağımlılık türü: varsayılan `finish_to_start`; desteklenen diğer türler açıkça tanımlanır
- `hard_block` / `soft_warning`, minimum gecikme ve gerekçe
- geçerli olduğu workflow sürümü, oluşturucu, audit ve çözülme durumu

Örnek sert bağımlılıklar:

- Gelişim editörlüğünün yapısal kabulü olmadan redaksiyon başlayamaz.
- Redaksiyon ve yazar kararları sabitlenmeden son okuma başlayamaz.
- Dizgili PDF olmadan proof/son okuma başlayamaz.
- Zorunlu ikinci review geçmeden teslim gönderilemez.

Bağımlılık ihlali yeni durum geçişini engellemeli ve nedenini göstermelidir; yalnız kırmızı etiket üretmek yeterli değildir. Döngüsel bağımlılık kaydetme sırasında reddedilmelidir.

## 8. Kalite, DoD ve teslimat

Kalite kontrolü tek “tamamlandı” düğmesi olmamalıdır. `QualityCheckTemplate` maddeleri şu alanlara sahip olmalıdır: kod, açıklama, zorunluluk, uygulanacağı operation türü, kanıt/ek, kontrol eden rol, sonuç, not ve karar zamanı.

Minimum DoD örnekleri:

- İlk okuma: tür/hedef okur, yapı, karakter/anlatıcı, dil/üslup, somut örnekler ve sonraki adım kontrolü.
- Gelişim: bölüm/kurgu, motivasyon, tempo, anlatıcı, tutarlılık ve öncelik planı.
- Redaksiyon: Track Changes, yazar sesi, terim/özel ad listesi, imla/TDK, sorgular, temiz kopya ve stil notu.
- Son okuma: doğru PDF, sayfa ve bölüm başlıkları, dizgi hataları, düzeltme aktarımı ve baskıya hazır kararı.
- Yayına hazırlık: tüm teslim item’ları, kullanım yeri etiketleri, ad/başlık/künye ve kapsam/revizyon kontrolü.

Teslim için zorunlu kapılar:

1. Gerekli çıktıların tamamı mevcut ve doğru `FileVersion`a bağlı olmalı.
2. Zorunlu kalite maddeleri geçmiş olmalı.
3. Açık sorguların sahibi ve kararı belli olmalı.
4. Review kararı alınmış olmalı.
5. Teslim alıcısı, kanal, sürüm, zaman ve not kaydedilmiş olmalı.
6. Teslim sonrası revizyon penceresi ve kalan hak görünür olmalı.

## 9. Revizyon modeli

Revizyon, hizmetin genel durumuna yazılan serbest not değil, teslimle bağlantılı ayrı bir `RevisionRound` kaydıdır.

`RevisionRound` alanları:

- `project_service_id`, bağlı `operation_id` ve `delivery_event_id`
- talebin kaynağı, talep metni, alınma zamanı ve son tarih
- kapsam kararı: `in_scope`, `out_of_scope`, `partial`
- kapsam gerekçesi ve gerekiyorsa yeni teklif/kapsam değişikliği referansı
- sayım birimi ve hak snapshot’ı: tur, sayfa, kelime, saat veya teslim kalemi
- izin verilen, kullanılan ve kalan hak; ücretsiz kampanya/mahsup referansı
- `status`: `requested → triaged → scoped → in_progress → submitted → accepted`; gerektiğinde `changes_requested`, `rejected`, `closed`
- etkilediği dosya sürümleri, görevler, kalite kontrolleri ve karar audit’i

Kampanya ve sözleşme kuralları (`en fazla 3 hizmet`, ücretsiz 1.100 kelime, 30 gün mahsup, 14 gün içinde 2 tur gibi) katalog hizmetine gömülmez; `OfferContext`, `PromotionRule` veya kabul edilen teklif snapshot’ında tutulur. Böylece örnek kampanyası tam projedeki evrensel hizmet kuralına dönüşmez.

## 10. Yetki ve sahiplik sınırı

Yetki kararı `aktif kimlik + rol + çalışma alanı üyeliği + kayıt ilişkisi/sahiplik + veri sınıfı + işlem/alan` bileşimidir; UI’da buton gizlemek güvenlik değildir.

- `Project.primary_editor_id`: projenin editoryal sorumlusu.
- `ProjectService.owner_id`: seçilmiş hizmetin sorumlusu.
- `ProjectOperation.assignee_id`: fiilî operasyon sorumlusu.
- `EditorTask.assignee_id`: günlük işin sahibi.
- `reviewer_id`: kalite/review kararı; zorunlu ayrılık varsa üreticiyle aynı olamaz.
- `CalendarEntry.owner_id`: çalışma zamanı sahibi; kanonik müşteri teslim tarihini değiştirmez.

Editör kendi görevindeki izinli alanları, blokajı ve ilerleme notunu değiştirebilir. Hizmet kapsamı, proje katılımcıları, katalog item’ı, sahip, kanonik deadline, müşteri kabulü, finans/sözleşme ve dosya sınıfı ayrı yetkidir. Admin erişimi de kısıtlı esere otomatik erişim vermez; gerekçeli, süreli override ve her okuma/indirme için audit gerekir.

## 11. Mevcut kaynaklardaki çelişkilerin düzeltilmiş karşılığı

| Çelişki | Karar |
|---|---|
| `ProjectItemSelection` / `ProjectService` | `ProjectService` kanonik isim; `ProjectItemSelection` kaldırılır veya yalnız migration alias olur |
| `EditorTask` / `WorkItem` | `EditorTask` kalıcı editoryal görevdir; `WorkItem` yalnız ortak backlog projeksiyonu olabilir |
| Akış/üslup ayrı hizmet / redaksiyon altı | Varsayılan alt kapsam; ayrı fiyat/sahip/teslim/sıra varsa etkin item |
| İmla/dil bilgisi ayrı hizmet / redaksiyon içinde | Güncel kanıt esas alınır: `copyediting` alt kapsamı; eski ad alias |
| Proje durumu `Kontrolde`, `Revizyonda`, `Teslim edildi` | Bu durumlar hizmet/operation/delivery seviyesine indirilir; proje yalnız genel lifecycle özeti taşır |
| Görevde `Bu hafta` status | `WeekPlanItem` ilişkisi; görev lifecycle’ından çıkarılır |
| `Deliverable` hem beklenen çıktı hem gönderilen dosya | `DeliverableDefinition` ve `DeliveryEvent` ayrılır |
| Revizyon yalnız tur sayısı alanı | Teslimata bağlı, kapsam kararlı ve hak tüketimi izlenen `RevisionRound` açılır |
| Sıra alanı bağımlılık yerine kullanılıyor | Sıra yalnız gösterim/varsayılan plan; gerçek engelleme `OperationDependency` ile yapılır |
| Yazar kabulü, editör tamamlaması ve baskıya hazır aynı akışta | Ayrı review/delivery/press-ready checkpoint’leri kullanılır |
| Yayın Yolu ve kitap editörlüğü aynı servis şablonuna zorlanıyor | Ortak güvenli çekirdek, ayrı domain extension ve ayrı workflow |

## Backend’den önce düzeltilmesi gerekenler — hüküm

Backend bu model sabitlenmeden başlamamalıdır. Önce şu kararlar yazılı şema ve geçiş tablosu olarak kilitlenmelidir:

1. Tek kanonik adlandırma: `Work`, `Project`, `ProjectService`, `ProjectOperation`, `EditorTask`, `DeliverableDefinition`, `DeliveryEvent`, `RevisionRound`.
2. Katalog ile proje snapshot’ı ayrımı; katalog sürümü değişince kabul edilmiş kapsamın değişmemesi.
3. Her katmanın ayrı status enum’u ve izin verilen geçişleri; `Bu hafta`, `review`, `revizyon`, `teslim` gibi plan/karar olaylarının status’a karıştırılmaması.
4. Her aktif hizmet için operation şablonu, zorunlu teslim listesi, DoD/quality kapıları ve zorunlu reviewer politikası.
5. Sert bağımlılık grafiği ve döngü kontrolü; sequence alanının bağımlılık yerine geçmemesi.
6. Teslim olayı, müşteri kabulü, baskıya hazır kararı ve revizyon penceresinin ayrı kayıtlar olması.
7. Revizyon haklarının teklif/kampanya snapshot’ı, kapsam kararı ve kullanım ölçüsüyle izlenmesi.
8. Editörün görev alanı ile baş editörün kapsam/review/teslim yetkisinin sunucu tarafında ayrılması.

**Hüküm:** Bu sekiz karar olmadan yazılacak backend, ilk gerçek redaksiyon turunda hizmet ile görevi, teslim ile kabulü ve revizyon ile yeni kapsamı aynı kayda sıkıştırır; sonradan migration ile düzeltmek güvenilir değildir. Backend yalnız bu kanonik model, geçiş matrisi ve örnek hizmet workflow’ları onaylanmış kabul edilmelidir.
