# Editör Bakış — Bilgi Mimarisi ve UX Denetimi

**Rol:** Agent 1 — Information Architecture & UX Audit Lead  
**Tarih:** 16 Aralık 2026  
**Kapsam:** `SISTEM-TASARIM-BRIFI.md`, `UI-UX-KONTROL-SISTEMI.md`, `UI-UX-TASARIM-STANDARTLARI.md`, `prototype/index.html`  
**Durum:** Yalnızca denetim; ortak proje dosyaları değiştirilmedi.

## 1. Kısa hüküm

Temel ürün fikri doğru: hizmetler menüye dağılmıyor, eser/proje içinde seçilen hizmet kalemlerine dönüşüyor; atölyeler ayrı bir editör çalışma alanı olarak ele alınıyor; kişisel takvim ile ekip özeti ayrılıyor.

Ancak frontend tamamlanmadan önce tek bir bilgi mimarisi sözleşmesi kilitlenmeli. Şu an dört farklı seviye aynı anda “ana navigasyon” gibi davranıyor:

1. Tam sistem brifindeki 8 alan,
2. Tasarım standartlarındaki 11 birinci seviye madde,
3. UI/UX kontrol sistemindeki 7 prototip rotası,
4. Prototipteki 6 görünür nav öğesi ve kodda kalan gizli `/yayinyolu` rotası.

Bu durum kullanıcıda yalnızca “fazla menü” problemi yaratmaz. Aynı işin birden fazla yeri varmış hissi doğurur; sahiplik, yetki ve veri hassasiyeti sınırlarını da bulanıklaştırır.

**Frontend tamamlanmadan önce zorunlu değişiklik:** tek kanonik navigasyon; Yayın Yolu’nun UI, route, katalog ve dokümanlardan temizlenmesi; proje ve atölye detaylarında alt sekme hiyerarşisinin kurulması; rol/sahiplik davranışının prototipte örnek veriyle bile tutarlı hale getirilmesi.

## 2. Denetim yöntemi ve kaynaklar

Denetimde her alan şu beş soruyla değerlendirildi:

- Kullanıcı bu alanı doğal olarak nerede arar?
- Bu ekranda tek birincil iş nedir?
- Kim okuyabilir, kim değiştirebilir?
- Veri yokken, hata varken veya erişim yokken ne görür?
- Masaüstü ve mobilde aynı iş akışı nasıl korunur?

Kaynaklarda öne çıkan kanıtlar:

- `SISTEM-TASARIM-BRIFI.md` 4. bölüm: 8 ana alan; 5. bölüm: onlarca alt ekran.
- `UI-UX-KONTROL-SISTEMI.md` 1–2. bölümler: Yayın Yolu’nun MVP navigasyonundan çıkarıldığı ve 7 prototip rotasının esas alındığı yazıyor.
- `UI-UX-TASARIM-STANDARTLARI.md` 5. bölüm: 11 birinci seviye navigasyon maddesi; 13–18. bölümler: masaüstü çalışma sistemi ve önceki 5 bölüm/14 sekme yaklaşımı.
- `prototype/index.html` 387–393: görünür nav yalnızca Çalışma Masası, Eserler & İşler, Takvim, Atölyeler, Ekip & Yetki, Ayarlar.
- `prototype/index.html` 402–404: hizmet kataloğunda Yayın Yolu kalemleri hâlâ bulunuyor.
- `prototype/index.html` 437–448 ve 528–537: `/yayinyolu` route’u kodda çalışıyor, fakat görünür nav’da yok.
- `prototype/index.html` 456–470: dashboard “Ömer” diye açılıyor fakat “mine” işleri `Zeynep Kaya` adına filtreleniyor.
- `prototype/index.html` 512–519: Atölyeler, Yayın Yolu ve diğer sayfaların büyük bölümü tek statik yüzey olarak çizilmiş; alt ekran rotaları yok.

## 3. Mevcut bilgi mimarisinin sorunları

### 3.1 Kaynak doğruluğu sorunu

En kritik sorun, kararların farklı belgelerde güncellenmemiş kalmasıdır.

| Konu | Tam sistem brifi | UI/UX kontrol sistemi | Prototip | Denetim sonucu |
|---|---|---|---|---|
| Yayın Yolu | Tam ürün alanı | MVP’den çıkarıldı | Nav’da yok ama route ve katalogda var | Karar yarım uygulanmış |
| Editoryal Operasyon | Ayrı ana alan | Ayrı rota yok | Ayrı rota yok | Doğal ev belirsiz |
| Yönetim | Ayrı ana alan | Ayarlar ile sadeleştirilmiş | Yalnız Ayarlar | Rol ve admin hiyerarşisi eksik |
| Çalışma Masası altları | 5 alt ekran | Tek `/` ekranı | Dashboard bileşenleri | Kuyruk, haftalık plan ve blocker görünümü yok |
| Atölye altları | 9 alt ekran | Tek `/atolyeler` ekranı | Tek statik ekran | Detay navigasyonu eksik |
| Ekip ve yetki | 6 alt ekran | Tek `/ekip` ekranı | Tek statik ekran | Operasyon görünümü ile yönetim yetkisi karışıyor |

Bu tablo, yeni bir ekran eklemekten önce “hangi doküman ve route kanoniktir?” sorusunun çözülmesi gerektiğini gösteriyor.

### 3.2 Fazla üst seviye alan

Hizmet kalemleri, görevler, dosyalar, revizyonlar, kalite kontrol ve teslimatlar editoryal mutfağın gerçek parçalarıdır; fakat bunları ayrı ana menü öğeleri yapmak günlük kullanımda parçalanma yaratır. Editörün zihinsel modeli şudur:

```text
Eser / iş
  → seçilen hizmet kalemleri
    → dosya, görev, kontrol, revizyon, teslim
```

