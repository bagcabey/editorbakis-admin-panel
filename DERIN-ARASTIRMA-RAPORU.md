# Editör Bakış — Derin Araştırma ve Sistem İhtiyaç Raporu

**Tarih:** 16 Aralık 2026  
**Durum:** Araştırma ve sistem bilgisi toplama modu  
**Kapsam:** editörbakış.com ve editorbakis.tr’nin açık içeriği; yayıncılık/editoryal üretim süreçleri; güvenlik, dosya ve ekip operasyonu ihtiyaçları.

> Bu belge uygulama kodu değildir. Önce sistemi ve gerçek işleyişi anlamak için hazırlanmıştır.

## 1. Alan adı ve marka yapısı

- `editorbakis.tr`, tarayıcı testinde `editörbakış.com` alan adına yönleniyor.
- Türkçe karakterli alan adının uluslararası karşılığı punycode ile çalışıyor.
- Bu nedenle iki ayrı iş sistemi değil, tek marka ve tek operasyon olarak ele alınmalı.
- Yönetim paneli kamuya açık web sitesinden ayrı ve yalnızca ekip erişimine açık olmalı.

## 2. Kamuya açık olarak doğrulanan iş alanları

### A. Kitap ve eser editörlüğü

Ana hizmet zinciri fikir aşamasından yayına hazırlığa kadar uzanıyor:

1. İlk okuma ve eser değerlendirme / lektörlük raporu
2. Gelişim veya geliştirici editörlük
3. Kapsamlı redaksiyon
4. TDK imla, noktalama ve dil bilgisi kontrolü
5. Baskı öncesi son okuma / tashih
6. Yayına hazırlık
7. Yazar danışmanlığı ve yazma koçluğu

Hizmetin seçimi eserin mevcut aşamasına göre yapılıyor; sabit tek paket yerine dosyaya özel kapsam, süre ve fiyat hazırlanıyor.

### B. Tür ve uzmanlık alanları

Sitede ayrıca şu uzmanlık kümeleri görünür durumda:

- Roman ve öykü
- Akademik kitap, tez ve makale
- İlahiyat ve felsefe
- Çocuk kitabı
- Anı ve biyografi
- Kurgu dışı / araştırma / düşünce metinleri

Bu, editör atamasının yalnızca iş yüküne göre değil; tür, konu, yaş grubu ve uzmanlık alanına göre yapılması gerektiğini gösteriyor.

Uzmanlık alanı yalnız etiket olarak tutulmamalı; hizmetin kalite kontrolünü de değiştirmeli:

- Roman/öykü: kronoloji, karakter arkı, anlatıcı, sahne ritmi ve diyalog
- Akademik/tez: atıf stili (APA, İSNAD, MLA, Chicago), kaynakça, terminoloji ve tezden kitaba dönüşüm
- İlahiyat/felsefe: kavram birliği, transkripsiyon, ayet/hadis/klasik kaynak atıfları ve bağlamsal anlam
- Çocuk kitabı: yaş grubu, kelime/cümle düzeyi, pedagojik duyarlılık, metin-görsel dengesi ve sesli okuma ritmi
- Anı/biyografi: kronoloji, kişi/yer/tarih tutarlılığı, ses kaydı dökümü, belge/fotoğraf bağlantısı ve anlatıcı sesi

Bu yüzden hizmet şablonları ile uzmanlık kontrol listeleri ayrı katmanlar olmalı. Örneğin “Redaksiyon” ortak bir hizmettir; “Akademik redaksiyon” veya “Çocuk kitabı redaksiyonu” ise ona eklenen alan kontrol paketidir.

### C. Yazarlık atölyeleri ve eğitim

İkinci ayrı operasyon grubu:

- En fazla 5 kişilik özel grup yazarlık atölyesi
- 8–11 ve 12–15 yaş çocuk grupları
- Birebir özel yazarlık dersi
- Zoom üzerinden düzenli oturumlar
- 12 haftalık programlar
- Haftalık yazma ödevleri ve metin geri bildirimi
- Çocuk programında veli iletişimi ve dönem sonunda eğitsel gözlem raporu

Çocuk atölyesi, yetişkin eser operasyonundan ayrı tutulmalı; veli, çocuk, açık rıza, kamera tercihi, gözlem notu ve saklama süresi bilgileri farklı kurallara sahip.

