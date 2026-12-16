# Editör Bakış tam sistem tasarım brifi

**Belge türü:** Ürün, bilgi mimarisi, UI/UX ve uygulama yol haritası  
**Durum:** Tasarım referansı — sürüm 1.0  
**Kapsam:** Editörlük, eser/proje operasyonu, atölyeler, ekip, takvim, yetki, dosya, kalite, Yayın Yolu ve yönetim

> **Yönetici düzeltmesi — 16 Aralık 2026:** Bu belgenin günlük operasyon paneli için geçerli release kararı; `AGENT-SENTEZ-RAPORU.md`, `DENETIM-DONGUSU.md` ve `AJAN-YONETIM-KURALI.md` ile birlikte okunur. Çelişki halinde güncel karar geçerlidir: bu ürünün canlı paneli **Çalışma Masası, Eserler & İşler, Takvim ve Atölyeler** alanlarından oluşur; **Ekip & Yetki** ve **Ayarlar** rol bazlı ikincil alanlardır. **Yayın Yolu bu panelin route, dashboard ve hizmet seed’lerinde bulunmaz; ayrı ürün/fazdır.** Güvenlik omurgası, veri sözleşmesi ve policy testleri tüm frontend’in sonuna bırakılmaz; ilk dikey dilimle birlikte kurulurlar.

Bu belge, Editör Bakış ortak çalışma sisteminin ne yapacağını, nerede yapacağını ve kullanıcıların hangi sınırlar içinde çalışacağını tanımlar. Frontend prototipi, veri modeli, backend ve test planı bu belgedeki kararlara göre üretilecektir.

## 0. Yönetici özeti

Editör Bakış için kurulacak ürün, klasik bir admin paneli değil; editörlerin işleri, hizmet kalemleri, takvimleri, atölyeleri ve ekip görünürlüğünü tek merkezde yönettiği bir **Editoryal Operasyon Sistemi** olacaktır.

Sistemin ana kararları:

- Hizmetler ana menüye tek tek çıkarılmaz.
- Bir eser tek kayıt olarak açılır; o eserde uygulanacak hizmet kalemleri proje içinde seçilir.
- Bir hizmet kalemi, operasyonlara ve editör görevlerine ayrılır.
- Her editör ekip özetini görebilir; ancak yalnız kendi görevini, kendi takvim ayrıntısını ve yetkili olduğu kayıtları değiştirebilir.
- Atölye, kitap projesine eklenmiş bir modül değildir; editör sahibi olan bağımsız bir çalışma alanıdır.
- Yayın Yolu ayrı ürün/faz olarak korunur; bu operasyon panelinin route, dashboard ve hizmet seed’ine girmez.
- Tasarım, Yayın Yolu’nun canlı sarı/mor/kırmızı/krem dilini editoryal çalışma anlamına çevirir.
- Kritik frontend akışları veri sözleşmesi, kimlik, policy, audit ve negatif test fikstürüyle birlikte dikey dilimler halinde kesinleştirilir; backend güvenlik omurgası frontend’in sonuna ertelenmez.

## 1. Ürün amacı ve başarı tanımı

### 1.1 Ürün amacı

Sisteme giren her kullanıcı şu soruların cevabını hızlıca bulabilmelidir:

1. Benim bugün yapmam gereken iş nedir?
2. Bu eser hangi hizmet kalemlerinden geçiyor?
3. Hangi iş kimin sorumluluğunda?
4. Hangi teslim veya atölye oturumu ne zaman?
5. Ekipte nerede yoğunluk veya blokaj var?
6. Ben hangi kaydı değiştirebilirim?
7. Son değişikliği kim yaptı?

### 1.2 Başarı ölçütleri

- Yeni bir eser/proje birkaç adımda açılır.
- Bir eser için birden fazla hizmet kalemi seçilebilir.
- Bir hizmet kaleminin sahibi, durumu, sırası ve teslimi ayrı izlenir.
- Editör kendi takvimini ve görevlerini düzenler; başka editörün ayrıntılı takvimini düzenleyemez.
- Ekip görünümü güvenli bir özet sunar; özel notları ve hassas verileri sızdırmaz.
- Atölye sahibi editör oturum, öğrenci, haftalık plan, yoklama ve geri bildirimi tek alanda yönetir.
- İş, takvim, aktivite geçmişi ve teslim bilgileri birbirinden kopmaz.
- Sistem kişiyi puanlamaz; işin ilerlemesini, blokajını ve kalite koşulunu görünür kılar.

## 2. Tasarım ve ürün ilkeleri

### 2.1 Birinci ilke: çalışma sistemi

Arayüz bir tanıtım sitesi gibi değil, editörün gün boyunca açık tuttuğu çalışma sistemi gibi davranır.

- Sol menü her zaman çalışma alanlarını gösterir.
- Üst bar her yerde arama, hızlı ekleme, bildirim ve kullanıcı bağlamını taşır.
- Ana alan tablo, takvim, görev kuyruğu veya kayıt detayını gösterir.
- Sağ inceleme paneli hızlı güncelleme içindir; derin düzenleme ayrı detay ekranında yapılır.

### 2.2 İkinci ilke: hizmet menü değil, kapsamdır

“Redaksiyon”, “ilk okuma” ve “son okuma” ayrı uygulamalar gibi görünmez. Kullanıcı bir proje açar ve o proje için gerekli hizmet kalemlerini seçer.

```text
Eser
  └─ Proje
      └─ Seçilmiş hizmet kalemleri
          └─ Operasyonlar
              └─ Editör görevleri
                  └─ Teslimatlar / sürümler
```

### 2.3 Üçüncü ilke: görünürlük başka, düzenleme başka

Bir kaydı görebilmek o kaydı değiştirebilmek anlamına gelmez. Her ekran tasarımında görünürlük ve düzenleme sınırı açıkça gösterilir.

### 2.4 Dördüncü ilke: takvim kanonik karar değildir

