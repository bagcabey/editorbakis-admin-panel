# Editör Bakış Ortak Çalışma Sistemi

## 1. Ana amaç

Editör Bakış ekibinin hizmet üretim sürecini tek bir ortak sistemde yönetmek:

- Hangi hizmetin kime ait olduğunu bilmek
- İşlerin hangi aşamada olduğunu görmek
- Teslim ve çalışma tarihlerini takvimde yönetmek
- Editörlerin birbirlerinin güncellemelerini gecikmeden görebilmesi
- Yapılan değişiklikleri ve sorumluluğu izleyebilmek

Admin paneli bu sistemin kullanıcı arayüzü olacaktır.

## 2. Sistem bileşenleri

### Kullanıcı ve ekip

- Kullanıcı hesabı
- Editör profili
- Rol ve yetki
- Aktif/pasif kullanıcı durumu

### Hizmet ve iş kaydı

- Hizmet / proje
- Müşteri veya marka
- Hizmet türü
- Sorumlu editör
- Destek olan editörler
- Başlangıç ve teslim tarihleri
- Öncelik
- Açıklama ve ek notlar

### İş akışı

Önerilen ilk durum akışı:

`Taslak → Planlandı → Devam ediyor → Kontrolde → Revizyon → Tamamlandı → Arşiv`

Her durum değişiminde kim tarafından ve ne zaman değiştirildiği kaydedilecek.

### Takvim

- Teslim tarihleri
- Çalışma planları
- Toplantı veya önemli günler
- Editör bazlı ve ekip bazlı görünüm
- Aylık, haftalık ve günlük görünüm

### Bildirim ve görünürlük

- Yeni iş ataması
- Tarih yaklaşması
- Durum değişikliği
- Revizyon talebi
- Kullanıcıya göre okunmamış bildirimler

### Geçmiş ve denetim

- Kaydı kim oluşturdu
- Kim hangi alanı değiştirdi
- Önceki ve yeni değer
- Değişiklik zamanı
- Gerekirse değişikliğin geri alınabilmesi

## 3. İlk sürüm ekranları

1. Giriş ekranı
2. Genel bakış / dashboard
3. Hizmetler ve işler tablosu
4. İş oluşturma ve düzenleme ekranı
5. Takvim
6. İş detay ve aktivite geçmişi
7. Editörler / ekip yönetimi
8. Bildirim merkezi
9. Sistem ayarları

## 4. Yetki modeli

### Yönetici

- Kullanıcı ve rol yönetimi
- Tüm kayıtları görüntüleme ve düzenleme
- Sistem ayarları
- Arşiv ve geçmiş kayıtları yönetme

### Editör

- Kendisine atanmış işleri düzenleme
- Ekip işlerini görüntüleme
- Takvimde çalışma ve teslim bilgisi güncelleme
- Not ve durum ekleme

Yetkiler yalnızca arayüzde gizlenmeyecek; sunucu tarafında da kontrol edilecek.

## 5. Veri ve çalışma kuralları

- Her işin tek bir sorumlusu olacak.
- Bir işte birden fazla destek editörü bulunabilecek.
- Durum ve tarih değişiklikleri geçmişte tutulacak.
- Silme yerine arşivleme kullanılacak.
- Zorunlu alanlar tanımlanacak; eksik bilgiyle iş oluşturulamayacak.
- Tüm tarih ve saat kayıtları tek bir zaman standardıyla saklanacak.
- Liste, filtre ve arama ekranları ortak veri kaynağını kullanacak.

## 6. Teknik sistem yaklaşımı

Teknoloji seçimi, iş akışı netleştirildikten sonra yapılacak. Başlangıç için ihtiyaç duyulan teknik parçalar:

- Web tabanlı ortak panel
- Güvenli kullanıcı girişi
- Merkezi ilişkisel veritabanı
- Sunucu tarafı yetkilendirme
- Canlı veri güncelleme veya güvenilir otomatik yenileme
- Dosya/ek yönetimi gerekiyorsa güvenli depolama
- Hata kayıtları ve işlem günlükleri
- Otomatik yedekleme
- Test ve üretim ortamlarının ayrılması

## 7. Hayata geçirme planı