Kamuya açık çocuk atölyesi KVKK metninde rızaların ayrı ayrı tutulduğu görülüyor: gözlem/rapor, ders kaydı paylaşımı, çocuk metninin açık kaynakta yayımlanması ve veliyle WhatsApp iletişimi. Rıza verilmemesi çocuğun atölyeye katılımını otomatik olarak engellemiyor; yalnızca ilgili işlem uygulanmıyor. Ders kayıtları ve gözlem notları için 6 aylık silme süresi belirtiliyor.

### D. Yayın Yolu ve içerik/topluluk operasyonu

Yayın Yolu; yayınevi başvuru koşullarını derleyen rehber, yazarların deneyim/soru paylaşımı ve haftalık yayın dünyası bülteni olarak konumlanıyor.

Bu alanda şu operasyonlar var:

- Yayınevi kayıt ve kaynak doğrulama
- Rehber içerik üretimi
- Deneme, soru ve yanıt moderasyonu
- Yazar deneyimlerinin editör incelemesi
- İçerik yayına alma, düzeltme isteme veya reddetme
- Bildirim ve kaldırma taleplerini değerlendirme
- Haftalık bülten ve yayın takvimi

Bu modül, kitap editörlüğü işlerinden ayrı bir içerik/moderasyon hattı olarak tasarlanmalı.

## 3. Editörlük hizmetlerinde görülen gerçek süreç

Kamuya açık sayfalarda tekrar eden süreç şudur:

`Başvuru → Eseri tanıma → Hizmet/kapsam belirleme → Teklif ve takvim → Editör atama → Editoryal çalışma → Yazar görüşü/revizyon → Baş editör kontrolü → Teslim → Son değerlendirme`

Her işte aynı aşamalar bulunmayabilir. Örneğin teknik imla ve noktalama çalışması toplantısız ilerleyebilir; gelişim editörlüğünde düzenli toplantı ve yeniden yazım döngüsü gerekir.

Yayıncılık üretim süreçlerinde de benzer bir ayrım var: son metin değerlendirmesi, copyedit/redaksiyon, yazarın değişiklikleri incelemesi, dizgi, prova/son okuma, düzeltmeler ve son onay birbirinden ayrılıyor. Büyük değişikliklerin dizgi/prova aşamasına bırakılmaması gerektiği özellikle vurgulanıyor. Panel bu nedenle “dosya teslim edildi” ile “yazar kabul etti” ve “baskıya hazır” durumlarını ayrı tutmalı.

## 4. Hizmet bazlı iş akışları

### 4.1 İlk okuma / eser değerlendirme

Girdi:

- Eser dosyası
- Tür
- Uzunluk
- Yazar beklentisi
- Hedef okur

Çıktı:

- Yazılı değerlendirme raporu
- Güçlü yönler
- Öncelikli gelişim alanları
- Metinden somut örnekler
- Sonraki hizmet önerisi

Panel ihtiyacı:

- Değerlendirme şablonu
- Bölüm/konu bazlı notlar
- Rapor teslim kaydı
- Sonraki hizmete yönlendirme

### 4.2 Gelişim / geliştirici editörlük

Metnin cümlesinden önce bütününe bakar:

- Kurgu ve yapı
- Bölüm sırası
- Karakter motivasyonu
- Tempo ve sahne düzeni
- Anlatıcı/bakış açısı
- Kurgu dışı metinde argüman akışı
- Zaman, mekân ve ayrıntı tutarlılığı

Çıktı yalnızca düzeltilmiş dosya değil; editör mektubu, yapısal notlar ve yeniden yazım öncelik listesidir.

Panel ihtiyacı:

- Bölüm bazlı çalışma alanı
- Yapısal not ve öncelik takibi
- Toplantı serisi
- Yazarın kararlarının kaydı
- Yeniden değerlendirme turu

### 4.3 Redaksiyon

Metin cümle ve paragraf düzeyinde ele alınır:

- Anlatım bozuklukları
- Cümle ve paragraf akışı
- Tekrar ve fazlalıklar
- Üslup ve terim tutarlılığı
- İmla ve noktalama

Çıktılar:

- Değişiklikleri İzle açık Word dosyası
- Gereken yerlerde editör notları
- Temiz kopya
- Kısa stil notu

