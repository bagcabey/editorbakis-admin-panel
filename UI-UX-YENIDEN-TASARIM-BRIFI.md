# Editör Bakış Admin Paneli — UI/UX Yeniden Tasarım Brifi

**Rol:** UI/UX lideri tasarım paketi  
**Kapsam:** Tüm admin paneli  
**Durum:** Uygulamaya geçmeden önce onaylanacak görsel ve etkileşim sözleşmesi  
**Tarih:** 17 Aralık 2026

## 1. Karar özeti

Paneli mevcut kart ve menü yığını olarak değil, editörün bütün gün açık tuttuğu bir
**çalışma istasyonu** olarak yeniden kuruyoruz.

Yeni yönün adı: **Mürekkep Masası**.

Bu yönün üç kararı var:

1. **Sol menü bir sayfa listesi değil, çalışma alanı gezgini olacak.** Ana bölümler
   kısa kalacak; alt görünümler açılır kapanır olacak; menü kendi içinde kayacak.
2. **Ana içerik liste ve karar yüzeyi olacak.** Büyük dekoratif kartlar yerine işler,
   teslimler, oturumlar ve karar bekleyen kayıtlar önceliklendirilecek.
3. **Renk anlam taşıyacak.** Sarı bütün ekranı boyamayacak; mor aktif çalışma alanı,
   mercan marka/kritik durum, hardal bekleyen iş, yeşil tamamlanan iş, mavi salt
   okunur görünüm için kullanılacak.

Yayın Yolu bu ürünün menüsüne ve bilgi mimarisine alınmayacak. Kamu sitesinin marka
karakteri yalnız logo, tipografi ve kâğıt/mürekkep duygusunda referans olacak.

## 2. Mevcut repo incelemesi: tasarım neden kırık görünüyor?

İnceleme kapsamı:

- `backend/src/app/workspace-app.tsx`
- `backend/src/app/globals.css`
- `backend/src/app/icons.tsx`
- `backend/public/brand/editor-bakis-logo.svg`
- `backend/tests/design-system.contract.test.mjs`
- `backend/tests/design-assets.contract.test.mjs`
- `backend/QA-UI-REPORT.md`

### Doğrulanmış yapısal sorunlar

| Öncelik | Bulgumuz | Kullanıcı etkisi | Tasarım kararı |
|---|---|---|---|
| P0 | `EnhancedShell` beş grupta çok sayıda görünümü doğrudan basıyor; sol menüde `.sidebar-groups` ve `.sidebar-group` için CSS yok. | Menü ekran yüksekliğini aşıyor, alt bölümlere erişim ve kaydırma güvenilir değil. | Sidebar üç bölgeye ayrılacak: marka, kaydırılabilir gezgin, sabit kullanıcı alanı. |
| P0 | `.tab-list` CSS’i yok. | İş/atölye detay sekmeleri ham tarayıcı butonlarına düşüyor. | Sekmeler yatay kaydırılabilen tek bir tab bileşeni olacak. |
| P0 | `.calendar-board`, `.calendar-controls`, `.event-controls` CSS’i yok. | Takvim görünümü listeye dönüşüyor; Ay/Hafta/Gün kontrolleri ham görünüyor. | Takvim için ayrı görünüm çubuğu, grid/agenda düzeni ve sabit eylem alanı tanımlanacak. |
| P0 | `.work-filters` ve `.filter-active` CSS’i yok. | Filtreler biçimsiz input/button olarak görünür; aktif filtre anlaşılmaz. | Arama + filtre çubuğu bileşen sözleşmesine alınacak. |
| P1 | Aynı `.panel` ve `.card` ağırlığı dashboard, liste, detay ve formlarda tekrar ediyor. | Her şey aynı önemde görünür; kullanıcı karar sırasını okuyamaz. | Yüzey hiyerarşisi üç seviyeye indirilecek: çalışma yüzeyi, bölümlendirici, yükseltilmiş drawer. |
| P1 | Büyük başlıklar ve eyebrow etiketleri her ekranda aynı ritimde kullanılıyor. | İçerik operasyon ekranından pazarlama sayfasına benziyor. | Başlık yalnız sayfanın işini anlatacak; bağlam etiketi sınırlı kullanılacak. |
| P1 | `workTabs` içinde `audit` tipi var ancak görünür sekme listesine eklenmemiş; atölye audit/feedback alanları da bağlı değil. | Kullanıcı erişemediği veya boş kalan sekmeler görürse güven kaybeder. | Yalnız gerçekten bağlı sekme gösterilecek; hazırlık alanları “yakında” gibi sahte görünmeyecek. |
| P1 | `DATABASE_MIGRATION_REQUIRED` uyarısı geniş ekranlarda ana içeriğin üstünde tekrar ediyor. | Tasarım hatası gibi algılanan kalıcı kırmızı blok, görev ekranını bastırıyor. | Sistem uyarısı üstte ince durum şeridi olacak; yalnız yöneticinin çözebileceği adım ve bağlantı gösterilecek. |
| P1 | Atölye kartı `role="button"` iken içinde ayrıca buton taşıyor. | Klavye ve ekran okuyucu etkileşimi karışabilir. | Kart tıklanabilir yüzey veya ayrı “Detayı aç” eylemi olacak; ikisi aynı anda olmayacak. |
| P2 | Fontlar uzak Google Fonts import’una bağlı. | Ağ gecikmesinde başlık ve ölçüler sıçrayabilir. | Fallback metrikleri ve font yüklenmeden önce bozulmayan ölçüler belirlenecek. |
| P2 | Tasarım contract testi token varlığını kontrol ediyor; eksik komponent stillerini kontrol etmiyor. | Token mevcut olsa bile ekran ham kalabiliyor. | Contract testleri bileşen seçicilerini ve responsive kabuk davranışını da doğrulayacak. |

