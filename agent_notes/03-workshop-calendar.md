# Atölye, Takvim ve Sahiplik/Gizlilik Uzman Notu

**Ajan:** Agent 3 — workshop, calendar, ownership/privacy
**Tarih:** 16 Aralık 2026
**İncelenen dosyalar:**

- `SISTEM-TASARIM-BRIFI.md`
- `research_notes/Yayın Yolu Operasyon Mimarisi/workshop_operations.md`
- `research_notes/Yayın Yolu Operasyon Mimarisi/permissions_agile.md`
- `prototype/index.html`

**Kapsam sınırı:** Bu not yalnızca atölye frontend’i, atölye takvimi, editör sahipliği, ekip görünürlüğü ve çocuk/veli verisi sınırlarını ele alır. Paylaşılan proje dosyalarına dokunulmamıştır.

## 1. Yönetici özeti

Atölye alanı basit bir “etkinlik listesi” değil, her editörün kendi eğitim operasyonunu yürüttüğü özel bir çalışma alanı olmalıdır. Ana iş akışı şu ayrımı korur:

```text
Program şablonu
  → Kohort / birebir dönem
    → Haftalık plan
      → Oturum
        → Öğrenci katılımı
        → Ödev / teslim
        → Geri bildirim
        → Haftanın tamamlanması
```

Atölye sahibi editör kendi kohortunun ayrıntılarını düzenler. Diğer editörler ekip yoğunluğunu ve güvenli takvim özetini görür; öğrenci, veli, özel not, ödev metni, kayıt linki ve rıza kanıtına erişemez. Baş editör ve yönetici de hassas kayda otomatik ve sınırsız erişim sahibi sayılmamalı; gerekçeli, dar kapsamlı ve audit’e yazılan erişim kullanılmalıdır.

Mevcut prototip görsel olarak iyi bir başlangıçtır ancak atölye frontend’i tamamlanmış sayılmamalıdır. Şu anda `/atolyeler` tek ekranlı bir vitrin görünümüdür: iki örnek kohort, sabit bir beş günlük takvim, öğrenci durum satırları ve üç haftalık örnek plan vardır. Oturum detayına, yoklamaya, öğrenci profiline, ödev/geri bildirim akışına, veli iletişimine, rıza/saklamaya ve sahiplik bazlı etkileşimlere giden gerçek ekran veya akış yoktur.

## 2. Atölye çalışma modeli

### 2.1 Temel nesneler

| Nesne | Anlamı | Kapsamı |
|---|---|---|
| Program şablonu | Yetişkin grup, birebir, çocuk 8–11, çocuk 12–15 gibi tekrar kullanılabilir eğitim ürünü | Ortak ve sürümlü |
| Kohort | Belirli tarihlerde, belirli editör sahibinde yürüyen gerçek dönem/grup | Sahip editör |
| Kayıt/Enrollment | Öğrencinin belirli kohorta katılım ilişkisi | Öğrenci + kohort |
| Öğrenci | Eğitimin katılımcısı | Kişi bazlı hassas kayıt |
| Veli bağlantısı | Çocuk öğrenciyle ilişkili iletişim ve rıza bağlantısı | Yalnız gerektiğinde |
| Haftalık plan | Hafta numarasının eğitim hedefi, içeriği, etkinliği ve ödevi | Kohort + hafta |
| Oturum | Gerçekte gerçekleşecek veya gerçekleşmiş ders örneği | Kohort + tarih/saat |
| Katılım | Her öğrencinin bir oturuma katılım kaydı | Öğrenci + oturum |
| Ödev/teslim | Haftalık çalışmanın atandığı ve alındığı kayıt | Öğrenci + hafta |
| Geri bildirim | Öğrenciye, veliye veya yalnız editöre açık değerlendirme | Görünürlük sınıfı taşımalı |
| Rıza kaydı | Her amaç için ayrı, sürümlü izin/ret/geri çekme kaydı | Çocuk/veli + amaç |
| Saklama politikası | Kaydın `delete_after` tarihi ve imha durumu | Veri sınıfı |

### 2.2 Program türleri

İlk sistemde dört hazır şablon bulunmalı, ancak değerleri kod içine gömülmemelidir:

1. Yetişkin grup atölyesi — 12 hafta, haftada bir, 90 dakika, en fazla 5 kişi.
2. Birebir yazarlık dersi — 12 hafta, haftada bir, 60 dakika, tek öğrenci.
3. Çocuk yazarlık atölyesi 8–11 yaş — 12 hafta, haftada bir, 90 dakika, en fazla 5 çocuk.
4. Çocuk yazarlık atölyesi 12–15 yaş — 12 hafta, haftada bir, 90 dakika, en fazla 5 çocuk.

Süre, kapasite, kanal, haftalık müfredat ve ücret bilgisi program şablonunun sürümlü varsayılanıdır. Gerçek kohort bu varsayılanı kullanır; birebir ders gibi durumlarda haftalık içerik kohorta özel değiştirilebilir.

## 3. Tam atölye ekran haritası

Atölye, ana navigasyonda tek bir çalışma alanı olarak görünür. Alt ekranlar kohort bağlamında açılır; öğrenci/veli ayrıntısı ana menüye dağılmaz.

### 3.1 Ana alan rotaları