Takvim editörün çalışma zamanını gösterir. Müşteriye verilen teslim tarihi proje veya hizmet kaleminin kanonik alanıdır. Editör kendi çalışma bloğunu değiştirerek teslim tarihini değiştiremez.

### 2.5 Beşinci ilke: renk anlam taşır

Renk dekorasyon için değil, alan, durum, uyarı ve sahiplik bilgisini hızlı ayırt etmek için kullanılır. Her renk metin veya ikonla desteklenir.

## 3. Kullanıcılar, roller ve çalışma alanları

### 3.1 Roller

| Rol | Ana görevi | Temel yetki |
|---|---|---|
| Yönetici | Sistem ve ekip yönetimi | Kullanıcı, rol, ayar, arşiv, erişim ve sistem politikaları |
| Baş editör | Editoryal kalite ve atama | Proje/hizmet kalemi atama, review, kalite, istisna |
| Editör | Kendisine ait işi üretme | Kendi görevleri, kendi takvimi, yetkili proje alanları |
| Atölye sahibi | Kendi eğitim alanını yürütme | Kendi kohortu, oturumları, öğrencileri ve haftalık planı |
| Operasyon | Başvuru ve iletişim takibi | Başvuru, görüşme, durum ve operasyon notları |
| Finans | Ücret ve ödeme yönetimi | Teklif finansı, ödeme, iade ve pay kayıtları |
| İçerik editörü | Yayın Yolu operasyonu | İçerik, kaynak kontrolü ve moderasyon |
| İzleyici | Sınırlı ekip görünümü | Sadece kendisine açılmış güvenli özet |

### 3.2 Sahiplik ilişkileri

Sahiplik bir rol değil, kayıtla kullanıcı arasındaki ilişkidir. Şu sahiplikler ayrı tutulur:

- Proje sorumlusu
- Hizmet kalemi sahibi
- Operasyon sahibi
- Görev sahibi
- Takvim kaydı sahibi
- Atölye/kohort sahibi
- İçerik veya moderasyon sahibi
- Review yapan baş editör

### 3.3 Veri hassasiyeti sınıfları

- `team_summary`: ekipte görülebilecek güvenli özet
- `work_restricted`: proje veya hizmet kalemi ekibine açık sınırlı alan
- `private_editor`: editörün özel notu ve kişisel planı
- `child_sensitive`: çocuk/öğrenci/veli bilgileri
- `financial_legal`: fiyat, ödeme, sözleşme ve iade bilgileri
- `public_content`: Yayın Yolu’nda yayınlanabilecek içerik
- `audit_only`: yalnız denetim ve güvenlik kaydı

## 4. Bilgi mimarisi ve ana navigasyon

Ana navigasyon hizmetlerin listesi değil, kullanıcının çalışma alanlarıdır.

```text
Editör Bakış
├─ Çalışma Masası
├─ Eserler & İşler
├─ Editoryal Operasyon
├─ Atölyeler
├─ Takvim
├─ Ekip & Yetki
├─ Yayın Yolu
└─ Yönetim
```

Yayın Yolu ve Yönetim günlük editör ekranında daraltılmış/ikincil görünebilir. Editörün günlük başlangıç ekranı Çalışma Masası, Eserler & İşler, Atölyeler ve Takvimdir.

### 4.1 Global araçlar

Ana menüden bağımsız olarak tüm sistemde bulunur:

- Global arama
- Hızlı komut menüsü
- Yeni kayıt menüsü
- Bildirim merkezi
- Son görüntülenen kayıtlar
- Yardım ve kısayollar
- Profil, rol ve aktif çalışma alanı

Global arama her veri sınıfını aynı şekilde göstermez. Çocuk, finans ve özel not alanları genel aramaya dahil edilmez.

## 5. Alanlar ve sekmeler: tam ekran sözlüğü

Aşağıdaki bölüm, “hangi ekran nerede olacak ve ne yapacak?” sorusunun ana cevabıdır.

## 5.1 Çalışma Masası

Çalışma Masası kullanıcının güne başladığı ve gün içinde geri döndüğü alandır.

### 5.1.1 Genel Bakış

**Konum:** Çalışma Masası → Genel Bakış  
**Amaç:** Kullanıcının bugün neye odaklanacağını göstermek.

İçerik:

- Bana ait aktif işler
- Bugünkü ve yaklaşan teslimler
- Geciken işler
- Review bekleyen işler
- Açık blocker’lar
- Bugünkü atölye oturumları
- Son güvenli ekip güncellemeleri
- Ekip yoğunluğu özeti

Birincil eylem: “İşe git”.  
İkincil eylemler: “Takvimi aç”, “Blocker bildir”, “Yeni iş”.  
Görünürlük: Kullanıcının yetkisine göre özetlenir.

### 5.1.2 Benim İşlerim

**Konum:** Çalışma Masası → Benim İşlerim  
**Amaç:** Kullanıcının doğrudan sahibi olduğu görevleri tek kuyruğa indirmek.

Filtreler:

- Bugün
- Bu hafta
- Geciken
- Review bekliyor
- Blocker var
- Tamamlananlar

Her satırda iş adı, hizmet kalemi, proje, teslim, durum, ilerleme ve sonraki adım görünür.

### 5.1.3 Takvim

**Konum:** Çalışma Masası → Takvim  
**Amaç:** Kendi çalışma zamanını düzenlemek ve ekip ritmini güvenli özetle görmek.

Görünümler:

- Benim ayrıntım
- Ekip özeti
- Proje teslimleri
- Atölye oturumları
- Haftalık plan
- Ay / hafta / gün

Kullanıcı kendi kayıtlarını oluşturur ve değiştirir. Başka editörlerin ayrıntılı takvim kaydı yerine yalnız uygunluk, meşguliyet veya redakte edilmiş iş etiketi gösterilir.

### 5.1.4 Haftalık Plan