### Aşama 0 — Keşif ve kararlar

- Ekipteki gerçek iş akışını yazılı hale getirmek
- Hizmet, iş, müşteri ve takvim kavramlarını kesinleştirmek
- Roller ve yetkileri belirlemek
- İlk sürümün kapsamını kilitlemek
- Başarı ölçütlerini tanımlamak

### Aşama 1 — Sistem tasarımı

- Kullanıcı akışları
- Ekran ve navigasyon haritası
- Veritabanı modeli
- Yetki matrisi
- Durum geçiş kuralları
- Bildirim ve geçmiş kayıtları tasarımı

### Aşama 2 — Temel altyapı

- Proje kurulumu
- Kimlik doğrulama
- Veritabanı ve migration yapısı
- Yetki kontrolleri
- Ortam değişkenleri ve gizli bilgiler
- Geliştirme / test / üretim ayrımı

### Aşama 3 — İlk kullanılabilir sürüm

- Dashboard
- Hizmet ve iş tablosu
- İş oluşturma/düzenleme
- Durum akışı
- Takvim
- Editör atama
- Aktivite geçmişi

### Aşama 4 — Ekip kullanımına hazırlık

- Bildirimler
- Filtre ve arama
- Mobil/tablet uyumu
- Hata ve boş durum ekranları
- Yetki ve güvenlik testleri
- Yedekleme ve geri yükleme testi

### Aşama 5 — Yayına alma

- Üretim ortamı kurulumu
- Alan adı ve güvenli bağlantı
- İlk kullanıcıların tanımlanması
- Gerçek verilerin kontrollü aktarımı
- Kullanım kılavuzu
- Yayın sonrası hata izleme

### Aşama 6 — İyileştirme

- Kullanım verilerinin incelenmesi
- Darboğazların bulunması
- Raporlama
- Otomatik görevler
- Entegrasyonlar
- Gelişmiş bildirimler

## 8. Yayına kabul ölçütleri

- Yetkisiz kullanıcı veri göremiyor ve değiştiremiyor.
- Editör yeni iş oluşturup sorumlu atayabiliyor.
- Bir editörün yaptığı değişiklik diğer editörlerde görünür oluyor.
- Durum ve tarih geçmişi kaybolmuyor.
- Takvim ile iş tarihleri tutarlı çalışıyor.
- Arşivlenen kayıtlar kaybolmuyor.
- Veritabanı yedeği alınabiliyor ve geri yükleme denenmiş oluyor.
- Kritik akışlar otomatik testlerden geçiyor.

## 9. Şu anki açık kararlar

- Gerçek kullanıcı ve rol listesi
- Hizmet türleri ve zorunlu alanlar
- Müşteri/marka takibi gerekip gerekmediği
- Takvimde tutulacak etkinlik türleri
- Durum akışının kesin adları
- Canlı güncelleme beklentisi
- Yayın ortamı ve alan adı
- Dosya, yorum ve mesajlaşma ihtiyacı

Bu kararlar netleşmeden uygulama koduna geçilmeyecek.

## 10. Proje kurulumu öncesi hazırlık kapısı

Proje klasörü ve uygulama altyapısı kurulmadan önce aşağıdaki çıktılar tamamlanacak. Bu liste, “kuruluma hazırız” kararının ölçütüdür.

### 10.1 Kapsam ve sürüm kararı

- İlk sürümün amacı tek cümleyle yazılacak.
- İlk sürümde kesin bulunacak özellikler ve sonraki halkaya bırakılacaklar ayrılacak.
- İlk canlı çekirdek kilitlidir: Çalışma Masası, Eserler & İşler, Takvim ve Atölyeler. Ekip & Yetki ve Ayarlar rol bazlı ikincil alanlardır; Yayın Yolu ayrı ürün/fazdır ve bu panelin route, dashboard veya hizmet seed’inde bulunmaz. Finans, müşteri portalı ve entegrasyonlar sonraki fazdır.
- İlk sürüm için başarı ölçütleri sayısallaştırılacak: örneğin iş oluşturma süresi, atama, teslim takibi ve değişiklik görünürlüğü.

**Çıktı:** MVP kapsam dokümanı ve kapsam dışı liste.