| Rota | Ekran | Birincil amaç | Ana eylem |
|---|---|---|---|
| `/atolyeler` | Benim Atölyelerim | Sahibi olunan kohortları ve acil işleri görmek | Oturuma/uyarıya git |
| `/atolyeler/takvim` | Atölye Takvimi | Oturumları hafta/ay görünümünde düzenlemek | Oturum aç veya planla |
| `/atolyeler/kohortlar` | Kohortlar | Dönemleri listelemek ve filtrelemek | Kohort aç |
| `/atolyeler/kohortlar/:id` | Kohort Genel Bakış | Tek kohortun durumunu görmek | Haftaya/öğrenciye git |
| `/atolyeler/kohortlar/:id/takvim` | Kohort Oturumları | Bu kohortun 12 oturumunu izlemek | Oturum düzenle |
| `/atolyeler/kohortlar/:id/plan` | Haftalık Plan | 1–12. haftaların içeriğini yönetmek | Planı tamamla |
| `/atolyeler/kohortlar/:id/ogrenciler` | Öğrenci Listesi | Roster ve öğrenci durumunu yönetmek | Öğrenci aç |
| `/atolyeler/kohortlar/:id/odevler` | Ödev & Geri Bildirim | Teslimleri ve geri bildirim kuyruğunu yönetmek | İncele/yanıtla |
| `/atolyeler/kohortlar/:id/iletisim` | Veli/Öğrenci İletişimi | Yetkili iletişim geçmişini tutmak | Taslak oluştur |
| `/atolyeler/kohortlar/:id/izinler` | Rıza & Saklama | Çocuk/veli rızası ve imha tarihlerini izlemek | Rıza durumunu düzelt |
| `/atolyeler/kohortlar/:id/gecmis` | Kohort Geçmişi | Reschedule, iptal, sahiplik ve değişiklikleri görmek | Audit ayrıntısını aç |
| `/atolyeler/ogrenciler/:id` | Öğrenci Ayrıntısı | Tek öğrencinin güvenli eğitim kaydını görmek | Durum güncelle |
| `/atolyeler/oturumlar/:id` | Oturum Ayrıntısı | Bir dersin hazırlık, yürütme ve kapanışını tamamlamak | Oturumu tamamla |
| `/atolyeler/programlar` | Program Şablonları | Eğitim ürünlerini sürümlü yönetmek | Program şablonu aç |
| `/atolyeler/programlar/:id` | Program Şablonu Ayrıntısı | Varsayılan süre, müfredat ve kuralları düzenlemek | Yeni sürüm çıkar |

### 3.2 Atölye ana ekranı

Ekran yerleşimi:

```text
┌────────────────────────────────────────────────────────────────────┐
│ Atölyeler · Benim Atölyelerim       [Bu hafta] [Kohort ekle]       │
├────────────────────────────────────────────────────────────────────┤
│ Sahiplik: Benim alanım     [Benim ayrıntım] [Ekip özeti]            │
├───────────────────┬──────────────────────────────┬─────────────────┤
│ Bu haftanın        │ Yaklaşan oturumlar           │ Dikkat isteyen  │
│ kohortları         │ tarih · saat · kohort        │ işler           │
│ kart/listesi       │ [Oturuma git]                │ yoklama/ödev    │
├───────────────────┴──────────────────────────────┴─────────────────┤
│ Haftalık ilerleme: plan · oturum · katılım · ödev · geri bildirim   │
└────────────────────────────────────────────────────────────────────┘
```

Ana ekran yalnızca sahibin ayrıntısını gösterir. “Ekip özeti” seçilirse başka editörlerin kohort adları yerine gerekirse güvenli etiket, oturum zamanı ve kapasite/yük özeti gösterilir; öğrenci satırları hiçbir şekilde gösterilmez.

### 3.3 Kohort ayrıntısı

Kohort başlığında her zaman şu bağlam görünür:

- Program adı ve sürümü
- Kohort adı
- Sahibi editör
- Yaş bandı veya yetişkin programı
- Başlangıç/bitiş ve saat dilimi
- Kanal ve toplantı bağlantısı durumu
- `Sahibisin`, `Atanmış yardımcı`, `Yalnızca ekip özeti` veya `Yalnızca oku` rozeti

İç sekmeler:

1. Genel Bakış
2. Takvim & Oturumlar
3. Haftalık Plan
4. Öğrenciler
5. Ödev & Geri Bildirim
6. İletişim
7. Rıza & Saklama — yalnız yetkili kullanıcı
8. Geçmiş

Kohort geneli ile öğrenci hassasiyeti ayrılmalıdır. Genel bakışta “4/5 kayıtlı” görülebilir; çocukların adları ve durumları yalnız Öğrenciler sekmesinde, yetkili editöre gösterilir.

### 3.4 Oturum ayrıntısı

Oturum ekranı üç aşamalı olmalı:

**Ders öncesi**

- Hafta numarası ve hedef
- Oturum tarihi, saat aralığı ve saat dilimi
- Oturum linki
- Planlanan etkinlik
- Gerekli materyal
- Bu haftanın ödevi
- Geçmiş haftadan açık aksiyonlar
- Rıza nedeniyle kayıt paylaşımının açık/kapalı durumu

**Ders sırasında**

- Oturum durumu: Başladı
- Katılım hızlı işaretleme
- Oturum içi özel not
- Gerçek başlangıç/bitiş
- Teknik sorun veya blocker

**Ders sonrası**

