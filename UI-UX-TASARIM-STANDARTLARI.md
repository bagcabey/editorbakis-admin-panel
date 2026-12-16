# Editör Bakış Admin Paneli — UI/UX Tasarım Standartları

**Tarih:** 16 Aralık 2026  
**Durum:** Tasarım araştırması ve arayüz standardı  
**Referans:** [Editör Bakış / Yayın Yolu](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/)

> Bu belge uygulama kodu değil; panelin bütün ekranlarında korunacak görsel ve etkileşimsel sözleşmedir.

## 1. Tasarım hedefi

Panel, bir yazılım yönetim ekranı gibi soğuk ve kurumsal değil; editörlerin uzun süre çalışabileceği sakin, güvenilir ve editoryal bir masa gibi hissettirmeli.

Ana hedefler:

- Ekip işini tek bakışta anlaşılır kılmak
- Yoğun bilgi içinde önceliği görünür tutmak
- Editör Bakış’ın mevcut marka karakterini korumak
- Dosya, tarih ve sorumluluk hatalarını azaltmak
- Masaüstünde verimli, tablette ve mobilde kullanılabilir olmak
- Tasarım süsünü değil, karar vermeyi ve işi öne çıkarmak

## 2. Yayın Yolu’ndan ölçülen görsel dil

Yayın Yolu sayfasında doğrudan görülen temel değerler:

### Renkler

| Rol | Değer | Kullanım |
|---|---|---|
| Kâğıt zemin | `#f7f5ee` | Uygulama arka planı |
| Kâğıt yüzey | `#fffefa` | Kart, panel ve modal |
| Mürekkep | `#20231f` | Ana metin |
| Gece | `#111111` | Footer, güçlü koyu alan |
| İkincil metin | `#666b61` | Yardımcı bilgiler |
| Çizgi | `#d9d6cb` | Ayırıcı ve kenarlık |
| Mercan kırmızı | `#c8312b` | Marka, kritik uyarı, canlı vurgu |
| Koyu kırmızı | `#a5231e` | Kırmızı hover/pressed tonu |
| Mor | `#5948c6` | Birincil aksiyon ve seçili durum |
| Hardal | `#e4b83f` | Bilgi/öne çıkarma |
| Sarı | `#ffd24a` | Bekleyen/uyarı durumu |
| Yeşil | `#2f743f` | Tamamlandı, olumlu durum |
| Zeytin | `#76865a` | İkincil kategori |
| Turuncu | `#e86e4c` | Dikkat ve ara durum |

Renkler anlam taşıyacak. Kırmızı her butonda kullanılmayacak; hata, kritik gecikme ve marka vurgusunda kalacak.

### Tipografi

- Başlıklar: `Newsreader`, yedek `Georgia` / `Times New Roman`
- Arayüz ve veri: `DM Sans`, yedek `Arial`
- Başlık ağırlığı: çoğunlukla 500
- Gövde ağırlığı: 400
- Eylem ağırlığı: 600
- Ana ekran başlığı: 40–52 px
- Bölüm başlığı: 28–32 px
- Kart başlığı: 20–22 px
- Arayüz metni: 14–16 px
- Yardımcı metin: 12–14 px

Başlıklar marka karakterini taşıyacak; tablolar, formlar ve durum etiketleri DM Sans ile okunabilir kalacak.

### Boşluk ve geometrik sistem

Yayın Yolu’ndaki ölçülerin admin paneline taşınan karşılığı:

`4 / 8 / 12 / 16 / 20 / 24 / 28 / 32 / 36 / 40 / 44 / 48 px`

- Küçük kontrol aralığı: 8–12 px
- Form alanı iç boşluğu: 12–16 px
- Kart iç boşluğu: 16–24 px
- Ana bölüm aralığı: 32–48 px
- Standart köşe: 12 px
- Büyük panel/kart köşesi: 20–28 px
- Pill kontrol: 999 px

### Gölge ve çizgi

- Varsayılan kart: ince `#d9d6cb` çizgi, gölgesiz
- Açılır panel/modal: `0 18px 50px rgba(43,40,31,.10)`
- Gölge yalnız katman yükseldiğinde kullanılacak
- Aynı hiyerarşideki her karta gölge verilerek ekran ağırlaştırılmayacak

## 3. Tasarım sınıfı eşleştirmesi