### 10.2 Süreç ve terim sözlüğü

- Başvuru, teklif, eser, proje, hizmet, görev, dosya sürümü ve takvim etkinliğinin anlamı kesinleştirilecek.
- Her hizmet türü için başlangıç, kontrol, revizyon, teslim ve arşiv akışı yazılacak.
- Durum adları, geçiş koşulları, kimlerin geçiş yapabileceği ve istisnalar belirlenecek.
- Başvuru → teklif → proje geçişinde hangi bilgilerin taşınacağı belirlenecek.

**Çıktı:** süreç haritası, durum makinesi ve terim sözlüğü.

### 10.3 Kullanıcı, rol ve yetki matrisi

- Gerçek kullanıcı listesi ve aktif/pasif durumu çıkarılacak.
- Yönetici, baş editör, editör ve operasyon/finans gibi rollerin gerekip gerekmediği kararlaştırılacak.
- Her rol için görüntüleme, oluşturma, düzenleme, atama, dosya indirme, arşivleme ve rapor erişimi yazılacak.
- Proje ve dosya erişimi “ekipte görünür” ile “yalnız yetkili kişiler” olarak ayrılacak.

**Çıktı:** rol-yetki matrisi ve örnek kullanıcı senaryoları.

### 10.4 Veri sözlüğü ve ilk veri modeli

- Her kayıt türünün zorunlu, isteğe bağlı ve otomatik alanları tanımlanacak.
- Yazar, eser, müşteri, hizmet, proje, görev, editör, dosya, teklif ve takvim ilişkileri çizilecek.
- Tarih/saat ve saat dilimi standardı, numaralandırma, arşivleme ve değişiklik geçmişi kuralı belirlenecek.
- Mevcut Excel, Drive veya başka kaynaklardan aktarılacak veri olup olmadığı kontrol edilecek.

**Çıktı:** veri sözlüğü, ilişki diyagramı ve örnek gerçekçi kayıt seti.

### 10.5 Dosya, gizlilik ve saklama kararı

- Dosyaların panel içinde mi yoksa güvenli harici depoda mı tutulacağı seçilecek.
- Dosya türü, boyut sınırı, sürümleme, indirme ve paylaşım kuralları belirlenecek.
- Eser dosyaları için erişim, loglama, yedekleme ve silme/imha süreleri yazılacak.
- Atölye ve çocuk verileri için ayrı rıza, erişim ve saklama kuralları uygulanacak.

**Çıktı:** dosya güvenliği kararı, saklama politikası ve KVKK kontrol listesi.

### 10.6 Kullanıcı akışları ve arayüz kapsamı

- 5 ana bölüm ve 14 görünür sekme üzerinde ekran haritası sabitlenecek.
- İlk sürümün kritik akışları wireframe olarak çizilecek: giriş, başvuru, teklif, proje, atama, takvim, dosya ve geçmiş.
- Her ekran için normal, boş, yükleniyor, hata, yetkisiz ve kaydedilmemiş değişiklik durumları tanımlanacak.
- Masaüstü ana kullanım; tablet ve mobil davranışları ayrıca belirtilecek.

**Çıktı:** ekran haritası, kritik kullanıcı akışları ve wireframe paketi.

### 10.7 Teknik ve operasyonel kararlar

- Uygulama, veritabanı, kimlik doğrulama, dosya depolama ve bildirim yaklaşımı seçilecek.
- Geliştirme, test ve üretim ortamları ayrılacak.
- Ortam değişkenleri, gizli anahtar yönetimi, hata izleme, audit log ve yedekleme yöntemi tanımlanacak.
- Canlı güncelleme mi, güvenilir otomatik yenileme mi gerektiği karar verilecek.
- Alan adı, yayın ortamı, e-posta gönderimi ve gerekiyorsa harici takvim bağlantıları planlanacak.

**Çıktı:** teknik karar kaydı, ortam matrisi ve ilk mimari şema.

### 10.8 Test, aktarım ve yayına alma planı