Panel ihtiyacı:

- Dosya sürümleri
- “Çalışılıyor / editör kontrolünde / yazar incelemesinde / onaylandı” durumları
- Soru ve yanıt listesi
- Stil kararları günlüğü
- Revizyon turu sayısı

### 4.4 İmla ve dil bilgisi kontrolü

Kamuya açık içeriklerde redaksiyonun içinde yer aldığı da, ayrı teknik ihtiyaç olarak tanımlandığı da görülüyor. Sistem bu iki kullanımı desteklemeli:

- Ayrı hizmet olarak teknik kontrol
- Redaksiyon kapsamında alt görev

### 4.5 Son okuma / tashih

Son okuma, dizgi veya baskı öncesi PDF üzerinde yapılır. Burada metin doğruluğuna ek olarak sayfa ve görsel düzen de önemlidir.

Panel ihtiyacı:

- PDF/prova sürümü
- Sayfa numarası ve hata konumu
- Düzeltme türü
- Düzeltme durumu
- Son onay ve baskıya hazır işareti

### 4.6 Yayına hazırlık

Teslim kalemleri farklı olabilir:

- Arka kapak yazısı
- Yazar biyografisi
- Tanıtım metinleri
- Sinopsis
- Yayınevine sunum dosyası
- Künye ve dosya hazırlığı
- Kullanım yerine göre alternatif metinler

Bu hizmet tek dosyalı değil, birden fazla teslim kalemli bir iş paketi olarak tutulmalı.

### 4.7 Yazar danışmanlığı

Bu hizmette iş, tek bir dosyanın düzeltilmesinden çok süreklilik gösteren bir yol haritasıdır:

- Fikir ve proje geliştirme
- Hedef okur ve bölüm planı
- Haftalık bölüm teslimleri
- Düzenli görüşmeler
- Yazılı geri bildirim
- Bir sonraki aşama için öncelik listesi
- Gerektiğinde gelişim editörlüğüne veya redaksiyona geçiş

Panel ihtiyacı:

- Uzun soluklu program
- Haftalık teslimler
- Görüşme takvimi
- Geri bildirim kayıtları
- Hizmet geçişi

### 4.8 Ücretsiz örnek, giriş paketi ve revizyon kuralları

Kampanya ve sözleşme sayfaları, sistemde ayrıca kurala bağlanması gereken önemli istisneler gösteriyor:

- Ücretsiz ilk 5 sayfa değerlendirmesi en fazla 1.100 kelime.
- Yazar örnekte en fazla 3 hizmet seçebiliyor.
- Geliştirici editörlük örnekte tek başına seçiliyor.
- Ücretsiz değerlendirme sözlü canlı görüşmede aktarılıyor; yazılı rapor veya düzeltilmiş dosya teslim edilmiyor.
- İlk 25 Sayfa Değerlendirmesi ve Ekspertiz Raporu ayrı ücretli giriş paketleri.
- Giriş paketinin tutarı, aynı eser 30 gün içinde tam pakete geçerse mahsup edilebiliyor.
- Teslimden sonra redaksiyon için 14 gün içinde 2 tur ücretsiz istişare/revizyon kuralı var.

Panel bu kuralları serbest not olarak değil; kampanya türü, limit, tarih, kullanılan hak ve mahsup durumu olarak takip etmeli.

## 5. Ekip ve atama modeli

Kamuya açık ekip sayfasında yapı 1 baş editör + 10 editör olarak anlatılıyor. Dosyanın tür ve alanına uygun editöre atanacağı, editör adının teklifte bildirileceği ve sürecin baş editör tarafından yönetilip denetleneceği belirtiliyor.

Bu nedenle sistemde tek bir “sorumlu editör” alanı yetmez. En az şu roller ayrılmalı:

- Baş editör / süreç yöneticisi
- Birincil editör
- İkinci kontrol editörü
- Son okuma veya dizgi sorumlusu
- Atölye eğitmeni
- Operasyon/iletişim sorumlusu
- Yönetici/yazılımcı erişimi

Atama için karar destek alanları:

- Tür uzmanlığı
- Konu uzmanlığı
- Yaş grubu deneyimi
- Akademik stil veya atıf bilgisi
- Mevcut iş yükü
- Takvimdeki müsaitlik
- Tahmini hız / kapasite
- Çıkar çatışması
- Gizlilik sözleşmesi durumu

