# Editör Bakış — CEO / Baş Mimar Canlıya Çıkış Denetimi

**Tarih:** 16 Aralık 2026  
**Denetçi:** CEO / baş mimar incelemesi  
**Kapsam:** `SISTEM-TASARIM-BRIFI.md`, `AGENT-SENTEZ-RAPORU.md`, `AJAN-YONETIM-KURALI.md`, `SISTEM-PLANI.md`, `UI-UX-KONTROL-SISTEMI.md`, `DERIN-ARASTIRMA-RAPORU.md`, `agent_notes/*.md`, `MVP-TASARIMI.md`, `prototype/index.html`  
**Sınır:** Ortak dosyalara dokunulmadı. Tarayıcı doğrulaması mevcut Playwright/Chrome profil kilidi nedeniyle açılamadı; aşağıdaki sonuçlar kaynak dosyalar, prototip DOM/JS akışı ve önceki ajanların yeniden üretilebilir bulgularına dayanır.

## Yönetici hükmü

**Editör Bakış şu an canlıya hazır değil.** Mevcut çıktı iyi bir görsel yön ve ürün keşif prototipi; canlı işletim sistemi değil. Canlıya çıkışı engelleyen üç temel neden var:

1. Prototip tek statik HTML’dir; kimlik, sunucu tarafı yetki, kalıcı veri, dosya güvenliği ve audit yoktur.
2. En kritik sahiplik sınırı yanlış örneklenmiştir: kullanıcı Ömer görünürken “benim işlerim” ve kişisel takvim Zeynep’e göre üretilmektedir.
3. Ürün kapsamı ve kanonik veri modeli kaynak dosyalarda kilitli değildir; MVP, Atölyeler, Yayın Yolu, `Work/Project` ve durum seviyeleri arasında karar sürüklenmesi vardır.

Bu nedenle yeni ekran eklemek veya prototipi “frontend tamamlandı” ilan etmek veto edilmelidir. Önce aşağıdaki kapılar ardışık biçimde geçilmelidir.

## 1. Canlıya çıkış engelleri

### B-01 — Kimlik ve sahiplik yanlış modellenmiş

- **Kanıt:** `prototype/index.html:368` profil Ömer B. / Yönetici; `:453` dashboard kişisel işleri `Zeynep Kaya` adına filtreliyor; `:501` kişisel takvim metni Zeynep’e ait; `:506` Zeynep baş editör olarak sabitlenmiş. `agent_notes/04-frontend-review.md:50-75` aynı bulguyu BLOCKER olarak doğruluyor.
- **Etki:** “Benim alanım” ile ekip özeti karışıyor. Bu, ürünün ana güvenlik ve görev sahipliği vaadini doğrudan bozar.
- **Öncelik:** Blocker.
- **Karar:** Tek bir `currentUser` kimlik kaynağı olacak; dashboard, takvim, iş filtreleri, izin şeridi ve ekip görünümü bu kimlikten türeyecek. Kullanıcının işi yoksa Zeynep’in işi gösterilmeyecek, güvenli boş durum gösterilecek.
- **Kabul testi:** Ömer, Zeynep ve Merve fixture’larıyla ayrı oturumlar çalıştırılır. Her kullanıcı yalnız kendi “Bana ait” kuyruğunu görür; ekip görünümünde yalnız izinli özet görünür; hiçbir metin başka kullanıcının kişisel takvimiymiş gibi render edilmez.

### B-02 — Güvenlik omurgası yok