Bu brif, bu bulguları tek tek yamamak yerine ortak bir görsel sistem altında çözer.

## 3. Görsel yön: Mürekkep Masası

### Duygu

Editör Bakış’ın dünyası bir yazılım satış panosu değil; metin, takvim, sorumluluk ve
insan ilişkilerinin birlikte yürüdüğü bir editoryal masa. Görsel dil:

- kâğıt yüzeyi ve mürekkep metni,
- dergi/kitap hissi veren ölçülü başlıklar,
- operasyon için net çizgiler,
- renkli ama renk cümbüşü olmayan durum kodları,
- uzun süreli kullanımda gözü yormayan açık ana çalışma alanı.

### Bilinçli olarak bırakılanlar

- Her kutuya ayrı gölge
- Her başlığın üstüne büyük harfli etiket
- Her aksiyona ok işareti
- Her kaydı büyük renkli karta çevirme
- Sarıyı ana yüzey olarak sürekli kullanma
- Sadece renkle durum anlatma

### Tek karakteristik imza

Panelin akılda kalan tek görsel hareketi, aktif çalışma alanını belirleyen **ince
mercan çizgi + mor çalışma başlığı** olacak. Büyük gradient, parlayan cursor veya
dekoratif orbit kullanılmayacak; dikkat operasyon kaydında kalacak.

## 4. Bilgi mimarisi ve yeni navigasyon

Ana menüde en fazla beş çalışma alanı ve iki sabit yardımcı alanı görünür olacak.
Detaylar grup içinde açılıp kapanacak; gezinti paneli kendi başına kayacak.

```text
Editör Bakış                         [çalışma alanı]
────────────────────────────────────────────────
⌕  Her yerde ara                 ⌘K

ÇALIŞMA
  ■ Masa
  ▾ İşler                         4 alt görünüm
      Tüm işler
      Bana ait
      Yazarlar
      Görevler
  ▾ Takvim
      Takvimim
      Ortak görünüm
      Teslim & onay
  ▾ Atölyeler
      Programlar
      Oturumlar
  ▾ İletişim
      Mesajlar · Duyurular · Yardım

YÖNETİM · yalnızca CEO / baş editör yetkisine göre
  Ekip & yetki
  Raporlar
  Denetim merkezi

KİŞİSEL
  Profilim · Kazançlar · İzin · Belgeler
  Bildirimler · Ayarlar

────────────────────────────────────────────────
  [avatar] Ömer Bağçabaşı   CEO       ›
  Oturumu kapat
```

### Menü davranışı

- Sidebar `height: 100dvh` olur.
- Marka ve kişisel hesap bölgesi sabit kalır.
- Ortadaki gezinti alanı `min-height: 0` ve `overflow-y: auto` ile bağımsız kayar.
- Aktif grup açık kalır; kullanıcı başka bir gruba geçince önceki grup kapanabilir,
  tercih local state’te korunur.
- Menüdeki tüm metinler görünür kalır; yalnız dar ekranda ikon-only moda geçiş
  yapılabilir. İkon-only modda tooltip ve `aria-label` zorunludur.