Yayın Yolu’ndaki mevcut sınıflar doğrudan kopyalanmayacak; yeni panelde markaya özel ve anlamlı `eb-` sınıflarına dönüştürülecek.

| Referans sınıfı | Panel karşılığı | Kullanım |
|---|---|---|
| `.y6-kap` | `.eb-container` | Ortak içerik genişliği ve yatay boşluk |
| `.y6-nav` | `.eb-sidebar` / `.eb-topbar` | Uygulama navigasyonu |
| `.y6-dugme` | `.eb-button` | Eylem butonları |
| `.y6-dugme--birincil` | `.eb-button--primary` | Ana işlem |
| `.y6-dugme--ikincil` | `.eb-button--secondary` | İkincil işlem |
| `.y6-kart` | `.eb-card` | Özet, görev, proje ve bilgi yüzeyi |
| `.y6-girdi` | `.eb-input` | Form ve arama alanı |
| `.y6-cip` | `.eb-chip` | Tür, filtre ve kısa etiket |
| `.y6-h1/h2/h3` | `.eb-heading-*` | Tipografik hiyerarşi |
| `.y6-meta` | `.eb-meta` | Tarih, kişi, süre, yardımcı bilgi |
| `.y6-ust-baslik` | `.eb-eyebrow` | Kısa bağlam etiketi; sınırlı kullanım |
| `.y6-arsiv-satir` | `.eb-list-row` | Yoğun liste satırı |
| `.y6-baslangic-adim` | `.eb-quick-action` | Hızlı işlem kutusu |
| `.y6-ikon-btn` | `.eb-icon-button` | Arama, bildirim, menü |
| `.y6-avatar` | `.eb-avatar` | Kullanıcı kimliği |

Bu isimlendirme paneli kamu sitesinin CSS’ine bağımlı bırakmaz; ancak marka dilini ortaklaştırır.

## 4. Uygulama kabuğu

### Masaüstü

```text
┌────────────────────────────────────────────────────────────────────┐
│ Ekip duyurusu / sistem bildirimi                                   │
├───────────────┬────────────────────────────────────────────────────┤
│ Editör Bakış  │ Arama        + Yeni kayıt   Bildirim   Profil      │
│               ├────────────────────────────────────────────────────┤
│ Genel Bakış   │                                                    │
│ Başvurular    │ Sayfa başlığı + kısa açıklama                      │
│ Projeler      │                                                    │
│ Takvim        │ Ana içerik: tablo / kart / takvim                   │
│ Editörler     │                                                    │
│ Dosyalar      │                                                    │
│ Atölyeler     │                                                    │
│ Yayın Yolu    │                                                    │
│ Raporlar      │                                                    │
│               │                                                    │
│ Ayarlar       │                                                    │
└───────────────┴────────────────────────────────────────────────────┘
```

Önerilen ölçüler:

- Sol menü: 240–264 px
- Ana içerik maksimum genişliği: 1440 px
- Üst bar: 64–72 px
- Ana içerik yatay iç boşluğu: 24–48 px
- Masaüstüde menü sabit, içerik kaydırılabilir

### Mobil

- Sol menü yerine açılır çekmece
- Alt sabit navigasyon: Genel Bakış, Projeler, Takvim, Bildirimler, Daha fazla
- Tablolar yatay kaydırılabilir; kritik bilgi ilk sütunda kalır
- Proje detayında sekmeler yatay kaydırılabilir
- Formlar tek sütun
- Dosya ve durum işlemleri başparmak erişim alanında

Yayın Yolu’ndaki mobil alt bar fikri, admin paneline uygun biçimde kullanılabilir; ancak her ekranı beş sekmeye sıkıştırmak yerine en önemli beş hızlı erişim seçilecek.

## 5. Ana navigasyon ve bilgi mimarisi

### Birinci seviye

1. Genel Bakış
2. Başvurular ve Teklifler
3. Projeler
4. Takvim
5. Editörler ve İş Dağılımı
6. Dosyalar
7. Kalite ve Revizyonlar
8. Atölyeler
9. Yayın Yolu / İçerik
10. Raporlar
11. Ayarlar

### Global hızlı işlemler

Üst barda tek bir `+ Yeni` menüsü bulunacak:

- Yeni başvuru
- Yeni proje
- Yeni görev
- Takvime etkinlik ekle
- Yeni atölye dönemi
- İçerik taslağı oluştur

