# Kullanılabilirlik testi — Atölye sahibi editör

**Persona:** Haftalık çocuk ve yetişkin atölyeleri yürüten editör; kendi kohortunu düzenler, diğer kohortları yalnız redakte özet görmelidir.

**Tarih:** 16 Aralık 2026  
**Test edilen arayüz:** `prototype/index.html`  
**Test rotaları:** `/atolyeler`, `/takvim`, doğrudan `/atolyeler/kohortlar/1`  
**Yöntem:** Chrome’da gerçek tıklama ve form etkileşimi; ekran yapısı/a11y ağacından doğrulama. Kod değiştirilmedi.

## Kısa karar

Bu prototiple bir atölye operasyonunun bir haftası güvenle yönetilemez. Ekran, iki örnek kohortu ve sabit haftalık özeti gösteriyor; ancak kohort, oturum, yoklama, ödev/geri bildirim, rıza/saklama ve takvim düzenleme akışlarının hiçbiri operasyonu tamamlayacak düzeyde çalışmıyor. Özellikle takvimdeki “etkinlik ekle”, ileri/geri, “bugün”, hafta/ay ve görünüm kontrolleri tıklanabilir görünüp durum değiştirmiyor.

## Bulgular

### AT-01 — Kohort kartından kohort ayrıntısına geçilemiyor

- **Rota:** `/atolyeler`
- **Adımlar:** “Çarşamba grubum” başlığına, öğrenci satırlarına ve “Öğrencileri gör” düğmesine tıklandı.
- **Beklenen:** Kohort ayrıntısı açılmalı; oturumlar, haftalık plan, öğrenciler, ödev/geri bildirim, rıza/saklama sekmeleri görünmeli.
- **Gerçekleşen:** Başlık ve öğrenci satırları etkileşimsiz. “Öğrencileri gör” tıklanınca URL, içerik veya durum değişmedi.
- **Önem:** Kritik — temel iş akışı bloklanıyor.
- **Önerilen düzeltme:** Kohort kartını ve öğrenci düğmesini gerçek rotalara bağla: kohort özeti, oturumlar, plan, öğrenciler, ödev/geri bildirim, rıza/saklama ve geçmiş.
- **Kabul testi:** Kohort sahibi editör karttan kohortu açar; URL değişir; “Bu hafta” oturumuna ve her sekmeye gidip geri dönebilir. Yetkisiz kullanıcı aynı rotada redakte özet görür.

### AT-02 — Haftalık plan yalnızca metin; ödev ve geri bildirim tamamlanamıyor

- **Rota:** `/atolyeler`
- **Adımlar:** “Bakış açısı denemesi”, “Karakterin isteği” ve “Sahne kurmak” plan satırlarına tıklandı; öğrenci durumları incelendi.
- **Beklenen:** Haftalık plan açılmalı; ödev atanmalı, teslim durumu güncellenmeli, öğrenciye açık geri bildirim ile editöre özel not ayrı alanlarda tutulmalı.
- **Gerçekleşen:** Plan satırları etkileşimsiz. “Bekliyor”, “Geri bildirim bekliyor” ve “teslim edildi” metinleri yalnızca sabit gösterim; güncelleme formu yok.
- **Önem:** Kritik.
- **Önerilen düzeltme:** Hafta ve öğrenci bağlamlı çalışma ekranı ekle. Katılım, teslim, öğrenciye açık geri bildirim ve özel notu ayrı alanlar olarak kaydet; tamamlanma kapısı tanımla.
- **Kabul testi:** Editör bir haftada öğrenci bazında ödev atar, teslimi işaretler, geri bildirim yazar ve özel not ekler; diğer alanın içeriği yanlışlıkla görünmez.

### AT-03 — Takvimde etkinlik ekleme ve oturum düzenleme yok

- **Rota:** `/takvim`
- **Adımlar:** “＋ Etkinlik ekle”, “‹”, “Bugün”, “›”, “Hafta/Ay” ve takvimdeki “Küçük Kâşifler” etkinliği tıklandı.
- **Beklenen:** Etkinlik/oturum formu açılmalı; tarih, başlangıç-bitiş, saat dilimi, kohort ve tekrar kuralı alınmalı. Etkinlik açılmalı; tarih gezinmesi ve görünüm değişmeli.
- **Gerçekleşen:** Tüm kontroller tıklanabilir görünmesine rağmen modal, tarih değişimi, görünüm değişimi veya etkinlik ayrıntısı oluşmadı.
- **Önem:** Kritik.
- **Önerilen düzeltme:** Gerçek takvim durumu ve formu ekle. Kaydetmeden önce çakışmaları göster; yalnız bu oturum / bu ve sonraki oturumlar seçimini zorunlu kıl.
- **Kabul testi:** Editör yeni oturum ekleyebilir, mevcut oturumu açabilir, yalnız 4. haftayı veya 4. haftadan sonrasını erteleyebilir; her seçim audit geçmişine yazılır.