- Mobilde sidebar sayfanın üstünde kalmaz; hamburger ile açılan tam yükseklikli
  drawer olur. Alt navigasyon yalnız Masa, İşler, Takvim, Atölyeler ve Daha fazla
  kısayollarını taşır.

### Yetki görünürlüğü

- CEO ve baş editörün yönetim alanları görünür; editörün yetkisi olmayan alanlar
  menüde gizlenir veya salt okunur olarak açıkça işaretlenir.
- Salt okunur alan “Ekip görünümü” etiketi taşır; düzenleme butonu hiç render edilmez.
- Kendi alanı “Benim alanım” olarak gösterilir; sahiplik metni her kayıtta tekrar
  edilmez, başlık yanında küçük sahiplik badge’i yeterlidir.

## 5. Uygulama kabuğu ve layout sistemi

### Ölçüler

- Sidebar: 272 px; dar masaüstü: 232 px.
- Topbar: 64 px; sistem uyarısı varsa üstünde 36 px durum şeridi.
- İçerik alanı: `min(100% - 48px, 1440px)`.
- İçerik yatay boşluğu: geniş ekran 40 px, orta ekran 28 px, mobil 16 px.
- Liste ve tablo satır yüksekliği: 64–72 px.
- Sağ detay drawer’ı: 440 px; küçük ekranda 100% genişlik.
- Dokunma hedefi: minimum 44 px.

### Masaüstü iskeleti

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ Sistem durumu / migration uyarısı (gerekiyorsa, ince şerit)              │
├───────────────┬──────────────────────────────────────────────────────────┤
│               │  Editör Bakış / İşler       Ara  + Yeni  Bildirim Profil │
│   SIDEBAR     ├──────────────────────────────────────────────────────────┤
│  kaydırılır   │                                                          │
│               │  Sayfa başlığı                 [ana eylem]                │
│  gruplar      │  kısa açıklama                                            │
│  + alt menü   │                                                          │
│               │  filtre / görünüm / tarih çubuğu                         │
│               │                                                          │
│  hesap sabit  │  ana çalışma yüzeyi                                      │
│               │  tablo · agenda · kart · form                            │
└───────────────┴──────────────────────────────────────────────────────────┘
```

### Detay açılışı

Liste ekranından kayda tıklandığında yeni sayfaya savrulmak yerine URL’ye bağlı
drawer açılır. Drawer kapanınca liste filtresi ve scroll konumu korunur.

```text
┌──────────────────────────── liste ───────────────────┬──── detay ────────┐
│ Arama  Filtreler                                     │ İş adı        ×  │
│                                                      │ sahiplik badge  │
│  Eser     Hizmet   Sorumlu   Durum   Teslim          │ ---------------- │
│  ...      ...      ...       ...     ...             │ Özet             │
│  ...      ...      ...       ...     ...             │ Hizmet kapsamı   │
│                                                      │ Sonraki adım     │
│                                                      │ Geçmiş           │
│                                                      │                  │
│                                                      │ [Kaydet]         │
└──────────────────────────────────────────────────────┴───────────────────┘
```

## 6. Renk token paketi

Renkler doğrudan bileşene yazılmayacak; aşağıdaki anlam token’ları üzerinden
kullanılacak. Mevcut sarı ve morun her yüzeye yayılması bırakılacak.

### Temel palet

| Token | Hex | Rol |
|---|---|---|
| `ink-950` | `#241B28` | Ana metin, güçlü başlık |
| `ink-800` | `#3D2B40` | Sidebar zemini, koyu yüzey |
| `ink-600` | `#684E69` | İkincil başlık, bağlantı |
| `paper-50` | `#F8F6F0` | Uygulama arka planı |
| `paper-0` | `#FFFDF9` | Panel ve drawer yüzeyi |
| `line-200` | `#DDD8CF` | Çizgi, tablo ayırıcı |
| `line-300` | `#C9C1B7` | Hover/aktif olmayan kontrol sınırı |
| `coral-600` | `#C8312B` | Marka imzası, kritik uyarı |
| `coral-100` | `#F7DFDB` | Kritik uyarı yüzeyi |
| `plum-600` | `#653C60` | Birincil eylem, aktif çalışma |
| `plum-100` | `#EEE3ED` | Aktif sekme, seçili yumuşak yüzey |
| `amber-500` | `#D59B28` | Bekleyen, dikkat |
| `amber-100` | `#FFF1C7` | Bekleyen yüzey |
| `mint-600` | `#2F743F` | Tamamlandı, güvenli |
| `mint-100` | `#E2F0E4` | Tamamlandı yüzeyi |
| `sky-600` | `#2D6872` | Salt okunur, ekip görünümü |
| `sky-100` | `#E1F0F2` | Salt okunur yüzey |