Bu nedenle `Editoryal Operasyon` ürün alanı olarak korunabilir, ancak ilk seviye menüde altı ayrı kuyruk gibi açılmamalıdır. Proje detayında bağlamlı sekmeler, Çalışma Masası’nda da çapraz proje kuyrukları kullanılmalıdır.

### 3.3 Aynı takvim için üç farklı ev

Şu an şu kavramlar aynı anda var:

- Çalışma Masası → Takvim,
- Atölyeler → Atölye Takvimi,
- Takvim → Kişisel takvim / Ekip takvimi,
- Ekip & Yetki → Takım Takvimi.

Bunlar dört ayrı takvim değil, tek takvimin farklı filtreleri ve yetki görünümleridir. Dört ayrı sayfa olarak bırakılırsa kullanıcı “oturum nerede, teslim nerede, kişisel plan nerede?” diye dolaşmak zorunda kalır.

### 3.4 Yönetim ile günlük ekip görünürlüğü karışıyor

`Ekip & Yetki` altında ekip listesi, kapasite, takım takvimi, roller, erişim talepleri ve audit aynı seviyede duruyor. Bunların kullanıcı niyeti farklıdır:

- Editör: ekibin güvenli yoğunluk özetini görmek ister.
- Baş editör: atama ve kapasite kararı vermek ister.
- Yönetici: rol, erişim, audit ve politika yönetir.

Bu nedenle günlük ekip görünümü ile yönetimsel yetki/audit aynı sekme setinde görünmemeli. `Ekip & Yetki` adı bile editöre kendi rolünü değiştirebileceği izlenimi verebilir.

### 3.5 Atölye ayrı bir çalışma alanı olarak doğru, fakat tek sayfaya sıkışmış

Atölye alanının bağımsız tutulması doğru bir karardır. Fakat atölye ekranında program, kohort, takvim, öğrenci, haftalık plan, yoklama, ödev/geri bildirim ve rıza/saklama birbirine bağlı gerçek işlemlerdir. Bunlar tek uzun dashboard içinde gösterildiğinde:

- kullanıcı bir öğrencinin detayına güvenilir şekilde gidemez,
- bir oturumdan yoklama ve haftalık plana geçiş doğal olmaz,
- çocuk/veli hassasiyeti için erişim sınırı ekran bağlamında gösterilemez,
- haftalık operasyonun “bugün ne yapmalıyım?” akışı kaybolur.

Atölye alanında üst seviye bir liste ve her kohort için detay çalışma alanı gerekir.

## 4. Önerilen kanonik bilgi mimarisi

### 4.1 Birinci seviye navigasyon

Önerim, günlük editör kullanımını dört ana alanda tutmak; iki alanı rol bazlı ikincil alana almak:

```text
Editör Bakış
├─ Çalışma Masası                 günlük başlangıç ve kişisel kuyruk
├─ Eserler & İşler                başvuru, teklif, eser, yazar, proje
├─ Atölyeler                      program, kohort, öğrenci ve eğitim akışı
├─ Takvim                         tek kanonik takvim; filtrelerle ayrışır
├─ Ekip                           baş editör/yönetici için kapasite ve atama görünümü
└─ Yönetim                        yalnız uygun roller için ayarlar, finans, erişim, audit
```

**Yayın Yolu birinci veya ikinci seviye navigasyonda bulunmamalı.** Kullanıcının açık kararına göre bu ürünün editör operasyonunda bir çalışma alanı değildir. Kamu sitesi yalnızca görsel dil ve marka referansıdır.

### 4.2 Çalışma Masası

Çalışma Masası dört ayrı menü öğesi değil, tek bir çalışma yüzeyi olmalıdır:

```text
Çalışma Masası
├─ Genel Bakış                  varsayılan görünüm
├─ Benim kuyruğum               görev, teslim, review, revizyon
├─ Bu hafta                     haftalık taahhüt, blocker, plan
└─ Bekleyenler                  blocker, review ve yanıt bekleyen işler
```

Bu alt görünümler üstte sekme veya görünüm seçici olarak çalışabilir. Sol menüye ayrı ayrı çıkarılmaları gerekmez.

**Birincil eylem:** “Sıradaki işe git”.  
**İkincil eylemler:** “Bu haftayı planla”, “Blocker bildir”.  
**Sahiplik:** Editör yalnız kendi kuyruğunu ve kendi planını değiştirir; baş editör yetkisi varsa atama/review işlemleri görünür.

### 4.3 Eserler & İşler

Bu alan operasyonun ana girişidir. Alt sekmeler şu sırada olmalı:

```text
Eserler & İşler
├─ İşler                       varsayılan; aktif proje kuyruğu
├─ Başvurular                  işe dönüşmemiş talepler
├─ Teklifler                   kapsam/fiyat/onay aşaması
├─ Eserler                     kalıcı eser kayıtları
└─ Yazarlar                    kişi ve ilişki kayıtları
```

`Projeler` ayrı bir üst sekme olmak zorunda değildir; `İşler` görünümünün kayıt türü ve filtrelenebilir çalışma durumudur. Eğer ürün dilinde “Proje” teknik olarak vazgeçilmezse, `İşler` ekranında `Aktif projeler` görünümü olarak tutulmalıdır.

**Birincil eylem:** `Yeni iş`.  
**Doğal oluşturma akışı:** Yazar/eser → alan → çoklu hizmet kalemi → kapsam/sıra → sahip → teslim planı.  
**Sahiplik:** İş görünür olabilir; hizmet kalemi, görev, dosya ve özel not değişiklikleri ilişki/rol kontrolüne bağlıdır.

### 4.4 Proje detay hiyerarşisi

Bir proje açıldığında ekranın asıl çalışma alanı burasıdır. Önerilen sekmeler:

```text
Proje detayı
├─ Özet
├─ Kapsam                      seçilmiş hizmet kalemleri ve sıra
├─ Plan                        görevler, bağımlılık, teslim planı
├─ Dosyalar                    sürümler ve erişim
├─ Kontrol                     kalite kontrol + review
├─ Revizyonlar                 yazar dönüşü ve revizyon turları
├─ Teslimatlar                 gönderilen sürümler ve kabul
├─ Notlar                      görünür / özel not ayrımı
└─ Geçmiş                      kullanıcı aktivitesi ve audit ayrımı
```

`Hizmet Kalemleri`, `Görevler`, `Dosya Merkezi`, `Kalite Kontrol` ve `Teslimatlar` burada bağlamlıdır. Bunlar ayrı ana menüde tekrar edilmemelidir.

Çapraz proje ihtiyaçları için Çalışma Masası’nda kayıtlı kuyruklar bulunabilir:

- Bana ait görevler
- Review bekleyenler
- Revizyon bekleyenler
- Teslim yaklaşanlar
- Blocker’lar

Bu yaklaşım hem editörün işini bağlamdan koparmaz hem de baş editörün tüm projeler üzerinde kontrol kuyruğu kurmasına izin verir.

### 4.5 Atölyeler

Atölyeler bağımsız ana alan olarak kalmalı, fakat dashboard yerine iki katmanlı olmalıdır:

```text
Atölyeler
├─ Genel Bakış                  bu hafta ve acil eğitim işleri
├─ Programlar                   tekrar kullanılabilir eğitim şablonları
├─ Kohortlar                    gerçek grup/birebir dönemleri
└─ Öğrenciler                   yalnız yetkili kohort ilişkileri

Kohort detayı
├─ Genel
├─ Oturumlar / Takvim
├─ Öğrenciler
├─ Haftalık Plan
├─ Yoklama
├─ Ödev & Geri Bildirim
└─ Rıza & Saklama               yalnız yetkili rol ve çocuk alanında
```

**Birincil eylem:** Atölye genel bakışında `Oturumu aç` veya `Bugünkü plan`; boş durumda `Yeni program`.  
**Sahiplik:** Kohort sahibi editör kendi öğrencilerini, oturumlarını, haftalık planını, yoklamasını ve geri bildirimini değiştirir. Başka editör yalnız izin verilen güvenli özeti görür.  
**Çocuk verisi:** Öğrenci/veli bilgisi genel ekip aramasına ve dashboard özetine girmez; ekranın üstünde hassasiyet/erişim şeridi kalır.

### 4.6 Takvim

Tek kanonik Takvim ekranı kullanılmalı:

```text
Takvim
├─ Görünüm: Benim ayrıntım | Ekip özeti
├─ Kapsam: İşler | Atölyeler | Toplantılar | Teslimler
├─ Zaman: Gün | Hafta | Ay | Ajanda
└─ Filtre: Editör, kohort, proje, durum
```

`Atölyeler → Takvim` ve `Ekip → Takım Takvimi` ayrı veri evleri değil, bu ekranın ön filtrelenmiş görünümleri olmalıdır. Deep-link yine mümkün olabilir: `/takvim?scope=workshops&cohort=...`.

**Birincil eylem:** `Çalışma bloğu ekle` veya mevcut bağlama göre `Oturum ekle`.  
**Sahiplik:** Kendi çalışma bloğu/oturumu düzenlenebilir; başkasının ayrıntısı yalnız güvenli özet olarak görünür. Kanonik proje teslim tarihi takvim sürükle-bırak ile değişmez.

### 4.7 Ekip ve Yönetim

`Ekip` günlük operasyon, `Yönetim` sistem yönetimi olarak ayrılmalı:

```text
Ekip
├─ Ekip özeti                  görünür iş yükü ve uygunluk
├─ Kapasite                    iş + atölye yükü + buffer
└─ Atama                       yalnız baş editör/yönetici

Yönetim [rol bazlı]
├─ Kullanıcılar ve roller
├─ Erişim talepleri
├─ Audit
├─ Raporlar
├─ Finans
├─ Bildirimler
├─ Şablonlar
└─ Sistem ayarları
```

`Takım Takvimi`, Ekip içinde ayrı bir menü değil, Takvim’in ekip görünümüne deep-link olmalı. `Roller & Yetkiler`, `Erişim Talepleri` ve `Audit` normal editöre hiç gösterilmemeli; butonu gizlemek yerine route ve işlem yetkisi de ayrıca reddedilmeli.

## 5. Ekran denetim matrisi

Aşağıdaki matris tam brifteki alanları kanonik eve, birincil eyleme ve minimum davranışa bağlar.

### 5.1 Çalışma Masası ve çapraz operasyon ekranları

| Ekran/görünüm | Doğal ev | Birincil eylem | Sahiplik sınırı | Boş durum | Mobil |
|---|---|---|---|---|---|
| Genel Bakış | Çalışma Masası | Sıradaki işe git | Kişisel veri + güvenli ekip özeti | “Bugün sıranda iş yok”; takvime/iş kuyruğuna yönlendir | Özet metrikler yatay değil, eylem listesi önce |
| Benim İşlerim | Çalışma Masası → Benim kuyruğum | İşi aç / devam et | Sadece kullanıcının görevi | “Kuyruğun boş”; planlanan işler ve atölye oturumları önerilir | Liste satırı kartlaşır, teslim ve sonraki adım üstte |
| Haftalık Plan | Çalışma Masası → Bu hafta | Bu haftaya al | Kişi kendi planını düzenler; teslim taahhüdü rol bazlı | Backlog’dan iş seçme çağrısı | Tek kolon, sürükle yerine “Bu haftaya al” aksiyonu |
| Blocker & Review | Çalışma Masası → Bekleyenler | Blocker bildir / review aç | Blocker sahibi ve review rolü ayrıdır | “Açık blocker yok” başarı durumu | Filtrelenmiş ajanda; detay alt çekmece |
| Dosya kuyruğu | Çalışma Masası kayıtlı görünüm + proje Dosyalar | Sürümü aç / yükle | Dosya sınıfı ve proje ilişkisi belirler | “Bekleyen dosya yok” + yeni sürüm | Dosya türü, sürüm ve erişim öncelikli |
| Review kuyruğu | Çalışma Masası kayıtlı görünüm + proje Kontrol | Kontrol listesine başla | Review yapan baş editör/atanmış rol | “İnceleme bekleyen yok” | Adım adım kontrol ekranı |
| Revizyon kuyruğu | Çalışma Masası kayıtlı görünüm + proje Revizyonlar | Talebi sınıflandır | İlgili hizmet kalemi sahibi | “Açık revizyon yok” | Talep özeti ve kapsam içi/dışı kararı üstte |
| Teslim kuyruğu | Çalışma Masası kayıtlı görünüm + proje Teslimatlar | Teslim paketini oluştur | Teslim eden ve teslim onayı ayrıdır | “Yaklaşan teslim yok” | Sabit alt eylem çubuğu |