Kullanıcıyı farklı sekmelere gönderip aynı form mantığını tekrarlamayacağız.

## 6. Ekran standartları

### Genel Bakış

Gösterilecek öncelik sırası:

1. Bugün ve bu hafta yapılacaklar
2. Geciken veya riskli işler
3. Baş editör kontrolü bekleyenler
4. Editör iş yükü
5. Yaklaşan toplantı ve teslimler

Sayısal kartlar tek başına kullanılmayacak; her sayı doğrudan eyleme götürecek. Örnek: `3 geciken iş → Listeyi aç`.

### Projeler

- Varsayılan görünüm: yoğun ama nefes alan tablo
- Alternatif: kanban ve takvim
- Sabit sütunlar: eser, yazar, hizmet, sorumlu, durum, teslim, risk
- Filtreler: hizmet, tür, editör, durum, teslim haftası, ödeme, gizlilik
- Her satırda doğrudan durum ve tarih güncellemesi
- Toplu işlem yalnız geri alınabilir ve açık işlemlerde kullanılacak

### Proje detay

```text
Proje başlığı                         Durum: Çalışılıyor
Yazar · Tür · Hizmet · Sorumlu        [Durumu değiştir] [Yeni görev]

Özet | Plan | Dosyalar | Görevler | Notlar | Revizyonlar | Geçmiş

┌───────────────┬────────────────────────┬──────────────────────────┐
│ Sözleşme      │ Bu haftanın görevleri  │ Yaklaşan teslim          │
│ Kapsam        │ Dosya sürümleri        │ Yazar yanıtı             │
│ Editörler     │ Kalite kontrol         │ Risk / gecikme           │
└───────────────┴────────────────────────┴──────────────────────────┘
```

Proje detayında her bilgi tek sayfaya yığılmayacak; sekmelerle bağlam korunacak.

### Takvim

- Ay, hafta ve agenda görünümleri
- Renk kullanımında kişi yerine iş türü/durum anlamı
- Teslim tarihi ile toplantı ayrı ikon ve davranışa sahip
- Gecikme ve çakışma görünür
- Editör kapasitesi takvim üzerinde açılabilir
- Sürükle-bırak tarih değiştirme varsa onay ve geçmiş kaydı olmalı

### Editörler ve iş dağılımı

- Editör kartında uzmanlıklar, aktif işler, yaklaşan teslimler ve kapasite
- İş yükü yalnız iş sayısıyla değil tahmini emek ve tarih yoğunluğuyla gösterilmeli
- Atama ekranı uygun editörleri filtrelemeli
- Müsaitlik, izin ve geçici kapasite değişikliği ayrı tutulmalı

### Dosyalar

- Dosya adı yerine sürüm, amaç ve durum öne çıkarılmalı
- Orijinal, çalışma, yazar incelemesi, temiz kopya ve final ayrımı
- Önizleme, indirme ve paylaşma yetkileri görünür
- Her dosyada son erişim ve son değişiklik bilgisi
- Silme yerine arşivleme; imha işlemi ayrı ve kontrollü

### Kalite ve revizyonlar

- Hizmete göre kontrol listesi
- Uzmanlık alanına göre ek kontrol listesi
- Soru/cevap durumu
- Revizyon turu: kullanılan / kalan / son tarih
- Baş editör onayı
- Teslim kabulü

## 7. Bileşen sözleşmesi

### Butonlar

- Birincil: mor zemin, beyaz yazı, pill
- İkincil: şeffaf veya kâğıt yüzey, mürekkep çizgi
- Kritik: kırmızı; silme gibi işlemlerde değil, kritik durumu anlatırken
- Metin butonu: liste içinde düşük ağırlıklı eylem
- Buton metni fiil ile başlayacak: `Kaydet`, `Atama yap`, `Teklifi gönder`

### Durum etiketleri

- Planlandı: mor
- Çalışılıyor: sarı
- Yazar yanıtı bekleniyor: hardal
- Baş editör kontrolü: turuncu
- Tamamlandı: yeşil
- Gecikti: mercan/kırmızı
- Arşiv: ikincil gri/olive

Renk tek başına anlam taşımayacak; etiket metni ve gerekiyorsa ikon da bulunacak.

### Kartlar

