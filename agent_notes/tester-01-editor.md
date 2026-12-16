# Kullanılabilirlik testi — kitap editörü personası

Tarih: 16 Aralık 2026  
Test edilen yüzey: `prototype/index.html`  
Persona: 8 yıllık kitap editörü; yalnız kendi eser/iş görevlerini düzenler, diğer editörleri güvenli ekip özeti olarak görür.  
Test yöntemi: Yerel HTTP üzerinden Chrome’da gerçek tıklama ve form etkileşimi. Masaüstü görünüm yaklaşık 1520×680 CSS px olarak gözlendi; 1440 px emülasyonu ve gerçek mobil viewport doğrulaması bu ortamda yapılamadı. Kaynakta mobil kırılımı (`max-width: 780px`) mevcut, fakat rapordaki mobil sonucu statik doğrulama sınırı olarak değerlendirilmelidir. Kod değiştirilmedi.

## Kısa karar

**Karar: Bu sistemle bir işi baştan sona güvenilir biçimde yürütemem.**

İş listesine girmek, çoklu hizmet seçmek, detaydaki görevleri işaretlemek ve takvimi görmek mümkün. Ancak kimlik/sahiplik görünümü yanlış kullanıcıya bağlı; dosya yükleme, gerçek review/teslim geçişi ve durum değiştirme akışı yok; bazı ana düğmeler sessizce hiçbir şey yapmıyor. Bu nedenle prototip, bilgi mimarisini gösterebiliyor ama editörün güvenli uçtan uca çalışma aracı değil.

## Bulgular

### EB-01 — “Benim işlerim” başka editörün işlerini gösteriyor

- Route: `#/` → `#/isler` → `Bana ait`
- Adımlar: Çalışma Masası’ndaki kullanıcı kimliğini kontrol ettim; üst/sol alanda `Ömer B. · Yönetici` yazıyor. `Eserler & İşler` → `Bana ait` filtresine bastım.
- Beklenen: Persona’nın kendi işleri görünmeli; bu persona için başka editörlerin işleri görünmemeli.
- Gerçekleşen: Filtre iki iş gösterdi: `Kıyıda Bir Ev` ve `Küçük Kâşifler`; ikisinin de sorumlusu `Zeynep Kaya`.
- Önem: **blocker**
- Önerilen düzeltme: Tek bir `currentUser` kimliği kullan; başlık, `mine` filtresi, takvim “Benim” görünümü, oluşturma varsayılanı ve yetki kontrolü aynı kimlikten türesin. Yönetici ile editör personasını testte açıkça ayır.
- Kabul testi: `currentUser = Ömer` iken `Bana ait` yalnız Ömer’e ait işleri döndürür; Ömer’e ait iş yoksa açık boş durum gösterir. `currentUser = Zeynep` ile aynı test yalnız Zeynep işlerini döndürür.

### EB-02 — “Benim takvimim” de Zeynep’in takvimi

- Route: `#/takvim`
- Adımlar: Takvime girdim, varsayılan `Benim takvimim` görünümünü okudum.
- Beklenen: Persona’nın kendi ayrıntılı çalışma takvimi görünmeli.
- Gerçekleşen: Açıklama `Ayrıntılı görünüm: Zeynep Kaya’nın kendi çalışma takvimi` diyor; kullanıcı kimliği ise `Ömer B.`.
- Önem: **blocker** (EB-01’in devamı; sahiplik sınırını güvenilmez yapıyor)
- Önerilen düzeltme: Takvim scope state’i sabit Zeynep yerine oturum kullanıcısından türet; “Benim” ve ekip özeti verisini ayrı sorgu/selector olarak uygula.
- Kabul testi: Kullanıcı adını değiştiren tek fixture değişikliği, “Benim takvimim” başlığını ve etkinlik setini de doğru kullanıcıya çevirir.

### EB-03 — Yeni iş çoklu hizmeti kaydediyor, liste kapsamı gizliyor

- Route: `#/isler` → `Yeni iş` → `#/isler/:id`
- Adımlar: `Deneme Çoklu Hizmet` adlı deneme işi oluşturdum; varsayılan iki hizmete ek olarak `Akış ve üslup çalışması`, `Redaksiyon`, `Son okuma / tashih` seçtim.
- Beklenen: Liste ve detay aynı çoklu hizmet kapsamını anlaşılır biçimde göstermeli.
- Gerçekleşen: İşler tablosunda yalnız `İlk okuma / eser değerlendirme` görünüyor. Detaya girince beş hizmet kaleminin tamamı görünüyor.
- Önem: **high**
- Önerilen düzeltme: Liste hücresinde ilk hizmet yerine `5 hizmet` veya özet + kalan sayısı göster; iş detayında hizmet durumlarının iş durumuyla nasıl ilişkilendiğini belirt.
- Kabul testi: Beş hizmet seçilen yeni iş, listede `5 hizmet` olarak görünür; detayda aynı beş kalem aynı sırada görünür ve hizmet sayısı filtrelenebilir/okunabilir olur.