- Katılımı kesinleştir
- Oturum özeti
- Öğrenci bazlı sonraki aksiyon
- Ödev atamasını doğrula
- Geri bildirim kuyruğunu oluştur
- Kayıt durumunu seç
- Oturumu tamamla

Oturum “tamamlandı” durumuna geçmeden önce tüm öğrencilerin katılım durumu ve oturum özeti kontrol edilmeli; ancak mazeretli/katılmadı kayıtları eksik veri olarak zorla kabul ettirilmemelidir. Sistem eksikliği açıkça uyarı olarak göstermelidir.

### 3.5 Öğrenci ayrıntısı

Öğrenci ayrıntısı kişisel veriyi gereksiz yaymayan sekmeli bir ekran olmalı:

- Özet: kohort, yaş bandı, başlangıç, güvenli ilerleme durumu
- Katılım: oturum bazında durum ve telafi notu
- Haftalık çalışmalar: hafta, teslim durumu, son tarih
- Geri bildirim: öğrenciye açık geri bildirim
- Veli/iletişim: yalnız çocuk programında ve yetkili kullanıcıya
- Özel not: yalnız editör sahibi veya dar yetkili reviewer
- Rıza/saklama: yalnız yetkili kullanıcı

Öğrenci adı, çocuk yaşı ve veli iletişimi genel arama sonuçlarına düşmemeli; erişim yoksa ekran “Bu öğrenci ayrıntısı bu çalışma alanına ait değil” demelidir. “Yok” ile “yetkin yok” ayrımı hassas veriyi sızdıracak şekilde yapılmamalı; güvenli genel mesaj kullanılmalıdır.

## 4. İdeal haftalık çalışma akışı

### A. Haftaya başlama — planlama

1. Editör “Benim Atölyelerim” ekranında geçen haftadan kalan üç kuyruğu kontrol eder: eksik yoklama, geri bildirim bekleyenler, açık ödevler.
2. Kohort → Haftalık Plan → ilgili hafta açılır.
3. Öğrenme amacı, canlı etkinlik, materyal, ödev, teslim tarihi ve geri bildirim ölçütü gözden geçirilir.
4. Gerekirse birebir öğrencinin ihtiyacına göre haftalık plan override edilir; ortak program şablonu değiştirilmez.
5. Oturum tarihi ve saat dilimi doğrulanır; editörün kişisel takvimi, başka bir kohort ve ekip yoğunluğu ile çakışma kontrol edilir.
6. Çocuk kohortunda oturum kaydı, veli iletişimi ve gözlem/rapor rızaları kontrol edilir.
7. Editör haftalık plana “Hazır” işareti verir. Eksik rıza veya zaman çakışması varsa plan hazır olamaz; uyarı açık kalır.

### B. Oturum öncesi — hazırlık

1. Oturum kartında hedef ve planlanan akış görünür.
2. Önceki haftanın her öğrencideki açık aksiyonu gösterilir.
3. Öğrenci listesi yalnız kohort sahibi editöre açılır.
4. Katılım için hızlı durumlar hazırlanır; ders başlamadan “katıldı” işaretlenemez, yalnız hazır durumunda tutulur.
5. Kayıt paylaşımı rızası yoksa sistem kayıt linki üretmez ve editöre “Bu kohortta kayıt paylaşımı yetkili değil” uyarısı verir.

### C. Oturum sırasında — uygulama

1. Editör oturumu “Başladı” durumuna alır.
2. Gerçek başlangıç saati kaydedilir; planlanan saat değişmez.
3. Katılım her öğrenci için ayrı işaretlenir: Katıldı, Geç katıldı, Mazeretli, Katılmadı, Telafi planlandı.
4. Oturum notları özel not alanına yazılır; öğrenci/veli görecek içerik ayrı geri bildirim alanına yazılır.
5. Teknik sorun, öğrenci güvenliği veya zaman aşımı varsa blocker/olay notu açılır.

### D. Oturum sonrası — kapanış

1. Gerçek bitiş saati ve oturum özeti kaydedilir.
2. Yoklama kesinleştirilir; sonradan değişiklik gerekirse gerekçe istenir ve audit’e yazılır.
3. Haftalık ödev her öğrenciye atandı mı kontrol edilir.
4. Teslim alınmış ödevler “İnceleme bekliyor” kuyruğuna düşer.
5. Editör geri bildirimi iki ayrı kanalda yazar: öğrenciye açık geri bildirim ve özel editör notu.
6. Çocuk kohortunda veliye açık gözlem/report alanı özel nottan ayrı hazırlanır.
7. Kayıt varsa `recorded_shareable` veya `recorded_not_shareable` durumu rızaya göre işaretlenir; paylaşılabilir linkin süresi ve imha tarihi görünür.
8. Oturum “Tamamlandı” olur. Eksik açık aksiyonlar sonraki haftaya bağlanır.

### E. Hafta kapatma — tamamlanma