**Konum:** Çalışma Masası → Haftalık Plan  
**Amaç:** Backlog’dan bu haftanın gerçek işlerini seçmek.

İçerik:

- Bu haftaya alınan işler
- Tahmini süre
- Öncelik
- Teslim etkisi
- Bağımlılık
- Blocker
- Hafta sonunda review durumu

Bu ekran performans puanı vermez. Kullanıcının haftayı gerçekçi planlamasına yardım eder.

### 5.1.5 Blocker & Review

**Konum:** Çalışma Masası → Blocker & Review  
**Amaç:** Bir işi durduran nedeni ve bekleyen kalite kararını görünür kılmak.

Blocker alanları:

- Neyi durduruyor?
- Hangi iş/hizmet kalemi etkileniyor?
- Kimden yanıt bekleniyor?
- Açılma tarihi
- Geçici sonraki adım
- Kapanış notu

Review alanları:

- Review sahibi
- İncelenen sürüm
- Kontrol listesi
- Bulgu
- Karar: geçti, düzeltme, yeniden inceleme

## 5.2 Eserler & İşler

Bu alan sistemin ana operasyon merkezidir. Ekranlar hızlı arama, filtre ve doğrudan kayıt açma üzerine kuruludur.

### 5.2.1 Başvurular

**Konum:** Eserler & İşler → Başvurular  
**Amaç:** Yeni iş talebini kayıt altına almak ve ilk değerlendirmeyi yürütmek.

Alanlar:

- Başvuru tarihi
- Yazar/müşteri
- Eser adı
- Eser türü
- Yaklaşık hacim
- Talep edilen hizmet
- Dosya durumu
- İlk okuma notu
- İletişim durumu
- Sorumlu operasyon kullanıcısı

Durumlar: Yeni → İnceleniyor → Bilgi bekleniyor → Teklif hazırlanacak → Uygun değil → Projeye dönüştü.

### 5.2.2 Teklifler

**Konum:** Eserler & İşler → Teklifler  
**Amaç:** Başvurunun hizmet kapsamına, fiyat ve teslim bağlamına dönüştürülmesi.

İçerik:

- Seçilen hizmet kalemleri
- Her kalemin kapsamı
- Sıra ve bağımlılık
- Tahmini süre
- Teslim planı
- Revizyon sınırı
- Teklif sürümleri
- Sözleşme durumu
- Onay tarihi

Teklif onaylanmadan proje aktif üretim durumuna alınmaz.

### 5.2.3 Projeler

**Konum:** Eserler & İşler → Projeler  
**Amaç:** Kabul edilmiş işlerin ana listesini yönetmek.

Tablo sütunları:

- Eser/proje
- Yazar
- Aktif hizmet kalemi sayısı
- Sorumlu editör
- Durum
- Yaklaşan teslim
- Blocker
- Son güncelleme

Hızlı filtreler:

- Tümü
- Bana ait
- Planlandı
- Devam ediyor
- Kontrolde
- Revizyonda
- Geciken
- Arşiv

### 5.2.4 Eserler

**Konum:** Eserler & İşler → Eserler  
**Amaç:** Eserin kalıcı kimliğini projelerden bağımsız tutmak.

Eser kaydı:

- Eser adı
- Yazar
- Tür
- Yaş grubu
- Yaklaşık kelime/sayfa
- Kısa tanım
- Eser geçmişi
- İlişkili projeler
- Hassasiyet sınıfı

Bir eser zaman içinde birden fazla proje veya hizmet döngüsüne sahip olabilir.

### 5.2.5 Yazarlar

**Konum:** Eserler & İşler → Yazarlar  
**Amaç:** Yazarın eser, başvuru, teklif ve iletişim geçmişini tek profilde göstermek.

Gösterilecekler:

- İlişkili eserler
- Aktif ve geçmiş projeler
- Hizmet geçmişi
- Görüşmeler
- Teklifler
- İletişim notları
- İletişim izinleri

Yazar profili herkese açık ekip notu değildir. İletişim ve özel ilişki notları rol bazlıdır.

### 5.2.6 Yeni iş akışı

Yeni iş penceresi sıralı ve kısa olur:

1. Eser/yazar seç veya oluştur
2. Hizmet alanı seç
3. Bir veya daha fazla hizmet kalemi seç
4. Kapsamı ve sıra bağımlılığını belirle
5. Sorumlu editörü seç
6. Teslim ve başlangıç tarihini gir
7. Öncelik ve açıklama ekle
8. Kaydet ve proje detayına geç

Hizmet kalemleri checkbox listesi olarak değil, alan → hizmet → kapsam adımlarıyla gösterilir. Çoklu seçim korunur.

## 5.3 Editoryal Operasyon

Bu alan editörlük mutfağını günlük üretim seviyesinde yönetir.

### 5.3.1 Dosya Merkezi

**Konum:** Editoryal Operasyon → Dosya Merkezi  
**Amaç:** Dosya sürümlerini, teslim türünü ve erişimi güvenli biçimde yönetmek.

Sürüm türleri:

- Orijinal dosya
- Çalışma kopyası
- Editör notlu sürüm
- Yazar incelemesi
- Revizyon sürümü
- Temiz kopya
- Final teslim

Her dosya için dosya sahibi, sürüm, tarih, erişim sınıfı, virüs kontrolü, indirme geçmişi ve ilişkili hizmet kalemi tutulur.

### 5.3.2 Hizmet Kalemleri

**Konum:** Editoryal Operasyon → Hizmet Kalemleri  
**Amaç:** Projelerde seçilmiş hizmetlerin bağımsız ilerlemesini görmek.

Her hizmet kalemi kartında:

- Hizmet adı
- Proje/eser
- Kapsam özeti
- Sahip editör
- Operasyon sırası
- Bağımlılık
- Durum
- İlerleme
- Review şartı
- Teslimat

### 5.3.3 Görevler