- **Kanıt:** `prototype/index.html` içinde auth/session/API/database/policy/audit/storage katmanı bulunmuyor; state `:396-420` aralığında bellek içi sabit nesne; yeni iş `:563-568` ile yalnız tarayıcı belleğine ekleniyor. `AGENT-SENTEZ-RAPORU.md:89-96,154-164` ve `agent_notes/05-quality-security-plan.md` sunucu tarafı default-deny, audit, retention ve negatif testleri zorunlu sayıyor.
- **Etki:** Sayfa yenilenince veri kaybolur; kullanıcı doğrulanamaz; IDOR, cross-workspace erişim, mass assignment, export/search/dashboard sızıntısı ve dosya erişimi denetlenemez. Bu ürün manuscript ve çocuk verisi taşıyacağı için kabul edilemez.
- **Öncelik:** Blocker.
- **Karar:** Frontend’den bağımsız “sonradan backend” yaklaşımı reddedildi. İlk dikey dilimden önce kimlik, workspace kapsamı, merkezi policy, alan whitelist’i, audit olay sözleşmesi ve negatif test fixture’ı kurulacak.
- **Kabul testi:** İki workspace, iki editör, iki kohort, bir çocuk kaydı, bir private takvim ve bir dosya fixture’ı ile API testleri geçer: Editör A, B’nin kayıtlarını ID ile okuyamaz/değiştiremez; `owner_id`, `classification`, `project_id`, `committed_due` ve review kararı mass assignment ile değişmez; reddedilen deneme audit’e yazılır.

### B-03 — Hassas veri için dosya, saklama ve geri dönüş işletimi yok

- **Kanıt:** `SISTEM-PLANI.md:250-257,270-283` bu kararları hâlâ hazırlık çıktısı olarak bırakıyor; `SISTEM-TASARIM-BRIFI.md:394,612-623,1255-1261` gereksinimi tanımlıyor ama sağlayıcı, RPO/RTO, legal hold, imha kanıtı ve restore prosedürü vermiyor. Prototipte dosya yükleme/indirme/sürüm/virüs taraması yok.
- **Etki:** Eser dosyası, çocuk gözlem notu, veli iletişimi ve rıza kanıtı için gizlilik, bütünlük, silme ve felaket sonrası erişim kanıtlanamaz. “Yedek alınıyor” iddiası tek başına işletilebilirlik değildir.
- **Öncelik:** Blocker.
- **Karar:** Dosya merkezi canlı kapsamına ancak MIME/uzantı-boyut sınırı, virüs taraması, hash, şifreleme, kısa ömürlü signed URL, download audit, revocation, retention/legal hold ve restore testi tamamlanınca girecek. Çocuk verisi için amaç bazlı retention ve imha kuyruğu ayrı uygulanacak.
- **Kabul testi:** Zararlı/uygunsuz MIME dosyası reddedilir; süresi dolmuş signed URL çalışmaz; indirme audit’e yazılır; silinen kayıt normal ve backup restore senaryosunda politika gereği erişilemez; ölçülen RPO/RTO hedef içinde kalır.

### B-04 — Kaynak gerçek ve MVP kapsamı kilitli değil

- **Kanıt:** `MVP-TASARIMI.md:21-31` Atölyeler ve Yayın Yolu’nu ilk sürüm dışında bırakıyor; `:105-120` ise güncel prototipte Atölyeler ve Yayın Yolu’nun göründüğünü söylüyor. `UI-UX-KONTROL-SISTEMI.md:5-19` Atölyeleri MVP omurgasına alırken Yayın Yolu’nu çıkarıyor. `SISTEM-TASARIM-BRIFI.md:4,20,1231-1236` Yayın Yolu’nu tam ürün/faz olarak tutuyor. `AGENT-SENTEZ-RAPORU.md:23-29,102-108` daha yeni karar olarak Yayın Yolu’nun bu panelden tamamen ayrılmasını söylüyor.
- **Etki:** Ekip hangi ürünü teslim ettiğini bilmiyor; route, katalog ve veri modeli yanlışlıkla kapsam içine geri giriyor. Bu, maliyet ve release planını bozar.
- **Öncelik:** Blocker.
- **Karar:** Bu panelin MVP’si kanonik olarak: Çalışma Masası, Eserler & İşler, Takvim, Atölyeler; Ekip ve Ayarlar rol bazlı ikincil alan. Yayın Yolu bu ürünün route’undan, dashboard’undan, katalog verisinden ve servis seed’lerinden çıkarılacak; ayrı ürün/faz olarak kayıt altında tutulacak. `MVP-TASARIMI.md` ve tam brif aynı karar tablosuna bağlanacak.
- **Kabul testi:** Temiz build’de `/yayinyolu` 404/izinli olmayan güvenli sonuç verir; dashboard ve yeni iş seçicisinde Yayın Yolu verisi yoktur; iki bağımsız ürün/faz için ayrı backlog, veri sahibi ve release gate bulunur.

