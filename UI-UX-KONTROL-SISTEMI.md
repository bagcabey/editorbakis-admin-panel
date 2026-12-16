# Editör Bakış UI/UX kontrol sistemi

Bu belge, prototipe yeni ekran veya özellik eklenirken neyin nereye gireceğini kontrol eden tasarım çalışma sistemidir. Backend içermez; frontend kapsamını, ekran sorumluluğunu ve görsel/işlevsel kabul ölçütünü yönetir.

## 1. MVP’nin tasarım omurgası

MVP yalnız iki günlük operasyonu merkezine alır:

1. **Eserler ve İşler:** Bir eseri aç, hizmet kalemlerini seç, sorumlu editörü gör, görevi ve teslimi takip et.
2. **Atölyeler:** Editörün kendi kohortunu, ders takvimini, öğrencilerini ve haftalık tamamlanmayı yönet.

Destek alanları:

- Çalışma Masası
- Takvim
- Ekip & Yetki
- Ayarlar

Yayın Yolu MVP navigasyonundan çıkarılmıştır. Kamu sitesi yalnızca renk, tipografi, filtre ve içerik ritmi referansıdır.

## 2. Ekran kayıt defteri

Her yeni UI özelliği önce aşağıdaki ekranlardan birine bağlanır. Yeni bir üst menü ancak mevcut ekranların hiçbirinde doğal yeri yoksa açılabilir.

| Rota | Ekran görevi | Ana kullanıcı işi | Birincil eylem |
|---|---|---|---|
| `/` | Çalışma Masası | Bugün neye bakacağım? | İşe git |
| `/isler` | Eserler & İşler | İşleri bul ve filtrele | Yeni iş |
| `/isler/:id` | Proje detay | Hizmet kalemlerini ve ilerlemeyi yönet | Hizmet kalemi ekle |
| `/takvim` | Takvim | Kendi planını düzenle, ekibi güvenli gör | Etkinlik ekle |
| `/atolyeler` | Atölye alanı | Oturum, öğrenci ve haftalık planı yürüt | Yeni program |
| `/ekip` | Ekip & Yetki | Yük ve sahiplik sınırını gör | Editör ekle |
| `/ayarlar` | Sistem ayarları | Katalog ve çalışma kurallarını düzenle | Ayar aç |

## 3. Hizmet yerleştirme kuralı

Hizmetler asla ana menüye tek tek eklenmez.

```text
Eserler & İşler
  └─ Yeni iş / Proje detayı
      └─ Hizmet kalemi ekle
          ├─ Eserler ve editoryal üretim
          ├─ Eğitim ve yazar gelişimi
          └─ Katalogdan seçilen kapsam
```

Bir hizmet kalemi eklenirken arayüz şu dört bilgiyi toplar:

- Hangi alan?
- Hangi hizmet?
- Bu projede kapsamı ne?
- Bu kalemin sorumlusu ve sırası ne?

Bir roman için seçilen dört kalem aynı proje içinde görünür. Her kalem kartında durum, sahip, sıra, ilerleme ve gerekiyorsa review bilgisi bulunur.

## 4. Atölye ekranı yerleşim kuralı

Atölye ekranında takvim üst sırada gelir; öğrenci listesi ve haftalık plan takvimin altında yer alır.

```text
Atölyeler
├─ Sahiplik/gizlilik şeridi
├─ Bu haftanın takvimi
│  ├─ günler
│  ├─ saatler
│  └─ oturum blokları
├─ Bana ait kohortlar
│  ├─ öğrenci durumu
│  └─ oturum bilgisi
└─ Haftalık plan
   ├─ konu
   ├─ ödev
   ├─ geri bildirim
   └─ tamamlandı
```

Atölye tasarımında öğrenci/veli özel bilgisi genel ekip görünümüne taşınmaz. Ekran her zaman “Bu alan yalnızca kohort sahibi editöre aittir” sınırını görünür tutar.

## 5. Eserler & İşler kullanım kuralı

Bu ekranın amacı görsel zenginlik değil, işi hızlı bulmaktır.