Otomatik atama ilk sürümde zorunlu değil; ancak sistem uygun editörleri filtreleyip öneren bir atama ekranına sahip olmalı.

## 6. Teklif ve müşteri kabul sistemi

Kamuya açık teklif sürecinde şu bilgiler kullanılıyor:

- Yazar/başvuran iletişim bilgileri
- Eser türü
- Kelime veya sayfa hacmi
- Dosyanın mevcut durumu
- İstenen veya önerilen hizmet
- Beklenti ve açıklama
- Dosya biçimi
- Ücretsiz örnek değerlendirme veya tam dosya seçimi

İç sistemde teklif bir belge değil, sürümlenen bir kayıt olmalı. Her teklif şu alanlara sahip olmalı:

- Teklif numarası
- İlgili kişi/yazar
- Eser/proje
- Kapsam dahilindeki hizmetler
- Kapsam dışı işler
- Teslim kalemleri
- Revizyon turu
- Tahmini süre
- Başlangıç ve teslim tarihleri
- Ücret ve para birimi
- Ödeme planı
- Teklif geçerlilik süresi
- Onay durumu
- Sözleşme/gizlilik durumu
- Teklifin hangi sürümünün kabul edildiği

Ek olarak sözleşme kaydı tutulmalı:

- Teklif onay tarihi
- Sözleşme sürümü ve onay kaydı
- Çalışmanın fiilen başlama tarihi
- Avans/ödeme durumu
- İptal olursa çalışılmış sayfa/kelime ve kalan tutar
- Revizyon hakkının başlangıç ve bitiş tarihi

Fiyatlar ve süreler kod içine sabitlenmemeli; hizmet, tür, hacim, yoğunluk ve teslim süresine göre değişebilen ayarlar olarak tutulmalı.

## 7. Proje, görev ve takvim modelinin ayrımı

Sistemde üç farklı şeyi birbirine karıştırmamak gerekiyor:

### Proje

Bir yazarın veya müşterinin bir eseri için açılan ana iş kaydıdır.

### Görev

Proje içindeki yapılabilir iştir:

- Dosyayı incele
- İlk okuma raporunu yaz
- Bölüm 3 yapısal notlarını tamamla
- Redaksiyon turunu bitir
- Yazar sorularını yanıtla
- Baş editör kontrolü yap
- Temiz kopyayı teslim et

### Takvim etkinliği

Belirli zamanda gerçekleşen olaydır:

- Yazar görüşmesi
- Zoom atölyesi
- Teslim tarihi
- Baş editör kontrol zamanı
- Revizyon son tarihi
- Veli görüşmesi

Bir görev takvimde tarih aralığına sahip olabilir; ancak her takvim etkinliği görev değildir.

## 8. Önerilen ana veri varlıkları

İlk veri modeli şu kümelerden oluşmalı:

- Kullanıcı
- Rol ve yetki
- Editör profili
- Uzmanlık alanı
- Müsaitlik ve kapasite
- Yazar/müşteri
- İletişim kaydı
- Eser/manuscript
- Başvuru/lead
- Hizmet kataloğu
- Teklif
- Sözleşme ve gizlilik kaydı
- Proje
- Proje aşaması
- Görev
- Atama
- Takvim etkinliği
- Dosya ve dosya sürümü
- Editör notu
- Yazar sorusu / editör sorgusu
- Revizyon turu
- Teslim kalemi
- Ödeme kaydı
- Aktivite/audit log
- Bildirim

Atölyeler için ek varlıklar:

- Atölye programı
- Dönem/kohort
- Grup
- Katılımcı
- Veli
- Oturum
- Yoklama
- Ödev
- Geri bildirim
- Rıza ve izin
- Gözlem raporu
- Saklama/imha tarihi

Yayın Yolu için ek varlıklar:

- Yayınevi
- Kaynak URL'si
- Son doğrulama tarihi
- Başvuru koşulu
- İçerik gönderisi
- Moderasyon kuyruğu
- Editör kararı
- Gerekçe
- Bildirim/kaldırma talebi
- Bülten sayısı

## 9. Durum makinesi

