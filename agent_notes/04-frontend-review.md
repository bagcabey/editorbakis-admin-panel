# Editör Bakış — Frontend görsel ve etkileşim kalite incelemesi

**Ajan:** Agent 4 — Frontend visual and interaction quality reviewer  
**Tarih:** 16 Aralık 2026  
**İncelenen dosyalar:**

- `prototype/index.html`
- `SISTEM-TASARIM-BRIFI.md`
- `UI-UX-KONTROL-SISTEMI.md`
- `UI-UX-TASARIM-STANDARTLARI.md`
- `yayin-yolu-reference.png`
- Prototipin mevcut 1440×900 tarayıcı görünümleri: Çalışma Masası, İş detayı ve Atölyeler

**Kapsam dışı:** Backend, veritabanı, API ve gerçek yetki enforcement. Bu rapor, backend henüz yokken frontend’in bu kuralları doğru biçimde anlatıp anlatmadığını ve etkileşim yüzeylerinin gerçekçi olup olmadığını değerlendirir. Ortak proje dosyaları değiştirilmemiştir.

## 1. Kısa verdict

Prototipin görsel temeli güçlü ve marka yönü doğru: krem kâğıt zemin, koyu mürekkep metin, mor birincil aksiyon, sarı plan vurgusu, yeşil olumlu durum ve Newsreader + DM Sans ikilisi Editör Bakış’ın editoryal karakterini taşıyor. Atölyeler ekranında takvimin üstte olması, proje detayında hizmet kalemlerinin ayrı gösterilmesi ve sahiplik şeridinin görünür olması iyi kararlar.

Prototype **tam ekran genişlemesine hazır değil**. Bunun nedeni estetik değil, temel çalışma yüzeylerinin henüz temsilî kalmasıdır:

1. Görünen kullanıcı Ömer iken “benim işlerim” ve takvim Zeynep Kaya’ya göre çalışıyor.
2. Takvim, proje detayı, ekip, ayarlar ve atölye içindeki birçok birincil eylem görsel düğme olarak var ama davranış üretmiyor.
3. Tablo satırları ve dashboard iş satırları fareyle açılıyor; klavye ve ekran okuyucu için gerçek bağlantı/odak davranışı yok.
4. Kullanıcının çıkardığı Yayın Yolu, menüden gizlenmiş olsa da dashboard, route ve hizmet kataloğu içinde kalmış.
5. Tam sistem brifindeki Editoryal Operasyon alanı, dosya/kalite/revizyon/teslim yüzleri ve proje detay sekmeleri prototipte görünmüyor.

Bu sebeple önerilen sıra: önce kimlik ve sahiplik tutarlılığı + çalışan prototip etkileşimleri + erişilebilir temel bileşenler; sonra tam ekran sayfalarının genişletilmesi.

## 2. Güçlü bulunan yönler

### Görsel yön

- `#F7F5EE` zemin ve `#FFFEFA` çalışma yüzeyi, Yayın Yolu’ndaki kâğıt hissini admin bağlamına iyi taşıyor.
- Newsreader başlıkları eser, atölye ve çalışma sistemi kimliğini ayırıyor; DM Sans tablo ve kontrol metinlerinde uygun.
- Dashboard’daki yeşil–mor çalışma bandı, referans sitedeki güçlü renkli yüzey yaklaşımını operasyon ekranına çeviriyor.
- Kırmızı yalnızca gecikme/uyarı için kullanılmış; bu anlamlandırma doğru.
- Proje detayındaki hizmet kalemi ray’i, “hizmetler menü değil, projenin seçilmiş kapsamıdır” kararını görünür kılıyor.
- Atölyeler ekranında takvim → kohort → haftalık plan sırası, `UI-UX-KONTROL-SISTEMI.md` içindeki yerleşim kuralıyla uyumlu.
- Sahiplik/gizlilik banner’ı, editörlerin başkasının özel alanına müdahale edemeyeceği kararını UI’da anlatmaya başlıyor.

### Yapısal yön

- Sol sabit menü + üst bar + geniş çalışma yüzeyi masaüstü çalışma sistemi hissi veriyor.
- Eserler & İşler tablosunda kimlik, hizmet, sorumlu, durum, öncelik ve teslim sütunları karar vermek için doğru çekirdeği oluşturuyor.
- Yeni iş modalında birden fazla hizmet kalemi seçebilmek, roman örneğindeki çoklu operasyon modelini doğru yönde gösteriyor.

## 3. Somut görsel ve etkileşim kusurları

### 3.1 Kimlik ve sahiplik tutarsızlığı — BLOCKER

**Kanıt:**