## 2. Mimari ve alan modeli çelişkileri

### A-01 — `Work`, `Project`, hizmet ve görev seviyeleri karışma riski taşıyor

- **Kanıt:** `agent_notes/02-editorial-model.md:9-15,20-52` kanonik zinciri `Work → Project → ProjectService → ProjectOperation → EditorTask` olarak belirliyor; `AGENT-SENTEZ-RAPORU.md:52-60` `ProjectItemSelection`/`ProjectService` ve `WorkItem`/`EditorTask` tekrarlarını kaldırıyor. Buna karşın `SISTEM-TASARIM-BRIFI.md:903-928` ve `SISTEM-PLANI.md:224-248` varlıkları daha gevşek adlarla bırakıyor; prototip `state.jobs` içinde iş/proje/hizmet/ilerlemeyi tek nesnede tutuyor.
- **Etki:** İlk gerçek redaksiyon turunda kapsam, operasyon, görev, teslim ve revizyon tek status alanına sıkıştırılır; sonradan migration ile ayrıştırmak pahalı ve veri kayıplı olur.
- **Öncelik:** Blocker, backend başlamadan kapanmalı.
- **Karar:** Kanonik isimler kilitlenecek: `Work` kalıcı eser/manuscript, `Project` operasyon dönemi, `ProjectService` kabul edilen kapsam snapshot’ı, `ProjectOperation` üretim/kontrol/teslim turu, `EditorTask` kişisel somut görev. `WorkItem` yalnız projeksiyon olabilir; `ProjectItemSelection` migration alias dışında kullanılmaz.
- **Kabul testi:** Bir projede dört hizmet kalemi, iki operasyon turu, üç görev, bir review, iki revision ve iki teslim olayı oluşturulabilir; bir görev tamamlanınca proje veya müşteri kabulü otomatik tamamlanmaz; katalog değişikliği eski snapshot’ı değiştirmez.

### A-02 — Durum makinesi ve kanonik teslim tarihi ayrımı henüz uygulamaya dönüşmemiş

- **Kanıt:** `SISTEM-PLANI.md:39` genel akışı `Taslak → Planlandı → Devam ediyor → Kontrolde → Revizyon → Tamamlandı → Arşiv` veriyor; `SISTEM-TASARIM-BRIFI.md:972-988` proje, hizmet ve içerik için farklı akışlar tanımlıyor. `agent_notes/02-editorial-model.md:151-191` `review`, `revision`, `delivered`, `accepted` seviyelerini ayırıyor. Prototip `:494` ilerlemeyi checkbox/progress ile gösteriyor; “Durumu değiştir” davranışsız.
- **Etki:** Editör tamamlaması, review kararı, müşteri kabulü, baskıya hazır ve kanonik deadline birbirine karışır; takvim değişikliği teslim taahhüdünü sessizce bozabilir.
- **Öncelik:** High; veri modeli aşamasında blocker.
- **Karar:** Her varlık için whitelist geçiş tablosu çıkarılacak. `Project` genel lifecycle özeti taşır; review/revision/delivery hizmet/operation/delivery seviyesindedir. Takvim çalışma bloğu `committed_due` değiştiremez. Geçiş aktörü, UTC zaman, önce/sonra ve gerekçe ile audit’e yazılır.
- **Kabul testi:** Yetkisiz kullanıcı geçişi reddedilir; zorunlu review tamamlanmadan teslim oluşturulamaz; takvim bloğu sürüklenince yalnız çalışma zamanı değişir; optimistic-lock/ETag çatışması son yazanı sessizce kazandırmaz.