Her ana kayıt aynı serbest metin mantığıyla ilerlememeli. Durumlar tanımlı geçişlerle ilerlemeli ve her geçiş geçmişe yazılmalı.

### Eser projesi için başlangıç akışı

`Başvuru → İncelemede → Teklif hazırlanıyor → Teklif gönderildi → Kabul bekliyor → Planlandı → Çalışılıyor → Editör kontrolünde → Yazar incelemesinde → Revizyon → Son kontrol → Teslim edildi → Kapatıldı`

Özel durumlar:

- Beklemede / yazar yanıtı bekleniyor
- Tarih değişikliği istendi
- Kapsam değişikliği
- İptal
- Arşiv

### Yayın Yolu içeriği için başlangıç akışı

`Taslak → Editör incelemesi → Düzeltme istendi → Yazar yanıtı bekleniyor → Onaylandı → Yayında → Güncelleme bekliyor → Arşiv`

### Atölye katılımcısı için başlangıç akışı

`Ön başvuru → Görüşme/uygunluk → Kayıt bekliyor → Kayıtlı → Aktif → Donduruldu → Tamamladı → Ayrıldı`

Her geçişin sorumlusu, zamanı ve gerekçesi kaydedilmeli.

## 10. Dosya ve sürüm güvenliği

Editör Bakış’ın kamuya açık politikalarında eserlerin yalnızca atanan insan editör tarafından okunacağı, üçüncü kişilerle veya yapay zekâ sistemleriyle paylaşılmayacağı ve form dosyasının sunucudan silindiği belirtiliyor.

Bu, yeni sistem için kritik bir tasarım kararıdır:

- Manuscript dosyaları genel ekip klasöründe görünmemeli.
- Erişim proje ve görev bazında verilmeli.
- Atanan editör ve yetkili baş editör dışında kimse dosyayı açamamalı.
- Her dosyanın sürümü, yükleyeni, zamanı ve amacı tutulmalı.
- Orijinal dosya değiştirilemez şekilde korunmalı.
- Çalışma, yazar incelemesi, temiz kopya ve final sürümleri birbirinden ayrılmalı.
- İndirme ve önizleme işlemleri loglanmalı.
- Dosya kaldırma/arşivleme işlemi kayıtlı ve geri dönüş planlı olmalı.
- Saklama süresi dolan dosyalar için imha kuyruğu bulunmalı.
- Sistemin içine yapay zekâ entegrasyonu eklenmesi, mevcut kamu taahhüdüyle çelişebileceği için ayrı bir iş kararıdır; varsayılan olarak yapılmamalı.

Word’deki Track Changes, dosyanın iç editoryal değişiklik izini sağlar; panelin ayrıca dosyanın kimde, hangi turda ve hangi kararla bulunduğunu takip etmesi gerekir. Bunlar aynı şey değildir.

## 11. Kalite kontrol sistemi

Kalite kontrol yalnızca “tamamlandı” butonu olmamalı.

### Hizmete göre kontrol listesi

İlk okuma:

- Tür ve hedef okur değerlendirildi mi?
- Yapı/kurgu incelendi mi?
- Karakter/anlatıcı incelendi mi?
- Dil/üslup incelendi mi?
- Somut örnekler eklendi mi?
- Sonraki adım önerildi mi?

Redaksiyon:

- Track Changes açık mı?
- Yazar sesi korundu mu?
- Terim ve özel ad listesi güncel mi?
- TDK/imla kontrolü yapıldı mı?
- Editör sorguları yanıtlandı mı?
- Temiz kopya üretildi mi?
- Stil notu eklendi mi?

Son okuma:

- PDF sürümü doğru mu?
- Sayfa numaraları kontrol edildi mi?
- Başlıklar ve bölüm başlangıçları tutarlı mı?
- Dizgi kaynaklı hatalar kontrol edildi mi?
- Son düzeltmeler işlendi mi?
- Baskıya hazır onayı verildi mi?

Yayına hazırlık:

- Her teslim kalemi mevcut mu?
- Alternatif metinler doğru kullanım yeriyle işaretli mi?
- Yazar adı, kitap adı ve künye doğru mu?
- Revizyon hakkı/kapsamı tüketildi mi?

## 12. Ekip içi anlaşma ve çalışma düzeni