- `prototype/index.html:368` profil “Ömer B. / Yönetici”.
- `prototype/index.html:453` dashboard “benim işlerim” filtresi `Zeynep Kaya`.
- `prototype/index.html:501` takvim metni “Zeynep Kaya’nın kendi çalışma takvimi”.
- `prototype/index.html:506` ekipte Zeynep baş editör olarak gösteriliyor.
- Dashboard başlığı Ömer’e hitap ediyor; iş listesi Zeynep’in işlerini gösteriyor.

**Etkisi:** Bu, yalnız örnek veri problemi değil; ürünün en önemli “benim alanım / ekip özeti” sınırını yanlış anlatıyor. Kullanıcı kendi işini mi, başka bir editörün işini mi düzenlediğini anlayamaz.

**Düzeltme:** Tek bir `currentUser` fixture tanımlanmalı ve tüm ekranlar bu kaynaktan okumalı:

```js
const currentUser = {
  id: 'omer',
  name: 'Ömer B.',
  role: 'Yönetici',
  ownerId: 'omer'
};
```

Dashboard, takvim, çalışma listesi ve izin banner’ı `currentUser.ownerId` ile render edilmeli. Demo verilerinde Ömer’e ait iş yoksa “Henüz sana atanmış iş yok” boş durumu gösterilmeli; Zeynep’in işi yanlışlıkla “Benim işlerim” altında gösterilmemeli.

### 3.2 Birincil eylemler görsel ama çalışmıyor — BLOCKER

**Kanıt:**

- `prototype/index.html:502`: “Etkinlik ekle”, önceki/sonraki hafta, “Bugün” ve Ay/Hafta seçimi davranışsız.
- `prototype/index.html:495`: “Düzenle” ve “Durumu değiştir” davranışsız.
- `prototype/index.html:494`: “Not ekle” davranışsız.
- `prototype/index.html:514`: Atölye “Hafta / Ay” düğmeleri davranışsız.
- `prototype/index.html:515`: “Öğrencileri gör” davranışsız.
- `prototype/index.html:507`: “Editör ekle” davranışsız.
- `prototype/index.html:524`: Ayar satırları düğme olarak görünmesine rağmen hiçbir route veya panel açmıyor.

**Etkisi:** Kullanıcı, arayüzün hangi kısmının gerçek prototip akışı, hangi kısmının yalnız dekorasyon olduğunu ayırt edemiyor. Tam ekran genişlemesi bu haliyle çok sayıda sahte tamamlanmış ekran üretir.

**Düzeltme:** Her birincil düğme için en azından gezilebilir bir frontend akışı tanımlanmalı:

- `Etkinlik ekle` → tarih/saat/tür/başlık formu → kaydet → takvimde yeni blok.
- `Durumu değiştir` → izin verilen durum geçişleri → gerekçe alanı gerekiyorsa → aktivite satırı.
- `Düzenle` → proje formu veya sağ inceleme paneli.
- `Öğrencileri gör` → kohort detay route’u veya alt paneli.
- `Editör ekle` → kullanıcı davet/ekleme formu.
- Ayar satırları → en azından ilgili alt ekranın placeholder değil, işlevsel görünümü.

Bir davranış henüz prototiplenmeyecekse düğme değil, disabled olmayan bilgi satırı kullanılmalı; kullanıcıya sahte eylem sunulmamalı.

### 3.3 Yayın Yolu görünür menüden çıkarılmış, fakat sistemden çıkarılmamış — HIGH

**Kanıt:**

- `prototype/index.html:404` hizmet kataloğunda `Yayın Yolu` domain’i ve beş hizmet kalemi duruyor.
- `prototype/index.html:447` breadcrumb içinde `yayinyolu` route’u duruyor.
- `prototype/index.html:519` tam `yayinYoluPage()` hâlâ render edilebiliyor.
- `prototype/index.html:460-462` dashboard’da “YAYIN YOLU” domain kartı görünüyor.
- `prototype/index.html:535` route render’ı Yayın Yolu’nu destekliyor.

**Etkisi:** Kullanıcının açık kapsam kararıyla çelişiyor. Ayrıca yeni iş formu ileride katalog genişletildiğinde bu alanın yanlışlıkla tekrar seçilebilir hale gelmesine yol açabilir.

**Düzeltme:** MVP/operasyon prototipinden Yayın Yolu domain verisini, dashboard kartını, route’u ve `yayinYoluPage()` fonksiyonunu çıkar. Renk referansı dokümanlarda kalabilir; uygulama verisi olarak kalmamalı. Raporlama gerekiyorsa Yayın Yolu ayrı bir ürün/çalışma alanı olarak tanımlanmalı, bu panelin iş akışına karıştırılmamalı.