1. Her öğrencinin haftalık çalışması şu durumlardan biriyle kapanır: Tamamlandı, Geri bildirim verildi, Eksik/izlenecek, Mazeretli, Katılım yok.
2. “Tamamlandı” yalnız katılım anlamına gelmez; o haftanın planı, ödev takibi ve gerekli geri bildirim durumunu birlikte gösterir.
3. Otomatik başarı/başarısızlık veya sertifika üretilmez; tamamlanma kuralları ekipçe tanımlanmadan sistem bunu varsaymaz.
4. Bir sonraki hafta planı açılır; açık aksiyonlar taşınır.
5. 12. hafta sonunda çocuk kohortu için eğitimsel gözlem raporu hazırlanır; rapor özel notlardan otomatik kopyalanmaz, ayrı veliye açık belge olarak üretilir.
6. Kohort kapanınca kayıtların `delete_after` tarihleri politika sınıfına göre hesaplanır; imha kuyruğu görünür ve imha audit’i tutulur.

## 5. Takvim ekranı ve etkileşim kuralları

### 5.1 Takvim katmanları

Takvimde birbirine karıştırılmaması gereken dört kayıt vardır:

1. **Kohort tekrar planı:** Çarşamba 18:00 gibi varsayılan ritim.
2. **Oturum örneği:** 4. haftanın 16 Aralık’taki gerçek dersi.
3. **Editör çalışma bloğu:** Editörün bu ders için ayırdığı kişisel çalışma zamanı.
4. **Sistem teslim tarihi:** Varsa proje/rapor/veli teslimi; takvimde gösterilir ama takvimden değiştirilemez.

Kohort tekrar planı 12 oturumu üretir; her oturum kendi durumuna, gerçek zamanına ve iptal/erteleme geçmişine sahip olur. Bir oturumu sürüklemek diğer 11 oturumu sessizce değiştirmemelidir.

### 5.2 Görünümler

- Varsayılan görünüm: 7 günlük hafta, Pazartesi–Pazar.
- Çocuk atölyeleri için hafta sonu sütunları zorunlu; mevcut beş günlük prototip yetersiz.
- Ay görünümü: kapasite ve oturum dağılımı için özet.
- Gün görünümü: saat çakışmasını ve oturum süresini ayırt etmek için.
- Liste görünümü: yaklaşan/eksik/iptal/ertelenen oturumları operasyon kuyruğu olarak gösterir.
- “Benim ayrıntım” ve “Ekip özeti” görünümü birbirinden ayrı olmalı; aynı takvim içinde renk kullanarak gizlilik çözülmemeli.

### 5.3 Düzenleme yetkisi

- Editör kendi kişisel çalışma bloklarını oluşturur, taşır, uzatır ve siler.
- Kohort sahibi editör kendi kohortunun oturumunu yeniden planlayabilir; kaydetmeden önce “yalnız bu oturum” veya “bu ve sonraki oturumlar” seçimi zorunludur.
- Başka editörün oturumunu normal kullanıcı sürükleyemez, açamaz veya sahibini değiştiremez.
- Atanmış yardımcı editör yalnız kendisine açık teslim/uygulama alanını günceller; kohortun sahibi ve tekrar planı yetkisi ayrıca verilmez.
- Baş editör/yönetici devri veya override’ı gerekçe, kapsam ve audit kaydıyla yapar.
- Takvimde yapılan değişiklik müşteri taahhüdü/proje deadline’ını değiştirmez.

### 5.4 Çakışma ve uyarı seviyeleri

**Engelleyici çakışmalar:** Kaydetmeye izin verilmez.

- Aynı editörün aynı zaman aralığında iki oturumu.
- Aynı öğrencinin aynı zaman aralığında iki oturumu.
- Oturum bitişinin başlangıçtan sonra olması veya sıfır süre.
- Kohortun kapasitesinin üstüne öğrenci eklenmesi.
- Başka sahipli kohortun oturumunu yetkisiz değiştirme.
- Çocuk oturumunda zorunlu iletişim/katılım koşulunun rıza olmadan etkinleştirilmesi.

**Güçlü uyarılar:** Kaydetmeden önce açık gerekçe/uyarı çözümü gerekir.

- Oturumun başka bir editörün meşguliyet özetine denk gelmesi.
- Oturumun editörün tanımlı müsaitlik aralığı dışında olması.
- 12 haftalık serideki oturumların bir kısmının farklı saat dilimine kayması.
- Oturumun geçmişe taşınması.
- Başlangıç saatine çok yakın reschedule yapılması.
- Çocuk kaydı veya gözlem notunun saklama tarihinin geçmiş/çok yakın olması.

**Bilgi uyarıları:** İşleme engel olmaz, ancak görünür kalır.

- Aynı gün iki oturum arasında kısa hazırlık aralığı.
- Haftalık ödev teslimi yaklaşan oturumla aynı güne düşüyor.
- Bir öğrencide art arda devamsızlık.
- Kayıt bağlantısı var ancak paylaşım rızası yok; link paylaşılmaz.

### 5.5 Takvimde önerilen mesajlar

- `Bu saat aralığında başka bir oturumunuz var. Oturumu kaydetmek için önce çakışmayı çözün.`
- `Bu öğrenci aynı saatte başka bir oturuma kayıtlı. Yeni saati seçin.`
- `Bu değişiklik yalnızca 4. haftayı etkiler mi, yoksa 4. haftadan sonraki tüm oturumları mı?`
- `Bu tarih başka bir editörün meşguliyet özetiyle çakışıyor. Ayrıntı gösterilmiyor; uygunluk için sahibine ulaşın.`
- `Bu kayıt başka bir editörün sahipliğinde. Ayrıntıyı açma veya düzenleme yetkiniz yok.`
- `Bu oturum geçmişte. Değişiklik kaydetmek için gerekçe yazmanız gerekiyor.`
- `Kayıt paylaşım rızası bulunmadığı için katılımcı linki oluşturulmayacak.`
- `Bu kohortta öğrenci kapasitesi dolu: 5/5.`
- `Saat dilimi Europe/Istanbul olarak kaydedildi. Katılımcıların yerel saatleri ayrıca doğrulanmalıdır.`