Kart yalnız bir anlam birimini gruplayacak. Dashboard’da aynı boyutta on farklı kart dizmek yerine, görev kuyruğu ve takvim gibi ana iş yüzeyleri daha geniş tutulacak.

### Formlar

- Etiket her alanın üstünde ve görünür
- Zorunlu alan açıkça belirtilir
- Yardım metni alanın amacını açıklar
- Hata mesajı alanın yanında, çözüm önerisiyle görünür
- Kaydetme sonrası değişen alan ve zaman gösterilir
- Uzun formlar bölümlere ayrılır; otomatik kaydetme varsa durumu görünür

### Tablolar

- İlk sütun kimlik, ana bilgi ve bağlantı
- Durum ve teslim tarihi hızlı düzenlenebilir
- Filtreler açıkça görünür
- Sıralama yönü ve aktif filtre sayısı belirtilir
- Boş tablo açıklama ve ilk eylem içerir
- Mobilde yatay kaydırma ve sabit ilk sütun

### Bildirimler

- Bildirim eyleme bağlı olmalı: “Baş editör kontrolü bekliyor”
- Salt bilgi ile görev ayrılmalı
- Okundu/okunmadı durumu olmalı
- E-posta/uygulama bildirimi kullanıcı ayarından yönetilmeli

## 8. UX durumları

Her ekran dört durumda tasarlanacak:

1. İlk kullanım / boş durum
2. Veri yüklüyor
3. Normal kullanım
4. Hata veya yetki yok

Örnek boş durum:

> Henüz aktif proje yok. İlk başvuruyu ekleyerek çalışma kuyruğunu oluşturmaya başlayın.

Hata mesajı belirsiz olmayacak. “Bir şeyler yanlış gitti” yerine hangi işlem yapılmadı ve tekrar denemek için ne yapılacağı yazılacak.

## 9. Erişilebilirlik ve güven

- Metin ve zemin kontrastı erişilebilir seviyede tutulacak
- Klavye ile tüm işlemler yapılabilecek
- Görünür focus halkası olacak
- Durumlar yalnız renk ile anlatılmayacak
- Dokunma hedefleri en az 44 px olacak
- Hareket azaltma tercihi desteklenecek
- Dosya erişimi ve yetki bilgisi kullanıcıya açık ama gereksiz ayrıntısız anlatılacak
- Kritik değişikliklerde geri alma veya onay bulunacak
- Silme yerine arşiv varsayılan olacak

## 10. İlk tasarım yönü

### Önerim: “Editoryal Masa”

Bu yön, Yayın Yolu’nun kâğıt/kitap hissini korur; admin panelini renkli bir SaaS panosuna çevirmeden üretim yoğunluğunu taşır.

- Zemin: kâğıt kremi
- Metin: mürekkep siyahı
- Navigasyon: beyaz/kâğıt yüzey + ince çizgi
- Ana eylem: mor
- Marka/uyarı: mercan kırmızısı
- Bekleyen: hardal/sarı
- Tamamlanan: yeşil
- Başlık: Newsreader
- Veri ve kontrol: DM Sans
- Kart: az ve anlamlı
- Masaüstü: sabit sol menü
- Mobil: alt hızlı navigasyon
- Görsel vurgu: yalnız dashboard üstünde küçük editoryal not/alıntı alanı; çalışma ekranlarında dikkat dağıtmayacak

Bu seçim, kamu sitesinin karakterini korurken panelde gereken yoğunluk ve operasyonel netliği sağlar.

## 11. Tasarımın kodlanma sırası

1. Renk, tipografi, boşluk ve radius token’ları
2. Uygulama kabuğu ve responsive navigasyon
3. Buton, input, chip, badge, modal ve toast
4. Tablo ve liste satırı
5. Proje detay sekmeleri
6. Takvim ve kapasite bileşenleri
7. Dosya sürümü ve kalite kontrol bileşenleri
8. Dashboard
9. Atölye ve Yayın Yolu modülleri
10. Erişilebilirlik, boş/hata/yükleme durumları ve görsel kalite kontrol

## 12. Tasarım kararı

Panelin görsel dili doğrudan şu prensiple ilerleyecek:

> **Kamu sitesindeki sıcak editoryal kimlik + operasyon ekranlarında sakin yoğunluk + her bilgide net sorumluluk ve sonraki adım.**