### A-03 — Atölye domain’i canlı operasyon için yalnız vitrin seviyesinde

- **Kanıt:** `agent_notes/03-workshop-calendar.md:29-33,63-81,405-430` mevcut `/atolyeler` ekranında yalnız iki örnek kohort, sabit takvim ve üç haftalık plan olduğunu; oturum, yoklama, öğrenci, ödev, rıza ve saklama rotalarının olmadığını söylüyor. `prototype/index.html:510-515` öğrenci adlarını/statuslarını doğrudan statik genel ekrana basıyor; `:517` “Öğrencileri gör” butonu route’a bağlı değil.
- **Etki:** Çocuk/veli verisi ekip özetine sızabilir; eğitim operasyonu oturumdan yoklamaya ve geri bildirime kadar işletilemez.
- **Öncelik:** Blocker, Atölyeler canlı MVP’de tutulacaksa.
- **Karar:** Atölye ya tamamen sonraki faza alınacak ya da ayrı dikey dilim olarak tamamlanacak. İkinci seçenek seçilirse `ProgramTemplate → Cohort → Student/Guardian → Session → WeeklyPlan → Attendance/Feedback → Consent/Retention` zinciri, owner/read-only politikası ve 7 günlük saat dilimli takvim birlikte teslim edilecek.
- **Kabul testi:** Kohort sahibi öğrenci/yoklama/geri bildirim açabilir; başka editör güvenli sayıyı görür ama çocuk adı, veli, özel not ve rıza kanıtını göremez; eksik rıza kayıt paylaşımını ve ilgili iletişimi kilitler; her değişiklik audit ve retention politikasına bağlanır.

### A-04 — Takvim tek kanonik yüzey değil, metin değiştirici prototip

- **Kanıt:** `prototype/index.html:498-502` events sabit; `calendarView` yalnız başlık metnini değiştiriyor. Ay/hafta seçimi, önceki/sonraki, Bugün, Etkinlik ekle ve event açma davranışsız. `agent_notes/03-workshop-calendar.md:229-249` gerçek saat, timezone, tekrar, çakışma ve kişisel/ekip redaksiyonunu zorunlu kılıyor.
- **Etki:** Takvim planlama aracı gibi görünür fakat gerçekte kanonik iş ve atölye verisiyle bağlı değildir. Çakışma, tekrar eden oturum ve erteleme hataları kaçınılmaz olur.
- **Öncelik:** High.
- **Karar:** Tek takvim veri modeli; görünümler `mine/team`, kapsam `work/workshop/meeting/delivery`, zaman `day/week/month/agenda`. Oturum sahibi, timezone, recurrence, conflict ve “yalnız bu / bundan sonrası” reschedule kapsamı tutulacak.
- **Kabul testi:** İki çakışan kayıt kaydedilemez veya gerekçeli override ister; hafta sonu ve farklı saatler görünür; ekip görünümünde özel başlık yerine redakte özet vardır; teslim tarihi takvimden değişmez; tekrar serisinde yalnız seçilen occurrence veya sonrası etkilenir.

## 3. Ekip ve işletim riskleri

### O-01 — Sahte tamamlanmışlık ve teslimat borcu

- **Kanıt:** `prototype/index.html:495,502,507,514,515,524` içinde “Düzenle”, “Durumu değiştir”, “Etkinlik ekle”, “Editör ekle”, “Öğrencileri gör” ve Ayarlar satırları görsel olarak eylem gibi duruyor ama handler’ı yok. `agent_notes/04-frontend-review.md:76-112` bunu BLOCKER/HIGH olarak listeliyor.
- **Etki:** Ekip hangi akışın gerçek, hangisinin dekoratif olduğunu ayırt edemez; demo başarısı üretim kabiliyeti sanılır.
- **Öncelik:** Blocker pilot için; prototipte high.
- **Karar:** Çalışmayan kontrol düğme olmayacak; ya gerçek frontend akışı, ya açıkça salt bilgi/disabled durum. Her dikey dilimde UI → API → policy → audit → test tamamlanmadan “Done” verilmeyecek.
- **Kabul testi:** Kritik akışlar uçtan uca tamamlanır: yeni iş oluşturma, iş düzenleme, durum geçişi, takvim etkinliği, kohort/oturum ve rol yönetimi. Her işlem sonrası liste, detay, aktivite ve audit aynı sonucu gösterir.