**Konum:** Editoryal Operasyon → Görevler  
**Amaç:** Hizmet kaleminin uygulanabilir küçük işlerini yürütmek.

Görev alanları:

- Görev adı
- Hizmet kalemi
- Görev sahibi
- Öncelik
- Tahmini süre
- Başlangıç/teslim
- Blocker
- Not
- Tamamlanma ölçütü

Görev sahibi kendi durumunu ve ilerleme notunu günceller; sahiplik, kapsam veya müşteri teslimini değiştiremez.

### 5.3.4 Revizyonlar

**Konum:** Editoryal Operasyon → Revizyonlar  
**Amaç:** Yazar geri dönüşünü, tur sayısını ve kapsam etkisini izlemek.

İçerik:

- Revizyon turu
- Gelen talep
- Talebin kaynağı
- Etkilenen hizmet kalemi
- Kapsam içinde/dışında durumu
- Sorumlu editör
- Son tarih
- Cevap ve karar

### 5.3.5 Kalite Kontrol

**Konum:** Editoryal Operasyon → Kalite Kontrol  
**Amaç:** Hizmet türüne göre teslim öncesi kontrolü standartlaştırmak.

Kontrol listeleri hizmete göre şablondan gelir:

- İlk okuma: yapı, tür, güçlü/zayıf yön, öneri
- Gelişim editörlüğü: olay, karakter, motivasyon, tempo, bölüm yapısı
- Akış/üslup: anlatım, tekrar, geçiş, ses, ton
- Redaksiyon: imla, noktalama, dil bilgisi, tutarlılık
- Son okuma: biçim, son sürüm, düzeltme aktarımı
- Yayına hazırlık: dosya formatı, başlık, içerik, teslim paketi

### 5.3.6 Teslimatlar

**Konum:** Editoryal Operasyon → Teslimatlar  
**Amaç:** Çalışmanın müşteriye/yazara hangi sürümle ve ne zaman teslim edildiğini izlemek.

İçerik:

- Teslim türü
- Sürüm
- Teslim tarihi
- Teslim eden
- Teslim alan
- Teslim notu
- Geri dönüş süresi
- İlişkili revizyon hakkı

## 5.4 Atölyeler

Atölyeler editörün kendi eğitim operasyonudur. Kitap projesi ekranına sıkıştırılmaz.

### 5.4.1 Atölye Genel Bakış

**Konum:** Atölyeler → Genel Bakış  
**Amaç:** Editörün sahip olduğu program, kohort ve haftalık iş durumunu göstermek.

Gösterilecekler:

- Bu haftanın oturumları
- Eksik yoklamalar
- Geri bildirim bekleyen öğrenciler
- Teslim edilmemiş ödevler
- Yaklaşan veli/öğrenci iletişimi
- Program ilerleme durumu

### 5.4.2 Programlar

**Konum:** Atölyeler → Programlar  
**Amaç:** Tekrarlanabilir eğitim ürünlerini tanımlamak.

Program şablonu alanları:

- Program adı
- Yetişkin/çocuk
- Yaş aralığı
- Birebir/grup
- Oturum süresi
- Hafta sayısı
- Maksimum kişi
- Kanal
- Varsayılan haftalık plan
- Gerekli rıza türleri

### 5.4.3 Kohortlar

**Konum:** Atölyeler → Kohortlar  
**Amaç:** Belirli tarihlerde çalışan gerçek grup veya birebir programı yönetmek.

Kohort alanları:

- Program şablonu
- Sahibi editör
- Yardımcı/eğitmen
- Başlangıç/bitiş
- Gün ve saat
- Saat dilimi
- Kanal/link
- Kapasite
- Kayıtlı öğrenci
- Durum

### 5.4.4 Atölye Takvimi

**Konum:** Atölyeler → Takvim  
**Amaç:** Oturumların ne zaman olduğunu ve editörün haftalık yükünü görmek.

Görünümler:

- Haftalık oturum takvimi
- Aylık dönem görünümü
- Kohort filtresi
- Oturum durumu
- Öğrenci katılım özeti
- Kendi editör takvimiyle birleşik görünüm

Oturum kartı; program, kohort, saat, kanal ve oturum hedefini gösterir.

### 5.4.5 Öğrenciler

**Konum:** Atölyeler → Öğrenciler  
**Amaç:** Yalnız editörün sahip olduğu kohortlardaki öğrenci operasyonunu yönetmek.

Alanlar:

- Öğrenci adı
- Yaş grubu
- İletişim
- Veli bilgisi gerekiyorsa veli
- Kohort
- Başlangıç tarihi
- Katılım özeti
- Ödev özeti
- Görünür geri bildirim
- Özel editör notu

Çocuk ve veli alanları genel ekip aramasına ve genel dashboard’a girmez.

### 5.4.6 Haftalık Plan

**Konum:** Atölyeler → Haftalık Plan  
**Amaç:** Haftanın amacını ve öğrencinin yapacağı çalışmayı belirlemek.

Her hafta:

- Hafta numarası
- Amaç
- Ders içeriği
- Etkinlik
- Ödev
- Teslim tarihi
- Beklenen çıktı
- Geri bildirim ölçütü

### 5.4.7 Yoklama

**Konum:** Atölyeler → Yoklama  
**Amaç:** Oturum bazında katılımı işlemek.

Durumlar:

- Katıldı
- Geç katıldı
- Mazeretli
- Katılmadı
- Telafi planlandı

Yoklama, öğrencinin tamamlanma durumundan ayrı tutulur.

### 5.4.8 Ödev & Geri Bildirim

**Konum:** Atölyeler → Ödev & Geri Bildirim  
**Amaç:** Öğrenci çalışmasını, geri bildirimi ve sonraki haftaya aktarımı izlemek.

Geri bildirim görünürlükleri:

- Öğrenciye açık
- Veliye açık
- Yalnız editöre özel
- Baş editör review’ü