### Anlam sözleşmesi

| Durum | Yüzey | Metin/ikon | Ek anlatım |
|---|---|---|---|
| Planlandı | `plum-100` | `plum-600` | “Planlandı” badge’i |
| Çalışılıyor | `amber-100` | `amber-500` koyu metin | ilerleme yüzdesi |
| Yanıt bekliyor | `sky-100` | `sky-600` | bekleyen kişi/alan |
| Kontrolde | açık turuncu | koyu turuncu | kontrol sahibi |
| Tamamlandı | `mint-100` | `mint-600` | tamamlanma tarihi |
| Gecikti / kritik | `coral-100` | `coral-600` | neden + sonraki adım |
| Salt okunur | `sky-100` | `sky-600` | kilit ikonu + metin |

Renk tek başına hiçbir kararın taşıyıcısı olmayacak. Badge metni, ikon veya yardımcı
metin her zaman eşlik edecek.

## 7. Typography token paketi

Mevcut `Newsreader + DM Sans` birlikteliği korunacak; sorun font değil, kullanım
ritmi. Başlık fontu yalnız hiyerarşi kuracak, her metni editoryal gösteriye
çevirmeyecek.

| Token | Değer | Kullanım |
|---|---|---|
| `font-display` | `Newsreader, Georgia, serif` | sayfa ve bölüm başlıkları |
| `font-ui` | `DM Sans, Arial, sans-serif` | formlar, butonlar, navigasyon |
| `font-data` | `DM Mono, ui-monospace, monospace` | tarih, sürüm, kısa ID; sınırlı |
| `display-xl` | 44/48, 500 | yalnız çalışma alanı başlığı |
| `display-lg` | 34/40, 500 | detay başlığı |
| `heading-md` | 22/28, 600 | panel ve bölüm başlığı |
| `body-lg` | 16/24, 400 | açıklama ve yardım |
| `body` | 14/20, 400 | ana arayüz metni |
| `label` | 12/16, 600 | alan etiketi, eylem |
| `meta` | 12/17, 400 | tarih, kişi, ek bilgi |

Başlıklar sentence case olacak. Büyük harfli eyebrow yalnız navigasyon bölümü veya
çok kısa bağlam için kullanılacak; her panelin üstüne tekrarlanmayacak.

## 8. Layout ve yüzey token paketi

### Spacing

`4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64`

- Form alanı iç boşluğu: 12 px dikey, 14 px yatay
- Liste satırı: 16 px dikey, 20 px yatay
- Panel içi: 24 px; yoğun tablo: 0 + satır iç boşluğu
- Ana bölüm aralığı: 32 px
- Drawer içi: 28 px

### Radius

- `radius-sm: 6px` — input, küçük kontrol
- `radius-md: 10px` — buton, liste seçimi
- `radius-lg: 14px` — panel, drawer bölümü
- `radius-pill: 999px` — yalnız durum badge’i ve avatar

### Border ve elevation

- Varsayılan yüzey: 1 px `line-200`, gölgesiz.
- Hover: çizgi `line-300`, yüzey `paper-0`.
- Aktif: 2 px `plum-600` veya sol 3 px `coral-600`; ikisi aynı anda kullanılmaz.
- Drawer/modal: `0 24px 60px rgba(36,27,40,.18)`.
- Dashboard kartlarında aynı gölge tekrarlanmayacak.

## 9. Bileşen sözleşmeleri

### Sidebar

- `brand-lockup`: gerçek `/brand/editor-bakis-logo.svg`; metinle yeniden çizilmiş
  “eb” logosu kullanılmayacak.
- `nav-group`: başlık + aç/kapa kontrolü.
- `nav-item`: minimum 44 px, aktif durumda sol mercan çizgi + yumuşak mor yüzey.
- `account-dock`: avatar, ad, rol ve hesap menüsü.
- `sidebar-scroll`: bağımsız scrollbar; scrollbar görünümü düşük kontrastlı fakat
  klavye ile erişilebilir.

### Topbar