Bu standartlar onaylanmış bir görsel yön olarak alınacak; sonraki adım bu sistemden dashboard, proje listesi ve proje detayının düşük/orta sadakatli wireframe’lerini çıkarmaktır.

## 13. Bilgi mimarisi: masaüstü çalışma sistemi

Bu ürünün ana modeli “web sayfası” değil, editörün gün boyunca açık tuttuğu bir çalışma masasıdır. Bu nedenle sayfa mantığı yerine çalışma alanı, görev kuyruğu, liste, detay ve sağdaki inceleme paneli mantığı kullanılacak.

### Ana yapı

**5 ana bölüm, 14 görünür iş sekmesi** öneriyorum. Bunun dışındaki alanlar, ilgili sekmenin içinde bağlamsal görünüm olarak açılacak; ana menüye ayrı yük bindirmeyecek.

```text
Editör Bakış
│
├─ Çalışma Masası
│  ├─ Genel Bakış
│  ├─ Görevlerim
│  └─ Takvim
│
├─ İşler ve Müşteriler
│  ├─ Başvurular
│  ├─ Teklifler
│  └─ Projeler
│
├─ Editoryal Operasyon
│  ├─ Dosya Merkezi
│  ├─ Kalite Kontrol
│  ├─ Revizyonlar
│  └─ Editörler
│
├─ Programlar ve İçerik
│  ├─ Atölyeler
│  └─ Yayın Yolu
│
└─ Yönetim
   ├─ Raporlar
   └─ Ayarlar
```

Bu 14 sekmenin içindeki bağlamsal görünümler:

- **Yazarlar:** İşler ve Müşteriler → Projeler içinde kişi/ilişki görünümü
- **Kapasite:** Editoryal Operasyon → Editörler içinde kapasite ve atama görünümü
- **İçerik Takvimi:** Programlar ve İçerik → Yayın Yolu içinde plan görünümü
- **Finans:** Yönetim → Raporlar içinde yetkiye bağlı finans görünümü

Bu yaklaşım, ilk sürümde ana menüyü sade tutar; ihtiyaç ve kullanım sıklığı büyürse bu görünümler ayrı sekmeye yükseltilebilir.

### 1. Çalışma Masası

Editörün her gün açacağı başlangıç alanıdır.

- **Genel Bakış:** ekipte ne oluyor, riskli işler hangileri?
- **Görevlerim:** yalnız o kullanıcıya ait işler ve bekleyen kararlar
- **Takvim:** teslim, toplantı, atölye ve müsaitlik

Bu bölüm tanıtım dashboard’u gibi büyük grafiklerle değil, doğrudan eylem kuyruğuyla açılacak.

### 2. İşler ve Müşteriler

İşin sisteme girdiği ve projeye dönüştüğü bölümdür.

- **Başvurular:** yeni dosya, iletişim, tür, hacim, talep ve ilk değerlendirme
- **Teklifler:** kapsam, fiyat, tarih, sözleşme, onay ve teklif sürümleri
- **Projeler:** devam eden ve arşivlenen tüm eser çalışmaları; proje içinden yazar geçmişi, eserleri, görüşmeler ve teklif kayıtlarına ulaşılır

Başvuru → teklif → proje geçişi kullanıcı tarafından tekrar veri girilmeden yapılacak.

### 3. Editoryal Operasyon

İşi gerçekten üreten mutfak bölümüdür.

- **Dosya Merkezi:** orijinal, çalışma, yazar incelemesi, temiz kopya ve final sürümleri
- **Kalite Kontrol:** hizmet ve uzmanlık alanına göre kontrol listeleri
- **Revizyonlar:** yazar soruları, revizyon turları, kapsam ve teslim sonrası haklar
- **Editörler:** uzmanlık, müsaitlik, iş yükü ve atama; kapasite görünümü bu sekmenin içindedir

Bu bölüm, sistemin en yoğun ve en sık kullanılan bölümü olacak.

### 4. Programlar ve İçerik

Kitap projelerinden farklı iş hatlarını barındırır.

- **Atölyeler:** dönem, grup, oturum, katılımcı, ödev, yoklama ve veli kayıtları
- **Yayın Yolu:** rehber, yayınevi verisi, moderasyon, topluluk işleri ve içerik yayın planı; içerik takvimi bu sekmenin içindedir

Atölyeler ve Yayın Yolu aynı görsel kabuğu kullanır; ancak kendi iş akışları ve yetkileri bulunur.