### 5.2 Eserler & İşler

| Ekran | Doğal ev | Birincil eylem | Sahiplik sınırı | Boş durum | Mobil |
|---|---|---|---|---|---|
| İşler | Eserler & İşler → İşler | Yeni iş / işi aç | Liste görünür; detay düzenleme ilişki ve role bağlı | İlk iş oluştur veya filtreyi temizle | Tablo yerine karar kartı; kritik alanlar ilk sırada |
| Başvurular | Eserler & İşler → Başvurular | Başvuruyu değerlendir | Operasyon sahibi; hassas iletişim rol bazlı | İlk başvuruyu al | Adım adım değerlendirme |
| Teklifler | Eserler & İşler → Teklifler | Teklif kapsamını oluştur/gönder | Finans ve sözleşme sınırlı | Başvurudan teklif oluştur | Bölümlü form, taslak kaydı görünür |
| Eserler | Eserler & İşler → Eserler | Eseri aç / proje başlat | Eser kimliği kalıcı; proje işlemleri ayrı | İlk eseri ekle | Eser özeti + ilişkili projeler |
| Yazarlar | Eserler & İşler → Yazarlar | Yazar profilini aç | İletişim/özel not rol bazlı | Yazar kaydı ekle | İletişim bilgisi maskeli/özetli |
| Yeni iş | Eserler & İşler içi modal/akış | Hizmet kapsamını kaydet | Normal editör başka editör atayamaz; yetkili rol atayabilir | — | Modal yerine tam ekran adım akışı |
| Proje özeti | Proje detayı → Özet | Sonraki adımı aç | Özel notlar ayrı | Kapsamsız proje uyarısı | Üstte sabit kimlik ve durum |
| Kapsam | Proje detayı → Kapsam | Hizmet kalemi ekle | Kalem sahibi ve kapsam rol bazlı | “Henüz hizmet seçilmedi” + ekle | Hizmet seçici full-screen |
| Plan | Proje detayı → Plan | Görev oluştur/ilerlet | Görev sahibi kendi ilerlemesini günceller | Kapsamdan görev üret | Liste/ajanda alternatifi |
| Dosyalar | Proje detayı → Dosyalar | Sürüm yükle/aç | Dosya erişim sınıfı görünür | Orijinal dosyayı yükle | Sürüm listesi ve büyük yükle butonu |
| Kontrol | Proje detayı → Kontrol | Kontrol listesine başla | Review kararı rol bazlı | Hizmete göre kontrol listesi oluştur | Bir soru/karar bir ekran |
| Revizyonlar | Proje detayı → Revizyonlar | Revizyon talebini kaydet | Kapsam dışı kararı yetkili rol | İlk talebi ekle | Talep kartı + tur bilgisi |
| Teslimatlar | Proje detayı → Teslimatlar | Teslim paketi oluştur | Teslim tarihi ile çalışma bloğu ayrıdır | İlk teslimi hazırla | Paket özeti + sabit teslim eylemi |
| Notlar | Proje detayı → Notlar | Görünürlük seçip not ekle | Özel not yalnız yetkili kişiye | “Henüz not yok” ve görünürlük açıklaması | Görünürlük etiketi her notta |
| Geçmiş | Proje detayı → Geçmiş | Değişiklik ayrıntısını aç | Kullanıcı aktivitesi ve audit ayrı | “Henüz değişiklik yok” | Zaman çizelgesi |

### 5.3 Atölyeler

| Ekran | Doğal ev | Birincil eylem | Sahiplik sınırı | Boş durum | Mobil |
|---|---|---|---|---|---|
| Atölye genel bakış | Atölyeler | Bugünkü oturumu aç | Yalnız sahip olunan/izin verilen kohortlar | “Henüz kohortun yok” + program oluştur | Bugünün oturumu ilk blok |
| Programlar | Atölyeler → Programlar | Program şablonu oluştur | Yetkili editör/operasyon | Program şablonu ekle | Liste kartları |
| Kohortlar | Atölyeler → Kohortlar | Kohortu aç | Kohort sahibi belirleyici | Programdan kohort oluştur | Tarih, sahip, kapasite üstte |
| Kohort genel | Kohort detayı → Genel | Bu haftaya git | Sahiplik şeridi | Öğrenci/oturum ekleme çağrısı | Tek kolon |
| Oturumlar/takvim | Kohort detayı → Oturumlar | Oturumu başlat/tamamla | Sahibi düzenler | İlk oturum planla | Ajanda görünümü varsayılan |
| Öğrenciler | Kohort detayı → Öğrenciler | Öğrenci aç / ekle | Çocuk ve veli verisi yalnız yetkili kişide | Öğrenci ekle + rıza gereksinimi | İsim, katılım, sonraki adım |
| Haftalık plan | Kohort detayı → Haftalık Plan | Haftayı tamamla | Sahibi planı değiştirir | Program şablonundan hafta oluştur | Hafta kartları |
| Yoklama | Kohort detayı → Yoklama | Katılımı kaydet | Sahibi veya yetkili yardımcı | Oturum seçerek yoklama al | Öğrenci satırları büyük hedef alanlı |
| Ödev & Geri Bildirim | Kohort detayı → Ödev | Geri bildirim gönder | Görünürlük: öğrenci/veli/özel/review | İlk çalışma iste | Teslim ve feedback aynı akış |
| Rıza & Saklama | Atölyeler → Yönetimli görünüm | Rıza durumunu güncelle | Yönetici/baş editör/atölye sahibi | “Rıza kaydı yok” uyarısı | Hassas alanlar daraltılmış; yanlış paylaşım önlenir |