- Kritik iş akışları için kabul senaryoları yazılacak.
- Rol/yetki, dosya erişimi, geçmiş kaydı, yedek geri yükleme ve eşzamanlı güncelleme testleri hazırlanacak.
- İlk kullanıcılarla küçük pilot kullanım planlanacak.
- Gerçek verinin aktarım yöntemi, geri dönüş planı ve eğitim notu hazırlanacak.

**Çıktı:** kabul testi listesi, pilot planı ve yayın kontrol listesi.

### Kuruluma hazır olma ölçütü

Yukarıdaki sekiz başlığın çıktıları tamamlanmadan teknoloji kurulumu başlatılmayacak. Kurulum başladığında en az şu kararlar kilitli olacak: MVP kapsamı, terim ve durum sözlüğü, rol-yetki matrisi, ilk veri modeli, dosya/gizlilik yaklaşımı, kritik wireframe’ler ve yayın ortamı.

## 11. Editoryal operasyon çekirdeği

Sistem hizmetleri ayrı menülere bölmeyecek. Üç operasyon alanı ve bunların içinde seçilebilir hizmet kalemleri bulunacak:

İlk MVP arayüzü yalnız **Eserler ve editoryal üretim** ile **Eğitim ve yazar gelişimi** alanlarını gösterecek. Yayın Yolu operasyonu bu çekirdekten çıkarılmış, ileriki faz için tasarım notu olarak korunmuştur.

- **Eserler ve editoryal üretim:** ilk okuma, gelişim/geliştirici editörlük, akış/üslup çalışması, redaksiyon, son okuma/tashih, yayına hazırlık ve yazar danışmanlığı
- **Eğitim ve yazar gelişimi:** birebir ders, yetişkin grup atölyesi ve çocuk yazarlık atölyeleri
- **Yayın Yolu (ayrı gelecek ürün/faz):** yayınevi/kaynak kontrolü, rehber ve haber içerikleri, Yazar Sesleri, Yazar Masası ve moderasyon; bu panelin canlı hizmet kataloğuna seed edilmez.

Bir eser için kalıcı kayıt `Work`, o çalışmanın teslim/operasyon bağlamı `Project`, proje içindeki seçilmiş kalem `ProjectService`, bu kalemin somut adımı `ProjectOperation`, editörün günlük işi `EditorTask` olacak. `ProjectItemSelection` yalnız migration alias olabilir. Örneğin bir roman tek proje içinde gelişim editörlüğü, akış/üslup, redaksiyon ve son okuma kalemlerini birlikte taşıyabilecek.

### Yetki ilkesi

Yetki yalnız rolle belirlenmeyecek; **rol + sahiplik + kayıt hassasiyeti + işlem** birlikte değerlendirilecek. Herkes güvenli ekip özetini görebilir, ancak:

- Editör yalnız kendi görevini ve kendi takvim ayrıntısını değiştirebilir.
- Başkasının işinde yalnız yetkili olduğu paylaşılan alanları görebilir.
- Proje sahibi, hizmet kalemi sahibi, görev sahibi, takvim sahibi ve atölye sahibi ayrı ilişkilerdir.
- Baş editör/yönetici yeniden atama veya istisna yaptığında gerekçe ve değişiklik geçmişi tutulur.
- Çocuk/öğrenci, dosya, finans ve özel editör notları need-to-know erişimiyle korunur.

### Agile çalışma döngüsü

Editoryal iş akışı genel amaçlı görev uygulamasına dönüşmeden şu döngüyü kullanacak:

`Backlog → Haftalık Plan → Editör Görevi → Blocker → Review → Tamamlandı`

Bu döngüde kişisel performans puanı, gereksiz velocity ve geniş Gantt ekranı bulunmayacak. Haftalık plan, editörün kendi takvim ve görev alanında çalışacak; ekip görünümü yalnız güvenli özet sunacak.

### Atölye sahiplik modeli

Atölye, kitap projesine zorla bağlanmayacak. `ProgramTemplate → Cohort → Student/Guardian → Session → WeeklyPlan → Attendance/Feedback` yapısıyla ilerleyecek. Cohort sahibi editör kendi öğrenci listesini, oturumlarını, haftalık planını ve tamamlanma durumunu yönetebilecek; başka editörün öğrenci ve veli kayıtlarına varsayılan erişim olmayacak.