## 6. Görünürlük ve düzenlenebilirlik matrisi

Semboller: **G** = tam görebilir, **R** = redakte edilmiş/güvenli özet, **D** = değiştirebilir, **—** = erişemez. “G/D” hem görebilir hem düzenleyebilir demektir. Bu tablo UI davranışı değil, backend politikasının da uygulaması gereken iş kuralıdır.

| Veri/işlem | Kohort sahibi editör | Atanmış yardımcı | Başka editör | Baş editör | Yönetici | Operasyon |
|---|---:|---:|---:|---:|---:|---:|
| Program şablonu ve onaylı müfredat | G | G | G | G/D | G/D | R |
| Kendi kohort meta bilgisi | G/D | G | R | G/D | G/D | R |
| Başka kohortun meta bilgisi | R | R | R | G/D | G/D | R |
| Kendi oturum tarihi/saat/linki | G/D | G veya dar D | — | G/D | G/D | R |
| Başka editörün oturum ayrıntısı | R | R | R | G/D | G/D | R |
| Kendi öğrencisinin temel kaydı | G/D | Dar G/D | — | G veya gerekçeli erişim | G, dar kapsamlı | — |
| Çocuk/veli iletişim bilgisi | G/D | Yalnız görev için G | — | Gerekçeli G | Dar kapsamlı G | İhtiyaç kadar R |
| Yoklama | G/D | G/D, atanmış kohort | — | G/review | G, auditli D | — |
| Ödev dosyası/metni | G/D | Atanan görev kadar | — | Varsayılan R; ayrıca izin gerekir | Gerekçeli ve auditli | — |
| Öğrenciye açık geri bildirim | G/D | G/D | — | G/review | G | — |
| Veliye açık rapor/gözlem | G/D | G veya taslak D | — | G/review | Dar kapsamlı G | — |
| Editöre özel not | G/D | — veya açıkça paylaşılan G | — | Varsayılan —; gerekçeli erişim | Dar kapsamlı ve auditli | — |
| Rıza kanıtı ve geri çekme | G/D | R durum özeti | — | G/review | G/D, auditli | — |
| Kayıt linki/dosyasını açma | G/D, rızaya bağlı | R veya göreve bağlı | — | Gerekçeli | Gerekçeli ve auditli | — |
| Kişisel çalışma takvimi | G/D | Yalnız kendi | R | G/D | G/D, auditli | R |
| Ekip yükü/uygunluk özeti | G | G | R | G | G/D | R |
| Sahiplik devri | — | — | — | D | D | — |
| Audit geçmişi | Kendi etkilediği güvenli geçmiş | Kendi etkilediği | — | G | G | R |

### 6.1 Öğrenci ve veli varsa

İleride öğrenci veya veli portalı açılırsa bu yeni aktörler iç ekip rolüyle karıştırılmamalıdır:

- Öğrenci yalnız kendi takvimini, haftalık planını, kendi ödevini ve kendisine açık geri bildirimi görür.
- Veli yalnız bağlı çocuğun güvenli takvim, katılım özeti, veliye açık iletişim ve raporunu görür.
- İkisi de özel editör notlarını, başka öğrencilerin verisini, rıza kanıtının tamamını ve diğer kohortları göremez.

## 7. Çocuk verisi, rıza ve saklama sınırları

### 7.1 Rıza tek kutu olmamalı

Çocuk kaydında tek bir “KVKK kabul edildi” alanı yerine amaç bazlı kayıtlar bulunmalı:

- Eğitim hizmetini yürütme/kayıt oluşturma
- Veli ile WhatsApp veya belirlenen kanal üzerinden iletişim
- Eğitimsel gözlem ve 12. hafta raporu
- Kaçırılan ders kaydının aynı grupla paylaşılması
- Çocuk metninin açık kaynak pakette kullanılması
- Görüntü/ses veya fotoğraf kullanımı

Bir amaç reddedildiğinde çocuk programdan otomatik çıkarılmaz; yalnız o işleme bağlı özellik kapatılır. Kamera kapalı olabilir. Rıza ekranı her maddenin etkisini açıkça söylemelidir.

### 7.2 Kayıt güvenliği

Oturum kayıt durumu ayrı alan olmalı:

- `not_recorded` — kayıt yok
- `recorded_not_shareable` — kayıt var, katılımcıya link verilemez
- `recorded_shareable` — ilgili amaç rızası var, link paylaşılabilir
- `expired/deleted` — politika gereği erişim kapandı

Rıza yoksa arayüz “Kayıt ekle”yi tamamen gizlemek yerine neden kullanılamadığını açıklayan kilitli bir durum göstermeli. Böylece editör yanlışlıkla kayıt paylaşmaya çalışmaz.

### 7.3 Saklama ve imha

Çocuk atölyesinde ders kayıtları ve gözlem notları için kamuya açık metinde belirtilen 6 aylık süre, kohort bitiş tarihine göre politika olarak hesaplanmalıdır. Diğer veri türleri için süreler kod içine sabitlenmemeli; şu alanlarla yönetilmelidir:

- veri sınıfı
- amaç
- saklama politikası sürümü
- `delete_after`
- hukuki saklama istisnası
- imha bekliyor/imha edildi durumu
- imha işlemini yapan ve zamanı

İmha işlemi geri alınamazsa önce erişimi kapat, silinecek kayıtları özetle, politika/istisna kontrolü yap, sonra sil ve append-only audit kaydı bırak. Çocuk verisi genel dashboard, global arama, ekip aktivite akışı veya iş yoğunluğu kartına sızmamalı.

## 8. Eksik UI durumları ve mesajlar

### 8.1 Ekran durumları

| Durum | UI davranışı | Önerilen mesaj |
|---|---|---|
| İlk kullanım, kohort yok | Büyük boş durum + tek eylem | `Henüz size ait bir atölye yok. Program şablonundan ilk kohortunuzu oluşturun.` |
| Kohort var, oturum yok | Takvim boş, planlama çağrısı | `Bu kohortun oturumları henüz oluşturulmadı. Tekrarlı planı doğrulayın.` |
| Öğrenci yok | Roster boş durum | `Bu kohortta kayıtlı öğrenci yok. Öğrenciyi eklemek için iletişim/başvuru kaydını bağlayın.` |
| Haftalık plan eksik | İlgili hafta kırmızı değil amber uyarı | `4. hafta için hedef ve etkinlik eksik. Oturum hazır durumuna alınamaz.` |
| Yoklama bekliyor | Ana ekranda görev rozeti | `16 Aralık oturumunda 2 öğrencinin katılımı işlenmedi.` |
| Ödev bekliyor | Öğrenci bazlı kuyruk | `3 teslim geri bildirim bekliyor.` |
| Veli iletişim izni yok | İletişim aksiyonu kilitli | `Veli iletişimi için bu amaçta geçerli rıza bulunmuyor.` |
| Kayıt paylaşımı kapalı | Link alanı gizli/kilitli | `Kayıt var ancak paylaşım rızası yok. Link oluşturulmadı.` |
| Saklama tarihi yaklaşıyor | Yönetici/owner uyarısı | `Bu kohorta bağlı 4 kayıt 30 gün içinde imha kuyruğuna girecek.` |
| Yetki yok | Veri sızdırmayan güvenli boş durum | `Bu ayrıntı size açık değil.` |
| Read-only | Alanlar kilitli, neden görünür | `Bu alanı yalnız kohort sahibi veya yetkili baş editör güncelleyebilir.` |
| Geçici yardımcı ataması bitti | Erişim kesilmiş | `Bu kohort için yardımcı erişiminizin süresi doldu.` |
| Offline/kayıt başarısız | Değişiklik kaybolmadan taslak göstergesi | `Değişiklikler kaydedilemedi. Bağlantıyı kontrol edin; yeniden denemeden sayfadan ayrılmayın.` |
| Reschedule | Etkilenen öğrenci/oturum özeti | `Bu değişiklik 1 oturumu ve 4 öğrencinin takvimini etkileyecek.` |
| İptal | Kapanış zorunluluğu | `Oturum iptal edildi. Yeni tarih veya telafi kararı ekleyin.` |
| Öğrenci çekildi | Kayıt kapanışı | `Öğrencinin kohort kaydı kapatıldı. Açık ödev ve iletişim aksiyonlarını gözden geçirin.` |
| 12. hafta | Final kontrol listesi | `Program bitişi yaklaştı. Tamamlanma, rapor ve saklama tarihlerini kontrol edin.` |

### 8.2 Kritik erişim mesajları

Mesajlar “gizli kayıt var” bilgisini sızdırmamalı. Şunlar kullanılmalı:

- İyi: `Bu ayrıntı size açık değil.`
- Kaçınılmalı: `Ayşe'nin veli telefonunu görme yetkiniz yok.`
- İyi: `Bu çalışma alanında düzenleme yapamazsınız.`
- Kaçınılmalı: `Bu kaydı yalnız Merve düzenleyebilir.` — sahiplik bilgisi gereksiz ifşa olabilir.

## 9. Mevcut `prototype/index.html` incelemesi

### 9.1 Mevcut güçlü taraflar

- `Atölyeler` ana navigasyonda görünür ve genel çalışma sistemi kabuğuna uyumludur.
- Atölye ekranı sahiplik sınırını anlatan yeşil bir banner kullanır.
- Hafta görünümü, kohort kartları ve haftalık plan aynı ilk ekranda buluşur.
- Birebir ve çocuk atölyesi renklerle ayrılır; Yayın Yolu referansındaki canlı sarı/yeşil/mor dil korunmuştur.
- Kohort kapasitesi, hafta numarası, gün/saat, kanal ve öğrenci durumlarının fikir olarak görünmesi doğru yöndedir.
- `state.calendarView`, `state.serviceCatalog` gibi mevcut prototip kalıpları ileride atölye state’ine ayrıştırılabilir.

### 9.2 Mevcut eksikler ve riskler

