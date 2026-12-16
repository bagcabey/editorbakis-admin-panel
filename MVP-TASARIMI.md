# Editör Bakış Admin Paneli — MVP Tasarımı

**Sürüm:** 0.1 taslak  
**Amaç:** Editörlerin ortak iş listesini, çalışma durumunu ve teslim tarihlerini tek bir masaüstü çalışma sisteminde yönetmesi.

## 1. MVP’nin tek cümlelik amacı

Bir editör panele girdiğinde hangi işlerin kendisine ait olduğunu, ekipte hangi işlerin ilerlediğini, sıradaki teslimleri ve son güncellemeleri birkaç saniye içinde görebilmeli; yeni bir iş açıp sorumlu, durum ve tarih bilgilerini ekipçe görünür hâle getirebilmeli.

## 2. MVP kapsamı

### Dahil

- Güvenli giriş
- Yönetici ve editör kullanıcıları
- Ortak iş/proje tablosu
- İş oluşturma ve düzenleme
- Sorumlu editör ve destek editörleri
- Durum, öncelik ve teslim tarihi takibi
- Aylık ve haftalık takvim
- İş detayında notlar ve aktivite geçmişi
- Arama, filtreleme ve sıralama
- Ekip görünümü
- Uygulama içi güncelleme görünürlüğü
- Arşivleme

### İlk sürüm dışında

- Teklif ve sözleşme yönetimi
- Finans ve ödeme takibi
- Atölye dönemleri, yoklama ve ödev yönetimi — **gated dikey dilim olarak dahil; çocuk verisi/rıza/retention kapıları geçmeden canlıya alınmaz**
- Yayın Yolu moderasyon ve içerik yönetimi
- Gelişmiş dosya sürümleme ve yazar portalı
- Gelişmiş kalite kontrol listeleri
- E-posta, WhatsApp, Zoom ve harici takvim entegrasyonları
- Gelişmiş raporlama ve performans puanları

Bu özellikler silinmiyor; kapsam dışı olanlar sonraki sürümlerin kuyruğunda tutuluyor. Atölyeler ana navigasyonda kalır, ancak güvenlik ve veri koruma kapıları geçmeden gerçek öğrenci/veli operasyonu olarak açılmaz. MVP’nin günlük iş takibi amacını dağıtmamak için hizmetler ana menüye tek tek çıkarılmaz.

## 3. MVP navigasyonu

```text
Editör Bakış
├─ Çalışma Masası       → Genel bakış
├─ İşler                → Ortak iş tablosu
├─ Takvim               → Teslimler ve çalışma planı
├─ Ekip                 → Editörler ve müsaitlik özeti
└─ Ayarlar              → Kullanıcılar ve temel sistem ayarları
```

Proje detay ekranı, ayrı bir menü öğesi değil; **İşler** tablosundan açılan çalışma ekranıdır.

## 4. Temel ekranlar

### 4.1 Giriş

- E-posta ve parola
- Oturum açık tutma seçeneği
- Hatalı girişte açık ve anlaşılır mesaj
- Yetkisi olmayan kullanıcı uygulama verisine erişemez

### 4.2 Çalışma Masası

İstatistik gösteren bir vitrin değil, doğrudan eylem alanıdır.

```text
┌─────────────────────────────────────────────────────────────────────┐
│ Çalışma Masası                 Ara        + Yeni iş   Bildirim  Profil│
├──────────────────┬───────────────────────────────┬──────────────────┤
│ Bana ait işler    │ Yaklaşan teslimler            │ Son güncellemeler │
│  • Devam eden     │ Bugün                         │ Ali işi güncelledi│
│  • Kontrolde      │ Bu hafta                      │ Zeynep atandı     │
│  • Geciken        │ Gelecek hafta                 │ ...              │
├──────────────────┴───────────────────────────────┴──────────────────┤
│ Ekipteki işler: filtrelenebilir kısa liste                           │
└─────────────────────────────────────────────────────────────────────┘
```

Gösterilecek ana bilgiler:

- Bana atanmış işler
- Yaklaşan teslimler
- Geciken işler
- Kontrolde veya revizyonda bekleyen işler
- Ekipteki son değişiklikler

### 4.3 İşler

Ana operasyon ekranı tablo merkezli olacak.

| Alan | İçerik |
|---|---|
| İş | Eser/proje adı ve yazar |
| Hizmet | İlk okuma, redaksiyon, son okuma vb. |
| Sorumlu | Ana editör |
| Durum | Planlandı, devam ediyor, kontrolde vb. |
| Öncelik | Normal, yüksek, acil |
| Teslim | Tarih ve gecikme durumu |
| Güncelleme | Son değişiklik zamanı ve kullanıcı |
| İşlem | Aç, düzenle, arşivle |

Filtreler:

- Sorumlu editör
- Durum
- Hizmet türü
- Öncelik
- Teslim tarihi
- Aktif/arşiv

### 4.4 İş detay ekranı

```text
┌─────────────────────────────────────────────────────────────────────┐
│ İşler / Kayıt adı                         Düzenle   Durumu değiştir  │
├───────────────────────────────────────────────┬─────────────────────┤
│ Kayıt özeti                                   │ İnceleme paneli      │
│                                               │ Sorumlu              │
│ Hizmet · yazar · açıklama                     │ Destek editörleri    │
│                                               │ Başlangıç / teslim   │
│ ┌ Özet ┬ Görevler ┬ Notlar ┬ Geçmiş ┐         │ Öncelik              │
│ │                                           │ Hızlı not ekle        │
│ │ İçerik ve çalışma bilgileri              │                     │
│ │                                           │                     │
│ └───────────────────────────────────────────┴─────────────────────┘
```

İlk sürümde detay ekranı şu bilgileri yönetir:

- İş adı
- Yazar/müşteri adı
- Hizmet türü
- Açıklama
- Sorumlu editör
- Destek editörleri
- Başlangıç ve teslim tarihi
- Durum
- Öncelik
- Notlar
- Aktivite geçmişi

### 4.5 Takvim

- Haftalık ve aylık görünüm
- İş teslim tarihleri
- Çalışma başlangıç tarihleri
- Toplantı veya özel çalışma etkinliği
- Editör filtresi
- Duruma göre renk ayrımı
- Etkinliğe tıklayınca sağ inceleme paneli

MVP’de karmaşık kaynak planlama yapılmayacak; takvim önce teslim ve çalışma görünürlüğünü çözecek.

### 4.6 Ekip

- Editör listesi
- Uzmanlık alanı
- Aktif/pasif durumu
- Üzerindeki aktif iş sayısı
- Yaklaşan teslim sayısı
- Müsaitlik notu

Bu ekran gelişmiş kapasite planlaması değildir; kimin hangi yükte olduğunu hızlıca görme ekranıdır.

### 4.7 Ayarlar

Yalnız yöneticinin göreceği temel ayarlar:

- Kullanıcı ekleme, düzenleme ve pasifleştirme
- Rol atama
- Hizmet türleri
- Durum ve öncelik seçenekleri
- Arşivlenen kayıtlar

## 5. Durum akışı

İlk sürüm için önerilen akış:

```text
Planlandı → Devam ediyor → Kontrolde → Revizyonda → Tamamlandı → Arşiv
```

İş henüz başlamadıysa `Planlandı` durumunda kalır. İptal edilen işler silinmez; ayrı bir `İptal` durumuna alınır ve geçmişte tutulur.

Her durum değişikliğinde şu bilgiler kaydedilir:

- Önceki durum
- Yeni durum
- Değiştiren kullanıcı
- Tarih/saat
- İsteğe bağlı açıklama

## 6. MVP veri varlıkları

```text
Kullanıcı
  └─ Editör profili

İş / Proje
  ├─ Hizmet türü
  ├─ Yazar / müşteri bilgisi
  ├─ Sorumlu editör
  ├─ Destek editörleri
  ├─ Görev tarihleri
  ├─ Notlar
  └─ Aktivite geçmişi

Takvim etkinliği
  └─ İsteğe bağlı iş/proje bağlantısı
```