- Sol: breadcrumb ve mevcut çalışma alanı.
- Orta: geniş ekranda global arama; dar ekranda ikon.
- Sağ: `+ Yeni`, bildirim, profil.
- Profil butonunun yanında ayrı “Profilim” düğmesi tekrarlanmayacak.

### Button

- Primary: tek ana eylem; mor zemin, 44 px yükseklik.
- Secondary: kâğıt yüzey, çizgi.
- Tertiary: metin eylemi; satır içinde.
- Destructive: yalnız iptal/silme/askıya alma gibi gerçek riskli işlemler.
- Fiil kullan: `İşi oluştur`, `Planı kaydet`, `Davet gönder`.

### Status badge

Pill yalnız kısa durum için kullanılacak. Uzun açıklama pill içine sığdırılmayacak;
ayrıntı aynı satırın meta alanında yer alacak.

### Tab bar

- Drawer veya detay üstünde yer alır.
- Aktif tab mor metin + altta 2 px çizgi.
- Tablar yatay taşarsa kayar; satır kırılmaz.
- Bağlı olmayan sekme render edilmez.

### Table/list

- İlk sütun kimlik ve tıklanabilir ana bilgi.
- Sorumlu hücresinde avatar + isim.
- Durum badge’inden sonra açıklama değil, eylem gelir.
- İlk sütun mobilde sabit kalır; diğer sütunlar yatay kayar.
- Tablo başlığı sticky olabilir; sayfa başlığı değil tablo içinde kalır.

### Form

- Bir form tek kararı çözer.
- Zorunlu alanlar yıldızla değil, “zorunlu” yardımcı metniyle anlaşılır.
- Hata alanın hemen altında görünür; üstte yalnız özet verilir.
- Kaydetme sırasında buton metni `Kaydediliyor…`, başarıda `Kaydedildi` olur.
- Form uzunluğu 6–8 alandan fazlaysa bölümlere ayrılır.

### Empty/error/loading

- Boş durum: neden + ilk eylem.
- Yükleniyor: içerik şekli korunur; dev bir “yükleniyor” ekranı kullanılmaz.
- Yetki yok: neden + kimden erişim isteneceği.
- Sunucu/migration: sayfanın içine kırmızı blok olarak değil, eyleme bağlanan durum
  şeridi olarak gösterilir.

## 10. Ana ekran wireframe’leri

### 10.1 Çalışma masası

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ Masa / ortak çalışma alanı                    + Yeni   Bildirim  Ömer ▾  │
├──────────────────────────────────────────────────────────────────────────┤
│ Günün masası                                      [Takvimime git]         │
│ Çarşamba · 17 Aralık 2026                         [İş oluştur]           │
│                                                                          │
│ ┌─ Karar bekleyenler ─────────────────────┐ ┌─ Bugünün ritmi ───────────┐ │
│ │ 3 kayıt eylem bekliyor                  │ │ 10:00  Kediler · revizyon │ │
│ │                                        │ │ 14:00  Atölye · Hafta 2  │ │
│ │  ○ QA kontrolü       Baş editör     Aç │ │ 16:30  Mola / uygunluk   │ │
│ │  ○ Yazar yanıtı      Meliha         Aç │ │                           │ │
│ │  ○ Teslim tarihi     19 Ara         Aç │ │ [Haftayı görüntüle]      │ │
│ └────────────────────────────────────────┘ └─────────────────────────────┘ │
│                                                                          │
│ ┌─ Bana ait işler ──────────────────────────────────────────────────────┐ │
│ │ Eser / hizmet             Durum       Teslim       İlerleme   Sonraki │ │
│ │ Kediler · redaksiyon      Çalışılıyor 19 Ara       62%        Aç       │ │
│ │ Roman testi · akış        Kontrolde   22 Ara       34%        Aç       │ │
│ └───────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────┘
```

### 10.2 Görevler

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ Görevler                                  [Arama...] [Filtre] [Yeni görev] │
│ İşlerin içindeki sonraki adımı burada yürüt.                              │
├──────────────────────────────────────────────────────────────────────────┤
│ Bana ait 12   Bu hafta 5   Geciken 1       [Liste] [Grupla ▾]             │
├──────────────────────────────────────────────────────────────────────────┤
│ ▾ Bugün · 17 Aralık                                                     │
│   □ Kediler / gelişim editörlüğü      Çalışılıyor   bugün   [Durum ▾]    │
│   □ Atölye / Hafta 2 planı             Planlandı     bugün   [Aç]         │
│                                                                          │
│ ▾ Bekleyen yanıt                                                           │
│   ! Roman testi / yazar sorusu         Yanıt bekliyor  19 Ara [Yanıtı aç] │
└──────────────────────────────────────────────────────────────────────────┘
```