### 3.4 Tam sistem bilgi mimarisi prototipte eksik — HIGH

`SISTEM-TASARIM-BRIFI.md` ve `UI-UX-TASARIM-STANDARTLARI.md` içindeki Editoryal Operasyon; Dosya Merkezi, Hizmet Kalemleri, Görevler, Revizyonlar, Kalite Kontrol ve Teslimatlar yüzlerini öngörüyor. Mevcut `navItems` (`prototype/index.html:387-393`) ise yalnız Çalışma Masası, Eserler & İşler, Takvim, Atölyeler, Ekip & Yetki ve Ayarlar’ı taşıyor.

Bu, tek tek alt ekranların henüz çizilmemesi olarak kabul edilebilir; fakat tam ekran genişlemesine geçmeden önce sol navigasyonda bölüm hiyerarşisi kurulmalı:

```text
Çalışma Masası
  Genel Bakış · Görevlerim · Takvim
Eserler & İşler
  Başvurular · Teklifler · Projeler
Editoryal Operasyon
  Dosyalar · Kalite · Revizyonlar · Teslimatlar
Atölyeler
  Programlar · Kohortlar · Öğrenciler · Yoklama · Haftalık Plan
Ekip & Yetki
Ayarlar
```

Hizmet kalemleri yine ana menüye ayrı ayrı çıkmamalı; proje detayında ve katalog ayarında bağlamsal görünüm olarak kalmalı.

### 3.5 Proje detayının hizmet kartları bilgi bakımından eksik — HIGH

**Kanıt:** `prototype/index.html:493` hizmet kartı yalnız ad, basit faz ve renkli üst çizgi gösteriyor.

**Eksikler:**

- Hizmet kalemi sahibi
- Hizmet kalemi teslimi
- İlerleme
- Sırası/bağımlılığı
- Review gerekip gerekmediği
- Dosya/kalite kontrol durumu
- Okunabilir seçili durum

`.service-item.selected` CSS’i (`prototype/index.html:188`) tanımlı olsa da hiçbir kart bu class ile render edilmiyor. Kartlar görsel olarak seçilebilir izlenimi veriyor, fakat tıklanabilir veya seçili değiller.

**Düzeltme:** Hizmet kartı bir `button`/`article + button` bileşeni olmalı. Minimum içerik:

```text
Gelişim editörlüğü
Zeynep Kaya · 18 Ara
Çalışılıyor · %62
Review: gerekmez
```

Kart tıklanınca sağ inceleme paneli açılmalı; “Hizmet kalemi ekle” aynı katalog seçicisini açmalı. Renk yalnız hizmeti süslemek için değil, durum ve operasyon fazını anlamlandırmak için kullanılmalı.

### 3.6 İşler tablosu fare odaklı ve yoğun veri için zayıf — HIGH

**Kanıt:** `prototype/index.html:486` satırlar `<tr data-route>` olarak yazılıyor ve yalnız document click delegation ile açılıyor.

Sorunlar:

- `<tr>` klavye ile odaklanamaz.
- Ekran okuyucuya satırın bağlantı olduğunu söyleyen semantik yok.
- `<th>` elemanlarında `scope="col"` yok.
- Sıralama, aktif filtre sayısı ve kolon sabitleme görünmüyor.
- İlk sütun mobilde sabit değil.
- Sorumlu avatarı ve “›” işareti görsel ama daha iyi bir link/eylem semantiği yok.
- İşler sayfasında editör filtresi olan ikinci `select` ve `＋ Filtre` düğmesi davranışsız (`prototype/index.html:485`).

**Düzeltme:** Satırın ilk hücresinde gerçek `<a href="#/isler/:id">` kullan; diğer satır alanlarını destek bilgisi yap. Eğer satırın tamamı tıklanabilir olacaksa `tabindex="0"`, `role="link"`, Enter/Space davranışı ve görünür focus uygulanmalı. Tercih edilen çözüm yine gerçek linktir. `th scope="col"`, `caption`/görünür tablo başlığı, sort state ve mobilde sticky first column eklenmeli.

### 3.7 Dashboard satırları aynı erişilebilirlik kusurunu taşıyor — HIGH

`prototype/index.html:470` içindeki “Benim işlerim” satırları `<div data-route>`. Fare ile açılıyor, ancak klavye ve yardımcı teknolojiler için bağlantı değiller. Satırın başlığı gerçek anchor olmalı; durum rozeti ve tarih anchor’ın içinde bilgi olarak kalmalı.

### 3.8 Takvim görünümü gerçek planlama yüzeyi değil — HIGH