### 5.4 Takvim, Ekip ve Yönetim

| Ekran | Doğal ev | Birincil eylem | Sahiplik sınırı | Boş durum | Mobil |
|---|---|---|---|---|---|
| Takvim — Benim | Takvim | Çalışma bloğu/etkinlik ekle | Kendi ayrıntısı | “Bu hafta planın boş” | Gün/ajanda varsayılan |
| Takvim — Ekip | Takvim → Ekip özeti | Filtrele / uygunluğu incele | Diğerlerinin yalnız güvenli özeti | “Bu aralıkta ekip kaydı yok” | Liste özeti; geniş grid değil |
| Ekip özeti | Ekip | Uygun editörle atama önerisi | Editör özel notu gizli | Ekip üyesi ekle (yetkili ise) | Kişi kartı + kapasite |
| Kapasite | Ekip → Kapasite | Atama kararını incele | Baş editör/yönetici | Kapasite verisi yoksa veri hazırlama çağrısı | Tek kişi/hafta kartı |
| Atama | Ekip → Atama | Atama yap | Yalnız baş editör/yönetici | Atanabilir iş yok | Kriter bazlı seçim |
| Kullanıcılar ve roller | Yönetim | Kullanıcı/rol düzenle | Admin | İlk kullanıcıyı davet et | Form bölümlü |
| Erişim talepleri | Yönetim | Talebi karara bağla | Yetkili yönetici | Bekleyen talep yok | Karar kartı |
| Audit | Yönetim | Olay ayrıntısını incele | Admin/audit rolü | “Audit olayı yok” | Filtreli zaman çizelgesi |
| Raporlar | Yönetim | Rapor filtresi seç | Yönetim/baş editör | Veri oluşması bekleniyor | Grafik yerine özet + liste |
| Finans | Yönetim | Ödeme/teklif kaydını aç | Finans/yönetim | Finans kaydı yok | Hassas alan maskeli |
| Bildirimler | Yönetim/kullanıcı menüsü | Bildirimi işle | Kullanıcı kendi tercihini yönetir | Okunmamış bildirim yok | Gelen kutusu |
| Şablonlar | Yönetim | Şablon oluştur/güncelle | Yetkili rol | İlk şablonu oluştur | Şablon türü filtreli |
| Sistem ayarları | Yönetim | Ayarı kaydet | Admin | Sistem varsayılanları | Tek bölüm/tek değişiklik |

## 6. Prototipte tespit edilen somut UX kusurları

### P0 — Sahiplik ve kullanıcı kimliği çelişkisi

Prototip üst profilde `Ömer B. / Yönetici` gösteriyor. Dashboard’daki `mine` filtresi ise `job.owner === 'Zeynep Kaya'` ile çalışıyor; Takvim de “Zeynep Kaya’nın kendi çalışma takvimi” metnini gösteriyor. Bu, yetki modelinin kullanıcıya yanlış anlatılmasıdır.

**Düzeltme:** Prototipte tek bir `currentUser` tanımı kullanılmalı. Kullanıcı Ömer ise kişisel iş, takvim ve atölye bağlamı Ömer’den türetilmeli. Başka editör örneği gerekiyorsa “Kullanıcı görünümünü simüle et” açık bir prototip kontrolü olmalı; gizli hard-code olmamalı.

### P0 — Yayın Yolu kararının yarım kalması

Görünür nav’da Yayın Yolu yok, fakat:

- servis kataloğunda Yayın Yolu hizmetleri var,
- route parser `/yayinyolu` ekranını açıyor,
- breadcrumb label’ı var,
- renderer `yayinYoluPage()` çağırıyor,
- tam sistem brifi alanı hâlâ koruyor.

**Düzeltme:** Kullanıcının güncel kararı gereği Yayın Yolu route, ekran, nav label, servis domain’i ve demo verisinden kaldırılmalı. Tasarım referansı dokümanda ayrı referans olarak kalabilir; ürün alanı olarak kalmamalı.

### P0 — İşleyen gibi görünen ama iş yapmayan eylemler

Şu butonlar mevcut prototipte görsel olarak var, fakat tamamlanmış akışa bağlanmıyor:

- Takvim: `＋ Etkinlik ekle`
- Ekip: `＋ Editör ekle`
- Atölyeler: `＋ Yeni program`
- Ayarlar: ayar satırları
- Proje detayı: `Düzenle`, `Durumu değiştir`, `＋ Not ekle`
- Takvim ileri/geri, `Bugün`, görünüm seçimi
- Atölye “Öğrencileri gör”

**Düzeltme:** Ya her eylem gerçek bir prototip akışına bağlanmalı ya da `Tasarım sırası` etiketiyle açıkça pasif gösterilmeli. Etkileşim yokken birincil buton göstermek güveni zedeler.

### P0 — Rol bazlı navigasyon yok

`navItems` tüm kullanıcılar için sabit. Buna rağmen sistem brifi normal editör, baş editör, atölye sahibi, operasyon, finans, içerik editörü ve yönetici rollerini ayırıyor.

Örnek riskler:

- Normal editöre `Editör ekle` gösteriliyor.
- Finans/rol/audit ekranlarının görünürlük sınırı tanımlanmıyor.
- Atölye sahibi olmayan kişinin Atölyeler alanı boş/yanıltıcı davranmıyor.
- Yeni iş akışında herhangi bir kullanıcı başka editörü seçebiliyor.

**Düzeltme:** Nav, CTA ve form alanları `role + capability + record relation` üzerinden üretilmeli. UI gizleme tek başına güvenlik değildir; fakat UX tarafında yanlış eylem beklentisini de oluşturmamak gerekir.

### P1 — Dashboard birincil aksiyonu yok

Brif dashboard için “İşe git” birincil eylemini tanımlıyor; prototipte ise welcome band yalnızca metin. Kullanıcı ilk bakışta hangi işe devam edeceğini seçmek zorunda kalıyor.

**Düzeltme:** En üstte tek bir `Sıradaki işe git` veya bağlama göre `Bugünkü ilk işi aç` aksiyonu olmalı. Metrik kartları bu eylemin önüne geçmemeli.

### P1 — Proje detayı yanlış aksiyonu öne çıkarıyor

Brif proje detayının ana işini “Hizmet kalemi ekle” olarak tanımlıyor. Prototipte üst başlıktaki mor birincil buton `Durumu değiştir`; hizmet kalemi ekleme alt sırada kart gibi duruyor.

**Düzeltme:** Proje yeni/eksik kapsam durumundayken birincil aksiyon `Kapsamı düzenle` veya `＋ Hizmet kalemi ekle` olmalı. Durum değiştirme ikincil veya durum menüsü olmalı. Proje üretim aşamasındaysa birincil aksiyon `Sıradaki görevi aç` olabilir; CTA bağlama göre değişmeli.

### P1 — Yeni iş modalı fazla sıkıştırılmış

Yeni iş akışı dokümanda 8 adımlı ve alan → hizmet → kapsam → sıra → sahip → teslim mantığında. Prototipte tek modal içinde eser adı, yazar, sorumlu, çoklu hizmet checkbox’ları, teslim ve açıklama bulunuyor.

Sorunlar:

- Eser ile proje ayrımı görünmüyor.
- Hizmet alanı, hizmet ve kapsam aynı listeye karışıyor.
- Bağımlılık/sıra ve teslim etkisi yok.
- Normal editör için başka editör atama sınırı yok.
- Çoklu checkbox, “bu işte neden bu hizmeti seçiyorum?” bağlamını göstermiyor.

**Düzeltme:** Modal yerine masaüstünde sağdan açılan adım paneli; mobilde tam ekran wizard. Hizmet seçicide alan → hizmet → bu projedeki kapsam → sıra/bağımlılık önizlemesi kullanılmalı.

### P1 — Tek ekran prototipi, tam sistem kapsamını temsil etmiyor

Atölyeler, Ekip ve Ayarlar sayfaları tek statik sayfa. Proje detayında yalnız Özet, Görevler, Notlar, Geçmiş var; brifteki Kapsam, Plan, Dosyalar, Kontrol, Revizyonlar ve Teslimatlar yok.

**Düzeltme:** Bütün ekranları tek seferde derin uygulamak yerine önce route/shell sözleşmesi oluşturulmalı; her route en azından doğru başlık, birincil eylem, sahiplik şeridi, boş/yükleniyor/hata/yetkisiz durumları ve mobil kabukla gezilebilir olmalı.

### P1 — Boş, hata, yükleniyor ve yetkisiz durumları eksik

Prototipte esas olarak iş filtresinde boş sonuç ve bulunamayan iş mesajı var. Dashboard’da kişisel iş listesi boşsa açıklama çıkmıyor; atölye, takvim, ekip ve ayarlarda boş/hata/yetkisiz durumları yok.

**Düzeltme:** Her route için ortak durum sözleşmesi:

```text
loading → loaded / empty / error / unauthorized
```

Boş durum her zaman bir sonraki eylemi söylemeli. Yetkisiz durum “göremezsin” ile bitmemeli; hangi role/ilişkiye ihtiyaç olduğunu güvenli biçimde açıklamalı.

### P1 — Mobil standart ile prototip farklı

Standartlar mobilde alt navigasyon öneriyor; prototip yalnızca açılır sol menü kullanıyor. Bu iki karar aynı anda sürdürülemez.

Ek mobil sorunlar:

- Geniş takvim yatay kaydırmaya bırakılmış; ajanda alternatifi yok.
- İş tablosu yatay kaydırılıyor; kritik karar bilgisi mobil kartına dönüşmüyor.
- Atölye takvimi 120 px minimum sütunlarla geniş kalıyor.
- Mobil hızlı ekle yalnız ikon gibi görünüyor; bağlam etiketi yok.
- Menü açıldığında backdrop ve Escape davranışı tanımlı değil.

**Düzeltme:** Mobilde beş hızlı girişli alt bar seçilmeli: Çalışma Masası, İşler, Atölyeler, Takvim, Daha fazla. Takvim ve tablolar için ajanda/kart görünümü zorunlu yedek olmalı. Sol çekmece yalnız “Daha fazla” içinde kullanılmalı.

### P2 — Erişilebilirlik ve semantik etkileşim eksikleri

Kodda bazı ikon butonları etiketli olsa da genel olarak:

- `tr[data-route]` satırları klavye ile doğal link gibi çalışmıyor,
- sekmelerde `role=tab`, `aria-selected`, `aria-controls` yok,
- durum güncellemelerinde `aria-live` alanı yok,
- görünür `:focus-visible` sözleşmesi yok,
- hızlı ekle butonunun mobilde metni görsel olarak kayboluyor,
- takvim olaylarının klavye/ekran okuyucu davranışı tanımlı değil.

