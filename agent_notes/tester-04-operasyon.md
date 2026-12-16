# Editör Bakış — Operasyon koordinatörü kullanılabilirlik testi

**Ajan:** Tester 04 — operasyon koordinatörü / yönetici yardımcısı
**Tarih:** 16 Aralık 2026
**Persona:** Ekip kapasitesi, teslim tarihleri, takvim ve görev dağılımını takip eder; editörlerin özel manuscript ve öğrenci notlarına otomatik erişemez.
**Test edilen akış:** `Çalışma Masası → Eserler & İşler → Takvim → Ekip & Yetki → Ayarlar`
**Ortam:** `prototype/index.html`, yerel HTTP üzerinden `http://127.0.0.1:8766/prototype/index.html`; örnek veriler, Yönetici rolü.

## Kısa karar

**Karar: Bir iş gününü bu panelde güvenli biçimde koordine edemem.**

Salt okunur ilk bakışta aktif iş, teslim ve gecikme sinyalleri işe yarıyor; ancak editör filtresi yanlış sonuç üretiyor, kapasite yüzdeleri ölçeksiz, özel alanlara giden eylemler rol açısından fazla görünür ve bildirim/erişim talebi/audit yüzleri yok. Bu haliyle panel yalnız manuel ikinci kontrolle düşük riskli triage için kullanılabilir.

## Bulgular

### OP-01 — Editör filtresi seçili görünmesine rağmen listeyi filtrelemiyor

- **Route:** `#/isler`
- **Adımlar:** `Eserler & İşler` açıldı → sorumlu editör combobox’ı `Zeynep Kaya` seçildi.
- **Beklenen:** Yalnız Zeynep’in sorumlu olduğu işler ve doğru sonuç sayısı gösterilmeli.
- **Gerçekleşen:** Combobox `Zeynep Kaya` seçili görünmesine rağmen `6 iş gösteriliyor`; Ali ve Merve’nin işleri de listede kaldı.
- **Önem:** **P1 / yüksek.** Görev dağılımı ve kapasite kararı yanlış kişiye bağlanabilir.
- **Düzeltme:** Sorumlu filtresini durum/arama filtreleriyle aynı türetilmiş `filteredJobs` kaynağına bağla; seçim değişince satırlar, sayaç ve boş durum birlikte güncellensin.
- **Kabul testi:** Her editör seçimi yalnız o editörün işlerini gösterir; sonuç sayısı satır sayısıyla eşleşir; `Tümü` seçimi tüm işleri geri getirir; ekran okuyucu seçili filtreyi duyurur.

### OP-02 — Kapasite özeti karar vermek için ölçeksiz

- **Route:** `#/ekip`, ayrıca `#/` Çalışma Masası
- **Adımlar:** Çalışma Masası metrikleri ve Ekip & Yetki kartları incelendi.
- **Beklenen:** Koordinatör kişi bazında kapasite, dönem, toplam iş yükü ve teslim baskısını karşılaştırabilmeli.
- **Gerçekleşen:** Zeynep `%72`, Ali `%58`, Merve `%44` görünüyor; fakat bunun saat, puan, görev adedi veya hangi hafta için olduğu yazmıyor. Kartlarda aktif iş ve yaklaşan teslim sayısı var, fakat doluluk hedefi, müsait saat, geciken iş ve aşırı yük uyarısı yok.
- **Önem:** **P1 / yüksek.** Yüzde tek başına eyleme dönük kapasite metriği değil; yanlış atama riski doğurur.
- **Düzeltme:** Her kapasite değerine dönem ve payda ekle: `Bu hafta 18/25 saat`, `2 aktif iş`, `1 teslim`, `1 gecikmiş`; eşik ve neden tooltip’i göster. Ekip görünümünde yükü özel notlardan ayır.
- **Kabul testi:** 14–20 Aralık seçiliyken her editör için kullanılan/toplam kapasite, teslimler ve gecikmeler görünür; toplamlar iş listesiyle tutarlıdır; eşik aşımı açık metinle belirtilir.

