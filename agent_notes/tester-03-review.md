# Editör Bakış — baş editör / reviewer kullanılabilirlik ve iş akışı testi

**Ajan:** Tester 03 — 12 yıllık baş editör / reviewer persona  
**Tarih:** 16 Aralık 2026  
**Kapsam:** `prototype/index.html`; yalnızca gerçek kullanıcı gibi tarayıcı gezinmesi ve etkileşim. Kod değiştirilmedi, ortak dosyalara dokunulmadı.  
**Test kullanıcısı:** Ekranda `Ömer B. · Yönetici`; baş editörün hizmet kapsamı, atama ve bağımsız kalite/review kararı verebildiği varsayıldı. Hassas tam metin erişimi yalnızca yetkili proje sınırında olmalı.

## Kısa hüküm

**Yayın/teslim kararı verilebilir güvenli bir akış yok.** `Eserler & İşler → iş detayı → çoklu hizmet → görevler` kısmı kısmen gezilebiliyor; ancak dosya sürümü, kalite kontrolü, bağımsız review, revizyon turu ve teslim olayı ekranları/kararları yok. Review ile teslimin ayrılmasını sağlayan bir kapı bulunmadığı gibi, rol/sahiplik denetimi ve değişmez audit de gösterilmiyor.

## Yürütülen akış

1. `/` çalışma masasından `#/isler` rotasına geçildi.
2. `Yeni iş` açıldı; iki hizmet kalemi seçilerek örnek iş oluşturuldu.
3. Oluşan işin detayına girildi; hizmet kartları, `Görevler`, `Notlar`, `Geçmiş` ve durum eylemleri denendi.
4. Mevcut çoklu hizmet işi `#/isler/1` ve başka editöre ait `#/isler/2` üzerinden açıldı.
5. Takvimde `Benim ayrıntım → Ekip özeti`, ekip/yetki, atölye ve gizli `/yayinyolu` rotaları kontrol edildi.

## Bulgular

### T03-01 — Kimlik ve “benim işlerim” sahipliği çelişkili

- **Route:** `#/`
- **Yeniden üretim:** Çalışma masasını aç; sol altta kullanıcı `Ömer B. · Yönetici` iken `Benim işlerim` bölümüne bak.
- **Beklenen:** Kişisel kuyruk, giriş yapan kullanıcıyla aynı kimlik/sahiplik kaynağından türemeli; baş editörün kendi kuyruğu ile ekip özeti ayrılmalı.
- **Gerçekleşen:** Başlık Ömer’e hitap ediyor, fakat listelenen “benim” işler `Zeynep Kaya` sahibindeki `Kıyıda Bir Ev` ve `Küçük Kâşifler`. Takvim de “Benim takvimim” açıklamasında Zeynep’in ayrıntılı takvimini gösteriyor.
- **Önem:** **Blocker** — yanlış kişisel kuyruk, yanlış atama/review kararı ve yanlış hassasiyet varsayımı doğurur.
- **Düzeltme:** Tek bir `currentUser` fixture’ı ve server-side ownership projection kullan; `mine`, kişisel takvim ve kişisel notlar aynı kimlikten türesin. Yönetici/baş editör rolü kişisel sahipliği değiştirmesin.
- **Kabul testi:** Ömer, Zeynep ve Ali ile ayrı oturum/fixture açıldığında `/`, `mine`, kişisel takvim ve özel notlar yalnız ilgili kullanıcıya göre değişir; başka kullanıcıya ait kayıt kişisel başlık altında görünmez.
- **İlgili doküman:** `agent_notes/04-frontend-review.md` §3.1 ve backlog B-01; `agent_notes/05-quality-security-plan.md` §2.1–§2.2.

### T03-02 — Doğrudan proje URL’si sahiplik/yetki kapısını atlıyor