**Düzeltme:** Önce semantik link/button ayrımı, focus stili, tab ARIA modeli ve klavye testleri tamamlanmalı. Bu, görsel ciladan önce gelmeli.

## 7. Redundant veya yanlış yerde duran ekranlar

### 7.1 Birleştirilmesi gerekenler

1. **Çalışma Masası → Takvim** ve üst seviye **Takvim**: Tek Takvim ekranı; dashboard yalnız özet ve deep-link.
2. **Atölyeler → Atölye Takvimi** ve üst seviye **Takvim**: Atölye takvim filtresi olarak çalışmalı.
3. **Ekip → Takım Takvimi** ve üst seviye **Takvim**: Ekip özeti filtresi/deep-link olmalı.
4. **Genel Bakış, Benim İşlerim, Haftalık Plan, Blocker & Review**: Tek Çalışma Masası içinde görünüm/sekme olmalı.
5. **Hizmet Kalemleri, Görevler, Dosya Merkezi, Kalite Kontrol, Revizyonlar, Teslimatlar**: Proje detayında bağlamlı sekmeler; Çalışma Masası’nda çapraz kuyruk görünümü.
6. **Ekip, Kapasite, Takım Takvimi**: Ekip alanında görünüm/sekme; `Takım Takvimi` ayrı kayıt alanı değil.

### 7.2 Ana menüden çıkarılması gerekenler

- Yayın Yolu ve tüm alt operasyonları: güncel ürün kararına göre tamamen çıkarılmalı.
- `Editoryal Operasyon` alt ekranlarının her biri: proje bağlamı dışına ayrı ayrı taşınmamalı.
- `Roller & Yetkiler`, `Erişim Talepleri`, `Audit`: normal editör menüsünde görünmemeli; Yönetim altında rol bazlı tutulmalı.
- `Finans`: günlük editör navigasyonunda görünmemeli; Yönetim/Finans rolüne bağlı olmalı.

## 8. Önceliklendirilmiş UX iyileştirme listesi

### P0 — Frontend tamamlanmadan zorunlu

1. **Tek bilgi mimarisi kararı:** 4 günlük alan + rol bazlı Ekip/Yönetim modelini kanonikleştir.
2. **Yayın Yolu temizliği:** route, nav, katalog, demo veri ve ekran kodundan çıkar; referans olarak dokümanda bırak.
3. **Kullanıcı/sahiplik tutarlılığı:** `currentUser` ve yetki matrisi prototipin bütün kişisel verilerini sürsün.
4. **Rol bazlı CTA/nav:** `Yeni iş`, `Editör ekle`, atama, finans, audit ve rıza eylemlerini capability ile bağla.
5. **Proje detay sözleşmesi:** Kapsam, Plan, Dosyalar, Kontrol, Revizyon, Teslimat ve Geçmiş hiyerarşisini kur.
6. **Atölye kohort detayı:** Genel bakıştan oturum, öğrenci, haftalık plan, yoklama ve geri bildirime gidilebilsin.
7. **Tek kanonik Takvim:** iş/atölye/kişisel/ekip görünümlerini filtre ve izinle çöz.
8. **Her route için durum seti:** loading, empty, error, unauthorized ve normal durumlarını hazırlama.
9. **Dead button temizliği:** çalışmayan birincil buton bırakma; ya akışa bağla ya da açıkça pasif prototip durumu kullan.
10. **Mobil kararını kilitle:** alt bar + Daha fazla çekmecesi; ajanda/kart fallback’leri.

### P1 — İlk frontend bütünlüğü

1. Hizmet seçimini alan → hizmet → kapsam → bağımlılık adımlarına dönüştür.
2. İş listesini “karar için gereken” sütunlara indir; detaylı bilgiyi inceleme paneline taşı.
3. Atölye dashboard’unu “bugünkü oturum / eksik yoklama / geri bildirim bekleyen” kuyruğuna çevir.
4. Ekip ekranını kişi kartından atama/kapasite kararına bağla; yüzdeyi performans puanı gibi sunma.
5. Çocuk/veli verisi için her ilgili ekranda erişim şeridi ve redakte edilmiş ekip özeti kullan.
6. Kaydedilmiş çalışma görünümleri ekle: Bana ait, Review, Revizyon, Teslim, Blocker.
7. Dashboard metriklerini tıklanabilir eylemlere bağla; salt sayı kartlarını azalt.
8. Proje ve kohort detayında sağ inceleme paneli; mobilde alt çekmece kullan.

### P2 — Kalite ve hız

1. Tablo satırlarını semantik link/button yapısına geçir.
2. Klavye odağı, tab ARIA modeli, canlı bölge ve ekran okuyucu etiketlerini tamamla.
3. Mobilde uzun takvim için ajanda varsayılanı ve hızlı tarih seçimi ekle.
4. Renkli yüzeyleri duruma bağlı tut; aynı rengi farklı anlamlarda kullanma.
5. Her filtre değişiminde URL/state korunarak geri/ileri navigasyonu çalıştır.
6. Son görüntülenen iş/kohort ve “sonraki adım” kısayolunu ekle.

## 9. Editörlere özgü, generic proje yönetimine dönüşmeyen yüksek değerli fikirler

### 9.1 “Sonraki editoryal adım” motoru

Her iş, hizmet kalemi ve atölye oturumu bir sonraki anlamlı eylemi göstermeli:

```text
Kapsam seç → Dosyayı aç → Notları işle → Review iste → Revizyonu sınıflandır → Teslim et
```

Bu, genel “task management” yerine editörün üretim sırasını görünür kılar. Kullanıcı dashboard’da görevi değil, karar verilmesi gereken sonraki editoryal adımı görür.

### 9.2 Hizmet kapsamı oluşturucu

Yeni iş akışında hizmetleri düz checkbox listesi olarak değil, editörün düşünme biçimine göre seçtir:

```text
Eser alanı → hizmet kalemi → bu dosyada kapsam → sıra/bağımlılık → kontrol listesi
```