Mevcut takvim gün kolonları ve birkaç event bloğu gösteriyor; fakat:

- Saat ekseni yok; aynı gün içindeki zaman çakışması temsil edilemiyor.
- Ay/Hafta seçimi yalnız görüntü, state değiştirmiyor.
- Kişisel ve ekip görünümü metni değiştiriyor, event verisini ve ayrıntı görünürlüğünü değiştirmiyor.
- Etkinlik blokları açılmıyor; düzenleme, taşıma, çakışma ve read-only durumları yok.
- Teslim, toplantı ve atölye event türleri için ikon/semantik ayrım yok.
- “Bugün” düğmesi bugünün tarihini değiştirmiyor.

**Düzeltme:** İki ayrı ama ortak bileşen tanımla:

1. `CalendarGrid`: ay/hafta görünümü, tarih navigasyonu, event listesi.
2. `ScheduleGrid`: kişisel çalışma/atölye görünümü, saat ekseni, çakışma, süre ve read-only ekip özeti.

Ekip görünümünde başkasının özel başlığı yerine `Meşgul`, `Teslim`, `Atölye` gibi redakte edilmiş özetler; “Benim ayrıntım” görünümünde gerçek başlık, süre ve notlar kullanılmalı.

### 3.9 Atölye takvimi süre ve etkileşim bakımından yetersiz — HIGH

`prototype/index.html:514` sabit olarak yalnız 15:00, 18:00 ve 20:00 satırlarını çiziyor. Oturumlar 60/90 dakika metni taşısa da görsel yükseklik süreyi temsil etmiyor. Beş gün gösteriliyor; hafta sonu ve farklı saatli oturumlar için davranış tanımlı değil.

Atölye ekranının ana işi “neyin ne zaman olacağını” yönetmek olduğundan, takvim yalnız dekoratif bir grid olmamalı:

- 30 dakikalık saat ızgarası veya agenda görünümü
- Oturumun başlangıç/bitiş saati
- Doluluk/çakışma uyarısı
- Kohort rengi + oturum türü etiketi
- Oturum tıklayınca oturum detay paneli
- Editörün kendi takviminde sürükle/bırak veya tarih-saat formu
- Ekip görünümünde yalnız güvenli özet

### 3.10 Arama global görünüyor, yalnız bir route’ta çalışıyor — HIGH

`prototype/index.html:376` global üst barda her ekranda “İşlerde ara...” alanı var. `prototype/index.html:573` ise aramayı yalnız mevcut route `isler` olduğunda çalıştırıyor.

**Etkisi:** Kullanıcı Atölyeler veya Takvim ekranında arama yapınca sessizce hiçbir sonuç alamıyor. Bu, global arama izlenimini bozuyor.

**Düzeltme seçenekleri:**

- Öneri: Aramayı gerçekten global yap; sonuçları Eserler, İşler, Atölyeler, Öğrenciler ve Editörler olarak gruplandır, hassas/özel kayıtları listeleme.
- İlk prototipte yalnız İşler araması kalacaksa alanı yalnız `/isler` ekranında göster veya placeholder’ı “İşlerde ara” olarak yanına “İşler ekranında kullanılabilir” açıklaması ekleme; fakat global üst barda tutmak önerilmez.

### 3.11 Yeni iş hizmet seçicisi alanlara göre gruplanmıyor — HIGH

`prototype/index.html:544-545` katalogu düzleştiriyor ve ilk 10 öğeyi alıyor. Bu yaklaşım, hizmetlerin alan menüsü değil proje kapsamı olduğu kararını desteklese de “hangi alan → hangi hizmet → bu projedeki kapsam” akışını göstermiyor.

**Düzeltme:** Çoklu seçim paneli şu yapıda olmalı:

```text
Eserler ve editoryal üretim
  □ İlk okuma
  □ Gelişim editörlüğü
  □ Akış ve üslup
  □ Redaksiyon
  □ Son okuma / tashih

Eğitim ve yazar gelişimi
  □ Birebir yazarlık dersi
  □ Yetişkin grup atölyesi
  □ Çocuk yazarlık atölyesi
```

Seçimden sonra her kalem için sıra, sorumlu, kapsam notu ve tahmini teslim alanı açılmalı. Birinci sürümde tüm alanlar görünür olsun; ancak Yayın Yolu burada yer almasın.

### 3.12 Modal erişilebilirliği eksik — HIGH

`prototype/index.html:545` modal, görsel bir form olarak oluşuyor; fakat:

- `role="dialog"`, `aria-modal="true"`, `aria-labelledby` yok.
- Açılışta ilk alana focus taşınmıyor.
- Focus trap yok; Tab ile arka sayfadaki kontrollere kaçılabilir.
- Escape ile kapanma yok.
- Kapanınca önceki focus elemana geri dönmüyor.
- Scroll lock ve küçük ekranda footer’ın erişilebilirliği tanımlı değil.

**Düzeltme:** Native `<dialog>` veya erişilebilir dialog pattern kullan; modal açılırken `job-title` focus, Escape kapanışı, focus trap, restore focus ve `aria-describedby` ekle. Hata durumlarını form alanının yanında göster.

## 4. Renk, tipografi ve görsel sistem değerlendirmesi

### 4.1 Referans Yayın Yolu ile karşılaştırma

`yayin-yolu-reference.png` güçlü bir üçlü kuruyor: üstte mercan/kırmızı bilgi bandı, geniş sarı keşif yüzeyi, mor çağrı alanı ve yeşil sonuç/kanıt vurgusu. Admin prototipi bu dili doğrudan kopyalamadan daha sakin bir operasyon sistemine çevirmiş; bu doğru. Ancak mevcut uygulamada:

- Mercan kırmızı marka rengi neredeyse yalnız gecikme durumuna sıkışmış.
- Sarı ve mor çoğunlukla küçük chip/pastel arka plan olarak kullanılmış.
- Dashboard hero gradient’i etkili olsa da referansın düz, güçlü renk yüzeyleri yerine genel SaaS dashboard hissine yaklaşıyor.
- Atölyeler ekranında sarı takvim başlıkları iyi bir başlangıç; editoryal operasyon ekranlarında da kontrollü iki/üç güçlü yüzey kullanılabilir.

**Öneri:** Renk zenginliğini büyüt ama süs olarak değil, çalışma bağlamı olarak kullan:

- Çalışma Masası: krem zemin + gerektiğinde tek güçlü yeşil/mor çalışma bandı.
- Eserler & İşler: krem + mürekkep; gecikme için mercan üst çizgi.
- Atölyeler: sarı plan başlığı, yeşil kohort, mor aktif düzenleme.
- Kritik kalite/revizyon: mercan/kırmızı.
- Ekip özeti: zeytin/yeşil-gri, özel ayrıntı rengi kullanılmadan.

İmaj, pazarlama hero’su ve dekoratif fotoğraf admin çalışma alanına taşınmamalı. Referansın renk blokları ve tipografik ritmi alınmalı; içerik yoğunluğu operasyonel kalmalı.

### 4.2 Kontrast tespitleri

Kod renkleri üzerinde yapılan hesapta:

| Ön/arka renk | Yaklaşık kontrast | Değerlendirme |
|---|---:|---|
| `#91968D` / `#FFFEFA` | 2.99:1 | Normal metin için yetersiz |
| `#91968D` / `#F7F5EE` | 2.77:1 | Normal metin için yetersiz |
| `#9E7411` / `#FFF2BF` | 3.77:1 | Küçük metin için zayıf; büyük metinle sınırlı |
| `#3F7191` / `#E3F0F6` | 4.54:1 | Sınırda; metin boyutu ve ağırlığına dikkat |
| `#C93632` / `#F9E3DF` | 4.21:1 | Küçük/ince metin için iyileştirilmeli |
| `#5A49D6` / `#FFFEFA` | 6.20:1 | Uygun |

`--ink-faint` (`prototype/index.html:15`) tablo başlıkları, meta ve yardımcı açıklamalarda çok sık kullanılıyor. Bu rengi dekoratif/ikincil bilgiyle sınırlamak; okunabilir yardımcı metin için `#666B61` veya daha koyu bir semantic token kullanmak gerekir. Sarı ve kırmızı durum etiketlerinde koyu foreground token kullanılmalı.

### 4.3 Tipografi ve yoğunluk

Brief, arayüz metni için 14–16 px ve yardımcı metin için 12–14 px öneriyor. Kodda ise tablo hücresi 11 px (`prototype/index.html:164`), meta 10 px (`:138`, `:155`), durum etiketi 10 px (`:142`), tablo başlığı 10 px (`:163`) ve service label 9 px (`:189`).

Bu ölçüler 1440 px ekran görüntüsünde zarif duruyor ama uzun süre çalışan editör için okunabilirliği azaltıyor. Özellikle tablo ve atölye öğrenci durumu daha büyük olmalı.

Önerilen alt sınırlar:

- Body/UI: 14 px / 1.45
- Tablo hücresi: 13 px
- Yardımcı meta: 12 px
- Durum etiketi: 12 px, 600 ağırlık
- Küçük bağlam etiketi: 11 px; 9 px kullanılmamalı
- Tablo başlıkları: 12 px, sentence case