### AT-04 — Saat dilimi davranışı görünür değil

- **Rota:** `/takvim`, `/atolyeler`
- **Adımlar:** Oturum saatleri ve takvim başlığı incelendi; görünüm/tarih kontrolleri denendi.
- **Beklenen:** Oturum saat dilimi (ör. `Europe/Istanbul`) açıkça görünmeli; katılımcı yerel saatleri ve yaz/kış saati dönüşümü doğrulanmalı.
- **Gerçekleşen:** Yalnız “18:00”, “15:00” gibi saatler var; saat dilimi, yerel saat karşılığı veya dönüşüm uyarısı yok. Tarih gezinmediği için sınır durum da denenemedi.
- **Önem:** Yüksek — çocuk/veli oturumunu yanlış saate taşıma riski.
- **Önerilen düzeltme:** Her oturumda kaynak saat dilimini göster; kullanıcı/katılımcı yerel saatini açıkça ayır; DST geçişlerinde uyarı ver.
- **Kabul testi:** Europe/Istanbul dışında kullanıcıya aynı oturum iki saatle gösterilir; kaydetme sonrası UTC anı değişmez; yaz/kış saati geçişi için test senaryosu geçer.

### AT-05 — “Benim takvimim” ile aktif kimlik uyuşmuyor

- **Rota:** `/takvim`, `/atolyeler`
- **Adımlar:** Profilde “Ömer B. · Yönetici” görünürken Takvim açıldı; varsayılan kapsam metni okundu.
- **Beklenen:** “Benim ayrıntım” aktif kimliğin sahip olduğu veriyi göstermeli veya persona açıkça değiştirilebilmelidir. Yönetici, sahip olmadığı çocuk kohortunun öğrenci ayrıntılarını varsayılan olarak görmemeli.
- **Gerçekleşen:** Profil Ömer B. iken takvim “Zeynep Kaya’nın kendi çalışma takvimi” diyor. Atölyeler de “Sahibi olduğun kohortları” ifadesiyle öğrenci satırlarını gösteriyor; rol/persona değiştirme yok.
- **Önem:** Kritik — yanlış sahiplik ve veri sızıntısı riski.
- **Önerilen düzeltme:** Kimlik, rol, kohort sahipliği ve veri sınıfını tek yetki kararında birleştir. Varsayılan görünümü aktif kullanıcıdan türet; demo verisini sabit Zeynep’e bağlama.
- **Kabul testi:** Ömer, Zeynep ve başka editör olarak ayrı oturumlarda `/atolyeler` ve `/takvim` açılır. Her biri yalnız yetkili ayrıntıyı görür; başka kohortta öğrenci/veli/özel not görünmez.

### AT-06 — Ekip özeti gerçekten redakte edilmiyor

- **Rota:** `/takvim`
- **Adımlar:** “Ekip özeti” seçildi; sonra “Benim ayrıntım” ile karşılaştırıldı.
- **Beklenen:** Başka editörlerin yalnız teslim/meşguliyet özeti görünmeli; hassas veya gereksiz ayrıntı gizlenmeli.
- **Gerçekleşen:** Yalnız kapsam etiketi değişti. Aynı etkinlik listesi, proje başlıkları ve “Teslim · Zeynep”, “Teslim · Ali” gibi ayrıntılar kalmaya devam etti. Gerçek bir redaksiyon farkı doğrulanamadı.
- **Önem:** Yüksek — görünüm etiketi güvenlik kontrolü yerine geçiyor.
- **Önerilen düzeltme:** Ekip özeti için ayrı veri projeksiyonu kullan: güvenli etiket, zaman aralığı ve meşguliyet; öğrenci, veli, ödev, özel not, toplantı linki ve gereksiz iş başlığı gönderilmesin.
- **Kabul testi:** Aynı kullanıcı iki görünüm arasında geçiş yaptığında ekip görünümünde hassas alanlar DOM’a ve ağ yanıtına hiç gelmez; sahip görünümünde yalnız yetkili alanlar gelir.

### AT-07 — Kohort/oturum rota hiyerarşisi yok; derin bağlantı ana sayfaya düşüyor

- **Rota:** `/atolyeler/kohortlar/1`
- **Adımlar:** Kohort kartından ilerleme olmadığı için beklenen kohort rota URL’si doğrudan açıldı.
- **Beklenen:** İlgili kohort ayrıntısı veya güvenli “erişim yok/bulunamadı” ekranı açılmalı.
- **Gerçekleşen:** Uygulama “Çalışma Masası” içeriğini gösterdi; kohort ayrıntısı açılmadı ve kullanıcı nedenini anlamadı.
- **Önem:** Yüksek.
- **Önerilen düzeltme:** Atölye rotalarını açıkça tanımla; bilinmeyen/erişimsiz rota için doğru hata ve geri dönüş ver. Ana menüden ve derin bağlantıdan aynı ekran açılmalı.
- **Kabul testi:** Geçerli kohort, geçersiz kohort ve yetkisiz kohort URL’leri sırasıyla doğru ayrıntı, 404/erişim ekranı ve redakte özet döndürür; hiçbiri çalışma masasına sessizce düşmez.