- **Route:** `#/isler/2`
- **Yeniden üretim:** `Ömer B. · Yönetici` olarak başka editör sahibi `Bir Şehrin Notları` işinin URL’sini aç; `Düzenle`, `Durumu değiştir` ve `Notlar` sekmesine gir.
- **Beklenen:** Proje özeti güvenli redakte görünür; ayrıntılı çalışma, özel not, düzenleme ve durum geçişi yalnız yetkili baş editör/ilişkili sahip için sunulur. Yetkisiz erişim 404 veya güvenli red ile sonuçlanır.
- **Gerçekleşen:** Tahmin edilebilir ID ile iş açılıyor; Ali Demir’in sahibi olduğu proje için düzenleme ve durum kontrolleri görünür, özel not alanı ve not ekleme aksiyonu da sunuluyor. Ekrandaki sahiplik banner’ı yalnız açıklama; karar/engelleme yapmıyor.
- **Önem:** **Critical** — IDOR ve UI’da gösterilen yetki ile gerçek yetkinin ayrışması riski.
- **Düzeltme:** Workspace + aktif kimlik + rol + kayıt ilişkisi + veri sınıfı + işlem/alan bileşimini merkezi policy ile değerlendir. UI gizleme güvenlik kontrolü sayılmamalı; `read/update/assign/review/download` ayrı izinler olmalı.
- **Kabul testi:** Editör A, Editör B’nin proje ID’sini bilse bile özel not/dosya/görev açamaz ve durum değiştiremez; baş editör yalnız yetkili kapsamda açabilir; tüm reddedilen denemeler audit’e yazılır.
- **İlgili doküman:** `agent_notes/02-editorial-model.md` §10; `agent_notes/05-quality-security-plan.md` §2.2 ve §3 negatif yetki testleri.

### T03-03 — Dosya sürümü → kalite kontrolü → review → revizyon → teslim zinciri yok

- **Route:** `#/isler/1`
- **Yeniden üretim:** Çoklu hizmetli `Kıyıda Bir Ev` işini aç; `Özet`, `Görevler`, `Notlar`, `Geçmiş` sekmelerini ve hizmet kartlarını gez; dosya, kontrol, review veya teslim bağlantısı ara.
- **Beklenen:** Proje detayında en az `Kapsam`, `Plan/Görevler`, `Dosyalar`, `Kontrol`, `Revizyonlar`, `Teslimatlar` ayrımı; bağımsız reviewer kararı ve teslim önkoşulları görünür olmalı.
- **Gerçekleşen:** Yalnız dört sekme var: `Özet`, `Görevler`, `Notlar`, `Geçmiş`. Dosya yükleme/sürüm, kalite checklist’i, review atama/karar, revizyon turu, teslim paketi veya teslim olayı yok. “Kontrol ve teslim notu oluşturuldu” tek checkbox’ta birleştirilmiş.
- **Önem:** **Blocker** — baş editör yayın/teslim için kanıtlanabilir kalite kararı üretemez.
- **Düzeltme:** `ProjectService`, `ProjectOperation`, `EditorTask`, `FileVersion`, `QualityCheck`, `Review`, `RevisionRound`, `DeliverableDefinition` ve `DeliveryEvent` ayrı nesne/ekranlar olarak modellenmeli. Üretim tamamlanması review veya teslim kabulü sayılmamalı.
- **Kabul testi:** Bir hizmet için dosya sürümü seçilmeden review başlatılamaz; zorunlu kalite maddeleri tamamlanmadan review `approved` olamaz; review onayı olmadan teslim paketi gönderilemez; teslim, sürüm/alıcı/kanal/zaman/audit ile ayrı kaydolur.
- **İlgili doküman:** `agent_notes/02-editorial-model.md` §4–§9; özellikle §5 “Review ve kalite kontrolü” ve §8 “Kalite, DoD ve teslimat”.

### T03-04 — Hizmet kartları operasyon, sahip, tarih ve bağımlılık göstermiyor; kartlar seçilemiyor