Kodda `text-transform: uppercase` ve harf aralığıyla oluşturulan birçok küçük etiket (`.eyebrow`, `.nav-label`, `.domain-label`, `.calendar-head`, `.service-item small`) marka sitesindeki kampanya/keşif ritmini admin verisine taşıyor. Bunların tamamı büyük harf olmak zorunda değil; yalnız bölüm bağlamı için sınırlı kullanılmalı. Özellikle tablo başlıkları ve hizmet etiketi sentence case olmalı.

### 4.4 Radius ve yüzey hiyerarşisi

Mevcut sistemde 10–22 px radius, beyaz yüzey ve ince çizgi neredeyse tüm bileşenlere uygulanıyor. Bu yumuşaklık markayla uyumlu, ancak aynı seviyedeki her şeyi kartlaştırıyor.

Öneri:

- Kontrol/alan: 8 px
- Liste satırı: 8 px veya radius yok, hover yüzeyi
- Standart card/surface: 12 px
- Büyük çalışma bandı/modal: 16–20 px
- Pill yalnız chip/status için
- Aynı hiyerarşideki her kartta gölge kullanma; yalnız modal, drawer ve açılmış inspector yükselsin.

## 5. Önerilen bileşen token’ları

Mevcut token adlandırmasını koruyarak semantic katman eklenmesi önerilir. Ham renk doğrudan komponent içinde kullanılmamalı.

```css
:root {
  --eb-color-paper: #f7f5ee;
  --eb-color-surface: #fffefa;
  --eb-color-ink: #20231f;
  --eb-color-ink-muted: #666b61;
  --eb-color-ink-subtle: #777b72;
  --eb-color-line: #d9d6cb;

  --eb-color-primary: #5948c6;
  --eb-color-primary-pressed: #44359f;
  --eb-color-coral: #c8312b;
  --eb-color-coral-pressed: #a5231e;
  --eb-color-warning: #765a00;
  --eb-color-warning-bg: #fff2bf;
  --eb-color-success: #2f743f;
  --eb-color-success-bg: #e0f1e9;
  --eb-color-info: #3f7191;
  --eb-color-danger: #b32722;

  --eb-focus-ring: 0 0 0 3px #fffefa, 0 0 0 5px #5948c6;
  --eb-radius-control: 8px;
  --eb-radius-surface: 12px;
  --eb-radius-layer: 18px;
  --eb-hit-area: 44px;
  --eb-shadow-layer: 0 18px 50px rgba(43, 40, 31, .12);
}
```

### Bileşen kalıpları

**Button:** 44 px minimum yükseklik, fiille başlayan metin, `:focus-visible`, loading/disabled state, primary/secondary/danger ayrımı.

**Status:** Metin + nokta/ikon + semantic renk. Renk tek bilgi taşıyıcısı değil. `aria-label` gerektiğinde tam durum cümlesi.

**Table row:** İlk hücre gerçek link, hover + focus yüzeyi, sabit ilk sütun, sıralama state’i, filtre özeti, yoğun veri için satır yüksekliği 48–56 px.

**Inspector panel:** Masaüstünde 360 px, seçili kayıt için `aria-labelledby`, açık/kapalı state, Escape ile kapanış, mobilde bottom sheet. Sağ panel yalnız hızlı düzenlemeyi taşımalı; derin edit tam sayfaya gitmeli.

**Service item card:** Alan, hizmet, sorumlu, durum, ilerleme, tarih ve review sinyalini birlikte gösteren seçilebilir kart.

**Calendar event:** Event türü, başlık, başlangıç/bitiş, sahibi/özet bilgisi; tıklanabilir olduğunda button/link semantics; çakışma ve read-only state.

**Empty state:** Neden boş olduğu + sonraki tek eylem. “Bu filtreyle eşleşen iş yok” yanında filtreyi temizle.

**Permission state:** Görüntüleyebilir/düzenleyebilir ayrımı eylem seviyesinde gösterilmeli. Yalnız yeşil banner yeterli değil; disabled veya read-only kontrolün yanında kısa açıklama gerekir.

## 6. Responsive riskleri ve düzeltme planı

### Mevcut riskler

