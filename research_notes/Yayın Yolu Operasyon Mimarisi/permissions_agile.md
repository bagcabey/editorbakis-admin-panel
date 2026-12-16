# Yayın Yolu için yetki ve Agile operasyon mimarisi

Bu not, Editör Bakış’ın mevcut sistem, MVP ve UI/UX planlarını; Scrum’ın temel kavramlarını; OWASP yetkilendirme rehberini; ve profesyonel editoryal iş akışı kaynaklarını birleştirir. Önerilen model, genel amaçlı bir proje yönetim aracı değil, eser/proje, atölye ve Yayın Yolu iş hatlarını ortak görev, takvim, görünürlük ve denetim kuralları altında tutan editoryal operasyon çekirdeğidir.

## Roller, sahiplik, edit hakları, takım görünürlüğü ve admin override nasıl ayrılmalı?

### Takeaway

Editör Bakış için yalnızca rol tabanlı yetki yeterli değildir. Kalıcı model; **rol + çalışma alanı üyeliği + kayıtla ilişki/sahiplik + veri sınıfı + işlem/alan** birleşiminden oluşan hibrit bir yetkilendirme modelidir. Editörün bir görevin sahibi olması yalnızca o görevin operasyonel alanlarını değiştirme hakkı verir; proje müşterisi/yazarı, sözleşme, ücret, tam eser dosyası veya çocuk verisi otomatik olarak açılmaz.

### Cited Findings