### AT-08 — Çocuk/veli, rıza/saklama ve özel not sınırı UI’da doğrulanamıyor

- **Rota:** `/atolyeler`
- **Adımlar:** Özel çalışma alanı banner’ı, çocuk kohortu öğrenci satırları ve akış metni incelendi; öğrenci/veli/özel not ayrıntısı açılmaya çalışıldı.
- **Beklenen:** Kohort sahibi için dar kapsamlı öğrenci ve veli alanları; özel not, öğrenciye açık geri bildirim, rıza kanıtı ve saklama tarihi birbirinden ayrı olmalı. Başka editör için bunlar görünmemeli.
- **Gerçekleşen:** Banner yalnızca “yalnızca kohort sahibi editöre görünür” diyor. Veli, rıza, saklama, özel not ve öğrenci ayrıntısı ekranı yok; bu nedenle sızıntı olmadığı doğrulanamıyor, erişim politikası da kullanıcıya uygulanmış görünmüyor. Çocuk adları örnekte kısaltılmış (`Deniz A.`, `Ela K.` gibi), fakat bu UI maskesinin rol bazlı olduğu kanıtlanmadı.
- **Önem:** Yüksek — çocuk verisi için kanıtlanmamış güvenlik sınırı.
- **Önerilen düzeltme:** Hassas veri sınıflarını ayrı rotalara ve sunucu tarafı yetki kontrollerine bağla; yetkisiz erişimde güvenli genel mesaj kullan; her görüntüleme/indirme audit’e yazılsın.
- **Kabul testi:** Yetkili sahip öğrenci/veli/rıza ekranını açar; başka editör ve ekip özetinde bu kayıtların hiçbiri bulunmaz; özel not öğrenciye açık geri bildirimde görünmez; saklama tarihi ve imha durumu görünür.

### AT-09 — Atölye ana ekranı operasyon kuyruğu değil, sabit vitrin

- **Rota:** `/atolyeler`
- **Adımlar:** “Bu haftanın planı”, öğrenci durumları ve “Atölye alanı” özeti incelendi; eksik yoklama/ödev/geri bildirimden aksiyon başlatılmaya çalışıldı.
- **Beklenen:** Haftaya başlarken eksik yoklama, geri bildirim bekleyenler, açık ödevler ve yaklaşan oturumlar aksiyon kuyruğu olarak açılmalı.
- **Gerçekleşen:** `4 / 5 öğrenci`, `6 / 8`, `Geri bildirim bekliyor` gibi sayılar ve metinler var; bunlar hiçbir kuyruğa veya düzenleme ekranına bağlanmıyor.
- **Önem:** Yüksek.
- **Önerilen düzeltme:** Her uyarıyı ilgili kohort/oturum/öğrenciye deep-link yapan operasyon kuyruğuna dönüştür; “tamamlandı” göstergesini yoklama + ödev + geri bildirim kapılarına bağla.
- **Kabul testi:** Editör tek haftalık görünümden tüm açık aksiyonları filtreleyebilir; bir aksiyon tamamlanınca sayaç ve kohort ilerlemesi tutarlı güncellenir.

## Sınırlar ve olumlu gözlemler

- Atölyeler ekranında öğrenci adlarının bir kısmı kısaltılmış ve özel çalışma alanı banner’ı bulunuyor; bunlar iyi niyetli tasarım sinyalleri, fakat rol bazlı yetki kanıtı değil.
- Çocuk/veli, özel not ve rıza/saklama verisi için gerçek ayrıntı ekranı bulunmadığından doğrudan “sızdı” testi yapılamadı; bulgu bu nedenle “koruma doğrulanamıyor/akış yok” olarak yazıldı.
- İlk açılan `http://127.0.0.1:8765/prototype/index.html` adresi 404 döndürdü. Aynı prototip Chrome’da çalışan `http://127.0.0.1:8766/prototype/index.html` üzerinden test edildi. Başka bir test akışı mevcut sekmenin rotasını değiştirdiği için izole yeni Chrome sekmesi kullanıldı.

## Nihai karar

**Karar: Güvenli haftalık operasyon için uygun değil — kabul edilmemeli.**

Kabul için önce AT-01, AT-02, AT-03, AT-04 ve AT-05 çözülmeli; ardından AT-06 ve AT-08 için rol bazlı veri/erişim testleri otomasyonla kanıtlanmalı. Bu haliyle ekran yalnızca tasarım demosu olarak kullanılabilir; gerçek çocuk/veli verisi, yoklama, ödev, geri bildirim veya oturum erteleme operasyonu için güvenli değildir.