1. `@media (max-width: 780px)` içinde global arama tamamen gizleniyor (`prototype/index.html:331`); aramaya alternatif erişim yok.
2. Mobil menü yalnız drawer açıyor; backdrop, Escape, `aria-expanded`, `aria-controls` ve body scroll kilidi yok (`:324-325`, `:375`).
3. Tasarım standartları mobilde alt navigasyon önerirken kodda alt navigasyon yok. Kullanıcı her seferinde drawer açmak zorunda.
4. Takvim ve workshop grid’leri yatay kayıyor; ilk zaman sütunu sticky değil, kullanıcı hangi saatte olduğunu kaydırınca kaybedebilir.
5. Service rail yalnız iki kolona düşüyor (`:346`); uzun hizmet adları ve “Projeye ekle” kartı dengesi test edilmeli.
6. Proje detay sekmeleri yatay scroll oluyor; scroll affordance ve aktif tab’ın görünür biçimde açığa gelmesi yok.
7. Modal 320 px genişlikte çalışabilecek şekilde `min()` ile sınırlandırılmış olsa da focus, footer ve hata mesajlarının mobil sırası tanımlı değil.
8. Header’da ikonlaştırılmış “Yeni iş” butonu metni görsel olarak kaybediyor (`:332-333`); erişilebilir isim kalsa bile keşfedilebilirlik ve tooltip eksik.

### Önerilen kırılımlar

- `>= 1200`: sabit sol menü + ana çalışma yüzeyi + gerektiğinde sağ inspector.
- `768–1199`: daraltılabilir menü + ana yüzey; inspector overlay.
- `< 768`: alt hızlı navigasyon (Çalışma Masası, İşler, Takvim, Atölyeler, Daha fazla), drawer yalnız ikinci seviye için.
- `< 640`: tabloyu kritik alanlı stacked row veya sticky-first-column ile kullan; service rail tek kolon; atölye takviminde agenda görünümünü varsayılan yap.
- `< 480`: modal tam ekran sheet; başlık/primary eylem sticky footer; arama ayrı route veya bottom sheet olarak erişilebilir.

## 7. Erişilebilirlik kontrol listesi

Mevcut prototipte özellikle düzeltilmesi gerekenler:

- `:focus-visible` ile tüm link, button, tab, input, select ve satır eylemlerine belirgin focus ring.
- `input:focus` için `outline: none` kullanılıyorsa focus ring eşdeğeri korunmalı; mevcut ring yalnız form alanlarında var.
- Tablo `th scope="col"`, gerçek link ve satır/kolon anlamı.
- Dashboard görev satırlarını `<a>` yap.
- `.check-row` içindeki checkbox + metni `<label>` ile ilişkilendir; mevcut düz metin tıklanabilir değil (`prototype/index.html:494`).
- Modal dialog semantics, focus trap, Escape ve restore focus.
- Mobil menüde `aria-expanded` ve `aria-controls`.
- Aktif nav item’da `aria-current="page"`.
- Tab bileşeninde `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls` veya native link tab pattern.
- Calendar için başlıklar, tarih, “bugün” ve event türleri ekran okuyucuya metinle iletilmeli.
- Durumlar renk dışında metin/ikonla gösterilmeli; mevcut status metni iyi başlangıç.
- Hareketler için `@media (prefers-reduced-motion: reduce)` eklenmeli; mevcut hover/transform geçişleri buna saygı göstermiyor.
- `aria-live="polite"` ile kaydetme/filtre sonucu/toast durumları duyurulmalı.
- Icon glyph’ler (`⌂`, `▤`, `♢`, `✦`) yerine tutarlı inline SVG veya icon set kullanılmalı; ikonlar dekoratifse `aria-hidden="true"`.

## 8. Önceliklendirilmiş review backlog’u