- **Route:** `#/isler/1`
- **Yeniden üretim:** `Gelişim editörlüğü`, `Akış ve üslup çalışması`, `Redaksiyon` ve `Son okuma / tashih` kartlarını incele; ilk hizmet kartına tıkla.
- **Beklenen:** Her seçilmiş hizmette owner/reviewer, operasyon aşaması, giriş/çıktı dosyası, planlanan başlangıç ve kanonik teslim, ilerleme, review durumu ve bağımlılıklar görünmeli; kart açılarak bağlamsal çalışma paneline gidilmeli.
- **Gerçekleşen:** Kart yalnız hizmet adı ve `Aktif/Sırada/Planlandı` etiketi gösteriyor. Kart tıklaması panel veya route açmıyor. Hizmet sırası bağımlılık gibi görünüyor; `Son okuma`nın `Redaksiyon` veya zorunlu review’a bağlı olup olmadığı görünmüyor.
- **Önem:** **High** — baş editör kapsam/sıra/atama kararını güvenilir veremez; bağımlılık ihlali görünmez.
- **Düzeltme:** Hizmet kartını `ProjectService` özeti yap; operasyon ve görevleri açılır detayla göster; bağımlılıkları ayrı grafik/liste olarak sun. Sıralama anahtarı gerçek blokaj yerine geçmemeli.
- **Kabul testi:** Kart seçilebilir; owner, reviewer, giriş/çıktı sürümü, deadline ve karar durumu görünür. `finish_to_start` bağımlılığı tamamlanmadan sonraki operasyon başlatılamaz ve kullanıcı nedenini görür; döngü kaydı reddedilir.
- **İlgili doküman:** `agent_notes/02-editorial-model.md` §3–§4 ve §7; `agent_notes/04-frontend-review.md` §3.5.

### T03-05 — Görev checkbox’ları yalnız görsel DOM durumunu değiştiriyor

- **Route:** `#/isler/1` → `Görevler`
- **Yeniden üretim:** `Editoryal notları işle` checkbox’ını işaretle; başka sekmeye geçip geri dön veya sayfayı yenile.
- **Beklenen:** Görev durumu, görev sahibi ve zaman damgasıyla kaydedilmeli; görev tamamlanması operasyon/review/teslimden ayrı kalmalı.
- **Gerçekleşen:** Checkbox işaretleniyor, ancak event handler veya kalıcı kayıt yok. Sekme yeniden render edildiğinde değer fixture’dan tekrar geliyor; ilerleme, görev durumu ve audit değişmiyor.
- **Önem:** **High** — kullanıcı işi tamamlandı sanır, baş editör yanlış ilerleme görür.
- **Düzeltme:** `EditorTask` için izinli alan güncellemesi, optimistic locking, durum geçişi ve audit olayı ekle; checkbox’ı görev durumunun gerçek kontrolüne bağla.
- **Kabul testi:** Görev sahibi kendi `status/progress/blocker` alanını günceller; yenileme ve başka oturumdan tekrar açma aynı sonucu gösterir. `owner_id`, `project_id`, kapsam, deadline ve review kararı checkbox/form ile değiştirilemez.
- **İlgili doküman:** `agent_notes/02-editorial-model.md` §4 `EditorTask` ve §5; `agent_notes/05-quality-security-plan.md` §2.3.

### T03-06 — “Geçmiş” güvenlik audit’i değil, işle ilgisiz global aktivite akışı

- **Route:** `#/isler/1` → `Geçmiş`
- **Yeniden üretim:** Geçmiş sekmesine gir; listelenen olayları proje ve işlemle karşılaştır.
- **Beklenen:** İlgili proje/hizmet/operasyon için aktör, UTC zaman, işlem, hedef, sonuç, gerekçe, önce/sonra güvenli değerleri, correlation/request ID ve varsa grant bilgisi görünmeli; güvenlik audit’i kullanıcı aktivitesinden ayrı olmalı.
- **Gerçekleşen:** Üç genel olay gösteriliyor: Zeynep’in `Kıyıda Bir Ev` işini güncellemesi, Ali’nin başka iş durumunu değiştirmesi, Merve’nin başka işe atanması. `Zincir Testi` gibi açılan projede dahi proje-özel filtre, değişen alan, karar gerekçesi, ret olayı veya indirme/review/teslim izi yok.
- **Önem:** **High** — kalite kararı ve hassas erişim sonradan denetlenemez.
- **Düzeltme:** Kullanıcıya dönük aktivite ile append-only `AuditEvent` ayrılmalı; durum, sahip, atama, hassas okuma, dosya önizleme/indirme, review, teslim, arşiv ve ret olayları yazılmalı.
- **Kabul testi:** Bir durum veya sahip değişikliğinde proje geçmişi yalnız ilgili olayı gösterir; reddedilen erişim ve review kararı da audit’e girer; audit satırı uygulama kullanıcılarınca silinemez/değiştirilemez.
- **İlgili doküman:** `agent_notes/05-quality-security-plan.md` §2.6; `agent_notes/02-editorial-model.md` §5 ve §10.

### T03-07 — Baş editör ataması ve editör filtresi çalışmıyor