“Editörler ortak anlaşma planı” ihtiyacını yalnız takvim olarak değil, yazılı çalışma protokolü olarak ele almak gerekiyor.

Sistemde veya sisteme bağlı ekip el kitabında şu konular bulunmalı:

- Hizmet tanımlarının ortak sözlüğü
- Hangi hizmette hangi çıktı verilir
- Hangi iş hangi editöre atanır
- Editörün işi kabul etme veya uygun olmadığını bildirme süresi
- Teslim tarihi belirleme yöntemi
- Gecikme veya kapasite sorunu bildirme kuralı
- Yazar sorusunun kime ve ne zaman aktarılacağı
- Baş editör kontrolünün ne zaman zorunlu olduğu
- İkinci editör kontrolü gerektiren işler
- Revizyon kapsamının nasıl korunacağı
- Dosya adlandırma ve sürüm numarası standardı
- WhatsApp/e-posta/Zoom bilgilerinin sisteme nasıl özetleneceği
- Gizlilik, indirme, yerel kopya ve cihaz güvenliği kuralları
- İşten ayrılan veya görev değişen editörün erişiminin kapatılması
- Ücret/paylaşım ve ödeme bilgisinin kimlere görüneceği
- Anlaşmazlıkta karar mercii ve kayıt yöntemi

Editoryal proje yönetimi üzerine meslek kuruluşlarının rehberleri de aynı ihtiyacı doğruluyor: proje yöneticisi yalnız tarih yazan kişi değildir; serbest çalışanları ve tedarikçileri koordine eder, brif verir, eksik içeriği takip eder, düzeltmeleri birleştirir, kalite/tutarlılığı denetler, stil sayfasını yaşatır, paydaşları bilgilendirir ve finansal kayıtları takip eder.

Başka bir meslek rehberinde iyi bir editörlük anlaşmasının kapsam, kelime/sayfa hacmi, kaç tur çalışma, dahil/hariç işler, kullanılan yazılım, Track Changes kararının kimde olduğu, takvim, maliyet ve ödeme koşullarını içermesi; kapsam değiştiğinde bunun ayrıca mutabakata bağlanması öneriliyor. Bu maddeler panelde “sözleşme/teklif” ve “kapsam değişikliği” nesneleri olarak karşılık bulmalı.

Bu metinler yazılı olmadan panel, dağınık çalışma biçimini yalnızca dijitalleştirir.

## 13. Dashboard’da görülmesi gerekenler

### Baş editör / yönetim görünümü

- Açık proje sayısı
- Aşamaya göre iş dağılımı
- Bu hafta teslim edilecek işler
- Gecikmiş işler
- Yazar yanıtı bekleyenler
- Baş editör kontrolü bekleyenler
- Editör bazında iş yükü
- Boş kapasite ve aşırı yük riski
- Tekliften projeye dönüşen işler
- Revizyon turu ve kapsam aşımı
- Ödeme bekleyen işler
- Dosya saklama/imha uyarıları

### Editör görünümü

- Bana atanmış işler
- Bugünün görevleri
- Yaklaşan teslimler
- Benden yanıt bekleyen sorular
- Baş editör geri dönüşleri
- Müsaitlik ve izin takvimi
- Ekip duyuruları

### Operasyon/iletişim görünümü

- Yeni başvurular
- Teklif bekleyenler
- Yanıtlanmamış müşteri mesajları
- Dosyası eksik başvurular
- Toplantı ve takip listesi

## 14. Güvenlik ve gizlilik için minimum taban

Kişisel veri ve eser dosyaları nedeniyle minimum teknik taban:

- Rol tabanlı yetkilendirme
- Proje bazlı dosya erişimi
- İki aşamalı yönetici doğrulaması
- Güçlü parola ve oturum süresi politikası
- Yetki değişikliklerinin loglanması
- Dosya indirme/önizleme logları
- Şifreli aktarım ve depolama
- Yedeklerin de korunması
- Düzenli erişim gözden geçirmesi
- Ayrılan editörün erişiminin aynı gün kapatılması
- Hata ve güvenlik olayı izleme
- Saklama ve imha politikası
- Test ve üretim verisinin ayrılması

Bu bölüm hukuki danışmanlık değildir; KVKK ve ilgili sözleşmeler için ayrıca uzman incelemesi gerektirir.