### OP-03 — Özel not ve öğrenci alanları yönetici koordinatör için fazla erişilebilir görünüyor

- **Route:** `#/isler/1` ve `#/atolyeler`
- **Adımlar:** İş detayında `Notlar` sekmesi açıldı; Atölyeler ekranı ve `Öğrencileri gör` eylemi incelendi.
- **Beklenen:** Koordinatör güvenli özeti görmeli; editörün özel notlarına veya öğrenci ayrıntılarına erişim eylemi görmemeli.
- **Gerçekleşen:** İş detayında “Bu alan yalnızca yetkili editörün özel notlarını gösterir” denmesine rağmen `＋ Not ekle` düğmesi görünür. `Düzenle` ve `Durumu değiştir` de rolü doğrulamadan görünür. Atölyeler ekranı öğrenci baş harfleriyle birlikte “geri bildirim bekliyor”, “bu hafta yok” gibi durumları ve `Öğrencileri gör` eylemini yönetici rolünde gösteriyor.
- **Önem:** **P0 / kritik gizlilik ve rol kusuru.** Not içeriği bu turda açılmadı; fakat korumalı alana giden affordance ve öğrenci durumu zaten gereksiz ifşa yüzeyi oluşturuyor.
- **Düzeltme:** Yetkiyi yalnız banner metniyle değil eylem seviyesinde uygula. Koordinatörde özel not sekmesini ve öğrenci ayrıntı eylemini kaldır; yerine `Özel alan — erişim talep et` gibi redakte edilmiş durum göster. `Düzenle`, `Durumu değiştir`, `Not ekle` yalnız yetkili rol/owner için render edilsin.
- **Kabul testi:** Koordinatör persona ile hiçbir özel not metni, öğrenci notu, bireysel çalışma durumu veya düzenleme düğmesi görünmez; sorumlu editör ile aynı route’ta ilgili eylemler görünür; her reddedilen erişim audit kaydına düşer.

### OP-04 — Ekip özeti görünümü güvenli kapsamı kanıtlamıyor

- **Route:** `#/takvim`
- **Adımlar:** `Ekip özeti` düğmesine basıldı; önceki/sonraki hafta, `Bugün` ve `Hafta/Ay` kontrolleri gözden geçirildi.
- **Beklenen:** Ekip özeti ile kişisel ayrıntı arasında veri kapsamı ve etkin durum net biçimde değişmeli; koordinatör teslim ve meşguliyeti güvenli özet olarak görmeli.
- **Gerçekleşen:** `Ekip özeti` tıklamasından sonra takvim içeriğinde görünür bir kapsam değişimi olmadı; düğmeler/hafta görünümü aynı kaldı. Saat ekseni, kapasite blokları, çakışma ve kişi bazlı meşguliyet yok. `Bugün`, ileri/geri ve Hafta/Ay kontrollerinin sonucu doğrulanamadı; prototip akışında tarih/ızgara güncellenmedi.
- **Önem:** **P1 / yüksek.** Takvim, günlük dağıtım için güvenilir planlama yüzeyi değil.
- **Düzeltme:** Görünüm state’ini veriyle bağla; kişisel görünümde ayrıntılı event, ekip görünümünde `Meşgul / Teslim / Atölye` redaksiyonu kullan. Saat/süre, çakışma, owner ve read-only durumlarını göster.
- **Kabul testi:** `Benim ayrıntım` ve `Ekip özeti` arasında event başlığı/ayrıntısı gerçekten değişir; ileri/geri ve `Bugün` tarih state’ini değiştirir; Hafta/Ay farklı tarih ızgarası render eder; ekip görünümünde özel başlık/not görünmez.

### OP-05 — Bildirim, erişim talebi ve ekip düzeyi audit yüzü yok

