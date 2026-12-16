# Editoryal operasyonu tek çekirdekte birleştir

Editör Bakış için kalıcı çözüm, hizmetleri ayrı menülere bölen bir admin paneli değil; **eser/proje, seçilmiş hizmet, editör işi, takvim, atölye ve Yayın Yolu operasyonlarını ortak bir kayıt ve yetki çekirdeğinde buluşturan** üç alanlı bir operasyon sistemidir. Bir roman tek bir `work/project` olarak açılmalı; gelişim editörlüğü, akış/üslup çalışması, redaksiyon/copyediting ve son okuma aynı proje içinde ayrı seçilmiş hizmet kalemleri olarak izlenmelidir. Ekip herkesin güvenli durum, yük ve uygunluk özetini görmeli; ancak editör yalnız kendi işini ve kendi takvim ayrıntısını değiştirebilmelidir. Atölyeler, özellikle çocuk programları, editör sahipli kohortlar ve amaç-bazlı rıza ile ayrı bir hassas veri alanı olarak modellenmelidir. Agile burada backlog–haftalık plan–blocker–review–DoD döngüsü anlamına gelir; genel amaçlı proje yönetimi özellikleri anlamına gelmez. Önerilen uygulama sırası önce yetki ve editoryal çekirdeği, hemen ardından atölye mahremiyetini, sonra Yayın Yolu moderasyonunu güvenceye alır.

## Kamu sitesi üç ayrı operasyon alanını zaten gösteriyor

### Doğrulanmış kamu gerçekleri

Editör Bakış’ın kamu hizmetleri aşamaya göre ayrılıyor: ilk okuma ve eser değerlendirme, gelişim/geliştirici editörlük, redaksiyon, son okuma/tashih, yayına hazırlık ve yazar danışmanlığı. Güncel redaksiyon sayfası imla, noktalama ve dil bilgisini redaksiyonun içinde sayıyor; bunlar ayrı bir hizmet olarak sunulmuyor ([Redaksiyon](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/redaksiyon/)). Tür ve uzmanlıklar ise roman/öykü, akademik/tez, ilahiyat/felsefe, çocuk kitabı ve anı/biyografi gibi ayrı hizmetler değil, aynı hizmete uygulanan uzmanlık bağlamlarıdır ([Hizmetler](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/)).

Yayın Yolu kamu sitesinde rehber, haber/bülten, yayınevi rehberi, Denemeler, Fikir Masası, Yazar Sesleri ve Yazar Masası aynı ürünün farklı child route’ları olarak çalışıyor. Ana sayfa “kaynağı belli bilgi”, gerçek yazar deneyimi ve üyelik gerektirmeyen keşif vaadini öne çıkarıyor; yayınevi kitaplığı arama, tür ve dosya kabul filtreleri ile kaynak/son kontrol bilgisini birlikte gösteriyor ([Yayın Yolu](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/), [Yayınevi kitaplığı](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/)). Yazar Sesleri’nde e-posta doğrulama, editör okuması, yayınevinin cevap hakkı ve bildirim/kaldırma akışı bulunuyor; Yazar Masası’nda eser kartı editör incelemesinden geçiyor ve yayınevi iletişimi platform üzerinden aktarılıyor ([Topluluk İlkeleri](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/topluluk-ilkeleri/), [Kullanım Koşulları](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kullanim-kosullari/)). Bu gerçekler, Yayın Yolu’nun kitap dosyası ekranına eklenmiş basit bir “içerik listesi” değil, ayrı bir platform operasyon alanı olduğunu gösterir.

Atölye sayfaları yetişkin grup ve çocuk grupları için 12 hafta, haftada bir, 90 dakika, Zoom ve en fazla beş kişi; birebir ders için 12 hafta, haftada bir, 60 dakika bilgisini yayımlar. Çocuk programı 8–11 ve 12–15 yaş bantlarını ayırır; veliyle iletişim, kameranın kapalı tutulabilmesi, haftalık çalışma ve 12. haftada eğitsel gözlem raporu gibi ek kurallar getirir ([Atölyeler](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/), [Çocuk atölyesi](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/), [Birebir ders](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/birebir-yazarlik-dersi/)). Çocuk KVKK metni gözlem raporu, kayıt paylaşımı, çocuk metninin açık kaynakta kullanımı ve veli WhatsApp iletişimini ayrı rıza amaçları olarak tanımlar; kayıtlar ve gözlem notları için altı aylık silme kuralı yayımlar ([Çocuk KVKK](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)). Bunlar mevcut iç veri modeli değil, ürünün uyması gereken kamuya açık operasyon taahhütleridir.

### Tasarım kararı