## 15. İlk sürüm ve sonraki sürümler

### İlk sürümün çekirdeği

1. Güvenli ekip girişi
2. Kullanıcı/rol/editör profili
3. Yazar ve eser kaydı
4. Başvuru ve teklif takibi
5. Hizmet kataloğu
6. Proje, görev ve sorumlu editör
7. Durum akışı
8. Takvim ve teslim tarihleri
9. Dosya sürümü ve erişim kontrolü
10. Aktivite geçmişi
11. Dashboard ve bildirimler

### İkinci halka

- Hizmete göre kalite kontrol listeleri
- Revizyon ve yazar sorgu yönetimi
- Kapasite/iş yükü planlama
- Atölye kohort, oturum, yoklama ve ödevleri
- Ödeme planı
- Hazır teklif şablonları

### Üçüncü halka

- Yayın Yolu moderasyon sistemi
- İçerik ve bülten takvimi
- Yayınevi bilgi doğrulama kayıtları
- Yazar portalı
- Güvenli dosya teslim portalı
- Raporlama ve performans ölçümü
- Harici takvim/e-posta/Zoom entegrasyonları

## 16. Henüz karar vermeden önce doğrulanacak konular

- Ekipte gerçek kullanıcı rolleri ve kişi listesi
- Şu anki dosya saklama yeri ve çalışma biçimi
- Bir işte aynı anda kaç editör bulunabiliyor
- Baş editör kontrolünün hangi hizmetlerde zorunlu olduğu
- Revizyon turlarının nasıl sayıldığı
- Teklif ve sözleşmenin mevcut şablonu
- Ödeme bilgisinin panelde tutulup tutulmayacağı
- Dosyaların panelde saklanması mı, güvenli harici depoya bağlanması mı gerektiği
- WhatsApp ve e-posta yazışmalarının ne kadarının sisteme işleneceği
- Atölyelerin ilk sürüme dahil olup olmayacağı
- Yayın Yolu’nun aynı panele bağlanıp bağlanmayacağı
- Saklama/imha sürelerinin hizmet ve veri türüne göre ne olduğu
- Yönetici dışında hangi bilgilerin editörlere görünür olacağı

## 17. Araştırma sonucu ana karar

Editör Bakış için doğru ürün “editörlerin kullandığı basit bir admin paneli” değil;

> **Eserden teslimata, editör atamasından kalite kontrolüne, atölye planından içerik moderasyonuna kadar üç farklı iş hattını ortak kayıt, takvim, dosya güvenliği ve sorumluluk geçmişi altında birleştiren Editoryal Operasyon Sistemi**dir.

Uygulamaya geçmeden önce bu sistemin süreç sözlüğü, rol matrisi ve veri modelinin ekip gerçekleriyle doğrulanması gerekir.

## Kaynaklar

- [Editör Bakış — Hizmetler](https://www.editörbakış.com/hizmetlerimiz/)
- [Editör Bakış — Ekip ve atama işleyişi](https://www.editörbakış.com/ekibimiz/)
- [Editör Bakış — Teklif süreci](https://www.editörbakış.com/teklif-al/)
- [Editör Bakış — Fiyat ve hacim hesaplayıcı](https://www.editörbakış.com/kitap-editorlugu-fiyatlari/)
- [Editör Bakış — Gizlilik ve eser güvenliği](https://www.editörbakış.com/gizlilik-politikasi/)
- [Editör Bakış — Yayın Yolu koşulları](https://www.editörbakış.com/yayin-yolu/kullanim-kosullari/)
- [CIEP — Editorial competency framework](https://www.ciep.uk/static/f5e4f1ac-8d70-464a-a8debd6e7841a97e/CIEP-Competency-Framework-August-2025.pdf)
- [Jisc — University press publishing workflow](https://www.jisc.ac.uk/guides/new-university-press-toolkit)
- [Wiley — Book production process](https://www.wiley.com/publishing/book/steps/production)
- [OWASP — Authorization cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- [OWASP — File upload cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [KVKK — Veri güvenliğine ilişkin yükümlülükler](https://www.kvkk.gov.tr/Icerik/2040/Veri-Guvenligine-Iliskin-Yukumlulukler)
- [Microsoft — Word Track Changes](https://support.microsoft.com/en-us/word/training/track-changes-in-word)