### EB-04 — İş durumu ile hizmet durumu birbirini tutmuyor

- Route: `#/isler/:id`
- Adımlar: Çoklu hizmetli iş detayını açtım.
- Beklenen: İşin genel statüsü ve hizmet statüleri arasında açık bir ilişki olmalı.
- Gerçekleşen: İş üst bilgisi `Planlandı`; hizmet rayında ilk kalem `Aktif`, ikinci `Sırada`, diğerleri `Planlandı`.
- Önem: **high**
- Önerilen düzeltme: Ya genel durumu hizmetlerden türeten bir kural göster ya da “proje durumu” ve “hizmet durumu” etiketlerini net ayır. Durum geçişlerinin hangi seviyeyi değiştirdiğini açıklayan kontrol ekle.
- Kabul testi: Bir hizmet `Aktif` olduğunda işin genel durumunun neden `Planlandı` kaldığı kullanıcıya açıkça gösterilir; durum değişikliği testinde beklenen değerler tutarlı kalır.

### EB-05 — Düzenle ve Durumu değiştir düğmeleri işlevsiz

- Route: `#/isler/:id`
- Adımlar: İş detayında `Düzenle` ve `Durumu değiştir` düğmelerine bastım.
- Beklenen: Yetki uygunsa form/menü açılmalı; yetki yoksa disabled veya açıklamalı yetkisiz durum gösterilmeli.
- Gerçekleşen: Her iki düğme de tıklanabilir görünüyor fakat tıklama sonrası hiçbir ekran, menü, hata veya bildirim oluşmadı.
- Önem: **blocker**
- Önerilen düzeltme: Eylemleri gerçek modal/menü ve kalıcı state geçişine bağla. Yetkisiz kullanıcı için düğmeyi disabled yap veya görünür “Yalnız sorumlu/yetkili editör” durumuna dönüştür; sessiz no-op bırakma.
- Kabul testi: Yetkili kullanıcı `Düzenle` ile düzenleme formuna girer ve kaydedince detay güncellenir; yetkisiz kullanıcı aynı eylemde hiçbir değişiklik yapamaz ve nedenini görür. `Durumu değiştir` en azından `Planlandı → Devam ediyor → Kontrolde → Tamamlandı` akışını doğrular.

### EB-06 — Dosya ve gerçek teslim/review akışı yok

- Route: `#/isler/:id` → `Özet` / `Görevler` / `Geçmiş`
- Adımlar: Dosya ekleme/indirme, review gönderme, teslim etme ve teslim notu aradım; görevler sekmesindeki “Dosyayı ... incele” ve “Teslim öncesi son kontrolü yap” adımlarını denedim.
- Beklenen: Editör dosyayı açabilmeli/yükleyebilmeli, review’e gönderebilmeli, teslim notu oluşturabilmeli ve teslim durumunu değiştirebilmeli.
- Gerçekleşen: Dosya kontrolü yalnızca checkbox metni. Dosya alanı, upload/download, review gönderme veya teslim eylemi yok. Özet sekmesinde “Kontrol ve teslim notu oluşturuldu” da yalnız checkbox.
- Önem: **blocker**
- Önerilen düzeltme: İş veri modeline dosya sürümü, dosya sahibi, review isteği, review sonucu, teslim notu ve teslim zamanı ekle; bunları yetki kontrollü ayrı eylemlerle bağla.
- Kabul testi: Editör bir dosya sürümü yükler/açar, görevleri tamamlar, `Kontrolde` durumuna gönderir, review notu alır ve teslim notuyla `Tamamlandı` yapar. Her adım geçmişte iş bazında görünür.

### EB-07 — Görev checkbox’ları sahiplik kontrolü olmadan düzenleniyor

- Route: `#/isler/:id` → `Görevler`
- Adımlar: Sorumlusu Zeynep olan işte `Editoryal notları işle` checkbox’ını tıkladım.
- Beklenen: Persona başkasının işindeyse görev düzenleme engellenmeli veya açıkça salt-okunur olmalı.
- Gerçekleşen: Checkbox değişti; sahiplik banner’ı yalnız metin olarak duruyor, kontrolü kilitlemiyor.
- Önem: **high**
- Önerilen düzeltme: Her mutation’da server-side/route-level authorization uygula; UI’da checkbox’ı disabled/read-only göster, erişim nedenini belirt.
- Kabul testi: Başkasının işinde görev checkbox’ı değişmez ve açıklamalı yetkisiz durumu görünür; kendi işinde değişir ve aktiviteye yazılır.

### EB-08 — Not ekle düğmesi sessizce çalışmıyor