- **Route:** tüm ekranlar; özellikle `#/` ve `#/ayarlar`
- **Adımlar:** Üst bardaki `Bildirimler` düğmesine basıldı; Ayarlar açıldı; kullanıcı/rol ve diğer ayar satırları denenerek route değişimi gözlendi.
- **Beklenen:** Koordinatör geciken iş, yaklaşan teslim, kapasite değişimi ve erişim taleplerini tek kuyruğa almalı; kim neyi değiştirdiğini ekip düzeyinde inceleyebilmeli.
- **Gerçekleşen:** `Bildirimler` düğmesi aktif görünmesine rağmen panel, liste, sayaç veya okundu durumu açmadı. Ayarlar’da kullanıcı/roller, hizmet kataloğu, durum kuralları ve arşiv düğmeleri görünür fakat tıklanınca `#/ayarlar` üzerinde kaldı. Erişim talepleri için kuyruk ve ekip düzeyi audit ekranı bulunmuyor; yalnızca iş detayında sınırlı `Geçmiş` sekmesi var.
- **Önem:** **P1 / yüksek.** Gün içi koordinasyon ve güvenlik olaylarının takibi manuel kanallara kalıyor.
- **Düzeltme:** Bildirim merkezini okunmamış sayaç, kaynak, önem, ilgili kayıt ve güvenli deep-link ile ekle. `Erişim talepleri` ve `Audit` için ayrı read-only ekran/route oluştur; Ayarlar satırlarını gerçek route veya disabled bilgi satırı yap.
- **Kabul testi:** Bildirim düğmesi açılır panel verir; geciken iş ve erişim talebi listelenir; her bildirim ilgili güvenli kayda gider; audit filtresi kullanıcı/tarih/eylemle çalışır; işlevsiz ayar satırı kalmaz.

### OP-06 — Tablo sıralaması ve ileri filtre yüzü yok; geciken filtresi tek başına yetersiz

- **Route:** `#/isler`
- **Adımlar:** İş tablosu başlıkları ve filtre satırı incelendi; `Geciken 1` ve durum filtresi kullanıldı.
- **Beklenen:** Koordinatör teslim, öncelik, durum ve sorumluya göre sıralayıp birden fazla kriteri birlikte uygulayabilmeli.
- **Gerçekleşen:** `Geciken 1` ve durum filtresi çalıştı; ancak tablo başlıklarında sıralama düğmesi/aktif sıralama işareti yok. `＋ Filtre` eyleminin açtığı görünür bir ek filtre yüzü yok. Filtrelerin birbiriyle birleştiği, temizlendiği ve sonuçların duyurulduğu açık değil.
- **Önem:** **P2 / orta-yüksek.** Günlük “önce neyi ele almalıyım?” kararını yavaşlatır; OP-01 ile birlikte risk büyür.
- **Düzeltme:** `Teslim`, `Öncelik`, `Durum`, `Sorumlu` için `aria-sort` destekli sıralama ekle; aktif filtre çipleri, `Filtreleri temizle` ve sonuç özeti göster.
- **Kabul testi:** Her sıralama iki yönlü çalışır; aynı sıralama state’i yenilemede korunur; birleşik filtre sonucu satırlarla eşleşir; temizleme tek eylemle tüm filtreleri kaldırır.

### OP-07 — Mobilde arama ve yoğun planlama yüzeylerine alternatif yol yok

- **Route:** global üst bar, `#/isler`, `#/takvim`
- **Adımlar:** Prototip CSS’i ve mevcut responsive kırılımlar incelendi; `@media (max-width:780px)` altında arama, drawer, tablo ve takvim davranışı kontrol edildi.
- **Beklenen:** Telefon ekranında koordinatör iş arayabilmeli, menüyü güvenli açıp kapatabilmeli ve planı yatay kaydırırken bağlamını koruyabilmeli.
- **Gerçekleşen:** Mobil kırılımda global `.search` tamamen gizleniyor; alternatif arama yüzü yok. Sol menü drawer’a dönüşüyor fakat backdrop/Escape/`aria-expanded`/`aria-controls` ve scroll kilidi görünmüyor. İş tablosu `min-width:780px`, takvim kolonları en az `100px`; yatay kaydırmada ilk bağlamın sabit kalacağı bir çözüm yok. Bu turda CUA/Chrome viewport güvenlik kısıtı nedeniyle gerçek 390 px cihaz emülasyonu çalıştırılamadı; bulgu bu nedenle statik responsive kanıt olarak sınıflanmıştır.
- **Önem:** **P2 / orta-yüksek.** Mobilde geciken işi bulma ve takvimde kişi/tarih bağlamını koruma zorlaşır.
- **Düzeltme:** Mobilde aramayı menü veya ayrı modal/sheet içine taşı; drawer’a backdrop, Escape, focus yönetimi ve ARIA state ekle. `<640px` için tabloyu kritik alanlı kart/stacked row veya sticky ilk sütuna çevir; takvimde agenda görünümünü varsayılan yap.
- **Kabul testi:** 390×844 ve 768×1024’te arama erişilebilir; drawer açılıp kapanır ve focus döner; iş listesinde başlık/sorumlu/durum/teslim aynı satırda anlaşılır; takvimde tarih ve event sahibi yatay kaydırmada kaybolmaz.