- **Route:** `#/isler`, `#/ekip`
- **Yeniden üretim:** İşler ekranındaki `Tüm editörler` filtresinden `Ali Demir` seç; sonuç sayısını ve tabloyu kontrol et. `Ekip & Yetki → Editör ekle` aksiyonunu da dene.
- **Beklenen:** Editör filtresi tabloyu gerçekten süzmeli; baş editör uygun rolü seçerek hizmet/görev owner ve reviewer atayabilmeli; atama öncesi çakışma, kapasite ve separation-of-duty kontrolü görünmeli.
- **Gerçekleşen:** `Ali Demir` seçilse de 7 iş gösteriliyor ve Zeynep/Merve kayıtları kalıyor. `＋ Editör ekle` ve iş detayındaki `Düzenle`/`Durumu değiştir` butonları hiçbir akış açmıyor. Atama için hizmet sahibi, reviewer veya çakışma bilgisi yok.
- **Önem:** **High** — baş editör operasyonu yönetemiyor; yanlış kişiye review/iş atanması engellenemiyor.
- **Düzeltme:** Çalışan atama akışı ekle; proje sahibi, hizmet owner’ı, görev assignee’si ve reviewer’ı ayrı alanlar yap. Reviewer üreticiden otomatik ayrılmalı; atama ve kapasite kararı audit’e yazılmalı.
- **Kabul testi:** Filtre sonucu yalnız seçilen owner kayıtlarını gösterir. Baş editör atama yapabilir; normal editör başkasının owner/reviewer alanını değiştiremez. Üretici kendisini zorunlu reviewer seçemez; ihlal gerekçeli red verir ve audit’e girer.
- **İlgili doküman:** `agent_notes/02-editorial-model.md` §4, §7 ve §10; `agent_notes/05-quality-security-plan.md` §2.2; `agent_notes/04-frontend-review.md` §3.10.

### T03-08 — Takvim scope değişimi gerçek veri filtresi değil; etkinlik ekleme no-op

- **Route:** `#/takvim`
- **Yeniden üretim:** `Benim ayrıntım` ve `Ekip özeti` arasında geçiş yap; event listesini karşılaştır. `＋ Etkinlik ekle` ve hafta/ay seçeneklerini dene.
- **Beklenen:** Kişisel görünümde yalnız kişinin ayrıntılı kayıtları; ekip görünümünde başkaları için redakte edilmiş uygunluk/teslim özeti. Yeni etkinlikte sahip, tarih/saat/süre, çakışma ve izin kontrolü olmalı; kanonik teslim tarihi değişmemeli.
- **Gerçekleşen:** Scope açıklaması değişiyor, fakat aynı olaylar (`Kayıp Zaman Atlası`, `Küçük Kâşifler`, `Ekip kontrolü`, `Kıyıda Bir Ev`, `Bir Şehrin Notları`) aynı kalıyor. `＋ Etkinlik ekle`, ileri/geri, bugün ve `Ay` görünümü işlevsiz.
- **Önem:** **High** — baş editör ekip uygunluğu ve teslim planını yanlış okuyabilir; özel takvim ayrıntısı sızabilir.
- **Düzeltme:** Takvim kayıtlarını scope/owner/visibility policy ile gerçekten süz; etkinlik formu ve çakışma kontrolü ekle; kanonik proje teslimini çalışma bloğundan ayır.
- **Kabul testi:** Ekip görünümünde özel başlık ve hassas ayrıntı görünmez; event listesi scope’a göre değişir. Kişisel event oluşturulup yenileme sonrası kalır; başka editörün event’i düzenlenemez; proje deadline’ı takvimden değişmez.
- **İlgili doküman:** `agent_notes/01-ia-ux-denetim.md` §4.6 ve §5.4; `agent_notes/04-frontend-review.md` §3.8 ve backlog H-04.

### T03-09 — Atölye genel ekranında hassas öğrenci verisi role göre ayrıştırılmıyor