- Route: `#/isler/:id` → `Notlar`
- Adımlar: `＋ Not ekle` düğmesine bastım.
- Beklenen: Yetkili editör için özel not formu açılmalı; yetkisiz kullanıcı için açıklamalı engel olmalı.
- Gerçekleşen: Hiçbir değişiklik olmadı.
- Önem: **high**
- Önerilen düzeltme: Not oluşturma formu, kaydetme, iptal ve yetki durumlarını ekle; kaydedilen notu yalnız yetkili kapsamda göster.
- Kabul testi: Yetkili editör not ekler ve aynı işte görür; başka editör not metnini göremez. Yetkisiz kullanıcıda düğme pasif/açıklamalı olur.

### EB-09 — Geçmiş sekmesi iş bazlı review geçmişi değil, global akış gösteriyor

- Route: `#/isler/:id` → `Geçmiş`
- Adımlar: Yeni oluşturulan deneme işinin geçmiş sekmesini açtım.
- Beklenen: Bu işin oluşturulması, hizmet durumu, görev, review ve teslim olayları listelenmeli.
- Gerçekleşen: `Kıyıda Bir Ev`, `Bir Şehrin Notları` ve `Kayıp Zaman Atlası` gibi başka işlere ait global hareketler görünüyor; yeni işin oluşturma kaydı yalnız genel metin olarak üstte kalıyor.
- Önem: **high**
- Önerilen düzeltme: Aktivite kaydını `jobId` ile filtrele; olay tiplerini ve aktörü göster; global ekip akışını ayrı bir route/panel yap.
- Kabul testi: İş A’nın geçmişinde İş B’nin olayı görünmez; yeni iş oluşturma, görev, review ve teslim olayları doğru aktör/zamanla görünür.

### EB-10 — Ekip özeti açıklaması ile takvim içeriği fazla ayrıntılı

- Route: `#/takvim` → `Ekip özeti`
- Adımlar: Ekip özeti görünümüne geçtim.
- Beklenen: Diğer editörlerde yalnız teslim ve meşguliyet bilgisi görünmeli.
- Gerçekleşen: Açıklama doğru sınırı söylüyor; fakat takvimde `Kayıp Zaman Atlası` başlığı ve `Kıyıda Bir Ev · Ara kontrol` gibi iş/ara kontrol ayrıntıları yine görünür. Bu, güvenli özet metniyle çelişebilir.
- Önem: **medium**
- Önerilen düzeltme: Ekip görünümünde başlıkları anonimleştir veya yalnız `Meşgul`, `Teslim`, `Ekip kontrolü` gibi izin verilen event türlerini göster.
- Kabul testi: Ekip görünümünde başka editörün eser adı, özel ara kontrol açıklaması ve özel notu görünmez; yalnız izin verilen teslim/meşguliyet sinyalleri kalır.

### EB-11 — Takvim ve ekip ekleme düğmeleri çalışmıyor

- Route: `#/takvim`, `#/ekip`
- Adımlar: `＋ Etkinlik ekle` ve `＋ Editör ekle` düğmelerine bastım.
- Beklenen: Yetkili kullanıcıya ilgili form açılmalı veya düğme prototipte açıkça devre dışı gösterilmeli.
- Gerçekleşen: Her iki tıklamada da görünür bir değişiklik olmadı.
- Önem: **medium**
- Önerilen düzeltme: Eylemleri form ve doğrulama akışına bağla; henüz desteklenmiyorsa disabled + “prototipte kullanılamıyor” açıklaması göster.
- Kabul testi: Eylem tıklanınca form açılır; iptal ve kaydetme sonuçları görünür; yetkisiz rol eylemi göremez veya kullanamaz.

## Olumlu gözlemler

- Route’lar anlaşılır: `#/`, `#/isler`, `#/isler/:id`, `#/takvim`, `#/ekip`.
- İş detayında çoklu hizmet rayı, görevler, notlar ve geçmiş için ayrı sekmeler var; bilgi mimarisi doğru yöne işaret ediyor.
- `Ekip & Yetki` sayfası ekip yükü, aktif iş ve yaklaşan teslimi ekip özeti olarak sunuyor.
- `Ekip özeti` ve sahiplik banner’ı, hedeflenen yetki modelini metin olarak açıkça anlatıyor; sorun bu modelin etkileşim ve veriyle uygulanmaması.

## Doğrulama sınırları

- Test yerel prototype verisiyle yapıldı; backend, kalıcı veri ve gerçek dosya depolaması yok.
- Deneme işi yalnız prototype belleğine eklendi; sayfa yeniden yüklendiğinde kalıcı sistem verisine yazılmadı.
- Masaüstü görünümü gerçek tarayıcı etkileşimiyle kontrol edildi. Exact 1440 px ve gerçek mobil cihaz viewport’u bu oturumda emüle edilmedi; mobil sonucu kabul edilmiş sayılmamalı.
- Ortak dosyalara ve uygulama koduna dokunulmadı; yalnız bu rapor dosyası oluşturuldu.