- RBAC, izinleri tek tek kullanıcılar yerine kurumsal rollere bağlar; NIST, rol izinlerinin işlevlere göre düzenlenmesini RBAC’ın temel modeli olarak tanımlar. — [NIST RBAC glossary](https://csrc.nist.gov/glossary/term/role_based_access_control)
- ABAC, karar verirken özne, nesne, işlem ve gerekirse ortam niteliklerini birlikte değerlendirir. Bu, “editör rolü”nün yanında “bu projeye atanmış mı?”, “kayıt hangi çalışma alanında?” ve “veri sınıfı nedir?” sorularını kontrol etmeyi destekler. — [NIST SP 800-162](https://csrc.nist.gov/pubs/sp/800/162/upd2/final)
- OWASP least privilege ilkesini hem yatay hem dikey erişime uygulamayı; varsayılan reddetmeyi; izinleri her istekte ve sunucu tarafında doğrulamayı; ayrıca yetki ihlallerini loglamayı önerir. — [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- OWASP API rehberinde nesne düzeyi yetkilendirme, alan/özellik düzeyi yetkilendirme ve fonksiyon düzeyi yetkilendirme ayrı riskler olarak ele alınır. Yani bir editörün projeyi okuyabilmesi, tüm alanlarını okuyabilmesi veya admin işlemi yapabilmesi aynı izin değildir. — [OWASP API Security Top 10 2023](https://api-security.owasp.org/editions/2023/en/0x11-t10/)
- Mevcut sistem planı, yöneticinin tüm kayıtları yönetmesini; editörün kendisine atanmış işleri düzenleyip ekip işlerini görmesini; yetkinin arayüzle sınırlı kalmayıp sunucuda da kontrol edilmesini söyler. — [SISTEM-PLANI.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/SISTEM-PLANI.md>)
- Mevcut derin araştırma raporu, baş editör/süreç yöneticisi, birincil editör, ikinci kontrol editörü, atölye eğitmeni, operasyon ve yönetici erişimini birbirinden ayırma ihtiyacını; atamayı uzmanlık, yük, müsaitlik, çıkar çatışması ve gizlilik durumuyla değerlendirmeyi önerir. — [DERIN-ARASTIRMA-RAPORU.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/DERIN-ARASTIRMA-RAPORU.md>)

### Inferences

Önerilen yetki kararı şu sırayla çalışmalıdır:

1. **Kimlik:** Kullanıcı aktif mi, oturumu geçerli mi?
2. **Rol:** Kullanıcının hangi görev rolü var? (`admin`, `lead_editor`, `editor`, `operations`, `finance`, `workshop_owner`, `content_editor`.)
3. **Çalışma alanı:** Kayıt hangi alana ait? (`book_services`, `workshops`, `yayin_yolu`, `operations`, `finance`.) Kullanıcı o alana üye mi?
4. **İlişki/sahiplik:** Kullanıcı proje katılımcısı mı, birincil editör mü, görev sahibi mi, atölye sahibi mi, içerik sorumlusu mu?
5. **Veri sınıfı:** Alan takım özeti mi, çalışma alanı içi mi, proje kısıtlı mı, hassas mı?
6. **İşlem ve alan:** Kullanıcı bu kaydı okumaya, belirli alanları yazmaya, atamaya, arşivlemeye, indirmeye veya yönetmeye yetkili mi?

Uygulama mantığı kavramsal olarak şu olmalıdır: `izin = aktif kimlik + açık rol izni + doğru kapsam/ilişki + veri sınıfı izni + işlem/alan izni + açık bir engel yok`. Hiçbir eşleşme yoksa sonuç reddedilir.

| Rol | Görebilir | Değiştirebilir | Açıkça değiştiremez |
|---|---|---|---|
| `admin` | Kullanıcı, rol, sistem ayarı, audit ve operasyon metadatası; içerik erişimi ayrıca verilir | Kullanıcı/rol, durum sözlüğü, arşiv, erişim grant’i, takvim yönetimi | Sırf admin olduğu için manuscript, çocuk gözlem notu veya tam öğrenci kaydı |
| `lead_editor` | Üyesi olduğu editoryal alandaki proje özeti, servis durumu, yük ve kalite akışı | Proje katılımcısı, servis sırası, görev ataması, kabul/review, güvenli proje metadatası | Finans, çocuk rıza ayrıntısı veya atanmadığı kısıtlı dosya; bunlar ayrıca izin ister |
| `editor` | Üyesi olduğu çalışma alanında güvenli takım özeti; kendi görevleri ve açıkça paylaşılan proje bağlamı | Kendi görevindeki durum, ilerleme notu, blokaj, tahmini emek ve kendi çalışma takvimi | Başkasının görevi, proje sahibi/servis sırası, müşteri-yazar hassas alanları, ücret/sözleşme, deadline taahhüdü |
| `operations` | Başvuru, iletişim ve operasyon metadatası | Başvuru, toplantı, takip ve operasyon alanları | Manuscript içeriği ve editoryal özel notlar |
| `finance` | Ücret, ödeme ve sözleşmenin finans alanları | Finans kayıtları | Eser metni, editoryal notlar, çocuk verisi |
| `workshop_owner` | Sahibi olduğu program/kohort, öğrenci ve oturum kayıtları | Kendi kohortunun oturum, ödev ve haftalık tamamlanma kayıtları | Başka kohort, kitap projesi veya genel öğrenci veri kümesi |
| `content_editor` | Kendisine veya Yayın Yolu çalışma alanına atanmış içerik özeti | İçerik taslağı, editör incelemesi, kaynak doğrulama ve moderasyon kararı | Kitap manuscript’i, öğrenci kayıtları, finans |

Bu rollerin tamamı aynı kullanıcıda bulunabilir; fakat izinlerin birleşimi yine kayıt kapsamı ve veri sınıfı ile sınırlandırılmalıdır. `owner` alanı bir yetki rolü değil, kaydın sorumluluk ilişkisidir. Özellikle şu sahiplikler ayrı tutulmalıdır:

- `project.primary_editor_id`: proje seviyesinde editoryal sorumlu.
- `project_service.owner_id`: seçilmiş tekil hizmet kaleminin sorumlusu.
- `work_item.owner_id`: yapılabilir işin günlük sorumlusu.
- `calendar_entry.owner_id`: takvim kaydının sahibi; yalnızca bu kişi normalde ayrıntıyı ve zamanı değiştirir.
- `cohort.owner_editor_id`: atölye döneminin eğitmen/sorumlusu.
- `content_item.owner_id`: Yayın Yolu içerik işinin sorumlusu.

**Admin override bir rol değil, kontrollü bir işlemdir.** `access_grant` veya `break_glass_grant` kaydı şu alanları taşır: veren kişi, erişen kişi, kaynak türü/id veya dar kapsam, verilen işlemler, gerekçe, başlangıç, bitiş, varsa ikinci onay, oluşturma ve iptal zamanı. Varsayılanı read-only ve kısa süreli olmalıdır. İçerik dosyası için açılan override, tek bir projeye/dosyaya bağlanmalı; görüntüleme ve indirme ayrı ayrı loglanmalıdır. Admin, editor gibi görünerek işlem yapamaz; audit kaydında gerçek admin aktörü görünür.

İşten ayrılma veya görev değişiminde kullanıcı pasifleştirilir, aktif oturumları ve grant’leri iptal edilir, proje/görev katılımcılıkları yeniden değerlendirilir. Genel admin rolü hiçbir zaman “tüm manuscript’leri otomatik açan anahtar” olarak uygulanmamalıdır. Bu yaklaşım, OWASP’ın least privilege, deny-by-default ve her istekte kontrol ilkelerinin Editör Bakış’a uyarlanmış biçimidir. — [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)

### Gaps

- Gerçek ekipte hangi kişilerin baş editör, editör, operasyon veya finans sorumlusu olduğu kesinleşmemiştir.
- Eser, müşteri/yazar, sözleşme, ücret ve çocuk verisi için nihai veri sınıfları ve KVKK saklama süreleri hukuk/operasyon kararı olarak yazılmalıdır.
- Admin’in tam eser dosyasına olağanüstü erişiminde ikinci onay zorunlu mu, küçük ekipte tek kişinin gerekçeli erişimi yeterli mi; bu karar uygulama öncesi kilitlenmelidir.

## Kitap ve iş projeleri, çoklu hizmet kalemleri ve editör görevleri hangi veri modeliyle desteklenmeli?

### Takeaway

`İş/Proje` ile `hizmet`i tek bir kayıt veya metin/etiket dizisi yapmak yerine, tek bir eser/iş projesinin altında çoklu `ProjectService` kayıtları tutulmalıdır. Her seçilmiş hizmetin kendi sırası, durumu, teslim taahhüdü, sahibi ve görevleri olur. `WorkItem` günlük işi, `CalendarEntry` zamanı, `ProjectParticipant` erişim ilişkisini ve `AuditEvent` değişiklik geçmişini temsil eder; bu dört kavram birbirinin yerine kullanılmaz.

### Cited Findings

- EFA, developmental editing, line editing, copyediting ve proofreading’in farklı amaç ve aşamalara sahip hizmetler olduğunu; proje yöneticisinin üretim akışındaki işleri tamamlanmaya doğru koordine ettiğini belirtir. — [Editorial Freelancers Association service definitions](https://www.the-efa.org/editorial-services-definitions/)
- Editors Canada, editoryal kapsamın proje amacı, müdahale seviyesi, zaman, bütçe, kilit kişilerin rolleri ve yetki çizgileriyle birlikte düşünülmesini; editörün gerçekçi takvim kurmasını ve kapsam dışına taşmamasını belirtir. — [Editors Canada Professional Editorial Standards](https://editors.ca/publications/professional-editorial-standards/fundamentals-editing/)
- Mevcut derin araştırma raporu proje, görev ve takvim etkinliğini ayrı tanımlar; bir projenin birden fazla hizmet, görev, atama, dosya, teslim kalemi ve revizyon turu içerebileceğini önerir. — [DERIN-ARASTIRMA-RAPORU.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/DERIN-ARASTIRMA-RAPORU.md>)
- Sistem planı, her işin bir sorumlusu, birden fazla destek editörü, durum/tarih geçmişi ve arşivleme kuralı olmasını ister. — [SISTEM-PLANI.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/SISTEM-PLANI.md>)
- MVP taslağı bugün `İş/Proje`yi tek ana varlık gibi gösterse de birden fazla hizmet, görev sahibi ve ilerideki başvuru/teklif/proje geçişi için ayrı ilişkiler hâlâ açık karar olarak bırakılmıştır. — [MVP-TASARIMI.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/MVP-TASARIMI.md>)

### Inferences

Önerilen çekirdek ilişki modeli:

```text
Workspace
  └─ WorkArea (book_services | workshops | yayin_yolu | operations | finance)
      ├─ User / EditorProfile / Role / WorkAreaMembership
      ├─ Party (Author | Client | Guardian)
      ├─ Work (Manuscript / BookWork)
      └─ WorkProject
          ├─ ProjectParticipant (user + relation + scope)
          ├─ ProjectService ── ServiceCatalogItem
          │       └─ WorkItem* ── WorkItemDependency / Blocker
          ├─ Deliverable / FileVersion*
          ├─ ProjectNote / Review / RevisionRound*
          ├─ CalendarEntry*
          └─ AuditEvent*
```

Önemli kurallar:

- `Party`, `Work` ve `WorkProject` ayrı varlıklardır. Aynı yazarın birden fazla eseri/projesi; bir eserin birden fazla hizmet dönemi olabilir.
- `ServiceCatalogItem` katalog tanımıdır: ilk okuma, geliştirici editörlük, redaksiyon, son okuma vb. `ProjectService` ise o katalog kaleminin bu projede seçilmiş gerçek örneğidir.
- `ProjectService` en az `project_id`, `service_catalog_item_id`, `sequence`, `scope_summary`, `status`, `owner_id`, `planned_start`, `committed_due`, `required_review`, `revision_limit` ve `classification` alanlarını taşımalıdır. Böylece “redaksiyon + son okuma + yayına hazırlık” bir diziye sıkıştırılmaz; her biri ayrı izlenir.
- `ProjectParticipant` kullanıcı ile proje arasındaki ilişkiyi tutar: `primary_editor`, `support_editor`, `reviewer`, `observer`, `operations_contact`. İlişki ayrıca `can_read_metadata`, `can_read_files`, `can_write_notes`, `can_review` gibi dar kapsamlar ve başlangıç/bitiş tarihi taşıyabilir.
- `WorkItem` bir yapılabilir iştir. `project_service_id` zorunlu olabilir veya ekip içi işlerde boş kalabilir; `owner_id`, `created_by`, `status`, `priority`, `planned_period_id`, `due_at`, `progress_note`, `blocked`, `sensitivity` ve `completed_at` alanları bulunur.
- Editör sahibi olduğu `WorkItem` üzerinde `status`, `progress_note`, `blocked_reason`, `estimate` ve tamamlanma bilgisini değiştirebilir. `project_id`, `project_service_id`, sahip, committed deadline, gizlilik sınıfı, kabul kararı ve arşiv kararı editörün normal edit hakkı değildir.
- `CalendarEntry`, görev tarihinin görselleştirilmiş kopyası değildir. Bir görev zaman aralığı taşıyabilir; ancak teslim deadline’ı, toplantı ve çalışma bloğu ayrı takvim kayıtlarıdır. Proje/hizmet deadline’ı takvimden bağımsız kanonik alanda tutulur.
- Dosya ve dosya sürümü sisteme alındığında `FileVersion` proje/hizmet ve erişim sınıfına bağlanmalıdır. Dosya URL’si genel ekip listesine gömülmemeli; indirme/önizleme ayrı yetki ve audit olayı olmalıdır. OWASP, statik kaynakların da aynı erişim kontrol mantığıyla korunmasını önerir. — [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- Yayın Yolu, `WorkProject`in zoraki bir alt türü olmamalıdır. `ContentItem`, `ContentReview`, `SourceVerification`, `ModerationDecision` ve `PublicationSlot` aynı `WorkArea`/`WorkItem` çekirdeğini kullanabilir; ancak içerik ve moderasyon politikaları kitap dosyası politikalarından ayrıdır.

Bu model, mevcut MVP ekranındaki “İşler” tablosunu bozmaz: tablo satırı `WorkProject` veya `ProjectService` özetini gösterebilir; detay ekranı seçilmiş hizmetleri ve o hizmete bağlı görevleri açar. UI’da kart/etiket olarak görünse bile veri tabanında çoklu hizmet ilişkisi gerçek ilişki olmalıdır.

### Gaps

- Bir eserin aynı anda kaç hizmet kalemine sahip olabileceği ve hizmet sıralamasının zorunlu mu öneri mi olduğu ekipçe belirlenmelidir.
- Destek editörünün dosya, not ve görev alanındaki tam sınırı henüz kesin değildir.
- Dosya depolama yeri, sürümleme biçimi ve indirmenin gerekip gerekmediği netleşmeden dosya yetki ayrıntısı sadece mimari karar seviyesindedir.

## Editör takvimleri ve atölye öğrenci/haftalık kayıtları nasıl izole edilmeli?

### Takeaway

Takvimde “özel ayrıntı editöre ait, ekipte uygunluk/güvenli özet görünür, yönetici yönetebilir” kuralı uygulanmalıdır. Atölyelerde ise program sahibi editörün yetkisi yalnızca sahibi olduğu kohort ve oturumlarla sınırlandırılmalı; öğrenci, veli/rıza ve haftalık tamamlanma kayıtları genel ekip görünümünden tamamen ayrılmalıdır.

### Cited Findings

- Mevcut MVP takvimi teslim, çalışma başlangıcı, toplantı ve özel çalışma etkinliklerini; editör filtresi ile aylık/haftalık görünümü öngörür, fakat karmaşık kaynak planlamasını ilk sürüme almaz. — [MVP-TASARIMI.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/MVP-TASARIMI.md>)
- UI/UX standardı takvimde teslim, toplantı ve müsaitliğin farklı anlam ve davranışlara sahip olmasını; kapasitenin ayrıca açılmasını; editörler, atölyeler ve Yayın Yolu’nun aynı kabukta ama kendi iş akışı ve yetkileriyle çalışmasını söyler. — [UI-UX-TASARIM-STANDARTLARI.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/UI-UX-TASARIM-STANDARTLARI.md>)
- Yerel araştırma, çocuk atölyelerinde veli, çocuk, açık rıza, kamera tercihi, gözlem notu ve saklama süresinin yetişkin eser operasyonundan farklı kurallara tabi tutulması gerektiğini; katılım rızası ile kayıt/rapor/yayın rızalarının ayrılabildiğini kaydeder. — [DERIN-ARASTIRMA-RAPORU.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/DERIN-ARASTIRMA-RAPORU.md>)
- ABAC yaklaşımı nesne nitelikleri, özne nitelikleri ve ortam koşullarını politika ile birlikte değerlendirir; bu, takvim kaydının sahibi, görünürlük seviyesi ve atölye kohortu gibi niteliklere dayalı erişimi destekler. — [NIST SP 800-162](https://csrc.nist.gov/pubs/sp/800/162/upd2/final)

### Inferences

Takvim için `CalendarEntry` alanları ve kuralları:

```text
CalendarEntry
  id, owner_user_id, kind, starts_at, ends_at, timezone
  visibility: private | team_summary | project_shared
  title, safe_label, details, project_id?, work_item_id?, cohort_id?
  is_system_deadline, created_by, updated_by
```

- `private`: yalnız sahibi tam ayrıntıyı görür ve düzenler. Takım ekranı ayrıntıyı göstermez; gerekiyorsa yalnız “meşgul” veya kapasite etkisi gösterilir.
- `team_summary`: takım çalışma alanında zaman aralığı ve güvenli etiket görünür. Açıklama, kişisel sebep veya kısıtlı proje detayı görünmez. Sahibi düzenler; lead/admin yönetebilir.
- `project_shared`: ilgili `ProjectParticipant` ilişkisine sahip kişiler güvenli proje bağlamını görür. Bu görünürlük, tam müşteri/yazar veya manuscript erişimi anlamına gelmez.
- `is_system_deadline=true` olan teslim veya sözleşme taahhüdü kayıtları proje/hizmet kanonik alanından türetilir; editör kendi çalışma bloğunu değiştirerek müşteri deadline’ını değiştiremez.
- Admin, tüm takvimleri yönetme yetkisine sahip olabilir; bu değişiklik “admin tarafından değiştirildi” olarak görünür ve audit’e yazılır. Admin editörün kimliğine bürünmez.
- Ekip takvimi, özel toplantı başlıklarını veya hassas proje adlarını sızdırmamalıdır. Liste, arama, bildirim ve kapasite agregasyonları da aynı redaksiyonlu projeksiyonu kullanmalıdır.

Atölye için ayrı ilişki kümesi:

```text
WorkshopProgram
  └─ Cohort / Group (owner_editor_id)
      ├─ Enrollment ── StudentProfile ── Guardian
      │                  └─ ConsentRecord*
      ├─ WorkshopSession*
      ├─ WeeklyAssignment*
      └─ StudentWeeklyCompletion*
```

Atölye yetki kuralları:

- `WorkshopProgram` ve `Cohort` sahibi editör, yalnız sahibi olduğu kohortların oturum, ödev ve katılım kayıtlarını okuyup günceller.
- `StudentProfile`, `Guardian` ve `ConsentRecord` ayrı hassas kayıtlar olmalı; genel editör listesine, global aramaya veya kitap projesi dashboard’una düşmemelidir.
- `StudentWeeklyCompletion`, `student_id + cohort_id + week_id` anahtarıyla izole edilir. Kayda `status`, `submitted_at`, `completion_note`, `feedback_summary`, `recorded_by`, `recorded_at` ve gerekirse `file_ref` eklenir. Öğrencinin haftalık tamamlanması, oturum yoklaması veya genel proje göreviyle aynı tabloya konmaz.
- Eğitmen kendi kohortunun haftalık tamamlanma ve geri bildirim kaydını düzenler; başka kohortun kayıtlarını göremez. Baş editör kalite/operasyon incelemesi yapabilir; öğrenci metninin tamamına erişim ayrıca verilir.
- Admin öğrenci ve rıza metadatasını yönetebilir; çocuk gözlem raporu, ders kaydı veya öğrenci metnini açması için dar kapsamlı, gerekçeli erişim gerekir.
- Saklama/imha otomasyonu, öğrenci/veli/rıza/gözlem kayıtları için eser projelerinden ayrı politika kullanmalıdır. Süreler hukuki/operasyon kararıyla yapılandırılabilir olmalı, kod içine gömülmemelidir.

### Gaps

- Atölye sahibi editörün baş editöre hangi özetleri göstereceği ve tam öğrenci metnine kimlerin erişeceği kesinleşmemiştir.
- Çocuk programlarındaki rıza türleri, saklama süreleri ve veli iletişim kanalları için güncel hukuki metin/işletme kararı ayrıca doğrulanmalıdır.
- Ekip takviminde başlık mı, yalnız meşgul/uygun durumu mu görüneceği; proje paylaşımlı etkinliklerin hangi alanları açacağı kullanıcı senaryolarıyla test edilmelidir.

## Agile kavramları editoryal operasyonu nasıl güçlendirmeli, neden genel proje yönetimine dönüşmemeli?

### Takeaway

Editör Bakış, tam bir yazılım Scrum uygulaması olduğunu iddia etmeden **Scrum’dan ilham alan editoryal haftalık çalışma düzeni** kullanmalıdır. MVP’de yalnız gerekli kavramlar görünür olmalı: sıralı backlog, haftalık plan, iş kalemi, blokaj, review ve DoD. Story point, velocity, kapsamlı Gantt, ekipler arası genel görev havuzu ve performans puanı gibi kavramlar çekirdeğe alınmamalıdır.

### Cited Findings

- Scrum Guide, Scrum’ı karmaşık problemlerde değeri uyarlayarak üretmeye yarayan hafif bir çerçeve olarak tanımlar; backlog’dan seçilen işin sabit süreli Sprint içinde değerli bir Increment’a dönüştürülmesini ve sonuçların incelenip bir sonraki döngü için uyarlanmasını ister. — [The Scrum Guide 2020](https://scrumguides.org/docs/scrumguide/v2020/2020-Scrum-Guide-US.pdf)
- Scrum Guide’a göre Product Backlog sıralı tek iş kaynağıdır; Sprint Backlog seçilen iş, Sprint Goal ve teslim planıdır; Definition of Done tamamlanmış işin ortak kalite anlamını şeffaflaştırır. — [The Scrum Guide 2020](https://scrumguides.org/docs/scrumguide/v2020/2020-Scrum-Guide-US.pdf)
- Scrum Review sonucu ve Retrospective amacı sırasıyla gelecekteki uyarlamayı ve kalite/etkinlik artışını destekler; retrospective’in amacı kişileri puanlamak değildir. — [The Scrum Guide 2020](https://scrumguides.org/docs/scrumguide/v2020/2020-Scrum-Guide-US.pdf)
- Profesyonel editoryal standartlar, ekip çalışmasının işbirlikçi olduğunu; önceki editörün işini bozmamayı; proje kapsamı, zaman ve yetki çizgilerini gözetmeyi; sorunların takvimi veya bütçeyi etkileyebileceğini erken bildirmeyi vurgular. — [Editors Canada Professional Editorial Standards](https://editors.ca/publications/professional-editorial-standards/fundamentals-editing/)
- Mevcut sistem planı ve MVP, durum akışı, teslim tarihi, görev, ekip güncellemesi ve aktivite geçmişini ortak sistemin ilk çekirdeği olarak tanımlar; genel amaçlı proje yönetimi özelliklerini zorunlu kılmaz. — [SISTEM-PLANI.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/SISTEM-PLANI.md>); [MVP-TASARIMI.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/MVP-TASARIMI.md>)

### Inferences

Önerilen editoryal Agile eşlemesi:

| Agile/Scrum kavramı | Editör Bakış karşılığı | Yetki sınırı |
|---|---|---|
| Product Backlog | WorkArea içindeki sıralı editoryal iş kuyruğu: proje hizmetleri, görevler, Yayın Yolu içerikleri veya atölye hazırlıkları | Lead/alan sorumlusu sıralar; editör aday işi önerebilir, başkasının önceliğini sessizce değiştiremez |
| Product Goal | İş alanı hedefi veya belirli proje hizmetinin beklenen sonucu | Lead tanımlar; ekip görünür; hassas müşteri ayrıntısı goal metnine yazılmaz |
| Sprint / week plan | Bir haftalık `WorkPeriod` ve `WeekPlan` | Lead hedefi ve kapasiteyi netleştirir; editör kendi görev planını günceller |
| Sprint Backlog | `WeekPlanItem`: bu hafta yapılması seçilmiş iş kalemleri | Seçili işlerin sahibi kendi planını ilerletir; lead kapsam/deadline değişikliğini yönetir |
| Increment | Hizmet kalemi için kullanılabilir teslim veya DoD’yi karşılayan editoryal çıktı | Sahibi tamamlar; gerekiyorsa ayrı reviewer kabul eder |
| Definition of Done | Hizmet şablonuna bağlı kalite koşulları: doğru sürüm, kontrol listesi, sorgu yanıtı, temiz kopya, review | Editör koşulları doldurur; kabul/review yetkisi ayrı olabilir |
| Daily Scrum | Zorunlu toplantı modülü değil; güncel ilerleme, sonraki adım ve blokaj alanları | Editör kendi durumunu günceller; ekip güvenli özet görür |
| Review | Haftalık teslim/ilerleme incelemesi; tamamlanan iş, gecikme, kalite ve yeniden planlama | Lead/reviewer sonuç ve kabul durumunu yönetir |
| Retrospective | Haftalık veya dönemsel `ImprovementItem`: ne iyi gitti, ne tıkandı, hangi süreç değişecek | Kişisel performans puanı değil; takım iyileştirmesi |
| Blocker | Ayrı `Blocker` kaydı: engel, etkilediği iş, sahibi, önem, açılma/kapanma ve çözüm notu | Editör açabilir; engeli kapatma/“çözüldü” kararı lead veya yetkili sahipte olabilir |

Bu modelde backlog, “her şeyi içeren kart uygulaması” değildir. Her iş kalemi şu üç yerli şablondan birine bağlanır: `ProjectService`, `WorkshopWeek` veya `ContentItem`. Her şablon kendi DoD’sini ve veri sınıfını taşır. Böylece aynı görev tablosu kullanılırken kitap manuscript’i, çocuk kaydı ve Yayın Yolu moderasyon notu birbirine açılmaz.

İlk uygulama için haftalık döngü:

1. Lead, her WorkArea için sıralı kuyruğu ve haftanın tek hedefini belirler.
2. Editörler kendi kapasitesini ve görev tahminini görünür kılar; lead seçimi ve deadline’ı netleştirir.
3. Editör kendi iş kalemini `planned → in_progress → review → done` akışında ilerletir; engel varsa blocker açar.
4. Hafta sonunda review tamamlanan teslimleri ve kalan riskleri inceler; gelecek hafta kuyruğunu günceller.
5. Kısa retrospective yalnızca süreç/araç/iletişim iyileştirmelerini `ImprovementItem` olarak kaydeder.

Bu, Scrum Guide’daki şeffaflık, inceleme ve uyarlama mantığını alır; ancak Editör Bakış’ı genel proje yönetim aracına çevirecek özellikleri dışarıda bırakır. — [The Scrum Guide 2020](https://scrumguides.org/docs/scrumguide/v2020/2020-Scrum-Guide-US.pdf)

### Gaps

- Editör ekibinin gerçek haftalık ritmi, aynı anda kaç iş alabileceği ve review’ı kimin yöneteceği bilinmemektedir.
- Hizmet bazlı DoD listeleri henüz her hizmet için yazılmamıştır; redaksiyon, ilk okuma, son okuma ve Yayın Yolu içeriği ayrı şablon ister.
- Haftalık planın resmi bir ekip toplantısıyla mı, yoksa panelde asenkron güncellemeyle mi yürütüleceği operasyon kararıdır.

## Audit, güvenlik kuralları ve MVP ile sonraki faz nasıl ayrılmalı?

### Takeaway

MVP’nin ilk günden sağlaması gereken şey görsel rol gizleme değil, gerçek politika omurgasıdır: güvenli kimlik, merkezi sunucu tarafı yetki kararı, kapsamı filtrelenmiş listeler, alan bazlı yazma, sahiplik ve çalışma alanı kontrolü, takvim izolasyonu ve append-only audit. Atölye öğrenci kayıtları, dosya erişimi, Yayın Yolu moderasyonu ve gelişmiş haftalık review/retro ise aynı omurgaya bağlanan sonraki modüller olarak uygulanmalıdır.

### Cited Findings

- OWASP, yetki kontrollerinin her istekte yapılmasını, varsayılanın reddetme olmasını, istemci tarafı kontrollerin güvenlik kararı olarak kullanılmamasını ve statik dosyaların da yetki kapsamına alınmasını önerir. — [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- OWASP API rehberi, nesne ID’si bilindiğinde başka kayda erişilebilmesini; nesne alanlarının gereğinden fazla açılmasını; ve admin/normal fonksiyon ayrımının bozulmasını ayrı API yetkilendirme riskleri olarak tanımlar. — [OWASP API Security Top 10 2023](https://api-security.owasp.org/editions/2023/en/0x11-t10/)
- OWASP, tasarımda kullanıcı türü, kaynak ve işlem kombinasyonlarının listelenmesini; izin testleri yazılmasını; üretimde privilege creep için düzenli gözden geçirme yapılmasını önerir. — [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- NIST separation of duty, tek bir kişinin sistemi tek başına kötüye kullanmasını önleyecek görev ayrımını statik veya işlem anında uygulama ilkesi olarak tanımlar. — [NIST Separation of Duty glossary](https://csrc.nist.gov/glossary/term/Separation_of_Duty)
- Mevcut sistem planı audit log, yedekleme, rol/yetki testi, dosya erişim testi, üretim/test ayrımı ve silme yerine arşivlemeyi kurulum öncesi hazırlık kapısına koyar. — [SISTEM-PLANI.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/SISTEM-PLANI.md>)
- Mevcut MVP, atölye dönemlerini, Yayın Yolu moderasyonunu, gelişmiş dosya sürümünü, harici entegrasyonları ve gelişmiş raporlamayı ilk sürüm dışında bırakır; bu ayrım günlük iş takibinin dağılmaması için yapılmıştır. — [MVP-TASARIMI.md](<C:/Users/omerb/OneDrive/Desktop/editörbakış admin paneli/MVP-TASARIMI.md>)

### Inferences

**MVP’de uygulanacak kalıcı çekirdek**

- `User`, `Role`, `Permission`, `WorkAreaMembership` ve aktif/pasif kullanıcı durumu.
- `WorkProject`, `Work`, `Party`, `ServiceCatalogItem`, `ProjectService`, `ProjectParticipant`, `WorkItem`, `CalendarEntry`, `Blocker`, `Notification` ve `AuditEvent`.
- Üç temel kullanıcı paketi: `admin`, `lead_editor`, `editor`; operasyon/finans yetkileri ayrı capability olarak açılır, editör rolüne eklenmez.
- WorkArea bazlı politika ve güvenli takım özet projeksiyonu. Editör listede proje adı/servis/durum/owner/hafta/risk gibi güvenli alanları görür; müşteri-yazar iletişim bilgisi, ücret, sözleşme, tam açıklama veya dosya linki ancak açık ilişki/alan izniyle gelir.
- Editör yalnız kendi `WorkItem`ının izinli operasyon alanlarını ve kendi `CalendarEntry` kayıtlarını düzenler. Proje servisinin sahibi, deadline’ı ve kabul kararı ayrı yetkidir.
- Admin kullanıcı/rol yönetimi, arşiv ve erişim grant’i yönetir; kısıtlı içerik için `break_glass` gerekir. Admin takvim yönetimi yapabilir fakat editör olarak görünmez.
- `AuditEvent` en az aktör, zaman UTC, işlem, hedef tür/id, sonuç, değiştirilmiş alanlar, önceki/yeni güvenli değer, gerekçe, request/correlation id ve kaynak oturumu içerir. Dosya önizleme/indirme, rol değişikliği, erişim grant’i, sahip/atanma, deadline, görünürlük, arşivleme ve başarısız yetki denemeleri loglanır.
- Silme yerine arşivleme; audit ve güvenlik olayları uygulama kullanıcılarınca değiştirilemeyen append-only depoda tutulur. Geri alma gerekiyorsa yeni ters işlem kaydı oluşturulur; geçmiş satırı üzerine yazılmaz.
- API ve servis testleri yalnız rol testleri değildir: editör A’nın editör B’nin görev id’sini değiştirerek okuma/yazma yapamaması; alan enjeksiyonu ile `owner_id` veya `classification` değiştirememesi; takım listesinin gizli alan döndürmemesi; admin fonksiyonunun editöre kapalı kalması test edilir. OWASP’ın object/property/function-level uyarıları bunu zorunlu kılar. — [OWASP API Security Top 10 2023](https://api-security.owasp.org/editions/2023/en/0x11-t10/)

**Sonraki fazlar**

- **Faz 2 — dosya ve kalite:** `FileVersion`, per-file ACL, güvenli önizleme/indirme, hizmet/uzmanlık kontrol listeleri, review ve revision round. Tam manuscript erişimi proje katılımcılığına bağlanır; genel ekip listesi bunu açmaz.
- **Faz 3 — atölye:** `WorkshopProgram`, `Cohort`, `Enrollment`, `StudentProfile`, `Guardian`, `ConsentRecord`, `WorkshopSession`, `WeeklyAssignment`, `StudentWeeklyCompletion` ve ayrı saklama/imha politikası. Öğrenci verisi global arama ve genel dashboard’dan dışlanır.
- **Faz 4 — Yayın Yolu:** `ContentItem`, `SourceVerification`, `ContentReview`, `ModerationDecision`, `PublicationSlot`, bildirim/kaldırma talebi ve bülten takvimi. `content_editor` yalnız Yayın Yolu alanına ve atanmış içeriklere erişir.
- **Faz 5 — Agile görünümü:** backlog sıralama, haftalık plan, review, retrospective, blocker ve improvement item ekranları. Veri modelindeki `planned_period_id`, `Blocker` ve `DefinitionOfDone` alanları mimaride baştan bulunabilir; UI kademeli açılır.
- **Faz 6 — güvenlik olgunlaştırma:** admin için güçlü ikinci doğrulama, break-glass’te ikinci onay, periyodik erişim gözden geçirme, otomatik grant iptali, retention/imha kuyruğu, yedek geri yükleme tatbikatı ve güvenlik olay izleme.

**MVP kabul testleri**

1. Editör A, ekip özetinde güvenli proje durumunu görür; Editör B’nin görevinin hassas alanını veya dosyasını göremez.
2. Editör A, yalnız sahibi olduğu görevin izinli alanlarını günceller; `owner_id`, `project_id`, deadline veya sınıflandırmayı mass assignment ile değiştiremez.
3. Editör A kendi takvim kaydının ayrıntısını ve zamanını düzenler; ekip yalnız güvenli özet/meşgul bilgisini görür; deadline kaydı editör tarafından değişmez.
4. Lead Editor iş atar ve review yapar; aynı editörün zorunlu ikinci kontrolü kendisine onaylaması politika tarafından reddedilir.
5. Kullanıcı pasifleştirildiğinde oturum, grant ve yeni kayıt erişimi kapanır; eski katılımcılıkları audit’te kalır.
6. Admin normal işleyişte kısıtlı dosyayı açamaz; dar kapsamlı gerekçeli override ile açarsa grant ve her okuma/indirme olayı görünür audit’e yazılır.
7. Workshop Owner A, Workshop Owner B’nin kohortunu, öğrencisini ve haftalık tamamlanma kaydını sorgulayamaz.
8. Yayın Yolu içerik editörü, kitap projesi dosyasını veya atölye öğrenci kaydını aynı kullanıcı adıyla erişemez; çalışma alanı politikası ayrıca kontrol edilir.

### Gaps

- Gerçek kullanıcı/rol listesi, veri sınıfları ve alan bazlı hassasiyetler olmadan nihai izin matrisi örnek seviyesindedir.
- KVKK, sözleşme ve çocuk verisi yükümlülükleri için hukuk/uzman incelemesi yapılmadan saklama/imha süresi üretim kuralı olarak yazılmamalıdır.
- Kullanılacak kimlik doğrulama ve dosya depolama sağlayıcısı seçilmediği için MFA, kısa süreli dosya URL’si ve oturum iptali ayrıntıları teknik karar kaydında ayrıca netleştirilmelidir.
- MVP’nin başlangıçta ayrı `Party`, `Work` ve `ProjectService` tablolarıyla mı, yoksa mevcut taslaktaki metin alanlarını kademeli taşıyan bir veri aktarımıyla mı kurulacağı uygulama öncesi veri kararıdır. Kalıcı hedef yine normalleştirilmiş model olmalıdır.