| Sıra | ID | Seviye | Alan | Sorun | Kabul ölçütü |
|---:|---|---|---|---|---|
| 1 | B-01 | Blocker | Kimlik/sahiplik | Ömer görünürken kişisel içerik Zeynep’e göre render oluyor | current user tek fixture; “Benim” ekranları gerçek sahibini gösteriyor |
| 2 | B-02 | Blocker | Etkileşim | Takvim ve proje detayındaki ana düğmeler sahte | Birincil eylemler en azından prototip içinde tamamlanabilir akışa sahip |
| 3 | H-01 | High | Kapsam | Yayın Yolu route/katalog/dashboard kalıntıları var | Uygulama verisi ve route’ları kaldırılmış; renk referansı yalnız dokümanda kalmış |
| 4 | H-02 | High | Bilgi mimarisi | Editoryal Operasyon ve dosya/kalite/revizyon yüzleri yok | Sol menüde bölüm ve ilk gezilebilir ekranlar mevcut |
| 5 | H-03 | High | Proje detayı | Hizmet kartları owner/date/progress/review taşımıyor; selected state çalışmıyor | Kart seçilebilir, sağ panel açılır ve operasyon bilgilerini gösterir |
| 6 | H-04 | High | Takvim | Kişisel/ekip görünümü yalnız metin değiştiriyor; zaman/çakışma yok | Event verisi gerçekten scope’a göre süzülür; hafta/ay/gün çalışır |
| 7 | H-05 | High | Tablo | Satır ve dashboard iş listesi klavye erişilemez | İlk hücre gerçek link; Enter/Tab/focus akışı test edilir |
| 8 | H-06 | High | Modal | Yeni iş modalı erişilebilir değil ve hizmetleri alan bazında gruplayamıyor | Dialog semantics + focus yönetimi + domain-grouped multi-select |
| 9 | H-07 | High | Arama/filtre | Global arama yalnız İşler’de çalışıyor; editör filtresi davranışsız | Arama kapsamı açık; her görünen filtre ya çalışıyor ya da kaldırılıyor |
| 10 | H-08 | High | Atölye | Sabit 3 saatlik grid gerçek ders planlamasını temsil etmiyor | Saat/süre/çakışma/oturum detayı ve öğrenci planı gezilebilir |
| 11 | M-01 | Medium | Kontrast | `--ink-faint` 2.77–2.99:1; sarı/kırmızı küçük metin zayıf | Normal metin kontrastı en az 4.5:1; status foreground semantic token kullanıyor |
| 12 | M-02 | Medium | Tipografi | 9–11 px metinler yoğun ve uzun kullanımda yorucu | UI 14, meta 12, tablo 13 px altına inmiyor |
| 13 | M-03 | Medium | Renk dili | Referansın mercan ve güçlü yüzey ritmi admin’de yeterince görünür değil | Renkler bağlama göre semantic surface olarak kullanılıyor; dekoratif gradient azaltılıyor |
| 14 | M-04 | Medium | Responsive | Mobilde arama, alt nav, drawer erişilebilirliği ve sticky takvim eksik | 320 px, 768 px ve 1440 px senaryoları kabul testinden geçiyor |
| 15 | M-05 | Medium | State | Sayaçlar ve dashboard metrikleri hardcoded; yeni iş sonrası güncellenmiyor | Fixture türetilmiş sayımlar; liste/rozet/metric aynı kaynağı kullanıyor |
| 16 | M-06 | Medium | Motion/icon | Reduced motion ve tutarlı icon sistemi yok | Focus/motion/icon standardı tüm ekranlarda aynı |
| 17 | L-01 | Low | Bakım | Inline style ve tek satırlık HTML template’leri token/component kullanımını zorlaştırıyor | Görsel davranış sınıflara ayrılmış; bileşenler tek sözleşme üzerinden kullanılıyor |
| 18 | L-02 | Low | Mikro UX | Son kaldığı tab, filtre temizleme, toast ve boş durumların devamlılığı eksik | Her ekran state checklist’ini karşılıyor |

## 9. Önerilen ikinci inceleme turu

Bu backlog’un ilk 10 maddesi çözüldükten sonra şu üç akış gerçek kullanıcı gibi tekrar yürütülmeli:

### Akış A — Eser işi

`Eserler & İşler → Yeni iş → alan seç → Gelişim + Akış + Redaksiyon seç → sorumlu/tarih → oluştur → proje detayı → hizmet kartı aç → görev tamamla → review’ye gönder`.

Kontrol: hiçbir aşamada başka editörün özel notu veya takvimi düzenlenmemeli; seçilen hizmet kalemleri proje içinde kaybolmamalı.

### Akış B — Kişisel takvim

`Takvim → Benim ayrıntım → etkinlik ekle → tarih/saat/süre → kaydet → haftalık görünüm → çakışma uyarısı`.

Kontrol: `Ekip özeti` görünümüne geçince başkasının özel başlığı görünmemeli ve başkasının event’i düzenlenememeli.

### Akış C — Atölye haftası

`Atölyeler → kohort → haftalık takvim → oturum aç → öğrenciler → yoklama → haftalık çalışma → geri bildirim → tamamlandı`.

Kontrol: çocuk/veli bilgisi yalnız kohort sahibinde; genel ekip ekranında yalnız güvenli yük ve zaman özeti.

## 10. Son karar

**Verdict: Full-screen expansion için henüz hazır değil.** Görsel yön, marka referansı ve temel çalışma sistemi kabuğu doğru; fakat kimlik/sahiplik tutarsızlığı, davranışsız birincil eylemler, erişilebilir olmayan satır/tablolar ve eksik operasyon navigasyonu çözülmeden yeni ekran eklemek mevcut belirsizliği büyütür. İlk 10 backlog maddesi ve özellikle B-01/B-02 tamamlandığında tasarım sistemi güvenli biçimde tam ekranlara genişletilebilir.