### O-02 — Arama, filtre, sayaç ve veri kaynağı tek sözleşme değil

- **Kanıt:** Global arama `prototype/index.html:376` her sayfada görünürken `:573` yalnız `/isler` rotasında etkili; editör filtresi ve `＋ Filtre` `:485` davranışsız; sayaçlar/métrikler `:484,452-470` sabit değerlerdir. Yeni iş `:568` sonrası rozet ve metrikler türetilmez.
- **Etki:** Kullanıcı eksik veya yanlış operasyon görünürlüğü alır; yönetici kapasite ve gecikme kararlarını hatalı verir.
- **Öncelik:** High.
- **Karar:** Arama kapsamı açıkça “İşler” olacaksa yalnız o rotada gösterilecek; global olacaksa güvenli projeksiyonlarla Eserler/İşler/Atölyeler/Editörler olarak çalışacak. Sayaç, liste ve dashboard aynı selector/API kaynağından türeyecek.
- **Kabul testi:** Her görünen filtre sonucu değiştirir; arama hassas kayıtları döndürmez; yeni iş sonrası liste/rozet/dashboard sayıları aynı anda güncellenir; filtre/sayfa/yenileme state’i kaybolmaz veya güvenli biçimde sıfırlanır.

### O-03 — Erişilebilirlik ve mobil çalışma riski release kalitesini düşürüyor

- **Kanıt:** `prototype/index.html:470,486` tıklanabilir `div`/`tr` kullanıyor; gerçek link, focus ve Enter/Space semantiği yok. `:545` modalda dialog semantics, focus trap, Escape ve focus restore yok. `:331-333` mobilde global arama gizleniyor, “Yeni iş” ikonlaşıyor. `agent_notes/04-frontend-review.md:162-258,377-438` klavye, kontrast, 9–11px metin, responsive ve state eksiklerini listeliyor.
- **Etki:** Klavye ve yardımcı teknoloji kullanıcıları kritik işe erişemez; 320–780px kullanımda arama ve operasyon aksar; WCAG ve kurum içi kalite kapısı geçilemez.
- **Öncelik:** High.
- **Karar:** Satırın ilk alanı gerçek link; tablo `scope`/caption ile semantik; modal native dialog veya eşdeğer pattern; focus yönetimi, Escape, error association, reduced-motion, minimum 44px hedef ve kontrast token’ları zorunlu.
- **Kabul testi:** 320/768/1440px’te kritik akışlar klavye ile tamamlanır; ekran okuyucu tablo/başlık/dialog ilişkisini okur; normal metin kontrastı en az 4.5:1; renk tek başına durum taşımaz; loading/empty/error/no-access/unsaved/conflict durumları görünür.

### O-04 — Ekip modeli ve admin erişimi operasyonel olarak belirsiz