Screenshot 1’deki kırmızı migration mesajı burada sayfanın ana içeriğini bölmeyecek;
üstteki sistem şeridinde `Veritabanı güncellemesi bekliyor · Yönetim merkezini aç`
şeklinde yer alacak.

### 10.3 Takvim

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ Takvimim                         < Aralık 2026 >     [Ay] [Hafta] [Agenda] │
│ Kendi etkinliklerini düzenle; ekip ritmini salt okunur izle.              │
├──────────────────────────────────────────────────────────────────────────┤
│ [Benim takvimim] [Ekip özeti] [Atölye oturumları]       [+ Etkinlik ekle] │
├──────────────────────────────────────────────────────────────────────────┤
│ Pzt 14      Sal 15      Çar 16      Per 17      Cum 18                    │
│ ───────     ───────     ───────     ───────     ───────                   │
│ 10:00       13:00       10:00       14:00       11:00                     │
│ [iş bloğu]              [atölye]    [teslim]                              │
│                                                                          │
│ Renk anahtarı: iş bloğu · atölye · teslim · ekip özeti                   │
└──────────────────────────────────────────────────────────────────────────┘
```

Varsayılan görünüm Ay değil, kullanıcının işini daha hızlı okuyacağı Agenda/Hafta
olacak. Screenshot 3’teki yığılmış uzun liste, yalnız Agenda görünümünün bir parçası
olarak düzenli satırlara dönüştürülecek.

### 10.4 Eserler & işler

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ Eserler & işler                                  [+ Yeni iş]              │
│ Her eser, seçtiğin hizmet kapsamıyla birlikte ilerler.                    │
├──────────────────────────────────────────────────────────────────────────┤
│ [Eser, yazar veya hizmet ara...]  [Sorumlu ▾] [Durum ▾] [Teslim ▾]        │
│ 24 kayıt · 3 filtre açık                 [Tümü] [Bana ait] [Geciken]      │
├──────────────────────────────────────────────────────────────────────────┤
│ ESER                 HİZMETLER       SORUMLU       DURUM       TESLİM     │
│ Kediler              3 kalem         Ömer          Çalışıyor   19 Ara     │
│ Roman testi          Akış · Red.     Meliha        Kontrolde    22 Ara     │
│                                                                          │
│ (Satıra tıkla → detay drawer; başkasının satırında yalnız Oku görünür.)   │
└──────────────────────────────────────────────────────────────────────────┘
```

### 10.5 İş detay drawer’ı

```text
┌──────────────────────────────┬───────────────────────────────────────────┐
│ İş listesi                   │ Kediler                              ×  │
│                              │ Ömer · Roman · 3 hizmet                  │
│                              │ [Benim alanım] [Çalışıyor ▾]              │
│                              ├───────────────────────────────────────────┤
│                              │ Genel  Hizmet  Operasyon  Dosya  Kalite  │
│                              │ Revizyon  Teslim                         │
│                              ├───────────────────────────────────────────┤
│                              │ Sonraki adım                             │
│                              │ Redaksiyon kontrol listesini tamamla     │
│                              │                                           │
│                              │ Hizmet kapsamı                           │
│                              │ ✓ Geliştirici editörlük                  │
│                              │ ✓ Redaksiyon                             │
│                              │ ○ Akış düzenleme                         │
│                              │                                           │
│                              │ [Değişiklikleri kaydet]                  │
└──────────────────────────────┴───────────────────────────────────────────┘
```