### 5.4.9 Rıza & Saklama

**Konum:** Atölyeler → Rıza & Saklama  
**Erişim:** Yönetici, baş editör ve yetkili atölye sahibi  
**Amaç:** Çocuk/veli verileri için amaç bazlı rıza ve silme tarihini yönetmek.

Rıza türleri ayrı kaydedilir:

- Gözlem/rapor
- Veli iletişimi
- Kayıt paylaşımı
- Çocuk metninin açık alanda kullanımı
- Fotoğraf/video veya içerik kullanımı

## 5.5 Takvim

Takvim, farklı alanların tarihlerini tek görünümde birleştirir; sahiplik sınırlarını bozmaz.

### 5.5.1 Kişisel takvim

- Editörün çalışma blokları
- Kendi toplantıları
- Kendi atölye oturumları
- Kendi görev teslimleri
- Kendi müsaitlik notu

### 5.5.2 Ekip takvimi

- Proje teslimleri
- Redakte edilmiş yoğunluk
- Genel toplantılar
- Atölye oturumlarının güvenli özeti

Başka editörün özel takvim başlığı, notu veya ayrıntısı düzenlenemez.

### 5.5.3 Takvim etkileşimleri

- Sürükle-bırak yalnız kişinin kendi çalışma bloğunda
- Kanonik teslim tarihi ayrı ve korumalı
- Çakışma uyarısı
- İş yükü aşımı uyarısı
- Takvimden projeye ve oturuma tek tıklama

## 5.6 Ekip & Yetki

### 5.6.1 Ekip

- Editör listesi
- Uzmanlık alanları
- Aktif iş yükü
- Yaklaşan teslimler
- Atölye sahipliği
- Uygunluk özeti

### 5.6.2 Kapasite

- Haftalık kapasite
- Taahhüt edilmiş iş
- Atölye yükü
- Buffer/boşluk
- Aşırı yük uyarısı

Kapasite bir performans puanı değildir; gerçekçi atama aracıdır.

### 5.6.3 Takım Takvimi

Güvenli ekip görünümü sunar. Ayrıntılı kişisel takvim yalnız sahibi ve yetkili yöneticiye açıktır.

### 5.6.4 Roller & Yetkiler

Yetki tanımı şu dört katmandan oluşur:

1. Rol/capability
2. Çalışma alanı üyeliği
3. Kayıt sahipliği veya ilişki
4. Veri hassasiyeti ve işlem türü

Arayüzde butonu gizlemek güvenlik kontrolü değildir; gerçek kontrol backend’de de uygulanır.

### 5.6.5 Erişim Talepleri

- Kim neye erişim istedi?
- Hangi süreyle?
- Hangi gerekçeyle?
- Kim onayladı?
- Ne zaman sona erecek?

### 5.6.6 Aktivite & Audit

Kullanıcıya gösterilen aktivite geçmişi ile değiştirilemez güvenlik audit’i ayrıdır.

Audit olayları:

- Sahiplik değişikliği
- Rol değişikliği
- Dosya açma/indirme
- Hassas kayda erişim
- Teslim ve deadline değişikliği
- Arşivleme
- Başarısız yetki denemesi

## 5.7 Yayın Yolu

Yayın Yolu tam ürün kapsamındadır; ancak editörlerin günlük ana ekranında baskın değildir. Kamu sitesindeki başlangıç, keşfet, rehber, yayınevi ve Yazar Masası sayfalarının bilgi mimarisi burada ayrı operasyonlara çevrilir.

### 5.7.1 Keşif & İçerik Genel Bakış

- Yayınlanacak içerik kuyruğu
- Kaynak kontrolü bekleyen kayıtlar
- Moderasyon bekleyen kayıtlar
- Son yayınlar
- Kaynağı yaşlanan içerikler

### 5.7.2 Rehber

- İçerik taslağı
- Konu/tür etiketi
- Yazar/editör
- Kaynaklar
- Son kontrol
- Yayın planı
- Revizyon geçmişi

### 5.7.3 Haberler

- Haftalık bülten
- Son başvuru/etkinlik takvimi
- Kaynak doğrulama
- Yayın tarihi
- Güncellik uyarısı

### 5.7.4 Yayınevi Kataloğu

- Yayınevi profili
- Şehir ve türler
- Dosya kabul durumu
- Başvuru yolu
- Cevap süresi
- Son kontrol tarihi
- Resmî kaynak bağlantısı
- Katalog kayıtları

### 5.7.5 Kaynak Kontrolü

- Kaynak URL’si
- Kaynak türü
- Son doğrulama
- Doğrulayan kişi
- Çelişki notu
- Bir sonraki kontrol tarihi

### 5.7.6 Yazar Sesleri

- Gönderi kuyruğu
- Editör incelemesi
- Yayın kararı
- Bildirim/kaldırma talebi
- Yayınevi cevap hakkı

### 5.7.7 Yazar Masası

- Eser kartı
- Tür ve durum
- Yayına hazır/teklif açık bilgisi
- Editör incelemesi
- Yayınevi iletişim aktarımı
- Gizli iletişim adresi

### 5.7.8 Moderasyon

- Bildirim nedeni
- İlgili içerik
- Topluluk kuralı
- İnceleyen kişi
- Karar
- Karar gerekçesi
- Bildirim ve kaldırma geçmişi

## 5.8 Yönetim

### 5.8.1 Raporlar

- Aktif iş sayısı
- Hizmet kalemi dağılımı
- Teslim performansı
- Revizyon yoğunluğu
- Atölye katılımı
- Kapasite
- Açık blocker

Raporlar kişisel performans sıralamasına dönüştürülmez.

### 5.8.2 Finans

- Teklif toplamı
- Hizmet kalemi fiyatı
- Ödeme planı
- İade/mahsup
- Editör payı
- Sözleşme

Finans verisi editörlerin günlük ekranında görünmez.