Roman örneğinde gelişim editörlüğü, akış/üslup, redaksiyon ve son okuma tek proje içinde görünür; her kalemin kendi sahibi, sürümü ve kalite ölçütü olur. Bu, ürünü generic proje panosundan ayıran temel özelliktir.

### 9.3 Editoryal çalışma kuyruğu

Editörün kişisel kuyruğu tarih sırasından ibaret olmamalı; iş türüne göre gruplanmalı:

- Şimdi açılacak dosyalar
- Yazar yanıtı bekleyenler
- Review bekleyenler
- Kapsam dışı olabilecek revizyonlar
- Teslim öncesi son kontroller

Her satırda “neden şimdi?” açıklaması ve tek sonraki eylem bulunmalı. Böylece sistem Jira/Trello klonu olmadan üretim ritmini destekler.

### 9.4 Haftalık atölye kokpiti

Atölye sahibi için tek haftalık ekran şu dört şeyi yan yana getirmeli:

```text
Oturum → yoklama → öğrenci çalışması → geri bildirim
```

Bir öğrenci satırından yoklamayı işaretlemek, ödevi görmek, feedback yazmak ve haftayı tamamlamak mümkün olmalı. Öğrenci/veli hassasiyeti aynı ekranda görünürlük etiketleriyle korunmalı. Bu, genel bir CRM veya sınıf yönetim sistemi değil, Editör Bakış’ın haftalık eğitim operasyonudur.

### 9.5 Güvenli ekip panoraması

Ekip görünümü kişinin özel takvimini açmadan şu kararı desteklemeli:

```text
Bu hizmet kalemi için kim uygun, ne zaman boşluk var, atama yaparsam yük nereye taşınır?
```

Detaylı başlık/not yerine uygunluk, tahmini emek, atölye yükü, teslim yoğunluğu ve izin durumu gösterilebilir. Atama yetkisi olmayan kullanıcı için aynı görünüm “öneri iste” eylemine dönüşebilir; başkasının alanına müdahale etmez.

## 10. Frontend tamamlanma kontrol listesi

Frontend tamamlandı denmeden önce şu kontrollerin her route için kanıtı olmalı:

### Navigasyon

- [ ] Tek kanonik ana menü uygulanmış.
- [ ] Yayın Yolu ürün alanı olarak hiçbir route/nav/katalog örneğinde kalmamış.
- [ ] Alt ekranların her biri doğal parent ekranına bağlı.
- [ ] Yönetim ve hassas alanlar rol bazlı gizlenmiş ve route seviyesinde reddediliyor.
- [ ] Geri/ileri, deep-link ve bilinmeyen route davranışı tanımlı.

### Ekran sözleşmesi

- [ ] Her ekranın bir tek birincil eylemi var.
- [ ] Birincil eylem gerçekten çalışıyor.
- [ ] Ekranın sahibi ve düzenleme sınırı görünür.
- [ ] Boş, yükleniyor, hata, yetkisiz ve normal durumlar var.
- [ ] Ekrandan ilgili kayıt/alt akışa tek adımda gidiliyor.

### Editoryal alan

- [ ] Eser, proje ve hizmet kalemi birbirinden ayrılmış.
- [ ] Bir işte birden çok hizmet kalemi seçilebiliyor.
- [ ] Her kalemin sahibi, sıra, bağımlılık, durum ve kontrol ihtiyacı görülebiliyor.
- [ ] Dosya sürümü, revizyon ve teslim bağlamdan kopmuyor.
- [ ] Yeni iş oluşturma akışı normal editörün yetkisini aşmıyor.

### Atölye alanı

- [ ] Kohort sahibi ve hassasiyet şeridi görünür.
- [ ] Oturum, yoklama, haftalık plan, ödev ve feedback arasında geçiş var.
- [ ] Öğrenci/veli alanları genel aramaya ve ekip özetine sızmıyor.
- [ ] Rıza ve saklama durumu ekranda karar verilebilir.

### Takvim ve mobil

- [ ] Kişisel ayrıntı ile ekip özeti aynı ekranda ama net ayrılmış.
- [ ] Kişi kendi çalışma bloğunu düzenliyor; kanonik teslim tarihi korunuyor.
- [ ] Mobilde tablo/takvim için ajanda veya kart fallback’i var.
- [ ] Alt navigasyon/çekmece kararı tutarlı.
- [ ] Klavye odağı, semantik buton/link ve ARIA davranışları test edilmiş.

## 11. Sonuç / kısa karar

**Mevcut prototip iyi bir görsel başlangıç, fakat tam sistem frontend’i sayılacak noktada değil.** En büyük eksik ekran sayısı değil; hangi işin hangi bağlamda yaşadığı ve kimin hangi alanı değiştirebildiğinin tek sözleşmeye bağlanmamış olmasıdır.

**Frontend tamamlanmadan önce mutlaka değişmesi gerekenler:**

1. Dört günlük ana alan + rol bazlı Ekip/Yönetim navigasyonunu kanonikleştirmek.
2. Yayın Yolu’nu ürün alanı olarak tamamen kaldırmak; yalnız görsel referans bırakmak.
3. Proje detayını hizmet kapsamı, dosya, görev, kontrol, revizyon ve teslimatın gerçek çalışma merkezi yapmak.
4. Atölyeyi kohort detaylı ve haftalık operasyon akışlı hale getirmek.
5. Takvimi tek kanonik ekran olarak birleştirmek.
6. Kullanıcı kimliği, sahiplik, rol bazlı CTA ve izin sınırlarını prototipte tutarlı göstermek.
7. Her ekran için çalışan birincil eylem ve dört temel durumun yanı sıra mobil fallback’i tamamlamak.

Bu yedi madde çözülmeden görsel efekt, yeni kart veya yeni ana menü eklemek bilgi mimarisi borcunu büyütür.