- **Kanıt:** `SISTEM-TASARIM-BRIFI.md:87-121,655-711` rol, sahiplik ve hassasiyet katmanlarını tanımlıyor; `SISTEM-PLANI.md:79-95` yöneticiye geniş kullanıcı/rol/ayar yetkisi veriyor; `AGENT-SENTEZ-RAPORU.md:93-96,107-108` admin’in hassas manuscript/çocuk verisine otomatik erişmemesi gerektiğini söylüyor. Gerçek kullanıcı listesi ve rol matrisi `SISTEM-PLANI.md:199-205,232-239` hâlâ açık karar.
- **Etki:** Ekipte kimin atama, review, download, export, rıza ve break-glass yapabileceği belirsiz. Bu hem güvenlik hem görev ayrılığı hem de destek sorumluluğu riskidir.
- **Öncelik:** Blocker.
- **Karar:** Matris `kimlik + workspace üyeliği + rol/capability + kayıt ilişkisi + veri sınıfı + işlem + alan + durum geçişi` eksenlerinde yazılacak. Admin varsayılan olarak sınırsız read değildir; hassas erişim süreli, gerekçeli, dar kapsamlı ve auditli break-glass olur. Üretici ile zorunlu reviewer separation-of-duty kuralı ayrıca yazılır.
- **Kabul testi:** Yönetici break-glass olmadan manuscript/çocuk gözlemini açamaz; süresi dolmuş grant ile erişim reddedilir; aynı kişi zorunlu ikinci reviewer olamaz; rol pasifleştirilince mevcut oturum, grant ve signed URL etkisizleşir.

### O-05 — Kapsam ve maliyet büyümesi kontrolsüz

- **Kanıt:** `SISTEM-TASARIM-BRIFI.md:1181-1264` sekiz fazda editoryal çekirdek, takvim, Atölyeler, ekip/yönetim, Yayın Yolu, backend ve pilotu birlikte planlıyor. Buna çocuk/veli rızası, dosya güvenliği, audit, retention, bildirim, finans ve ileride portal/entegrasyonlar ekleniyor. `MVP-TASARIMI.md:21-31` daha dar kapsam öneriyor.
- **Etki:** Küçük ekip aynı anda proje yönetimi, eğitim operasyonu, PII/çocuk verisi, dosya yönetimi ve yayın içeriği platformu kurmaya çalışır. Teslim süresi, test yüzeyi ve bakım maliyeti doğrusal değil, kombinatoryal büyür.
- **Öncelik:** High.
- **Karar:** İlk canlı sürüm tek değer akışına indirilmeli: güvenli iş/proje tablosu + kişisel/ekip takvimi + rol bazlı ekip görünümü. Atölyeler ancak çocuk veri kapıları tamamlanırsa aynı release’e alınmalı; Yayın Yolu ayrı ürün/faz kalmalı. Entegrasyon, AI, portal ve finans kapsam dışı tutulmalı.
- **Kabul testi:** Release backlog’unda her kalemin tek bir kanonik domain sahibi, veri sınıfı, policy sahibi, test sahibi ve geri alma planı vardır; kapsam dışı listeye giren iş release’e sızamaz.

## 4. Profesyonel release gate

| Kapı | Geçmeden sonraki adıma geçilmez | Kanıt / kabul |
|---|---|---|
| G0 — Kapsam ve kaynak gerçek | Tek MVP, tek terim sözlüğü, Yayın Yolu kararı, gerçek kullanıcı/rol listesi | Belgeler birbiriyle çelişmiyor; change log ve kapsam dışı liste var |
| G1 — Güvenlik omurgası | Auth/session, workspace isolation, merkezi policy, alan whitelist’i, güvenli projeksiyon | Pozitif/negatif BOLA, mass assignment, cross-workspace, export/search/dashboard testleri geçer |
| G2 — Kanonik veri ve durum | `Work/Project/ProjectService/Operation/EditorTask` ayrımı, snapshot, status transition, deadline | Migration şeması, enum/transition tablosu, concurrency testi ve audit kanıtı var |
| G3 — İlk dikey iş dilimi | Yeni iş → atama → görev → durum → review/teslim | UI/API/policy/audit aynı kaydı gösterir; reddedilen işlem veri değiştirmez |
| G4 — Takvim ve bildirim | Kişisel/ekip redaksiyonu, timezone, recurrence, conflict, outbox/idempotency | Ekip özel başlığı görmez; teslim tarihi değişmez; yeniden denemeler duplicate üretmez |
| G5 — Dosya/çocuk veri kapısı | Dosya tarama/signed URL/audit; Atölye varsa rıza/retention | Yetkisiz indirme reddedilir; rıza yoksa kayıt/iletişim kilitlenir; imha kanıtı vardır |
| G6 — İşletim ve geri dönüş | Backup/restore, RPO/RTO, monitoring, alert, incident/runbook, destek sahibi | Restore tatbikatı ölçülmüş; audit, dosya referansı ve policy birlikte çalışır |
| G7 — Pilot ve kontrollü yayın | Seed/migration geri alma, eğitim, feature flag, rollback ve veri iletişimi | Gerçek olmayan pilot verisiyle iki kullanıcı rolü uçtan uca çalışır; açık blocker yok |