### 5.8.3 Bildirimler

- Yeni atama
- Yaklaşan teslim
- Revizyon talebi
- Review isteği
- Blocker mention
- Atölye oturumu ve yoklama hatırlatması

### 5.8.4 Şablonlar

- Teklif şablonu
- Hizmet kapsamı şablonu
- Kalite kontrol listesi
- Haftalık atölye planı
- Teslim notu
- Moderasyon karar metni

### 5.8.5 Sistem Ayarları

- Kullanıcı ve roller
- Hizmet kataloğu
- Durumlar
- Çalışma alanları
- Bildirim politikaları
- Dosya saklama
- Veri imha
- Entegrasyonlar

## 6. Hizmet kataloğu ve iş modeli

### 6.1 Katalog alanları

#### Eserler ve editoryal üretim

- İlk okuma / eser değerlendirme
- Gelişim/geliştirici editörlük
- Akış ve üslup çalışması
- Redaksiyon
- Son okuma/tashih
- Yayına hazırlık
- Yazar danışmanlığı

İmla, noktalama ve dil bilgisi redaksiyonun alt kapsamıdır; ayrı menü değildir. Akış/üslup ticari olarak ayrı fiyatlanıyorsa ayrı hizmet kalemi, değilse redaksiyon kapsam özelliği olur.

#### Eğitim ve yazar gelişimi

- Birebir yazarlık dersi
- Yetişkin grup yazarlık atölyesi
- Çocuk yazarlık atölyesi 8–11
- Çocuk yazarlık atölyesi 12–15

#### Yayın Yolu

- Yayınevi/kaynak kontrolü
- Rehber içeriği
- Haber/bülten
- Yazar Sesleri
- Yazar Masası
- Moderasyon

### 6.2 Hizmet kalemi alanları

- Katalog kodu
- Ad
- Domain
- Açıklama
- Varsayılan operasyonlar
- Varsayılan kalite listesi
- Gerekli rol
- Tahmini süre
- Gerekli review
- Varsayılan teslimat türü
- Hassasiyet sınıfı

### 6.3 Proje içi seçim alanları

- Seçilen hizmet
- Kapsam snapshot’ı
- Sıra
- Sahip editör
- Planlanan başlangıç
- Taahhüt edilen teslim
- Durum
- Bağımlılık
- Review gereksinimi
- Hizmet özel notu

## 7. Veri varlıkları

### 7.1 Çekirdek varlıklar

- User
- Role
- Capability
- WorkArea
- WorkAreaMembership
- Author
- Work
- Project
- ProjectParticipant
- ServiceDomain
- ServiceItem
- ProjectItemSelection
- ProjectOperation
- EditorTask
- CalendarEntry
- WeekPlan
- Blocker
- Review
- Deliverable
- FileVersion
- ActivityEvent
- AuditEvent
- Notification

### 7.2 Atölye varlıkları

- ProgramTemplate
- Cohort
- Student
- Guardian
- Enrollment
- Session
- WeeklyPlan
- Assignment
- HomeworkSubmission
- Feedback
- Attendance
- ObservationReport
- ConsentRecord
- RetentionSchedule

### 7.3 Yayın Yolu varlıkları

- Publisher
- PublisherSource
- PublisherCatalogEntry
- ContentItem
- ContentSource
- PublicationIssue
- AuthorVoiceSubmission
- ModerationCase
- YazarWorkCard
- RelayMessage
- TakedownRequest

## 8. Durum makineleri

### 8.1 Başvuru

`Yeni → İnceleniyor → Bilgi bekleniyor → Teklif → Kabul → Proje oldu`

Yan dallar: `Uygun değil`, `İptal`, `Arşiv`.

### 8.2 Proje

`Taslak → Planlandı → Devam ediyor → Kontrolde → Revizyonda → Teslim edildi → Tamamlandı → Arşiv`

### 8.3 Hizmet kalemi

`Bekliyor → Hazır → Aktif → Review → Düzeltme → Tamamlandı`

### 8.4 Görev

`Backlog → Bu hafta → Devam ediyor → Blocked → Review → Tamamlandı`

### 8.5 Atölye kohortu

`Taslak → Kayıt alıyor → Aktif → Tamamlanıyor → Raporlandı → Arşiv`

### 8.6 İçerik

`Taslak → Kaynak kontrolü → Editör incelemesi → Planlandı → Yayında → Güncelleme → Arşiv`

### 8.7 Moderasyon

`Yeni → İnceleniyor → Karar bekliyor → Uyarı → Düzenleme → Kaldırıldı → Kapandı`

## 9. Agile çalışma modeli

Genel amaçlı proje yönetimi uygulamasına dönüşmeden şu çekirdek kullanılacaktır:

```text
Alan Backlog’u
  → Haftalık Plan
    → Editör Görevi
      → Blocker
        → Review
          → Definition of Done
            → Tamamlandı
```

### 9.1 Backlog

Henüz haftaya alınmamış işler, fikirler, revizyonlar ve bekleyen kararlar burada durur.

### 9.2 Haftalık plan

Editör kendi kapasitesini dikkate alarak iş seçer. Baş editör atama veya öncelik değişikliği yapabilir; editörün planı üzerinde yapılan değişiklik audit’e girer.

### 9.3 Blocker

Blocker kişiyi suçlayan etiket değildir. İşin neden ilerlemediğini, kimden ne beklendiğini ve ne zaman açıldığını anlatır.

### 9.4 Review

Review üretim bitince değil, hizmet kaleminin gerekli kontrol noktalarında başlar. Review sonucu kalem yeniden düzenlemeye dönebilir.

### 9.5 Definition of Done

Her hizmet kaleminin tamamlanması için gerekli koşullar şablondan gelir:

- Doğru dosya sürümü
- Zorunlu kontrol listesi
- Açık sorguların işlenmesi
- Review kararı
- Teslim notu
- Gerekli tarih ve sorumluluk geçmişi