1. `workshopsPage()` tek bir statik HTML çıktısıdır; kohort, oturum ve öğrenci alt rotaları yoktur.
2. Takvim 5 iş günü ve üç saat satırına sabitlenmiştir; hafta sonu, gerçek zaman ekseni, sürükleme, 60/90 dakikalık blok ve ay/gün görünümü yoktur.
3. “Hafta/Ay” düğmeleri görsel olarak vardır ancak işlevsel toggle değildir.
4. Oturum kartı açılmaz; tarih, link, durum, katılım, gerçek saat, iptal veya erteleme düzenlenemez.
5. Öğrenci satırları yalnız metin gösterir; öğrenci profili, yoklama, ödev, geri bildirim ve iletişim akışı yoktur.
6. Öğrenci adlarının ana atölye ekranında doğrudan görünmesi, ekran ekip özeti moduna alınırsa çocuk verisi sızıntısı yaratır.
7. `Yeni program` butonunun atölye oluşturma akışı yoktur; `Öğrencileri gör` butonu route’a bağlanmamıştır.
8. Global hızlı ekleme yalnız `Yeni iş` modalını açar; `Yeni oturum`, `Öğrenci ekle`, `Ödev ata` gibi bağlamsal eylemler bulunmaz.
9. “Özel çalışma alanı” yazısı statiktir; kullanıcının owner/read-only/assigned durumuna göre değişmez.
10. `Takvim` ana ekranı atölye oturumlarını gerçek bir veri katmanı olarak birleştirmiyor; takvim ve atölye ekranı arasında sahiplik/çakışma kontrolü yok.
11. Yoklama ve haftalık tamamlanma birbirinden ayrılmamıştır; mevcut “çalışma tamamlandı” metni hangi kanıta dayanıyor belli değildir.
12. Rıza, kayıt paylaşımı, veli iletişimi ve 6 aylık saklama uyarısı yoktur.
13. Loading, error, empty, no-access, unsaved, conflict, canceled, rescheduled ve retention-expiring durumları tasarlanmamıştır.
14. Statik örnek tarih `16 Aralık 2026` ve örnek isimler gerçek uygulama davranışını temsil etmiyor; dinamik tarih/locale/timezone katmanı için yer açılmalı.

### 9.3 Somut frontend iyileştirme listesi

#### P0 — Atölye frontend’inin tamamlanması için zorunlu

- Atölye alt navigasyonu ve rota ağacını ekle: Benim Atölyelerim, Takvim, Kohortlar, Haftalık Plan, Öğrenciler, Ödev/Geri Bildirim.
- `Benim ayrıntım / Ekip özeti` görünümünü gerçek state ve veri redaksiyonu ile çalıştır.
- Kohort detay ekranını ve iç sekmelerini oluştur.
- 7 günlük, hafta/ay/gün/liste görünümlü takvim kur; hafta sonunu dahil et.
- Oturum detay drawer’ı veya tam ekranı ekle: plan, durum, link, katılım, gerçek zaman, özet, kayıt durumu.
- “Yalnız bu oturum / bundan sonraki oturumlar” reschedule modalını ve çakışma uyarılarını ekle.
- Haftalık planı 1–12 hafta listesi, plan durumu ve açık aksiyonlarla gerçek ekran yap.
- Öğrenci listesini owner-only görünürlük ve güvenli ekip özetine göre ayır.
- Yoklama ekranında beş katılım durumunu ve sonradan düzeltme gerekçesini göster.
- Her hassas ekranda owner/read-only rozeti ve kilitli alan açıklaması kullan.

#### P1 — Operasyonun güvenli şekilde kullanılabilmesi için gerekli

- Ödev teslim kuyruğu, öğrenci bazlı geri bildirim ve görünürlük seçimi.
- Veli iletişim geçmişi; gönderim yerine önce taslak/kanal/izin kontrolü.
- Rıza amacı listesi, eksik rıza uyarıları, geri çekme durumu.
- Kayıt durumları ve paylaşılabilir linkin süre/imha bilgisi.
- 12. hafta kapanış kontrol listesi ve çocuk gözlem raporu taslağı.
- Saklama/imha uyarıları ve yetkili kullanıcı için imha kuyruğu.
- Her aksiyonda toast yerine kalıcı aktivite/audit özeti; özellikle sahiplik, reschedule, yoklama düzeltme ve rıza değişikliği.

#### P2 — İlk güvenli kullanım doğrulandıktan sonra

- Program şablonu sürümleme ve bir sonraki kohorta kopyalama.
- Yardımcı editör/süreli vekâlet ataması.
- Öğrenci/veli kontrollü portal.
- Zoom/WhatsApp/YouTube/takvim entegrasyonları.
- Waitlist, kapasite tahmini, sertifika ve gelişmiş analiz.
- Tam kayıt saklama, transkripsiyon veya AI destekli gözlem gibi yeni hassasiyet oluşturan özellikler.

### 9.4 Önerilen bileşenler

Mevcut renk dilini koruyarak şu yeni bileşenler eklenmeli:

- `OwnershipBadge`: Sahibisin / Atanmış / Ekip özeti / Yalnızca oku.
- `PermissionBanner`: Kullanıcının neyi düzenleyebildiğini açıklar.
- `WorkshopSubnav`: Atölye içi ekranları toplar.
- `CohortHeader`: program, yaş bandı, saat dilimi, kapasite ve sahipliği gösterir.
- `SessionCard`: planlanan/gerçek saat, hafta, durum, link ve çakışma rozeti.
- `SessionDrawer`: hızlı ayrıntı ve güvenli düzenleme.
- `AttendanceGrid`: öğrenci x oturum, ekran okuyucuya uygun durum butonları.
- `WeeklyPlanRow`: hedef, etkinlik, ödev, teslim, tamamlanma ve açık aksiyon.
- `HomeworkQueue`: teslim bekliyor, inceleniyor, geri bildirim verildi, eksik.
- `ConsentChecklist`: amaç bazlı rıza ve işlem etkisi.
- `RetentionNotice`: `delete_after`, kayıt sınıfı ve imha açıklaması.
- `RedactedTeamEvent`: diğer editörün yalnız meşguliyet/güvenli etiketi.
- `ConflictDialog`: çakışmanın türü, etkilenen kayıtlar, çözüm seçenekleri.

## 10. Frontend kabul kriterleri

Atölye frontend’i tamamlandı demek için aşağıdaki senaryolar prototipte gezilebilir olmalı:

1. Sahip editör kendi kohortunu açar, 12 haftalık planı görür ve bir haftayı düzenler.
2. Sahip editör yeni oturum oluşturur; 60/90 dakika ve saat dilimi görünür.
3. Sahip editör bir oturumu yalnız o hafta için erteler; sonraki haftalar değişmez.
4. Aynı editöre çakışan ikinci oturum eklenmeye çalışılır ve işlem engellenir.
5. Başka editörün kohortu ekip özeti olarak görünür; öğrenci ve veli ayrıntısı açılmaz.
6. Sahip editör oturumu başlatır, her öğrenciye yoklama verir ve oturumu tamamlar.
7. Bir öğrenci ödev teslim eder; teslim geri bildirim kuyruğuna düşer.
8. Editör özel not ile öğrenciye açık geri bildirimi farklı alanlara yazar.
9. Çocuk kohortunda recording consent yoksa kayıt paylaşma aksiyonu kilitlenir.
10. Veli iletişimi rıza yoksa gönderim aksiyonu kapalıdır ve neden açıklanır.
11. 12. hafta tamamlanırken rapor ve saklama kontrol listesi açılır.
12. Yetkisiz kullanıcı doğrudan URL/hash değiştirerek öğrenci ayrıntısına ulaşamaz; UI gizlemesi tek güvenlik katmanı değildir.
13. Read-only kullanıcı kilitli alanı, sahibi ve hassas veriyi ifşa etmeyen bir mesajla görür.
14. Reschedule, sahiplik değişimi, rıza değişimi ve yoklama düzeltmesi geçmişte görünür.
15. Mobil ekranda takvim yatay kaydırılabilir; önemli oturum aksiyonları görünür kalır; hassas öğrenci listesi ekran taşmasına neden olmaz.

## 11. Uygulama sırası

1. Rota ve durum sözlüğünü kilitle.
2. Ownership/read-only/redacted bileşenlerini çıkar.
3. Kohort genel bakış ve kohort içi sekmeleri oluştur.
4. Atölye takvimini, oturum modelini ve conflict dialog’u kur.
5. Haftalık plan + oturum kapanış akışını bağla.
6. Öğrenci + yoklama akışını ekle.
7. Ödev + geri bildirim görünürlük sınıflarını ekle.
8. Veli iletişimi, rıza ve kayıt durumlarını ekle.
9. Saklama/imha ekranlarını ve audit görünümünü ekle.
10. Yukarıdaki kabul senaryolarını owner, yardımcı, başka editör, baş editör ve yönetici perspektifleriyle test et.

## 12. Önce kesinleştirilmesi gereken operasyon kararları

Frontend’in gerçek davranışını kilitlemeden önce şu noktalar ekip kararı olarak yazılmalı:

- Yardımcı editör/co-teacher hangi alanları, hangi tarihe kadar görebilir?
- Baş editörün çocuk özel notuna erişimi varsayılan mı, gerekçeli mi?
- Yetişkin grup atölyesinde katılımcıların birbirlerinin metinlerini görme kuralı nedir?
- Kayıtlar yalnız dış link mi tutulacak, yoksa sistemde dosya olarak mı saklanacak?
- Yetişkin ödevleri, veli iletişim geçmişi ve rıza kanıtlarının saklama süreleri nedir?
- İptal ve telafi politikası; öğrencinin çekilmesi halinde kalan haftalar ve ödeme kaydı nasıl kapanır?
- Tamamlanma ölçütü yalnız operasyon kapanışı mı, yoksa katılım/ödev için ekipçe belirlenmiş eşik var mı?
- Veli iletişimi yalnız WhatsApp taslağı mı olacak, yoksa sistemden gönderim yetkisi de olacak mı?

Bu kararlar verilmeden UI’da sahte otomasyon, otomatik başarı veya otomatik veli mesajı gösterilmemeli.

## Kısa verdict

Atölye frontend’i tamamlanmış değil. Tamamlanmadan önce en az şu değişmeli: kohort içi ekran/rota yapısı kurulmalı, 7 günlük etkileşimli takvim ve oturum yaşam döngüsü eklenmeli, haftalık plan–yoklama–ödev–geri bildirim zinciri tamamlanmalı, ekip görünümü hassas veriden ayrılmalı ve çocuk rıza/saklama sınırları gerçek UI durumlarıyla gösterilmelidir. Bunlar yapılmadan mevcut ekran yalnızca görsel bir dashboard olarak kalır; editörün gerçek eğitim operasyonunu güvenli biçimde yürüten çalışma alanına dönüşmez.