MVP’de teklif, ödeme, dosya sürümü ve içerik kaydı ayrı veri varlığı olarak kurulmayacak.

## 7. Görsel sistem

### “Editoryal Masa” yönü

- Sabit sol menü
- Üstte çalışma alanı, arama, yeni iş ve bildirimler
- Ortada tablo/takvim gibi asıl çalışma yüzeyi
- Sağda 320–380 px hızlı inceleme paneli
- Pazarlama tipi hero alanı yok
- Kart yığını yerine yoğunluğu kontrollü tablo ve liste
- Mor aktif durum rengi; kırmızı yalnızca gecikme ve gerçek uyarılar için
- Başlıklarda `Newsreader`, arayüzde `DM Sans`
- Masaüstü öncelikli; mobilde alt navigasyon ve alttan açılan detay paneli

## 8. MVP kabul ölçütleri

- Yönetici kullanıcı ekleyip rol atayabiliyor.
- Editör giriş yaptıktan sonra kendisine ait işleri görebiliyor.
- Yeni iş oluşturulup sorumlu ve teslim tarihi atanabiliyor.
- İş durumu değiştirildiğinde ekipteki diğer kullanıcılar güncel durumu görebiliyor.
- Aynı iş hem tablo hem takvim görünümünde tutarlı görünüyor.
- Değişiklik geçmişinde kim, neyi ve ne zaman değiştirdiği görülebiliyor.
- Arşivlenen iş aktif listeden ayrılıyor ancak kaybolmuyor.
- Yetkisiz kullanıcı yönetici ekranlarına erişemiyor.
- Boş, hata, yükleniyor ve kaydedilmemiş değişiklik durumları tanımlı.

## 9. Kontrol edilmesi gereken kararlar

Bu taslağı kontrol ederken özellikle şu noktalar kesinleştirilmeli:

1. `İş / Proje` tek kayıt olarak kullanılmalı mı, yoksa bir işin altında ayrı proje yapısı gerekli mi?
2. Yazar ve müşteri bilgisi MVP’de ayrı kayıt mı, yoksa iş içinde metin alanı mı olmalı?
3. Destek editörü ataması ilk sürümde gerçekten gerekli mi?
4. Takvimde toplantı ve müsaitlik etkinlikleri bulunmalı mı?
5. Dosya yükleme ilk sürüme girmeli mi, yoksa dosya yönetimi sonraki sürümde mi başlamalı?
6. Başlangıçtaki gerçek durum adları bu akışla aynı mı?

Bu kararlar netleştiğinde doğrudan veri modeli, ekran wireframe’i ve proje kurulumuna geçilebilir.

## 10. Güncel frontend inceleme sürümü

Kullanıcının tasarımı gezerek kontrol edebilmesi için frontend prototipinde MVP çekirdeğinin yanında Atölyeler operasyon yüzü görünür durumdadır:

- **Atölyeler:** editör sahibi kohort, öğrenci listesi, haftalık plan ve tamamlanma görünümü

Atölyeler ekranı şu an tasarım ve örnek veri içerir; gerçek çocuk/veli operasyonu için ayrı dikey dilim, policy ve retention kapıları geçilmelidir. Hizmet kataloğu, iş oluşturma penceresinde yalnız editoryal alan için çoklu seçim olarak görünür; eğitim hizmetleri kendi program akışından oluşturulur ve hizmetler ana menüye ayrı ayrı çıkarılmaz.

Güncel frontend navigasyonu:

`Çalışma Masası → Eserler & İşler → Takvim → Atölyeler → Ekip & Yetki → Ayarlar`

İş detayında temel tasarım modeli:

`Eser/Proje → seçilmiş hizmet kalemleri → editör görevleri → haftalık plan → review/tamamlandı`

Yayın Yolu bu MVP navigasyonundan çıkarıldı. Kamu platformu için gerekli içerik/moderasyon operasyonu ileriki fazda ayrı bir alan olarak değerlendirilecek; mevcut editörlerin günlük iş akışına dahil edilmeyecek.