Üst navigasyon yalnızca üç domain göstermelidir: **Eserler ve editoryal üretim**, **Eğitim ve yazar gelişimi**, **Yayın Yolu**. Her hizmet item’ı menüye çıkmaz; hizmet kataloğu proje/teklif ekranında açılır. Böylece sistem bütün hizmetleri barındırır, fakat kullanıcıyı “ilk okuma”, “redaksiyon”, “son okuma” gibi birbirinden kopuk uygulamalara göndermez. Tür, yaş ve uzmanlık filtreleri hizmet item’ının üstüne oturur.

## Domain > service item > operation ayrımı kapsamı korur

Önerilen hiyerarşi şöyledir:

```text
Domain
  └─ Service item (bu projede hangi kapsamı seçtik?)
       └─ Operation (şu anda hangi turu/kontrolü yapıyoruz?)
            └─ Editor task (bugün kimin yapacağı somut iş ne?)
```

| Katman | Kanonik varlık | Görevi | Örnek |
|---|---|---|---|
| Domain | `service_domain` | Navigasyon ve politika sınırı | Editoryal üretim |
| Hizmet | `service_item` | Katalogdaki seçilebilir kapsam | Gelişim editörlüğü |
| Proje seçimi | `project_item_selection` | Teklifte kabul edilen item, sıra, kapsam snapshot’ı, owner ve durum | Roman için gelişim editörlüğü |
| Operasyon | `project_operation` | Bir tur, kontrol veya teslimat çalıştırması | Redaksiyon turu 1 |
| Günlük iş | `editor_task` | Bir editörün planlayıp ilerlettiği uygulanabilir iş | “Bölüm 3’ü kontrol et” |
| Çıktı | `deliverable` + `file_version` | Rapor, Word, temiz kopya, PDF düzeltme listesi gibi teslim | Track Changes dosyası |

`work` eserin kalıcı kimliğidir; `project` o eser için tek teklif/sözleşme/teslim bağlamıdır. Bir roman için örnek kayıt, tek proje altında şu dört seçimi taşır: **gelişim editörlüğü → akış/üslup line edit → redaksiyon/copyediting → son okuma/tashih**. Akış/line edit ticari olarak ayrı fiyatlanmıyorsa yeni item açılmaz; redaksiyon item’ının kapsamına `flow_tone=true` gibi açık bir kapsam özelliği olarak yazılır. Ayrı editör, teslimat, fiyat veya sıra varsa ayrı item olur. İmla ve dil bilgisi varsayılan olarak redaksiyonun alt kapsamıdır.

Her seçimin `sequence`, `scope_snapshot`, `owner_id`, `status`, `planned_start`, `committed_due`, `required_review` ve `classification` alanları bulunur. Bağımlılık örnekleri “gelişim onaylanmadan redaksiyon başlayamaz” ve “dizgi PDF’si gelmeden son okuma hazır değildir” şeklinde `operation_dependency` olarak tutulur. Proje detayında kullanıcı tek roman başlığını, altında seçilmiş hizmetleri, **aktif / bekliyor / tamamlandı** rozetlerini ve her item’ın görevlerini görür; item’lar yeni projeye dönüşmez.

## Yetki rol ile değil rol, sahiplik ve hassasiyet birleşimiyle verilmeli