### OP-08 — İş ve ayar eylemleri rol/klavye açısından güvenilir değil

- **Route:** `#/isler`, `#/isler/1`, `#/ayarlar`
- **Adımlar:** Tablo satırı, iş detayındaki `Düzenle`, `Durumu değiştir`, `Not ekle` ve Ayarlar satırları gerçek kullanıcı eylemi olarak incelendi.
- **Beklenen:** Kullanıcı yalnız yetkili eylemleri görmeli; kayıt açma ve ayar alt ekranları klavye ile de gezilebilir olmalı.
- **Gerçekleşen:** İş satırları ve dashboard iş özetleri görünüşte tıklanabilir; ancak semantik link/klavye odağı yok. İş detayında yetki metni kısıt koyarken eylem düğmeleri yine görünür. Ayarlar satırları buton gibi görünmesine rağmen alt ekran açmıyor.
- **Önem:** **P1 / yüksek.** Yanlış kullanıcıda “yapılabilir” algısı, klavye kullanan koordinatörde ise akış kopması yaratır.
- **Düzeltme:** İlk hücreyi gerçek link yap; satır tamamı tıklanacaksa Enter/Space ve focus davranışı ekle. Eylemleri yetkiye göre render et; alt ayar satırlarını gerçek route’a bağla veya eylem görünümünü kaldır.
- **Kabul testi:** Tab sırası dashboard → filtre → tablo linkleri → detay eylemleri şeklinde ilerler; Enter ile iş açılır; koordinatör yetkisiz eylemi görmez; her ayar satırı gerçek alt ekrana gider.

## Güvenli koordinasyon kararı

Panel şu an yalnız şu düşük riskli işleri destekliyor: toplam iş sayısını görmek, geciken filtresini açmak, durum filtresiyle kaba triage yapmak ve iş detayındaki güvenli üst özeti okumak. Şu kararlar için güvenilmez: kişiye iş dağıtmak, kapasiteye göre tarih sözü vermek, erişim talebi onaylamak, özel alan sınırını denetlemek, bildirimleri takip etmek ve audit incelemek.

**Son hüküm:** **Hayır — bir iş gününü güvenli biçimde koordine etmeye hazır değil.** Minimum geçiş kapısı: OP-01, OP-03 ve OP-05’in P0/P1 düzeltmeleri; ardından OP-02/04 ile kapasite ve takvim state’lerinin gerçek veriye bağlanması.

## Doğrulama sınırı

- Kod değiştirilmedi; bu rapor dışında ortak dosyalara dokunulmadı.
- Gerçek backend, kalıcı yetki enforcement’ı ve çoklu kullanıcı oturumu yok; bu nedenle güvenlik bulguları UI’daki görünürlük/affordance seviyesindedir.
- `file://` URL’si Chrome güvenlik politikasıyla engellendiği için aynı `prototype/index.html` yerel HTTP sunucusundan açıldı.
- Mobil 390 px cihaz emülasyonu tarayıcı altyapısı tarafından kullanılamadı; OP-07 statik CSS kanıtı olarak ayrıca işaretlendi.