## 10. UI/UX uygulama standardı

### 10.1 Uygulama kabuğu

```text
┌──────────────────────────────────────────────────────────────────────┐
│ çalışma alanı · kırıntı yolu · global arama · + yeni · bildirim · profil │
├───────────────┬───────────────────────────────────────┬──────────────┤
│ sol navigasyon│ ana çalışma yüzeyi                   │ inceleme     │
│ alanlar       │ başlık + filtre + içerik              │ paneli       │
│ sekmeler      │ tablo / takvim / kayıt / plan         │ 320–380 px   │
└───────────────┴───────────────────────────────────────┴──────────────┘
```

### 10.2 Ekran türleri

- Kuyruk: başvuru, görev, revizyon, moderasyon
- Liste: eser, proje, yazar, öğrenci, ekip
- Planlama: takvim, haftalık plan, kapasite
- Kayıt: proje, hizmet kalemi, kohort, yazar
- Kontrol: kalite, review, audit, rıza
- Katalog: hizmet, yayınevi, şablon

### 10.3 Renk sistemi

Yayın Yolu görsel referansından türetilen sistem:

- Krem zemin: `#F7F5EE`
- Beyaz çalışma yüzeyi: `#FFFEFA`
- Mürekkep: `#20231F`
- Yeşil: `#0F7A55`
- Sarı: `#FFE066`
- Mor: `#5A49D6`
- Kırmızı: `#C93632`
- Yardımcı mavi: `#3F7191`

Kullanım:

- Mor: birincil aksiyon ve aktif seçim
- Yeşil: tamamlanan/uygun/güvenli
- Sarı: plan, dikkat, yaklaşan iş
- Kırmızı: gecikme, kritik uyarı, müdahale gereği
- Mavi: bilgi ve kaynak

### 10.4 Tipografi

- `Newsreader`: büyük başlık, eser adı, atölye/program adı
- `DM Sans`: tablo, form, filtre, buton, etiket ve açıklama
- Başlıklar sola hizalı
- Yardımcı açıklama 80 karakterden kısa satırlarla
- Etiketler cümle biçiminde; gereksiz büyük harf yok

### 10.5 Bileşen kütüphanesi

- Uygulama kabuğu
- Sol navigasyon
- Üst bar
- Kırıntı yolu
- Global arama
- Hızlı filtre çipi
- Hizmet kalemi kartı
- Durum rozeti
- Sahiplik rozeti
- Tarih/teslim etiketi
- Tablo
- Takvim bloğu
- Haftalık plan satırı
- Sağ inceleme paneli
- Modal form
- Çoklu hizmet seçici
- Öğrenci satırı
- Yoklama hücresi
- Audit zaman çizelgesi
- Boş durum
- Hata durumu
- Yetki uyarı şeridi

### 10.6 Sayfa durumları

Her ekran şu durumları tasarlanmış olarak taşır:

- İlk boş durum
- Veri yükleniyor
- Veri var
- Filtre sonucu boş
- Kayıt bulunamadı
- Yetkisiz erişim
- Kaydetme bekliyor
- Kaydetme başarısız
- Çakışma veya eşzamanlı değişiklik
- Arşivlenmiş kayıt

## 11. Ekranlar arası ortak davranışlar

- Satıra tıklayınca kayıt detayı açılır.
- Sağ panel hızlı bakış, tam sayfa detay derin çalışma içindir.
- Geri dönüş kırıntı yoluyla yapılır.
- Kaydedilmemiş değişiklikte çıkış uyarısı gösterilir.
- Durum değişikliği gerekirse kısa gerekçe ister.
- Tarih değişikliği ile teslim tarihi değişikliği birbirinden ayrılır.
- Her güncelleme bağlam içi aktiviteye yazılır.
- Yetki yoksa eylem gizlenmek yerine gerektiğinde “Bu alanı değiştirme yetkin yok” mesajı verir.

## 12. Bildirim, arama ve kısayollar

### Bildirim tetikleyicileri

- Atama
- Tarih yaklaşması
- Blocker mention
- Review talebi
- Revizyon talebi
- Atölye oturumu
- Eksik yoklama
- Öğrenci çalışması
- Rıza süresi
- Kaynak doğrulama süresi

### Arama sonuçları

Arama sonucu tür, alan, sahiplik ve hassasiyet etiketiyle ayrılır. Kullanıcının erişemediği kayıt arama sonucunda varmış gibi de görünmez.

### Klavye kısayolları

- `N`: yeni kayıt
- `/`: global arama
- `G then I`: işler
- `G then T`: takvim
- `G then A`: atölyeler
- `Esc`: panel/modal kapat
- `Cmd/Ctrl + K`: hızlı komut

## 13. Güvenlik ve gizlilik tasarım kuralları

- Varsayılan erişim reddedilir.
- UI gizleme güvenlik yerine geçmez.
- Nesne, alan ve işlem düzeyinde kontrol yapılır.
- Dosya indirimi audit’e girer.
- Çocuk verisi genel arama ve ekip dashboard’undan çıkarılır.
- Rıza türleri tek checkbox olarak tutulmaz.
- Silme yerine arşiv ve imha kuyruğu kullanılır.
- Hassas veriye erişim gerekçeli ve süreli olabilir.
- Yönetici erişimi sınırsız varsayılmaz; hassas alanlar ayrıca sınıflandırılır.

## 14. Tam sistem geliştirme planı

### Faz 1 — Tasarım sistemini kilitleme

- Uygulama kabuğu
- Renk ve tipografi
- Bileşen kütüphanesi
- Ekran kayıt defteri
- Yetki görünürlük işaretleri
- Tüm ana ekranların frontend wireframe/prototipi

### Faz 2 — Editoryal çekirdek frontend’i