- İlk sırada hızlı filtreler: Tümü, Bana ait, Devam eden, Kontrolde, Geciken
- İkinci sırada isteğe bağlı ayrıntılı filtreler
- Tabloda yalnız karar vermek için gereken sütunlar
- Satıra tıklayınca doğrudan proje detayı
- Yeni iş penceresinde hizmet kalemleri çoklu seçilebilir
- İş detayında “Düzenle” ile “Durumu değiştir” ayrı eylemler
- Geciken işler renk + metin + tarih ile gösterilir
- Boş filtre sonucu kullanıcıya bir sonraki eylem verilir

## 6. Görsel dil kontrolü

Referans alınan Yayın Yolu sayfalarındaki güçlü yüzey dili şu şekilde dönüştürülür:

| Referans | Admin karşılığı |
|---|---|
| Sarı keşif yüzeyi | Atölye takvim başlığı, dikkat ve plan alanı |
| Mor çağrı/aksiyon | Yeni iş, hizmet kalemi, etkinlik ve ana eylemler |
| Kırmızı üst şerit | Gecikme, kritik uyarı, bekleyen karar |
| Krem zemin | Günlük çalışma alanı |
| Siyah/koyu metin | Başlık, karar ve ana kayıt bilgisi |
| Filtre çipleri | İş durumu, hizmet türü ve atölye görünümü |
| İçerik kartı | Hizmet kalemi, oturum ve haftalık plan bloğu |

### Renk token’ları

- Krem: `#F7F5EE`
- Mürekkep: `#20231F`
- Mor: `#5A49D6`
- Yeşil: `#0F7A55`
- Sarı: `#FFE066`
- Kırmızı: `#C93632`
- Çalışma yüzeyi: `#FFFEFA`

Renk hiçbir zaman tek başına anlam taşımaz. Her durum metin, ikon veya tarih bilgisiyle birlikte gösterilir.

## 7. Her yeni UI parçası için kontrol formu

Yeni bir ekran/özellik eklemeden önce şu sorular cevaplanır:

1. Bu özellik hangi kullanıcı işini çözüyor?
2. Ekran kayıt defterinde hangi rotaya ait?
3. Ana menüye eklenmesi gerçekten gerekli mi?
4. Kullanıcı bu ekranda neyi okuyabilir, neyi değiştirebilir?
5. Sahiplik sınırı kullanıcıya görsel olarak görünüyor mu?
6. Boş, yükleniyor, hata, yetkisiz ve tamamlandı durumları hazır mı?
7. Mobil/tablet kırılımı tanımlı mı?
8. Renk kullanımı bir anlam taşıyor mu?
9. Birincil eylem tek ve açık mı?
10. Ekran mevcut bir bileşeni tekrar mı üretiyor?

## 8. Kabul testi

Bir UI parçası tamamlandı sayılması için:

- Kullanıcı testinde birincil eylem ilk bakışta anlaşılır.
- Eser/proje ile hizmet kalemi birbirine karışmaz.
- Atölye takviminde gün ve saat bilgisi görünür.
- Editörün kendi alanı ile ekip özeti ayrıdır.
- En az 320 px sağ panel veya mobil alt çekmece davranışı belirlenmiştir.
- Klavye odağı görünürdür.
- Renk kontrastı ve renk dışı durum işareti vardır.
- Hata mesajı ne olduğunu ve sonraki adımı söyler.
- Ekran küçük veri setinde de yoğun veri setinde de dağılmaz.
- Prototipte ilgili rota üzerinden gezilebilir.

## 9. Uygulama sırası

1. Eserler & İşler hızlı filtre ve yeni iş akışı
2. Proje detayında hizmet kalemi seçimi ve ilerleme
3. Atölye haftalık takvimi
4. Atölye öğrenci/yoklama/haftalık plan görünümü
5. Takvimde kişisel ayrıntı ve ekip özeti ayrımı
6. Ekip & Yetki görünümü
7. Boş/hata/yükleniyor/izin durumlarının tüm ekranlara uygulanması
8. Mobil ve erişilebilirlik düzeltmeleri

Bu sıra tamamlanmadan backend veri modeli çıkarılmayacak; çünkü veri modelinin alanları doğrudan doğrulanmış kullanıcı akışlarından türetilmelidir.