- **Route:** `#/atolyeler`
- **Yeniden üretim:** Atölyeler genel ekranını, kohort sahibi olmayan bir ekip üyesi veya yalnız ekip özeti rolü varsayımıyla aç; `Deniz A.`, `Ela K.`, `Arda T.`, `Nil E.` satırlarını incele.
- **Beklenen:** Genel ekip ekranı yalnız güvenli kohort/yük/oturum özeti göstermeli; çocuk/veli, yoklama ve geri bildirim ayrıntıları yalnız yetkili kohort sahibinde görünmeli.
- **Gerçekleşen:** Ekranda “özel çalışma alanı” banner’ı bulunmasına rağmen çocuk kohortunun öğrenci isimleri ve durumları genel sayfada doğrudan render ediliyor. Rol değiştirme, kohort erişim kararı veya redakte görünüm yok.
- **Önem:** **High** — child-sensitive verinin yanlış role açılması riski.
- **Düzeltme:** Genel ekran için güvenli projection kullan; öğrenci/veli/yoklama/özel geri bildirim alanlarını cohort policy ile koru. Banner’ı yetki kontrolünün yerine koyma.
- **Kabul testi:** Yetkisiz ekip üyesi yalnız kohort adı, kapasite ve redakte çalışma durumu görür; öğrenci adı/veli/ödev/özel not görünmez. Kohort sahibi tam ayrıntıya erişir; her okuma audit’e yazılır.
- **İlgili doküman:** `agent_notes/01-ia-ux-denetim.md` §4.5; `agent_notes/03-workshop-calendar.md`; `agent_notes/05-quality-security-plan.md` §2.2 ve §3.

### T03-10 — Sayaçlar ve özetler gerçek veriden türemiyor

- **Route:** `#/isler` ve yeni iş oluşturma akışı
- **Yeniden üretim:** `Yeni iş` ile iş oluştur; tablo `7 iş gösteriliyor` derken sidebar rozetini ve `Tümü` sayacını kontrol et.
- **Beklenen:** Liste, sidebar rozetleri, filtre sayaçları ve dashboard metrikleri tek kanonik veri kaynağından türemeli.
- **Gerçekleşen:** Yeni iş sonrası tablo 7 kayıt gösteriyor; sidebar `Eserler & İşler 6`, `Tümü 6`, diğer sayaçlar ve dashboard metrikleri değişmiyor.
- **Önem:** **Medium/High** — operasyon kuyruğu ve kapasite kararı yanlış sayılara dayanır; baş editör teslim/review kuyruğunu eksik sanabilir.
- **Düzeltme:** Sayaçları fixture/servis verisinden türet; durum, owner ve gecikme sorgularını ortak selector/query ile besle.
- **Kabul testi:** Yeni iş, durum geçişi, atama ve teslim olayları sonrası tüm ilgili sayaçlar aynı veri kaynağından güncellenir; sayfa yenilemede tutarlılık korunur.
- **İlgili doküman:** `agent_notes/04-frontend-review.md` §8 backlog M-05; `agent_notes/01-ia-ux-denetim.md` §5.1.

## Uçtan uca kabul sonucu

| Zincir halkası | Sonuç | Kanıt |
|---|---|---|
| Eserler & İşler | Kısmi | `#/isler` listesi ve yeni iş modalı var |
| Proje/iş detayı | Kısmi | `#/isler/1` açılıyor |
| Çoklu hizmet | Kısmi | Yeni işte seçim; detayda yalnız ad ve faz etiketi |
| Operasyon/görev | Kısmi | Genel görev checkbox’ları; kalıcı kayıt ve operasyon ayrımı yok |
| Dosya sürümü | **Yok** | Dosyalar/sürüm yükleme/erişim ekranı yok |
| Kalite kontrol | **Yok** | Hizmete bağlı checklist ve kanıt yok |
| Bağımsız review | **Yok** | Reviewer atama, karar, üretici ayrılığı yok |
| Revizyon | **Yok** | Revision round, kapsam/hak snapshot’ı yok |
| Teslim | **Yok** | Deliverable/DeliveryEvent, alıcı/sürüm/kanal/audit yok |

## Son karar

**Güvenli yayın/teslim kararı verilemez.** Bu prototip baş editöre iş listesi ve yüzeysel hizmet/görev özeti veriyor; fakat kalite kapısı, bağımsız reviewer kararı, revizyon turu, sürüm seçimi ve teslim kaydı olmadığı için “tamamlandı” ile “yayına/teslime hazır” ayrımını koruyamıyor. Önce T03-01/02 yetki ve kimlik temeli, ardından T03-03 zincirin kanonik nesneleri ve durum geçişleri, sonra T03-06 audit ve negatif yetki testleri tamamlanmadan yayın/teslim akışı kabul edilmemeli.