- Çalışma Masası
- Eserler & İşler
- Başvuru/teklif/proje akışları
- Çoklu hizmet kalemi
- Proje detay
- Hizmet kalemi ve görev görünümü
- Dosya, review, kalite ve teslim ekranı

### Faz 3 — Takvim ve Agile frontend’i

- Kişisel takvim
- Ekip özeti
- Haftalık plan
- Blocker
- Review
- Kapasite görünümü

### Faz 4 — Atölye frontend’i

- Program şablonu
- Kohort
- Atölye takvimi
- Öğrenci listesi
- Haftalık plan
- Yoklama
- Ödev/geri bildirim
- Rıza/saklama görünümü

### Faz 5 — Ekip ve yönetim frontend’i

- Ekip
- Roller ve yetkiler
- Erişim talepleri
- Audit
- Raporlar
- Finans
- Şablonlar
- Ayarlar

### Faz 6 — Yayın Yolu frontend’i

- Keşif
- Rehber/haber
- Yayınevi katalogu
- Kaynak kontrolü
- Yazar Sesleri
- Yazar Masası
- Moderasyon

### Faz 7 — Veri ve backend

Frontend ekranları ve alanları kesinleştikten sonra:

- Veri şeması
- Kimlik doğrulama
- Sunucu tarafı yetki politikaları
- Dosya depolama
- Audit
- Bildirim
- Yedekleme
- Test ortamı
- Canlı ortam

### Faz 8 — Pilot ve yayına alma

- Örnek eser senaryosu
- Örnek atölye senaryosu
- Negatif yetki testleri
- Dosya erişim testi
- Geri yükleme testi
- Ekip pilotu
- Eğitim notu
- Canlıya kontrollü geçiş

## 15. Tam sistem kabul kriterleri

### Editoryal

- Tek proje içinde birden fazla hizmet kalemi seçilebiliyor.
- Hizmet kalemleri sıra, sahip, durum ve review ile izleniyor.
- Dosya sürümü ve teslimat ilişkisi kopmuyor.
- Revizyon kapsamı görünür.

### Atölye

- Editör kendi kohortunu ve takvimini yönetebiliyor.
- Oturum, öğrenci, haftalık plan ve yoklama ilişkili.
- Öğrenci/veli hassas verisi yanlış kullanıcıya görünmüyor.
- Amaç bazlı rıza ve saklama tarihi izleniyor.

### Yetki

- Editör başka editörün takvim ayrıntısını değiştiremiyor.
- Editör başka editörün özel görevini değiştiremiyor.
- Yönetici istisnası audit’e yazılıyor.
- Yetkisiz kullanıcı veri ve işlem uç noktalarından reddediliyor.

### UI/UX

- Her ana ekran kayıt defterinde tanımlı.
- Her ekranın boş, hata, yükleniyor ve yetkisiz durumu var.
- Takvimde kişisel ayrıntı/ekip özeti ayrımı net.
- Hizmetler ana menüyü kalabalıklaştırmıyor.
- Renkler anlamlı, erişilebilir ve metinle destekli.
- Mobilde temel iş akışları bozulmuyor.

### Operasyon

- Aktivite geçmişi ile güvenlik audit’i ayrılmış.
- Arşivlenen kayıt kaybolmuyor.
- Bildirimler eyleme bağlı.
- Yedek alınıyor ve geri yükleme denenmiş.
- Ekip, sistemin hangi alanını nasıl kullanacağını biliyor.

## 16. Karar defteri

Kodlamadan önce kilitlenecek kararlar:

- Gerçek kullanıcı ve rol listesi
- Hizmet kataloğunun nihai adları
- Akış/üslup hizmetinin ayrı fiyat kalemi olup olmadığı
- Aynı eserde paralel proje izni
- Zorunlu review gerektiren hizmetler
- Atölye yardımcı eğitmen yetkisi
- Çocuk özel notlarına erişim eşiği
- Öğrenci/veli portalı kapsamı
- Dosya depolama yöntemi
- Ödeme ve finans detayının sistem içindeki seviyesi
- Bildirim kanalları
- Yayın Yolu’nun hangi fazda aktifleşeceği

## 17. UI/UX değişiklik kontrolü

Her yeni özellik şu sırayla işleme alınır:

1. Kullanıcı işi tanımlanır.
2. Ekran kayıt defterinde yeri belirlenir.
3. Yeni ana menü gerekip gerekmediği test edilir.
4. Veri hassasiyeti ve sahiplik sınırı yazılır.
5. Birincil eylem seçilir.
6. Normal/boş/hata/yükleniyor/yetkisiz durumları çizilir.
7. Masaüstü ve mobil davranış yazılır.
8. Bileşen kütüphanesinde tekrar kullanılabilir parça aranır.
9. Frontend prototipinde gezilebilir hâle getirilir.
10. UI kabul kriteri geçmeden backend alanı açılmaz.

Bu kontrolün ayrıntılı formu [UI/UX-KONTROL-SISTEMI.md](UI-UX-KONTROL-SISTEMI.md) dosyasındadır.

## 18. Kaynak ve referanslar

- [Editör Bakış Yayın Yolu](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/)
- [Yayın Yolu Keşfet](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kesfet/)
- [Yayın Yolu Rehber](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/)
- [Yayın Yolu Yayınevleri](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/)
- [Yayın Yolu Yazar Masası](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar-masasi/)
- [Atölyeler](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/)
- [Scrum Guide 2020](https://scrumguides.org/docs/scrumguide/v2020/2020-Scrum-Guide-US.pdf)
- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)

## 19. Belge değişiklik kuralı

Bu belgeye yapılan her kapsam değişikliği şu üç notla kaydedilir:

- Ne değişti?
- Neden değişti?
- Hangi ekran, veri varlığı ve kullanıcı akışı etkilendi?

Bir değişiklik ana bilgi mimarisini etkiliyorsa önce bu belge, ardından UI/UX standartları, kontrol sistemi ve frontend prototipi güncellenir.