### 10.6 Atölyeler

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ Atölyeler                                      [+ Atölye oluştur]          │
│ Program, oturum, öğrenci ve haftalık planı tek kayıtta yönet.             │
├──────────────────────────────────────────────────────────────────────────┤
│ [Benim programlarım] [Ekip programları] [Aktif] [Arşiv]                  │
├──────────────────────────────────────────────────────────────────────────┤
│ PROGRAM              SAHİP       SONRAKİ OTURUM   DOLULUK   DURUM        │
│ Ocak yetişkin grubu  Ömer        5 Oca · 20:00    2/5       Planlandı    │
│ Çocuk atölyesi       Meliha      8 Oca · 17:00    4/6       Aktif        │
└──────────────────────────────────────────────────────────────────────────┘
```

Atölye detayında öğrenci/veli ayrıntısı yalnız sahibin sekmelerinde açılır. Başka
editörün ekranında program, oturum ritmi, kapasite, haftası ve olay özeti görünür;
özel öğrenci verisi görünmez.

### 10.7 Ekip & yetki

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ Ekip & yetki                              [+ Editör davet et]             │
│ Ortak ritmi gör; üyelik ve rolü yetkine göre yönet.                       │
├──────────────────────────────────────────────────────────────────────────┤
│ [Üyeler] [Davetler] [Kapasite] [Yetki geçmişi]                            │
├──────────────────────────────────────────────────────────────────────────┤
│ ÜYE                  ROL             DURUM       İŞ   ATÖLYE   İŞLEMLER   │
│ Ömer Bağçabaşı       CEO             Etkin       2     1        —          │
│ Meliha H.            Editör          Davetli     —     —        Rol ▾      │
│                                                                          │
│ Yetki notu: Her editör kendi iş, takvim ve atölyesini düzenler.             │
│ Ekip görünümü; yazar, öğrenci ve özel not ayrıntılarını açmaz.             │
└──────────────────────────────────────────────────────────────────────────┘
```

## 11. Responsive davranış

| Viewport | Davranış |
|---|---|
| 1440×900 | Sidebar açık, liste + drawer yan yana, tablo tam sütunlu |
| 1280×720 | Sidebar daraltılabilir, içerik minimum 24 px, drawer 400 px |
| 1024×768 | Sidebar 232 px, detay drawer üst katman, tablo yatay kayar |
| 768 px | Sidebar kapalı drawer, tek sütun içerik, filtreler satır kırar |
| 390 px | Mobil topbar, 5 kısayollu bottom nav, detay tam ekran, formlar tek sütun |

Mobilde sol menünün ekran yüksekliğini aşması kabul edilemez. Menü açıldığında
`overflow-y: auto` ve `overscroll-behavior: contain` ile sayfanın altındaki içeriği
kilitlemeden kendi içinde kaymalıdır.

## 12. Erişilebilirlik ve etkileşim sözleşmesi

- Tüm nav item, tab, select, drawer close ve satır aksiyonları klavye ile erişilir.
- Aktif görünüm `aria-current="page"`; tab sistemi gerçek `role=tablist/tab/tabpanel`
  ilişkisini korur.
- Renk kontrastı metin ve durumlarda WCAG AA hedefiyle kontrol edilir.
- Hover, focus ve active birbirinden ayrılır; focus yalnız outline/box-shadow ile
  görünür kalır.
- Kartın tamamı etkileşimli ise içinde ikinci tıklanabilir buton bulunmaz.
- Toast yalnız sonucu bildirir; kritik hata sayfada kalır.
- `prefers-reduced-motion` korunur; hover’da kartı zıplatma kaldırılır.
- Ekran okuyucu için “salt okunur”, “sahibi sensin”, “düzenleme kapalı” gibi yetki
  bilgileri görsel badge’e ek olarak metinsel bulunur.

## 13. Uygulama sırası

Kod yazımına geçildiğinde sıra şu olacak:

1. **Foundation:** token’lar, font yükleme stratejisi, focus, z-index ve responsive
   kabuk ölçüleri.
2. **Shell:** gerçek logo, kaydırılabilir sidebar, topbar, mobil drawer ve hesap dock.
3. **Primitives:** button, input, select, tab, badge, list row, table, drawer,
   banner, empty/error/loading.
4. **High-use views:** Görevler, Takvimim, Eserler & işler.
5. **Detail flows:** iş drawer’ı, atölye drawer’ı, ekip & yetki.
6. **Secondary views:** mesajlar, duyurular, raporlar, belgeler, izin, profil,
   bildirimler, ayarlar.
7. **QA:** tüm durumlar, keyboard, responsive, overflow, ownership ve screenshot
   karşılaştırması.

Bu sırada backend sözleşmeleri değiştirilmez. Gerçekte bağlı olmayan bir sekme,
tasarımda tamamlanmış gibi gösterilmez.

## 14. Görsel kalite kapısı

Her ekran aşağıdaki kapıdan geçmeden “tasarım tamamlandı” sayılmayacak:

### Kabuk