### 5. Yönetim

Yalnız karar ve sistem yönetimi için ayrılan bölümdür.

- **Raporlar:** teslim performansı, iş yükü, teklif dönüşümü, revizyon ve süreler
- **Ayarlar:** kullanıcı, rol, hizmet, durum, şablon, bildirim ve saklama kuralları

Finans verileri **Raporlar** içinde ayrı bir yetki görünümü olarak tutulur; editörlerin günlük menüsünde görünmez.

Yönetim bölümü günlük editör ekranında baskın görünmeyecek.

## 14. Masaüstü çalışma alanı biçimi

### Üç katmanlı uygulama kabuğu

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ Üst bar: çalışma alanı · global arama · hızlı ekle · bildirim · profil      │
├───────────────┬───────────────────────────────────────────┬────────────────┤
│ Sol menü      │ Ana çalışma alanı                         │ İnceleme paneli │
│               │                                           │                │
│ Bölümler      │ Başlık + bağlam + eylemler                │ Seçili kaydın  │
│ Sekmeler      │ Filtre / görünüm / tablo / takvim         │ özeti, notu,   │
│               │                                           │ geçmişi         │
└───────────────┴───────────────────────────────────────────┴────────────────┘
```

### Sol menü

- Sabit ve daraltılabilir
- Bölüm başlıkları küçük ve sakin
- Aktif sekme mor veya mürekkep zeminle belirgin
- Kırmızı rozet yalnız gerçek bekleyen iş olduğunda görünür
- Kullanıcı menüden ayrılmadan aynı bölümdeki sekmeler arasında geçer

### Üst bar

- Solda mevcut çalışma alanının adı ve kırıntı yolu
- Ortada global arama
- Sağda `+ Yeni`, bildirim, yardım ve kullanıcı menüsü
- Sayfa içinde tekrar eden “geri dön” butonları yerine kırıntı yolu

### Ana çalışma alanı

- Varsayılan hizalama sola
- İçerik genişliği tabloya göre esnek
- Başlık alanı kısa; pazarlama hero alanı yok
- Eylem çubuğu başlıkla aynı hizada
- Liste ve tablolar kart yığınına dönüştürülmeyecek

### İnceleme paneli

- Masaüstünde sağdan açılan 320–380 px panel
- Bir satıra tıklayınca kaydı hızlı inceleme
- Ana sayfadan çıkmadan durum, sorumlu, tarih ve not güncelleme
- Derin düzenleme gerektiğinde tam detay görünümüne geçiş
- Mobilde sağ panel yerine alttan açılan sayfa/çekmece

## 15. Sekme davranışı

Sekmeler yalnız görsel başlık olmayacak; her biri ayrı bir çalışma bağlamı taşıyacak.

- Aktif sekme açıkça işaretli
- Sekmeden çıkarken kaydedilmemiş değişiklik uyarısı
- Proje detayında sekmeler: Özet, Plan, Dosyalar, Görevler, Notlar, Revizyonlar, Geçmiş
- Liste ekranlarında görünüm sekmeleri: Liste, Kanban, Takvim, Arşiv
- Sekme sayısı 7’yi aştığında ikinci seviye “Daha fazla” menüsü
- Kullanıcı son kaldığı sekmeye geri dönebilecek

## 16. Ekran türleri

Panelde her ekranı farklı tasarlamak yerine dört temel ekran türü kullanılacak:

1. **Kuyruk ekranı:** Başvurular, görevler ve revizyonlar
2. **Çalışma ekranı:** Projeler, dosyalar ve kalite kontrol
3. **Planlama ekranı:** Takvim, kapasite ve atölye dönemleri
4. **Kayıt ekranı:** Yazar, editör, teklif ve ayarlar

Bu dört türün kendi tablo, filtre, detay ve boş durum standardı olacak.

## 17. İlk wireframe sırası

Görsel tasarım ve kodlama sırası:

1. Uygulama kabuğu: sol menü + üst bar + inceleme paneli
2. Genel Bakış / Çalışma Masası
3. Projeler kuyruk ekranı
4. Proje detay çalışma ekranı
5. Takvim ve kapasite ekranı
6. Başvurular/teklifler ekranı
7. Dosya ve kalite kontrol ekranı
8. Atölye ve Yayın Yolu modülleri

Önce kabuk ve üç ana ekran oturmadan tüm sekmeleri çizmek gereksiz tekrar üretir.

## 18. Tasarım kararı

Senin önerini temel karar olarak kaydediyorum:

> **Editör Bakış Admin Paneli bir web sayfası gibi değil, masaüstünde sürekli açık duran bir editoryal çalışma sistemi gibi görünecek.**

Bu kararın sonucu:

- Hero alanı yok
- Pazarlama kartları yok
- Sabit uygulama kabuğu var
- Bölümlenmiş sol menü var
- Liste + detay paneli birlikte çalışıyor
- İş akışı ve sonraki adım her ekranda görünür
- Marka renkleri kontrollü, veri yoğunluğu sade

## 19. Yeni operasyon mimarisi için görsel genişleme

Yayın Yolu sayfalarının görsel zenginliği admin paneline birebir taşınmayacak; editoryal iş anlamına çevrilecek. Yeni frontend prototipinde:

- Krem kâğıt zemin: `#F7F5EE`
- Mürekkep metin: `#20231F`
- Kırmızı uyarı/üst bilgi: `#C93632`
- Yeşil tamamlanan/olumlu alan: `#0F7A55`
- Sarı dikkat/öneri: `#FFE066`
- Mor birincil aksiyon: `#5A49D6`
- Beyaz çalışma yüzeyi: `#FFFEFA`