**Mevcut durum:** G0, G1, G2 ve G3 geçilmemiştir. Bu haliyle canlıya çıkış kararı **NO-GO**’dur.

## 5. Ardışık somut görev kırılımı

1. **Kapsamı kilitle:** `MVP-TASARIMI.md`, `SISTEM-TASARIM-BRIFI.md`, `SISTEM-PLANI.md` ve UI kontrol sistemini tek karar tablosuna bağla; Yayın Yolu’nu bu panelden çıkar; Atölye’nin aynı release’te olup olmadığını karar kaydıyla belirle.
2. **Kimlik ve yetki sözleşmesi:** gerçek kullanıcı/rol/workspace listesi; capability matrisi; owner/reviewer/admin/break-glass; veri sınıfları; alan whitelist’i; default-deny policy.
3. **Kanonik veri şeması:** `Work → Project → ProjectService → ProjectOperation → EditorTask`; `Review`, `RevisionRound`, `Deliverable`, `FileVersion`, `CalendarEntry`, `Notification`, `AuditEvent`, `RetentionRecord`; katalog snapshot ve migration stratejisi.
4. **Güvenlik omurgası:** auth/session revocation, workspace scope, policy middleware, redacted projections, append-only audit, denial logging, rate limit, secrets/env ayrımı.
5. **İlk güvenli dikey dilim:** gerçek iş listesi, yeni iş, detay, durum geçişi, görev ve aktivite/audit; her ekranın loading/empty/error/no-access/conflict state’i.
6. **Takvim dilimi:** tek canonical calendar, timezone/recurrence/conflict, kişisel ve ekip projeksiyonu, kanonik deadline koruması, idempotent bildirim outbox’ı.
7. **Atölye kararı uygulanacaksa:** kohort/oturum/öğrenci/yoklama/ödev/geri bildirim/rıza/retention rotaları; owner/read-only ve çocuk veri negatif testleri. Aksi halde route ve seed’leri MVP’den tamamen çıkar.
8. **Dosya ve teslim:** storage seçimi, tarama, sürüm, hash, signed URL, download audit, quality/review/delivery kapıları ve imha kuyruğu.
9. **Operasyon hazırlığı:** backup/restore tatbikatı, RPO/RTO, monitoring/alert, incident/runbook, destek sahibi, kullanıcı eğitimi ve rollback.
10. **Release pilotu:** sentetik veriyle iki editör + yönetici + gerekiyorsa kohort sahibi senaryoları; erişilebilirlik, mobil, concurrency, güvenlik ve restore kanıtları; ancak tüm blocker’lar kapandıktan sonra kontrollü canlı geçiş.

## Sonuç

Ürün yönü ve görsel dil kullanılabilir bir çekirdek gösteriyor; fakat bu, işletilebilir ve güvenli bir ürün olduğu anlamına gelmiyor. **Şu an canlıya hazır değil.** Hazır hâle gelmesi için sıra: **G0 kapsam → G1 güvenlik → G2 veri/durum → G3 ilk dikey dilim → G4 takvim → G5 dosya/çocuk verisi → G6 işletim/restore → G7 pilot**. Bu kapılar kanıtla geçilmeden yeni özellik eklemek veya release tarihi vermek mimari borcu büyütür.