Yetki kararı sunucu tarafında şu sırayla yapılır: aktif kimlik → rol/capability → çalışma alanı üyeliği → kayıt sahipliği/ilişkisi → veri hassasiyeti → işlem ve alan izni. Varsayılan karar reddir; arayüzde buton gizlemek güvenlik kontrolü değildir. Bu yaklaşım NIST’in rol ve nitelik temelli erişim ayrımını, OWASP’ın deny-by-default ve nesne/alan/fonksiyon düzeyi kontrol ilkelerini karşılar ([NIST RBAC](https://csrc.nist.gov/glossary/term/role_based_access_control), [NIST ABAC](https://csrc.nist.gov/pubs/sp/800/162/upd2/final), [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)).

| Rol/capability | Görür | Yazabilir | Yazamaz |
|---|---|---|---|
| `admin` | Kullanıcı, rol, ayar, audit ve operasyon metadatası | Rol, arşiv, erişim grant’i, takvim yönetimi | Sırf admin olduğu için manuscript, çocuk notu veya tam öğrenci kaydı |
| `lead_editor` | Alanındaki proje özeti, yük, kalite ve servis durumu | Atama, sıra, review/kabul, güvenli proje metadatası | Finans, çocuk rıza ayrıntısı veya atanmadığı kısıtlı dosya |
| `editor` | Güvenli takım özeti, kendi işleri ve paylaşılan proje bağlamı | Kendi task durumu, ilerleme, blocker, tahmin ve kendi takvimi | Başkasının task’ı/takvimi, owner/deadline/scope, ücret, sözleşme ve hassas dosya |
| `operations` | Başvuru, iletişim ve operasyon metadatası | Başvuru, toplantı, takip | Manuscript ve editoryal özel not |
| `finance` | Ücret, ödeme ve sözleşme finans alanları | Finans kayıtları | Eser metni, editoryal not, çocuk verisi |
| `workshop_owner` | Sahibi olduğu program/kohort/öğrenci operasyonu | Kendi oturum, plan, yoklama, ödev ve geri bildirimleri | Başka kohort veya global öğrenci kümesi |
| `content_editor` | Yayın Yolu’na atanmış içerik ve kaynak özeti | İçerik, fact-check ve moderasyon kararı | Kitap dosyası, öğrenci kaydı, finans |

Hassasiyet sınıfları en az `team_summary`, `work_restricted`, `private_editor`, `child_sensitive`, `financial_legal` ve `public_content` olmalıdır. `owner` bir rol değil ilişkidir: proje primary editor’ı, service item owner’ı, task owner’ı, calendar owner’ı ve cohort owner’ı ayrı alanlardır. Editör A, Editör B’nin güvenli iş durumunu görebilir; B’nin özel notunu, dosyasını veya takvim ayrıntısını göremez. Kendi task’ında yalnız `status`, `progress_note`, `blocked_reason`, `estimate` ve tamamlanma alanlarını günceller; `owner_id`, proje, hizmet, deadline ve sınıflandırma alanlarını mass assignment ile değiştiremez.

Takvimde `private`, `team_summary` ve `project_shared` görünürlükleri bulunur. Editör kendi takvim kaydının ayrıntısını ve zamanını düzenler; diğer editörler yalnız uygunluk/meşguliyet veya redakte edilmiş güvenli etiketi görür. Sistem teslim tarihi takvim etkinliğinden değil, proje/item’daki kanonik deadline’dan gelir. Lead/admin yeniden atama veya override yapabilir; bu işlem gerçek aktör, gerekçe ve önceki/yeni değerlerle audit’e yazılır. Hiçbir editör başka editörün kişisel takvimini düzenleyemez.

Çekirdek varlıklar şunlardır: `Work`, `Project`, `ProjectParticipant`, `ProjectItemSelection`, `ProjectOperation`, `EditorTask`, `CalendarEntry`, `Blocker`, `Deliverable`, `FileVersion`, `ActivityHistory/AuditEvent`, `Notification`. `ActivityHistory` kullanıcıya bağlam içi okunabilir zaman çizelgesi sunar; `AuditEvent` değiştirilemez güvenlik kaydıdır. Dosya önizleme/indirme, rol değişimi, erişim grant’i, sahiplik, deadline, görünürlük, arşiv ve başarısız yetki denemeleri audit’e girer. Silme yerine arşiv ve ters işlem uygulanır.

## Atölye editörün özel çalışma alanıdır

Atölye modeli kitap projesine zorla sığdırılmamalıdır:

```text
ProgramTemplate → Workshop/Cohort → Enrollment → Student
                                      ├─ Attendance[Session]
                                      ├─ WeeklyPlan → Assignment/Feedback
                                      ├─ ConsentRecord
                                      └─ Visibility-scoped notes
```

`ProgramTemplate` sürümlü ürün tanımıdır; `Workshop/Cohort` belirli editörün sahibi olduğu dönemdir. Cohort gün/saat, timezone, kapasite, kanal, başlangıç/bitiş, öğrenci listesi ve co-editor/substitute ilişkisini taşır. `Session` gerçek ders örneğidir; `WeeklyPlan` haftanın amacı, ders içeriği, etkinliği, ödevi ve teslim tarihidir. `Attendance` öğrencinin o oturuma katılımıdır; completion otomatik bir sertifika kuralı değildir, çünkü kamu sitesi böyle bir eşik yayımlamıyor. `Student`, `Guardian`, `ConsentRecord`, `HomeworkSubmission`, `Feedback`, `ObservationReport` ve `RetentionSchedule` ayrı tutulur.

Sahibi editör yalnız kendi kohortunun oturumunu, haftalık planını, yoklamasını, ödev durumunu, öğrenciye görünür geri bildirimini ve veliye gönderilecek raporunu düzenler. Başka editör varsayılan olarak öğrenci listesine, veli iletişimine, çocuk metnine, özel nota, kayda ve rıza kanıtına erişemez; açık, süreli kohort assignment’ı olmadan sorgu dahi yapamaz. Baş editör/admin kohort metadatasını denetleyebilir; çocuk notu için need-to-know ve audit gerekir.

Çocuk kayıtlarında tek bir “veli onayı” kutusu kullanılamaz. En az gözlem/rapor, kaçırılan ders kaydı, çocuk metninin açık kaynak kullanımı ve veli WhatsApp iletişimi için ayrı, sürümlü `ConsentRecord` tutulur. Rıza reddedilince tüm katılım kapanmaz; yalnız o işlem yürütülmez. Özel editör notu, öğrenciye görünür geri bildirim ve veliye görünür gözlem raporu ayrı görünürlük sınıflarıdır. Çocuk verisi global arama ve genel ekip dashboard’undan dışlanır; `delete_after` ve silme kuyruğu bulunur.

## Agile akışı ve frontend tasarımı haftalık işi görünür kılmalı

Agile çekirdeği `WorkAreaBacklog → WeekPlan → WeekPlanItem → EditorTask → Review → Done` akışıdır. `Blocker` ayrı kayıt olarak iş, önem, sahibi, açılma/kapanma ve çözüm notunu taşır. `DefinitionOfDone` item şablonundan gelir: doğru dosya sürümü, zorunlu kontrol listesi, sorguların ele alınması, review ve beklenen teslimat. Günlük Scrum ekranı, story point, velocity, kapsamlı Gantt, kişisel performans puanı ve genel görev havuzu MVP’ye alınmaz. Scrum’ın backlog, increment, review ve uyarlama mantığı alınır; ekip içi editoryal gerçekliğe uyarlanır ([Scrum Guide 2020](https://scrumguides.org/docs/scrumguide/v2020/2020-Scrum-Guide-US.pdf)).

Frontend bilgi mimarisi şöyle olmalıdır: **Genel Bakış** güvenli ekip özetini; **Eserler ve İşler** work/project listesini; **Takvim** kişisel ayrıntı + redakte ekip görünümünü; **Haftalık Plan** backlog ve seçilmiş işleri; **Atölyeler** “Bana ait” kohortları; **Yayın Yolu** moderasyon/kaynak/içerik işlerini; **Ekip ve Yetki** yalnız yetkili kişilerin eriştiği yönetimi; **Aktivite** bağlam içi geçmişi gösterir. Hizmet item’ları üst menü değildir. “Hizmet ekle” paneli domain → item → uzmanlık → kapsam adımlarıyla açılır.

Proje detayının ana ekranı üç parçalı olmalıdır: üstte eser, müşteri/owner, güvenli durum ve yaklaşan deadline; ortada item rail’i; altta seçili item’ın operation/task/teslimat akışı. Örneğin roman ekranında dört item aynı anda görünür; her biri aktifliği, sorumlusu, bağımlılığı ve DoD ilerlemesiyle ayrı karttır. Bu, “bu projede hangi hizmetler aktif?” sorusunu tek bakışta cevaplar.

Kamu `/yayin-yolu/` yüzeyinin görsel dili admin’e doğrudan kopyalanmamalı, işletim diline çevrilmelidir: sıcak krem zemin, koyu mürekkep metin, Newsreader benzeri serif display başlık, DM Sans benzeri sans arayüz, kırmızı üst bilgi şeridi, yeşil bölüm yüzeyi, sarı vurgu, mor birincil aksiyon, yuvarlatılmış görsel/kart çerçeveleri ve küçük büyük-harfli bölüm etiketleri. Ana sayfanın “YAZMAKTAN YAYIMLANMAYA”, “YAYINEVİ KİTAPLIĞI”, “EDİTÖRÜN SEÇKİSİ” gibi ritmik etiketleri; yayınevi child route’larındaki filtreler, alfabetik gezinme, katalog kitap kapakları ve kaynak rozetleri admin’de **alan etiketi + durum rozetleri + kaynak/kanıt kartları** olarak karşılık bulmalıdır ([Yayın Yolu başlangıç](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/), [Yayınevi kitaplığı](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/), [Rehber](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/), [Yazar Masası](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar-masasi/)).

Önerilen UI token’ları: `paper #F7F5EE`, `ink #20231F`, `red #C93632`, `green #0F7A55`, `yellow #FFE066`, `violet #5A49D6`, `surface #FFFEFA`. Renk yalnız anlamın taşıyıcısı olmamalı; her rozet metin ve ikonla eşleşmelidir. Yoğun iş ekranlarında kartlar süs değil ritim oluşturmalı: “bu hafta”, “blokaj”, “review bekliyor”, “özel veri” gibi dört görsel grup yeterlidir.

## Fazlar, açık kararlar ve kabul ölçütleri

| Faz | Canlı kapsam | Sonraki faza geçiş koşulu |
|---|---|---|
| M0 — politika çekirdeği | Auth, role/capability, WorkArea üyeliği, hassasiyet sınıfları, merkezi policy, append-only audit, güvenli projeksiyon | Editör A/B negatif yetki testleri ve takvim izolasyonu geçer |
| M1 — editoryal MVP | Work/Project, hizmet kataloğu, çoklu item seçimi, operation/task, bağımlılık, dosya sürümü, teslimat, kalite checklist, takvim, backlog/haftalık plan, review/blocker | Bir roman örneği baştan teslimata audit’li yürür |
| M2 — atölye | ProgramTemplate, Cohort, Student/Guardian, Session, WeeklyPlan, homework/feedback, Attendance, rıza, retention, editor-owned calendar | Başka editör çocuk kaydına erişemez; rıza reddi doğru işlemi kapatır; silme kuyruğu çalışır |
| M3 — Yayın Yolu | Publisher/source check, content, moderation, publication issue, report/takedown, relay messaging ve kaynak yaşlanma kuyruğu | Kaynak kanıtı, moderasyon kararı, yayın/kaldırma ve audit zinciri tamamlanır |
| M4 — olgunlaştırma | Öğrenci/veli portalı, Zoom/YouTube/WhatsApp/takvim entegrasyonları, kapasite, gelişmiş raporlama, erişim gözden geçirme | Entegrasyonların veri, rıza ve erişim etkisi ayrı karar kaydına bağlanır |

Uygulama öncesinde yalnız şu kararlar kilitlenmelidir: line edit’in fiyat/sözleşmede ayrı item olup olmadığı; aynı eserde paralel aktif proje izni; hangi item’larda zorunlu ikinci review; workshop co-editor/substitute yetkisi; baş editörün çocuk özel notlarına erişim eşiği; öğrenci/veli portalının ilk sürümde olup olmadığı; yetişkin atölyesi kayıt/ödev saklama süresi; dosya ve video depolama sağlayıcısı; gerçek kullanıcı–rol listesi. Kamu sayfası bu iç kararları açıklamadığı için öneri gibi değil, karar kaydı olarak tutulmalıdır.

| Kabul ölçütü | Kanıt |
|---|---|
| Bir work/project içinde en az dört hizmet item’ı seçilip sıralanır; her item aktiflik, owner, durum ve DoD gösterir | Roman senaryosu: gelişim, akış, redaksiyon, son okuma |
| Editör yalnız kendi task’ını ve kendi takvim ayrıntısını değiştirir | API alan testi; başka task/calendar ID’siyle 403 ve veri sızıntısı yok |
| Takım görünürlüğü güvenli özet verir | Liste, arama, bildirim ve dashboard hassas alanları döndürmez |
| Deadline kanonik item/project alanından gelir | Editör çalışma bloğunu değiştirerek müşteri deadline’ını değiştiremez |
| Workshop owner başka owner’ın öğrencisini açamaz | Cohort, student, attendance, note, recording için negatif test |
| Çocuk mahremiyeti rıza ve retention ile çalışır | Amaç bazlı rıza, görünürlük ayrımı, `delete_after`, silme audit’i |
| Agile ekranı işi ilerletir, kişiyi puanlamaz | Backlog, WeekPlan, blocker, review, DoD var; story point/velocity yok |
| Görsel dil zengindir ama güvenli anlam taşır | Krem/ink/renk token’ları, serif başlık, sans arayüz; renkler metin/ikonla birlikte |

## Conclusion

Bu mimarinin kritik kararı “hizmetleri sisteme eklemek” değil, hizmeti üç farklı seviyede anlamlandırmaktır: domain kullanıcıyı yönlendirir, service item anlaşılmış kapsamı sabitler, operation ve editor task işi yürütür. Aynı ayrım yetkide de kullanılmalıdır: rol kimin ne yapabileceğini, sahiplik hangi kayda bağlı olduğunu, hassasiyet hangi alanın saklanacağını belirler.

Böyle kurulduğunda Editör Bakış’ın admin paneli hem renkli ve editoryal bir marka hissi taşır hem de başka editörün takvimini, özel iş alanını veya çocuğun verisini açmayan gerçek bir operasyon sistemi olur. İlk üretim hedefi M1 editoryal çekirdeği ve M2 atölye mahremiyeti birlikte düşünülerek kurulmalı; Yayın Yolu’nun zengin kamu yüzeyi ise aynı kabukta, ayrı veri ve moderasyon politikasıyla M3’te etkinleştirilmelidir.