Bu renkler yalnız süs olmayacak; her renk metin ve ikonla birlikte anlam taşıyacak. Hizmet kalemleri proje detayında renkli ama sade bir item rail’i içinde; durum, sahip, bağımlılık ve ilerleme birlikte gösterilecek.

### Frontend prototip sırası

1. Proje detayında çoklu hizmet kalemi seçici
2. Editör takvimi: “Benim ayrıntım / Ekip özeti” görünümü
3. Haftalık plan, blocker ve review yüzü
4. Editörün sahip olduğu atölyeler, öğrenciler ve haftalık yoklama
5. Eserler ve İşler için hızlı filtre, kolay oluşturma ve detay düzeni
6. Renk, rozet, boş durum ve hızlı işlem standardının tüm ekranlara uygulanması

Hizmet kalemleri ana menüye çıkarılmayacak; “Hizmet ekle” panelinde alan → hizmet → kapsam adımlarıyla seçilecek.

Yayın Yolu bu MVP’nin görünür navigasyonundan çıkarılmıştır. Görsel referans olarak kullanılan kamu sayfalarının sarı/mor/kırmızı/krem dili yalnız Eserler, Takvim ve Atölyeler ekranlarının işlevsel durumlarına uyarlanacaktır.

## 20. 16 Aralık 2026 referans sentezi — canlı Editör Bakış dili

Frontend yeniden tasarımında aşağıdaki canlı sayfalar referans kabul edilir:

- `https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kesfet/`
- `https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/`
- `https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/denemeler/`
- `https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/fikir-masasi/`
- `https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/siralama/`
- Aynı ailedeki `/yazar-sesleri/`, `/yayinevleri/`, `/rehber/` ve `/haberler/` yüzleri.

Bu referanslardan alınacak ortak tasarım davranışları:

- Marka cümlesi ve bölüm yönlendirmesiyle başlayan güçlü editoryal hiyerarşi.
- Arama, filtre ve içerik seçkisini aynı yüzeyde tutan keşif ritmi.
- Boş durumun “henüz veri yok” demekle kalmayıp bir sonraki eylemi önermesi.
- Kart, liste, tablo ve çağrı alanlarında canlı renk bloklarının anlam taşıması.
- İçeriğin türünü, süresini, durumunu ve sonraki adımını kısa metadata ile açık etmesi.
- Alt bilgi ve navigasyonda aynı terminolojiyle sürdürülen marka tutarlılığı.

Admin paneline aktarım sınırı: kamu sayfalarının pazarlama/keşif düzeni kopyalanmayacak;
bu ilkeler masaüstü çalışma kabuğunda iş kuyruğu, hizmet rail’i, takvim, atölye planı,
filtre ve güvenli boş/permission/error durumlarını güçlendirmek için kullanılacak.
Renk veya tipografi tek başına dekoratif değil; her renk bir iş durumu, risk, sahiplik
veya sonraki eylem anlamı taşımalıdır.