- 320 px yükseklikte menüde alt öğelere erişiliyor.
- Sidebar kayması içerik kaymasını etkilemiyor.
- Logo SVG gerçek marka asset’i olarak yükleniyor.
- Aktif menü ve mevcut route tek bir biçimde gösteriliyor.

### İçerik

- Ham tarayıcı input/select/button görünümü yok.
- Başlık, ana eylem ve sonraki adım ilk bakışta ayrılıyor.
- Boş, yükleniyor, hata ve yetki yok durumları ayrı tasarlanmış.
- Tablo 1024 px’de taşmayı kırmadan yönetiyor.
- Drawer açılıp kapanınca liste filtresi korunuyor.

### Yetki

- Sahip olmayan kullanıcıda düzenleme eylemi render edilmiyor.
- Ortak görünürlükte PII, öğrenci ayrıntısı ve özel notlar gösterilmiyor.
- CEO işlemleri ayrı ve açık bir yönetim yüzeyinde.

### Erişilebilirlik

- Klavye focus kaybolmuyor.
- Tab ve drawer aria bağlantıları doğru.
- Renk dışı durum işareti var.
- Mobil dokunma hedefleri 44 px’den küçük değil.

## 15. Risk listesi

| ID | Risk | Olasılık | Etki | Önlem |
|---|---|---:|---:|---|
| R-01 | Eksik CSS seçicileri ekranları ham tarayıcı görünümüne düşürüyor. | Yüksek | Yüksek | Foundation aşamasında komponent envanteri + contract test. |
| R-02 | Sidebar’ın bağımsız scroll alanı olmaması bazı menü öğelerini erişilemez yapıyor. | Yüksek | Yüksek | Flex shell, `min-height:0`, scroll pane ve 320 px QA. |
| R-03 | Görsel yenileme yalnız renk değişimi olarak uygulanırsa bilgi mimarisi sorunu sürer. | Orta | Yüksek | Önce nav/layout wireframe’i, sonra token uygulaması. |
| R-04 | Bağlı olmayan audit/feedback sekmeleri tamamlanmış algısı yaratıyor. | Orta | Orta | Backend bağlantısı yoksa sekmeyi göstermeme; boş durumları dürüst yazma. |
| R-05 | `DATABASE_MIGRATION_REQUIRED` genel hata gibi her sayfayı bastırıyor. | Orta | Yüksek | Admin-only sistem şeridi; çözüm bağlantısı ve etki kapsamı. |
| R-06 | Kart üstünde kart içi butonlar klavye davranışını bozuyor. | Orta | Orta | Tek tıklama yüzeyi veya ayrı eylem; nested interactive yok. |
| R-07 | Çok renkli durum sistemi kontrastı düşürebilir. | Orta | Yüksek | Semantik renk kontratları ve AA kontrolü. |
| R-08 | Büyük `workspace-app.tsx` dosyası stil değişiminde yan etki üretir. | Yüksek | Orta | Bileşenleri görünüm/primitive katmanlarına ayırarak küçük PR’lar. |
| R-09 | Uzak font yüklenmezse başlık ölçüleri kayabilir. | Orta | Orta | Fallback font metrikleri, font-display ve screenshot testi. |
| R-10 | Yeni yoğun listeler küçük ekranı yatay taşırabilir. | Orta | Yüksek | İlk sütun sabitleme, responsive tablo sözleşmesi, 390 px test. |
| R-11 | Tasarım görsel olarak iyileşirken sahiplik sınırları yanlışlıkla gevşeyebilir. | Düşük | Çok yüksek | UI değişikliği backend/RLS yetkisinin yerine geçmez; mevcut testler her PR’da çalışır. |
| R-12 | Gerçek migration uygulanmadan canlı kontrol “tasarım bozuk” sanılabilir. | Orta | Orta | Ortam durumunu tasarım ekranından ayrı görünür ve ölçülü anlatma. |

## 16. Tasarım kabul kriteri

Bu paket ancak şu cümle doğru olduğunda uygulanmış sayılacak:

> Bir editör giriş yaptığında nerede olduğunu, sıradaki işini, hangi kaydı
> değiştirebileceğini ve hangi bilginin yalnızca ekip özeti olduğunu tek bakışta
> anlayabiliyor; menü, takvim, sekme ve filtreler hiçbir viewport’ta ham veya
> erişilemez görünmüyor.

Bu brif kod değildir. Bir sonraki uygulama işinin sınırlarını ve görsel testlerini
tanımlar; backend kapsamını, sahiplik modelini ve Yayın Yolu kararını değiştirmez.
