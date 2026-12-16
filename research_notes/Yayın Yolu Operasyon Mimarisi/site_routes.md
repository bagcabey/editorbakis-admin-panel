# Yayın Yolu Operasyon Mimarisi

Araştırma tarihi: 2026-12-16. Kapsam: yalnızca Editör Bakış’ın canlı resmi sitesi ve sitenin kendi iç bağlantıları. Rota ve içerik doğrulaması canlı DOM, sayfa başlıkları ve resmi `sitemap.xml` üzerinden yapıldı. Sitede `/yayin-yolu/` altında sitemap’te 102 URL vardır: 68 yayınevi profil rotası ve 34 ana/alt içerik rotası. Sayfa içi bağlantılar sitemap’te görünmeyen giriş, hesap, gönderim, destek ve moderasyon rotalarını da açar. [Sitemap](https://www.xn--editrbak-q4a80d0p.com/sitemap.xml) · [Yayın Yolu başlangıç](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/)

## 1. `/yayin-yolu/` rota envanteri ve sayfa amaçları

### Takeaway

Yayın Yolu; yayınevi başvuru rehberi, kaynaklı yayıncılık içeriği, moderasyonlu yazar topluluğu ve yayınevleriyle gizli iletişim kuran Yazar Masası’nı aynı ürün altında birleştiriyor. Ana sayfa kamuya açık; hesap, gönderim, eser kartı, yayınevi temsilciliği ve bildirim rotalarının bir bölümü girişten sonra çalışıyor.

### Cited Findings

#### A. Sitemap’teki ana ve içerik rotaları

| Rota | Sayfa başlığı / amacı | Operasyonel içerik |
|---|---|---|
| [`/yayin-yolu/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/) | **Kitabınızı yayınlatırken yanınızdaki rehber — Editör Bakış** | “İyi hikâyeler, doğru yolu bulur” landing’i; yayınevi başvuru bilgisi, yazar deneyimleri, rehber/haber/deneme/Fikir Masası bağlantıları, Yazar Masası ve anonim anket çağrısı. Ana sayfada 68 yayınevi, 61 dosya kabul eden ve 37 cevap süresi belirten yayınevi özeti görünür. |
| [`/yayin-yolu/kesfet/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kesfet/) | **Keşfet — Haberler, Rehber, Yazar Sesleri ve Yazar Masası** | Yayıncılık yolculuğundaki aşamaya göre haber, rehber, topluluk alanı ve seçilmiş içerik keşfi; tür filtreleri ve rehber araması. |
| [`/yayin-yolu/yayinevleri/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/) | **Yayınevleri rehberi | Yayın Yolu — Editör Bakış** | 68 yayınevi; şehir/tür/ad araması, dosya kabul filtresi, ücretli basımı gizleme, kurgu dışı/roman/öykü/çocuk/araştırma-inceleme/şiir filtreleri; resmi kaynak ve kontrol tarihi. Katalog bölümünde kapak, başlık, yazar ve çıkış tarihi ile kaynak bağlantısı bulunur. |
| [`/yayin-yolu/siralama/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/siralama/) | **Yazar Memnuniyeti Sıralaması | Yayın Yolu — Editör Bakış** | E-posta doğrulamalı ve editör onaylı yazar deneyimlerinden Bayes ortalaması; doğrulanmış deneyim sayısı ve yöntemle birlikte karşılaştırma. 2026-12-16 görünümünde yayımlanmış sıralama yoktu. |
| [`/yayin-yolu/denemeler/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/denemeler/) | **Denemeler | Yayın Yolu — Editör Bakış** | Haftalık tema veya serbest konuda deneme, öykü, şiir, eleştiri ve yazarlık yazıları; telif yazarda kalır. Tema arşivi ve yayınlanmış yazılar. |
| [`/yayin-yolu/fikir-masasi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/fikir-masasi/) | **Fikir Masası | Yayın Yolu — Editör Bakış** | Kurgu/dil/başvuru/sözleşme/çeviri/tanıtım gibi başlıklarda yazarlar arası görüş alışverişi; konu listesi, açılış görüşü ve yanıt akışı. |
| [`/yayin-yolu/haberler/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/haberler/) | **Haftalık Yayın Dünyası Bülteni | Yayın Yolu — Editör Bakış** | Türkiye yayın dünyasından ödüller, fuarlar, yarışmalar, açık çağrılar ve kapanan başvurular; her not kaynak bağlantılarıyla. |
| [`/yayin-yolu/yazar-sesleri/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar-sesleri/) | **Yazar Sesleri — Yayınevleriyle yaşanan gerçek deneyimler** | Yazar, çevirmen, editör, redaktör, illüstratör ve kapak tasarımcısı deneyimleri; yayınevinin cevap hakkı ve yayın öncesi moderasyon. |
| [`/yayin-yolu/yazar-masasi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar-masasi/) | **Yazar Masası — Eserinizi tanıtın, yayınevleri sizi bulsun** | Yazar adayının türünü, aşamasını, yaklaşık uzunluğunu ve eser tanıtımını kartlaştırdığı; doğrulanmış yayınevlerinin e-posta adresini görmeden platform üzerinden ulaşabildiği alan. |
| [`/yayin-yolu/rehber/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/) | **Yayın yolu rehberi | Yayın Yolu — Editör Bakış** | Taslaktan yayına dosya hazırlama, yayınevi seçimi, başvuru, sözleşme ve yayın süreci üzerine Meliha Hemedan imzalı yazılar. |
| [`/yayin-yolu/yazar-dostu-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar-dostu-yayinevi/) | **Yazar Dostu Yayınevi — Ölçütler ve değerlendirme** | Açık başvuru yolu, makul cevap, açık sözleşme, masraf şeffaflığı, Yazar Sesleri ve editoryal emek ölçütleri; rozetin ücretsiz ve yıllık yenilenen değerlendirme olduğu açıklanır. |
| [`/yayin-yolu/yayinevleri-icin/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri-icin/) | **Yayınevleri için — Profilinizi sahiplenin, yazarlara ulaşın** | Kurumsal e-posta veya siteye eklenen rozetle profil sahiplenme; başvuru bilgisi güncelleme, deneyime cevap, Yazar Masası kartlarını inceleme ve düzeltme talebi. |
| [`/yayin-yolu/topluluk-ilkeleri/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/topluluk-ilkeleri/) | **Topluluk İlkeleri — Yayın Yolu paylaşım kuralları** | Kişi adı/kişisel veri/hakaret/kanıtsız suç isnadı/reklam yasağı; yayın öncesi editör okuması, yayınevi cevap hakkı ve 5651 bildir/kaldırma akışı. |
| [`/yayin-yolu/kullanim-kosullari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kullanim-kosullari/) | **Kullanım Koşulları — Yayın Yolu üyelik ve paylaşım koşulları** | Hesap, içerik, onay, değerlendirme talebi, yayınevi temsilciliği, bildirim/kaldırma, hesap kapatma, kişisel veri ve sürüm onayı kuralları. |
| [`/yayin-yolu/yayin-lisansi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayin-lisansi/) | **Yayın Lisansı — denemenizin telifi sizde kalır | Yayın Yolu** | Deneme/öykü/şiir/yazı için münhasır olmayan, ücretsiz, geri alınabilir yayın izni; yazar telifi korur ve kaldırma isteyebilir. |
| [`/yayin-yolu/anket/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/anket/) | **Türkiye Yazar Anketi 2027 | Yayın Yolu** | Yaklaşık 4 dakikalık anonim anket; ad/e-posta/IP istenmez, sonuçlar yalnız toplu yüzde olarak yayımlanır ve 10’dan az yanıtlı kırılım yayımlanmaz. |

#### B. Rehber yazısı child rotaları

Sitemap’teki 10 rehber yazısının sayfa başlıkları ve amaçları şunlardır; hepsi yayıncılık yolculuğunda uygulanabilir, kaynaklı editoryal içerik olarak sunulur:

- [`/rehber/edebiyat-yarismasina-dosya-hazirlamak-2027/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/edebiyat-yarismasina-dosya-hazirlamak-2027/) — **2027 Edebiyat Yarışmalarına Dosya Nasıl Hazırlanır? Takvim ve Kontrol Listesi**; resmi son başvuru takvimi, şartname, rumuz, biçim, telif ve ücretli antoloji uyarıları.
- [`/rehber/kitap-fuarinda-yayineviyle-tanismak-2026/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/kitap-fuarinda-yayineviyle-tanismak-2026/) — **Kitap Fuarında Yayınevine Nasıl Yaklaşılır? 43. İstanbul Kitap Fuarı (12–20 Aralık 2026) Rehberi**; fuar öncesi, stantta görüşme ve fuar sonrası takip; kaydı olan 32 yayınevi için salon/stant bilgisi.
- [`/rehber/kitabimi-hangi-yayinevine-gondereyim/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/kitabimi-hangi-yayinevine-gondereyim/) — **Kitabımı Hangi Yayınevine Göndereyim? Seçim Rehberi**; tür uyumu, katalog okuma, kısa liste ve eş zamanlı başvuru.
- [`/rehber/sinopsis-nasil-yazilir/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/sinopsis-nasil-yazilir/) — **Yayınevi İçin Sinopsis Nasıl Yazılır? Örnek ve İskelet**; ideal uzunluk, sonu söyleme, karakter/çatışma ve örnek iskelet.
- [`/rehber/telif-sozlesmesinde-nelere-dikkat-edilmeli/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/telif-sozlesmesinde-nelere-dikkat-edilmeli/) — **Telif Sözleşmesinde Nelere Dikkat Edilmeli? Kontrol Listesi**; telif oranı, süre, dijital/çeviri hakları, baskı, bandrol, yazar nüshası ve fesih.
- [`/rehber/ucretli-basim-mi-telifli-yayin-mi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/ucretli-basim-mi-telifli-yayin-mi/) — **Ücretli Basım mı, Telifli Yayın mı? Karar Rehberi**; telifli yayın, ücretli basım, KDY ve talep üzerine basım seçenekleri.
- [`/rehber/yayinevi-cevap-suresi-ve-takip/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/yayinevi-cevap-suresi-ve-takip/) — **Yayınevi Cevap Süresi ve Dosya Takibi Nasıl Yapılır?**; değerlendirme süreleri, nazik takip ve başvuru kayıt düzeni.
- [`/rehber/yayinevi-sunum-mektubu/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/yayinevi-sunum-mektubu/) — **Yayınevi Sunum Mektubu Nasıl Yazılır? Örnek İskelet**; yapı, ton, tanıtım ve web formuna uyarlama.
- [`/rehber/yayinevinden-ret-geldi-ne-yapmaliyim/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/yayinevinden-ret-geldi-ne-yapmal%C4%B1y%C4%B1m/) — **Yayınevinden Ret Geldi, Ne Yapmalıyım? Soğukkanlı Yol**; ret/sessizlik okuması, yeniden değerlendirme ve editörlük gereksinimi.
- [`/rehber/yayinevine-dosya-nasil-gonderilir/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/rehber/yayinevine-dosya-nasil-gonderilir/) — **Yayınevine Dosya Nasıl Gönderilir? Adım Adım Başvuru**; sunum mektubu, sinopsis, örnek bölüm, Word/PDF ve konu satırı.

#### C. Haftalık haber child rotaları

- [`/haberler/sayi-1-yayin-dunyasinda-bu-hafta-booker-attila-ilhan-odulleri-ve-aralik-ta-kapanan-cagrilar/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/haberler/sayi-1-yayin-dunyasinda-bu-hafta-booker-attila-ilhan-odulleri-ve-aralik-ta-kapanan-cagrilar/) — **Yayın dünyasında bu hafta: Booker, Attilâ İlhan ödülleri ve Aralık'ta kapanan çağrılar**; 22 Kasım 2026, kaynaklı haftalık bülten.
- [`/haberler/sayi-2-yayin-dunyasinda-bu-hafta-iki-kitap-fuari-national-book-award-ve-ocak-subat-ta-kapanan-cagrilar/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/haberler/sayi-2-yayin-dunyasinda-bu-hafta-iki-kitap-fuari-national-book-award-ve-ocak-subat-ta-kapanan-cagrilar/) — **Yayın dünyasında bu hafta: iki kitap fuarı, National Book Award ve Ocak–Şubat'ta kapanan çağrılar**; 1 Aralık 2026.
- [`/haberler/sayi-3-yayin-dunyasinda-bu-hafta-tdk-nin-turk-dunyasi-odulleri-nobel-toreni-ve-ocak-ta-kapanan-bir-hikaye-yarismasi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/haberler/sayi-3-yayin-dunyasinda-bu-hafta-tdk-nin-turk-dunyasi-odulleri-nobel-toreni-ve-ocak-ta-kapanan-bir-hikaye-yarismasi/) — **Yayın dünyasında bu hafta: TDK'nin Türk dünyası ödülleri, Nobel töreni ve Ocak'ta kapanan bir hikâye yarışması**; 6 Aralık 2026.

#### D. Deneme, yazar ve Fikir Masası child rotaları

- [`/denemeler/duygu-derinligi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/denemeler/duygu-derinligi/) — **Duygu derinliği**; “Hüznün tarifi”, ömer bağçabaşı, 14 Aralık 2026, 13 dakika, 2.427 kelime, telif yazarda.
- [`/yazar/omer-bagcabasi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar/omer-bagcabasi/) — **ömer bağçabaşı**; kamuya açık yazar profili, 1 Yazar Masası eseri ve 1 yayımlanmış deneme.
- [`/yazar/editor-bakis-masasi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar/editor-bakis-masasi/) — **Editör Bakış Masası**; kurum/yazar profili, yayımlanmış denemeler ve Fikir Masası katkıları.
- [`/fikir-masasi/1009-cekmecedeki-dosya-ne-zaman-birakilir/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/fikir-masasi/1009-cekmecedeki-dosya-ne-zaman-birakilir/) — **Çekmecedeki dosya: ne zaman bırakılır?**
- [`/fikir-masasi/1010-kdy-ile-mi-baslamali-yayinevi-beklenmeli-mi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/fikir-masasi/1010-kdy-ile-mi-baslamali-yayinevi-beklenmeli-mi/) — **KDY ile mi başlamalı, yayınevi beklenmeli mi?**
- [`/fikir-masasi/1011-editor-yazarin-sesine-ne-kadar-dokunmali/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/fikir-masasi/1011-editor-yazarin-sesine-ne-kadar-dokunmali/) — **Editör yazarın sesine ne kadar dokunmalı?**
- [`/fikir-masasi/1012-ret-mektubu-mu-sessizlik-mi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/fikir-masasi/1012-ret-mektubu-mu-sessizlik-mi/) — **Ret mektubu mu, sessizlik mi?**
- [`/fikir-masasi/1013-ilk-cumle-mi-ilk-sayfa-mi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/fikir-masasi/1013-ilk-cümle-mi-ilk-sayfa-mi/) — **İlk cümle mi, ilk sayfa mı?**

#### E. 68 yayınevi profil rotası

Her profil aynı operasyonel şablonu izler: yayınevi adı, şehir/türler, son kontrol tarihi, dosya kabul durumu, istenen belgeler, gönderim yolu, cevap süresi, olumsuz dönüş bilgisi, ücretli basım durumu, resmi kaynak/alıntı, son çıkan katalog kitapları, Yazar Sesleri sayısı, benzer yayınevleri ve profil üzerinden değerlendirme talebi. [Örnek: Anima Yayınları](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/anima-yayinlari/)

Sitemap’te doğrulanan 68 child rota ve sayfa başlıkları:

- [`/yayinevleri/akademim-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/akademim-yayinlari/) — **Akademim Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/anima-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/anima-yayinlari/) — **Anima Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/artemis-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/artemis-yayinlari/) — **Artemis Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/bambuk-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/bambuk-yayinlari/) — **Bambuk Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/beyaz-balina-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/beyaz-balina-yayinlari/) — **Beyaz Balina Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/bilgi-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/bilgi-yayinevi/) — **Bilgi Yayınevi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/bogazici-universitesi-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/bogazici-universitesi-yayinevi/) — **Boğaziçi Üniversitesi Yayınevi dosya gönderme 2026**
- [`/yayinevleri/cinius-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/cinius-yayinlari/) — **Cinius Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/dergah-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/dergah-yayinlari/) — **Dergâh Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/destek-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/destek-yayinlari/) — **Destek Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/dogan-kitap/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/dogan-kitap/) — **Doğan Kitap dosya gönderme 2026: adres ve format**
- [`/yayinevleri/dorlion-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/dorlion-yayinlari/) — **Dorlion Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/doruk-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/doruk-yayinlari/) — **Doruk Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/ekin-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/ekin-yayinevi/) — **Ekin Yayınevi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/eldra-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/eldra-yayinlari/) — **Eldra Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/elma-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/elma-yayinevi/) — **Elma Yayınevi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/everest-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/everest-yayinlari/) — **Everest Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/gece-kitapligi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/gece-kitapligi/) — **Gece Kitaplığı dosya gönderme 2026: adres ve format**
- [`/yayinevleri/gunisigi-kitapligi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/gunisigi-kitapligi/) — **Günışığı Kitaplığı dosya gönderme 2026: adres ve format**
- [`/yayinevleri/hayat-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/hayat-yayinlari/) — **Hayat Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/hece-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/hece-yayinlari/) — **Hece Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/hep-kitap/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/hep-kitap/) — **Hep Kitap dosya gönderme 2026: adres ve format | Yayın Yolu**
- [`/yayinevleri/himalaya-kitap/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/himalaya-kitap/) — **Himalaya Kitap dosya gönderme 2026: adres ve format**
- [`/yayinevleri/holistence-publications/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/holistence-publications/) — **Holistence Publications dosya gönderme 2026: adres ve format**
- [`/yayinevleri/ikinci-adam-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/ikinci-adam-yayinlari/) — **İkinci Adam Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/iletisim-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/iletisim-yayinlari/) — **İletişim Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/inkilap-kitabevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/inkilap-kitabevi/) — **İnkılâp Kitabevi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/istanbul-bilgi-universitesi-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/istanbul-bilgi-universitesi-yayinlari/) — **İstanbul Bilgi Üniversitesi Yayınları dosya gönderme 2026**
- [`/yayinevleri/iz-yayincilik/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/iz-yayincilik/) — **İz Yayıncılık dosya gönderme 2026: adres ve format**
- [`/yayinevleri/jaguar-kitap/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/jaguar-kitap/) — **Jaguar Kitap dosya gönderme 2026: adres ve format**
- [`/yayinevleri/ketebe-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/ketebe-yayinlari/) — **Ketebe Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/kirmizi-kedi-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/kirmizi-kedi-yayinevi/) — **Kırmızı Kedi Yayınevi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/kitapyurdu-dogrudan-yayincilik/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/kitapyurdu-dogrudan-yayincilik/) — **Kitapyurdu Doğrudan Yayıncılık başvurusu 2026 | Yayın Yolu**
- [`/yayinevleri/kiyisiz-yayinlar/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/kiyisiz-yayinlar/) — **Kıyısız Yayınlar dosya gönderme 2026: adres ve format**
- [`/yayinevleri/kuraldisi-yayincilik/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/kuraldisi-yayincilik/) — **Kuraldışı Yayıncılık dosya gönderme 2026: adres ve format**
- [`/yayinevleri/kutlu-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/kutlu-yayinevi/) — **Kutlu Yayınevi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/limera-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/limera-yayinlari/) — **Limera Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/literatur-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/literatur-yayinlari/) — **Literatür Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/mahlas-yayin-grubu/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/mahlas-yayin-grubu/) — **Mahlas Yayın Grubu dosya gönderme 2026: adres ve format**
- [`/yayinevleri/mavi-bulut-yayincilik/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/mavi-bulut-yayincilik/) — **Mavi Bulut Yayıncılık dosya gönderme 2026: adres ve format**
- [`/yayinevleri/mavi-gok-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/mavi-gok-yayinlari/) — **Mavi Gök Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/mor-elma-yayincilik/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/mor-elma-yayincilik/) — **Mor Elma Yayıncılık dosya gönderme 2026: adres ve format**
- [`/yayinevleri/narkissos-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/narkissos-yayinevi/) — **Narkissos Yayınevi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/nesin-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/nesin-yayinevi/) — **Nesin Yayınevi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/nobel-akademik-yayincilik/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/nobel-akademik-yayincilik/) — **Nobel Akademik Yayıncılık dosya gönderme 2026 | Yayın Yolu**
- [`/yayinevleri/odtu-yayincilik/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/odtu-yayincilik/) — **ODTÜ Yayıncılık dosya gönderme 2026: adres ve format**
- [`/yayinevleri/otuken-nesriyat/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/otuken-nesriyat/) — **Ötüken Neşriyat dosya gönderme 2026: adres ve format**
- [`/yayinevleri/paradigma-akademi-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/paradigma-akademi-yayinlari/) — **Paradigma Akademi Yayınları dosya gönderme 2026 | Yayın Yolu**
- [`/yayinevleri/pegem-akademi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/pegem-akademi/) — **Pegem Akademi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/pinar-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/pinar-yayinlari/) — **Pınar Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/profil-kitap/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/profil-kitap/) — **Profil Kitap dosya gönderme 2026: adres ve format**
- [`/yayinevleri/redhouse-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/redhouse-yayinlari/) — **Redhouse Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/remzi-kitabevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/remzi-kitabevi/) — **Remzi Kitabevi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/say-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/say-yayinlari/) — **Say Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/sel-yayincilik/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/sel-yayincilik/) — **Sel Yayıncılık dosya gönderme 2026: adres ve format**
- [`/yayinevleri/sokak-kitaplari-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/sokak-kitaplari-yayinlari/) — **Sokak Kitapları Yayınları dosya gönderme 2026 | Yayın Yolu**
- [`/yayinevleri/sola-unitas-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/sola-unitas-yayinlari/) — **Sola Unitas Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/tekir-kitap/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/tekir-kitap/) — **Tekir Kitap dosya gönderme 2026: adres ve format**
- [`/yayinevleri/telgrafhane-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/telgrafhane-yayinlari/) — **Telgrafhane Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/tilki-kitap/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/tilki-kitap/) — **Tilki Kitap dosya gönderme 2026: adres ve format**
- [`/yayinevleri/tudem-yayin-grubu/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/tudem-yayin-grubu/) — **Tudem Yayın Grubu dosya gönderme 2026: adres ve format**
- [`/yayinevleri/turkiye-is-bankasi-kultur-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/turkiye-is-bankasi-kultur-yayinlari/) — **Türkiye İş Bankası Kültür Yayınları dosya gönderme 2026**
- [`/yayinevleri/turkuvaz-kitap/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/turkuvaz-kitap/) — **Turkuvaz Kitap dosya gönderme 2026: adres ve format**
- [`/yayinevleri/vakifbank-kultur-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/vakifbank-kultur-yayinlari/) — **VakıfBank Kültür Yayınları dosya gönderme 2026 | Yayın Yolu**
- [`/yayinevleri/ve-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/ve-yayinevi/) — **Ve Yayınevi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/yapi-kredi-yayinlari/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/yapi-kredi-yayinlari/) — **Yapı Kredi Yayınları dosya gönderme 2026: adres ve format**
- [`/yayinevleri/yeni-insan-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/yeni-insan-yayinevi/) — **Yeni İnsan Yayınevi dosya gönderme 2026: adres ve format**
- [`/yayinevleri/yol-akademi-yayinevi/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/yol-akademi-yayinevi/) — **Yol Akademi Yayınevi dosya gönderme 2026: adres ve format**

#### F. Sayfa içi bağlantılarda görünen, sitemap’te olmayan rotalar

Bu rotalar canlı sayfalarda link olarak bulundu; bazıları giriş yapılmadan yalnızca genel uygulama kabuğu döndürdü. Bu nedenle amaç, link metni/rota ve erişilebilir sayfa başlığından; iç işleyiş ise doğrulanmış politika metinlerinden ayrıştırılmalıdır.

- [`/yayin-yolu/giris/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/giris/) — **Giriş yap veya ücretsiz katıl**; Google, LinkedIn, Microsoft, geçiş anahtarı veya e-posta bağlantısıyla şifresiz giriş.
- [`/yayin-yolu/katil/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/katil/) — **Ücretsiz katılın**; hesap açma giriş noktası.
- [`/yayin-yolu/bildir/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/bildir/) — **İçerik bildir (5651 / Topluluk İlkeleri)**; içerik bildirme/kaldırma formu.
- [`/yayin-yolu/bildirimler/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/bildirimler/) — Bildirimler; girişe bağlı uygulama alanı.
- [`/yayin-yolu/hesabim/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/hesabim/) — Hesabım; hesap, gönderi durumu ve silme işlemlerinin politika metninde referanslandığı alan.
- [`/yayin-yolu/masam/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/masam/) — Masam; eser kartı ve yayınevi değerlendirme talebi durumlarının görüldüğü kullanıcı alanı.
- [`/yayin-yolu/profil/duzenle/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/profil/duzenle/) — Ayarlar/profil düzenleme.
- [`/yayin-yolu/temsilci/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/temsilci/) — Yayınevi doğrulama/temsilci akışı.
- [`/yayin-yolu/destek/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/destek/) — Destek iste; girişe bağlı destek talebi başlangıcı.
- [`/yayin-yolu/eserler/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/eserler/) — Eserlerim; kullanıcının eser kartları alanı.
- [`/yayin-yolu/eserler/yeni/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/eserler/yeni/) — Eser ekle; kitap taslağını kaydetme ve yayınevlerinden değerlendirme isteme başlangıcı.
- [`/yayin-yolu/denemeler/gonder/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/denemeler/gonder/) — Deneme gönder; deneme/öykü/şiir/eleştiri gönderim başlangıcı.
- [`/yayin-yolu/fikir-masasi/sor/`](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/fikir-masasi/sor/) — Masaya konu getir; Fikir Masası’nda yeni konu açma başlangıcı.

Bu uygulama rotalarının bir kısmı kamuya açık HTML’de `title=Yayın Yolu`, boş H1 ve girişe bağlı shell verdi; bu, “rota yok” değil, anonim kullanıcıya işlevsel içerik açılmadığı anlamına gelir. [Kullanım Koşulları](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kullanim-kosullari/) hesap, gönderi, Masam ve bildirim davranışını ayrıca açıklar.

#### G. Yayınevi kitaplığı filtreleri

`/yayin-yolu/yayinevleri/` aynı sayfa üzerinde query parametreleriyle filtrelenir: `?kabul=evet` dosya kabul edenleri, `?ucretli=0` ücretli basımı gizlemeyi, `?tur=akademik|roman|oyku|siir|cocuk|tarih|kurgu-disi` tür seçimini temsil eder; ayrıca arama kutusu yayınevi adı/şehir/tür arar. Bunlar ayrı child route değil, aynı rehberin görünüm durumlarıdır. [Yayınevleri rehberi](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/)

### Inferences

- **Doğrudan görülen:** Rota ağacı içerik, topluluk, yayınevi rehberi, hesap ve hukuk katmanlarına ayrılıyor. **Sistem çıkarımı:** Admin panelde tek bir “içerik” tablosu yerine en azından `publisher_directory`, `editorial_content`, `community_submission`, `author_work`, `account/notification` ve `legal_consent` bounded context’leri ayrılmalı.
- **Doğrudan görülen:** Profil sayfalarında “son kontrol”, kaynak, kabul durumu ve cevap süresi birlikte gösteriliyor. **Sistem çıkarımı:** Her yayınevi alanının değeriyle beraber `source_url`, `checked_at`, `evidence_note`, `acceptance_status`, `response_time`, `paid_model` ve `last_editor_review` tutulmalı; sayıların kalıcı sabit kabul edilmemesi gerekir.

### Gaps

- Anonim taramada `/destek/`, `/eserler/`, `/eserler/yeni/`, `/masam/`, `/hesabim/`, `/profil/duzenle/`, `/temsilci/`, `/bildirimler/`, `/denemeler/gonder/` ve `/fikir-masasi/sor/` için gerçek form alanları/rol ekranları açılmadı; sayfa içi link metni ve politika metniyle sınırlı doğrulama yapılabildi. Bu alanların kesin HTML alanları, yetkileri ve API sözleşmesi kamuya açık içerikten çıkarılamaz.
- İçerik listesi “mevcut kamu rotaları” envanteridir; sitemap dışı dinamik kullanıcı profilleri, yeni yayınevi profilleri ve giriş sonrası içerikler zamanla değişebilir.

## 2. Kamuya açık hizmet, atölye, yayıncılık ve hukuk gerçekleri

### Takeaway

Editör Bakış’ın ana ticari akışı esere özel insan editörlüğü; Yayın Yolu ise ücretsiz, moderasyonlu ve rıza/kanıt izleri olan topluluk ürünüdür. Atölyelerde grup, yaş, süre, kanal, ödeme ve kayıt; hukuk metinlerinde ise telif, kaldırma, veri saklama, çocuk rızası ve dosya gizliliği açıkça operasyonel gereksinime dönüşüyor.

### Cited Findings

#### A. Ayrı ayrı adlandırılan hizmet ve programlar

**Aşamaya göre altı hizmet:**

- **İlk Okuma ve Eser Değerlendirme:** Taslağın baştan sona okunması; kurgu/yapı, karakter/anlatıcı, dil/üslup, tür/hedef okur değerlendirmesi; yazılı değerlendirme raporu. Kamuya açık ekspertiz bandı 3.500–5.000 TL. [Hizmet sayfası](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/ilk-okuma/)
- **Geliştirici/Gelişim Editörlüğü:** Cümleden önce bütün; kurgu, bölüm sırası, karakter motivasyonu, tempo, bakış açısı ve kurgu dışı argüman akışı; çıktı editör mektubu ve yapısal notlar, yazarın yerine yeniden yazma değil. Kamuya açık fiyat 1.000 kelime başına 450–650 TL. [Hizmet sayfası](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/gelisim-editorlugu/)
- **Redaksiyon:** Cümle/paragraf akışı, anlatım bozukluğu, tekrar, üslup tutarlılığı, imla ve noktalama; değişiklik izlemeli Word, editör notları, temiz kopya ve stil notu teslim seçenekleri. Kamuya açık fiyat 1.000 kelime başına 280–400 TL; imla/noktalama bu hizmetin içindedir. [Hizmet sayfası](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/redaksiyon/)
- **Son Okuma/Tashih:** Dizgisi yapılmış veya baskıya hazır dosyada son yazım, noktalama, boşluk, sayfa düzeni, içindekiler, numara ve yazım birliği kontrolü; PDF işaretleri/düzeltme listesi ve dizgici notları. Kamuya açık fiyat 1.000 kelime başına 150–200 TL. [Hizmet sayfası](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/son-okuma/)
- **Yayına Hazırlık:** Arka kapak, yazar biyografisi, tanıtım metinleri ve yayınevine sunum dosyası. [Hizmet sayfası](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/yayina-hazirlik/)
- **Yazar Danışmanlığı/Yazma Koçluğu:** Fikirden yayın sürecine yazma planı, hedef okur/tür, düzenli geri bildirim ve yayınevine başvuru bilgisi; sayfada örnek ritim “her hafta bir bölüm, ayda bir editör görüşmesi” olarak veriliyor. [Hizmet sayfası](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/yazar-danismanligi/)

**Türe/uzmanlığa göre beş hizmet:**

- **Roman ve Öykü Editörlüğü:** Olay örgüsü, karakter arkı, anlatıcı bakış açısı, sahne/tempo, diyalog ve TDK birliği. [Sayfa](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/roman-ve-oyku-editorlugu/)
- **Akademik Kitap, Tez ve Makale Redaksiyonu:** Tezden kitaba dönüşüm; kavramsal netlik, TDK, APA/İSNAD/MLA/Chicago atıf ve kaynakça denetimi. [Sayfa](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/akademik-ve-tez-redaksiyonu/)
- **İlahiyat, Felsefe ve Düşünce Kitapları Editörlüğü:** Alan terminolojisi, Arapça/Osmanlıca kökenli terimler, düzeltme işaretleri, ayet/hadis ve klasik/felsefi kaynak referansları; kamuya açık redaksiyon bandı 1.000 kelime başına 350–500 TL. [Sayfa](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/ilahiyat-ve-felsefe-editorlugu/)
- **Çocuk ve Gençlik Kitabı Editörlüğü:** 3–6, 6–8, 8–10, 10–12+ yaş bantları; yaşa uygun kelime/cümle, pedagojik duyarlılık, resim-metin dengesi, sayfa çevirme ve sesli okuma ritmi. [Sayfa](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/cocuk-kitabi-editorlugu/)
- **Anı, Biyografi ve Nehir Söyleşi Editörlüğü:** Hatıra/ses kaydı dökümünü kronolojik veya tematik kitap omurgasına taşıma, tekrar/tarih/kişi adı tutarlılığı ve anlatıcının sesini koruma. [Sayfa](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/ani-ve-biyografi-editorlugu/)

**Giriş/yan programlar ve ticari akışlar:**

- **İlk 5 Sayfa Ücretsiz Örnek Değerlendirme:** Başta veya tek kesintisiz bölümden en fazla 1.100 kelime; en fazla 3 hizmet seçimi; geliştirici editörlük tek başına seçilir; editör önceden okur, değerlendirme canlı çevrim içi görüşmede sözlü verilir, yazılı rapor/düzeltilmiş dosya verilmez. [İlk 5 Sayfa](https://www.xn--editrbak-q4a80d0p.com/ilk-5-sayfa-ucretsiz/) · [Kampanya şartları](https://www.xn--editrbak-q4a80d0p.com/kampanya-sartlari/)
- **İlk 25 Sayfa Değerlendirmesi, Ekspertiz Raporu ve ücretsiz fiyat teklifi:** Teklif formunda ayrı başvuru türleri olarak listelenir; ücretli giriş paketinden sonra 30 gün içinde tam pakete geçişte ödemenin mahsup edileceği belirtilir. [Teklif formu](https://www.xn--editrbak-q4a80d0p.com/teklif-al/) · [Fiyatlar](https://www.xn--editrbak-q4a80d0p.com/kitap-editorlugu-fiyatlari/)
- **Editoryal çalışma teslimi:** Dosya, hizmete göre Microsoft Word “Değişiklikleri İzle”, temiz kopya, editör notu veya PDF işaretleriyle teslim edilir; kapsam, teslim tarihi ve ücret yazılı teklifte kesinleşir. [Hakkımızda](https://www.xn--editrbak-q4a80d0p.com/hakkimizda/) · [Mesafeli Hizmet Sözleşmesi](https://www.xn--editrbak-q4a80d0p.com/mesafeli-hizmet-sozlesmesi/)

#### B. Yazarlık atölyeleri

| Program | Kamuya açık operasyon gerçeği |
|---|---|
| **Özel gruplarda yaratıcı yazarlık** | Zoom; 12 hafta; haftada 1 ders; ders 90 dakika; grup en fazla 5 kişi; kişi başı 8.000 TL; iki ayrı akşam oturumu örneği 19.00–20.30 ve 21.00–22.30; grup aynı gün/saat buluşur. Her hafta yazma ödevi, sonraki derste editör okuması; WhatsApp’tan ders arası soru; kaçırılan ders kaydı liste dışı/şifreli YouTube’da yalnız grup ile paylaşılır. [Atölye ana sayfası](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/) |
| **Çocuklar için yaratıcı yazarlık** | 8–11 ve 12–15 yaş grupları ayrı; Zoom; 12 hafta; haftada 1 × 90 dakika; en fazla 5 çocuk; kişi başı 8.000 TL; hafta sonu gündüz veya hafta içi erken akşam; kayıt ve iletişim veliyle WhatsApp’tan. 12. hafta veliye kapsamlı yazılı eğitsel gözlem raporu; klinik tanı/değerlendirme değildir; kamera kapalı tutulabilir. [Çocuk atölyesi](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/) |
| **Birebir özel yazarlık dersi** | Zoom; 12 hafta; haftada 1 × 60 dakika; öykü dosyası, roman başlangıcı, deneme veya genel yazma becerisi; dersten önce en fazla 3.000 sözcük; 18.000 TL peşin veya 2 × 10.000 TL; ödeme havale/EFT, IBAN WhatsApp’tan. Konular ve sıra hedefe göre seçilir. [Birebir ders](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/birebir-yazarlik-dersi/) |

Atölye ana sayfası ayrıca kuram dokümanları/okuma derlemesinin ücretsiz verildiğini, eğitim sonrası çalışma dosyalarının CC BY-NC 4.0 ile açık kaynak paylaşılabildiğini ve katılımcı metninin yalnız yazarın yazılı izniyle pakete alınacağını söyler. [Atölye kaynakları](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/)

#### C. Başvuru formu ve hizmet operasyonu

- İletişim/teklif akışında başvuru türü; atölye paketi; çocuk yaş grubu; çocuğun yalnız ilk adı; tercih edilen saat; yazma deneyimi; beklenti; eser türü; yaklaşık kelime/sayfa; tam dosya teklifi, İlk 25 Sayfa, Ekspertiz Raporu veya “emin değilim”; hizmet seçimi gibi alanlar görünür. [İletişim formu](https://www.xn--editrbak-q4a80d0p.com/iletisim/) · [Teklif formu](https://www.xn--editrbak-q4a80d0p.com/teklif-al/)
- Site akışı “eser ve beklentiyi incele → kapsam/ücret/takvimi yazılı teklif et → takvimde toplantılar → izlenebilir teslim ve değerlendirme” olarak anlatılır; yazım/noktalama gibi teknik aşamalarda toplantı gerekmeyebilir. [Hizmetler](https://www.xn--editrbak-q4a80d0p.com/hizmetlerimiz/)
- Dosya türleri olarak DOC, DOCX, ODT, RTF ve PDF kabul edilir; düzenleme işlerinde düzenlenebilir dosya tercih edilir. [SSS](https://www.xn--editrbak-q4a80d0p.com/sikca-sorulan-sorular/)
- Dosya türüne/alanına uygun editöre atanır; çalışacak editörün adı teklifle yazılı bildirilir; süreç Baş Editör Meliha Hemedan tarafından yönetilir. Sitede ekip 1 baş editör + 10 editör olmak üzere 11 kişi olarak tanımlanır. [Hakkımızda](https://www.xn--editrbak-q4a80d0p.com/hakkimizda/) · [SSS](https://www.xn--editrbak-q4a80d0p.com/sikca-sorulan-sorular/)
- İlk 5 Sayfa sayfası başvuruya 20 dakika–1 saat, çoğunlukla 30 dakika içinde dönüş iddiası yayımlar; bu bir kamuya açık operasyonel hedef/SLA iddiasıdır, tüm hizmetler için genel SLA olarak yazılmamıştır. [İlk 5 Sayfa](https://www.xn--editrbak-q4a80d0p.com/ilk-5-sayfa-ucretsiz/)

#### D. Yayın Yolu üyelik, içerik ve topluluk iş akışı

- Hesap açmak için 18 yaşını doldurmuş olmak gerekir; 18 yaş altı kullanıcı rehber/yazı okuyabilir ancak hesap açamaz. Şifre tutulmaz; Google veya e-postaya tek kullanımlık bağlantı ile giriş yapılır; kişi başına tek hesap ve rumuz kullanımı vardır. [Yayın Yolu Kullanım Koşulları](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kullanim-kosullari/)
- İçerik türleri: deneme, soru, yanıt, yazar deneyimi, eser kartı, profil fotoğrafı, eser kapağı ve yayınevi görselleri. Denemeler editör okumasından geçer; sonuç “yayınlandı / düzeltme istendi / yayınlanmadı” olabilir. İlk üç soru yayından önce okunur; sonraki sorular doğrudan yayımlanabilir ve gerekirse geri alınır; yeni hesabın ilk yanıtı onaydan geçer. [Kullanım Koşulları](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kullanim-kosullari/)
- Yazar Sesleri akışı: yayın aşaması ve rol seçimi → genel ton/isteğe bağlı beş ölçüt → en fazla 4 etiket → en az 40 karakter deneyim → e-posta doğrulama → editör okuması → rumuzla yayın; yayınevine cevap hakkı. [Deneyim paylaşma](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar-sesleri/paylas/) · [Topluluk İlkeleri](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/topluluk-ilkeleri/)
- Yazar Masası akışı: tür/aşama/uzunluk + 40–1.000 karakterlik eser tanıtımı → e-posta doğrulama → editör incelemesi → uygun kartın genelde 2 iş günü içinde yayına alınması; doğrulanmış yayınevi iletiyi platform üzerinden gönderir, yazar e-postası yayınevine gösterilmez. [Yazar Masası’na katılın](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar-masasi/katil/) · [Yazar Masası](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar-masasi/)
- Eser kartı oluşturulduktan sonra profilini sahiplenmiş yayınevinden değerlendirme talebi gönderilebilir; talep durumları “gönderildi, görüldü, inceleniyor, olumlu, olumsuz” olarak Masam/bildirimlerde görünür; yazışmada taraflar birbirinin e-postasını görmez; Yayın Yolu sözleşmeye aracılık etmez, yayın garantisi vermez, ücret almaz. [Kullanım Koşulları](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kullanim-kosullari/)
- Bildirim/kaldırma: her içerikte Bildir bağlantısı; 5651 kapsamında bildirim en geç 24 saat içinde incelenir; aynı içerik üç ayrı kişi tarafından bildirilirse inceleme bitene kadar yayından kaldırılır. [Kullanım Koşulları](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kullanim-kosullari/) · [Topluluk İlkeleri](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/topluluk-ilkeleri/)
- Yayınevi temsilciliği kurumsal e-posta veya siteye eklenen Yayın Yolu rozetiyle kanıtlanır; rozet/link düzenli otomatik kontrol edilir, kaybolursa hatırlatma ve 14 gün sonra askıya alma kuralı yayımlanmıştır. [Kullanım Koşulları](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kullanim-kosullari/)
- Yazar Dostu Yayınevi rozetinin ücretsiz/satılamaz olduğu, açık başvuru/cevap/sözleşme/masraf şeffaflığı/Yazar Sesleri/editoryal emek ölçütleriyle yıllık değerlendirileceği ve ilk değerlendirme döneminin Şubat 2027’de açıklanacağı yazıyor. [Yazar Dostu Yayınevi](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar-dostu-yayinevi/)

#### E. Telif, rıza, veri ve saklama

- Yayın Lisansı’na göre deneme/öykü/şiir/yazı telifi yazarda kalır; izin münhasır olmayan, ücretsiz ve geri alınabilir; Editör Bakış metni Yayın Yolu’nda, bülten ve sosyal tanıtımlarda bağlantıyla gösterebilir. Yazar istediğinde kaldırma talebi en geç 24 saatte uygulanır; basılı/ücretli ürün veya başka kuruma lisans için ayrıca yazılı onay gerekir; AI eğitimi için üçüncü kişilere verilmez. [Yayın Lisansı](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayin-lisansi/)
- Yazar Sesleri/Yazar Masası için e-posta yalnız doğrulama ve iletişimde kullanılır, sayfada yayınlanmaz; Yazar Masası yayınevi mesajı için ayrı açık rıza ister. Yazar anketi anonimdir; ad/e-posta/IP saklanmaz. [KVKK Aydınlatma Metni](https://www.xn--editrbak-q4a80d0p.com/kvkk-aydinlatma-metni/)
- Yayın Yolu hesabında e-posta, rumuz, rol, isteğe bağlı biyografi/şehir/bağlantı, görseller, eser kartı, deneme/soru/yanıt, değerlendirme talepleri/yazışmalar, koşul sürümü-onay zamanı ve oturum zamanları işlenir; şifre tutulmaz, e-posta giriş bağlantısının geri çevrilemez özeti bir gün içinde silinir. Doğrulanmamış başvurular 48 saat; IP özeti en fazla 24 saat; diğer Yayın Yolu kayıtları son işlemden 12 ay sonra silinir; yazışmalar hesap silinince 30 gün içinde silinir. [KVKK Aydınlatma Metni](https://www.xn--editrbak-q4a80d0p.com/kvkk-aydinlatma-metni/)
- Genel eser gizliliğinde form dosyası herkese açık URL ile yayımlanmaz; gönderimden sonra web sunucusundan silinir ve yalnız atanmış insan editöre/baş editöre iletilir; dosya AI sistemlerine yüklenmez. [Gizlilik Politikası](https://www.xn--editrbak-q4a80d0p.com/gizlilik-politikasi/) · [SSS](https://www.xn--editrbak-q4a80d0p.com/sikca-sorulan-sorular/)
- Çocuk atölyesinde veri sorumlusu veli/kanuni temsilciye göre tanımlanır; işlenenler çocuk/veli kimliği, yaş grubu, WhatsApp iletişimi, katılım, yazılar, sözlü katkılar, gözlem notları ve kamera/ses kullanılırsa kayıt verisidir. Kamera kapalı olabilir; gözlem/rapor, ders kaydı paylaşımı, çocuk metninin açık kaynakta kullanımı ve veli WhatsApp iletişimi ayrı rızalardır; bir rıza verilmezse çocuk yine katılır. Ders kayıtları ve gözlem notları atölye bitiminden 6 ay sonra silinir. [Çocuk Atölyesi KVKK](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)
- Site çerez politikasında zorunlu teknik çerezler ile yalnız onayla çalışan GA4/Yandex Metrika/Microsoft Clarity analitiği ayrılır; reklam çerezi/yeniden hedefleme pikseli kullanılmadığı belirtilir. [Çerez Politikası](https://www.xn--editrbak-q4a80d0p.com/cerez-politikasi/)

#### F. Genel hizmet sözleşmesi, iptal ve ödeme

- Mesafeli hizmet sözleşmesi; hizmetin kapsamı, kelime/sayfa, teslim takvimi ve bedelin yazılı teklifte belirlendiğini; Word Track Changes ile elektronik teslim yapıldığını; fiziksel kargo olmadığını ve ödeme yönteminin teklif onayındaki havale/EFT olduğunu söyler. Çalışma başladıktan sonra kişiye özel fikri hizmet için cayma istisnası; başlamadan önce tam iade; teslimden sonra 14 gün ücretsiz 2 tur editoryal istişare desteği vardır. [Mesafeli Hizmet Sözleşmesi](https://www.xn--editrbak-q4a80d0p.com/mesafeli-hizmet-sozlesmesi/)
- İptal/iade sayfası iş başlamadan önce %100 iade; çalışma başladıktan sonra tamamlanan sayfa/kelime oranı mahsup edilerek başlanmamış bölümün iadesi; ücretsiz ilk 5 sayfa örneği ve teslim sonrası ücretsiz revizyon güvencesi anlatır. [İptal ve İade Koşulları](https://www.xn--editrbak-q4a80d0p.com/iptal-ve-iade-kosullari/)
- Genel kullanım koşulları, editörlük hizmetinin nitelik/yayın standardını yükseltmeyi amaçladığını ancak ticari satış veya yayınevi kabul garantisi vermediğini; eser mali/manevi haklarının yazarda kaldığını söyler. [Genel Kullanım Koşulları](https://www.xn--editrbak-q4a80d0p.com/kullanim-kosullari/)

### Inferences

- **Doğrudan gerçek:** Hizmetlerde dosya türü, kelime/sayfa, hizmet katmanı, hedef yaş/tür, takvim, editör ataması ve teslim biçimi var. **Sistem çıkarımı:** `lead → file_intake → human_assignment → quote → acceptance/payment → schedule → review/revision → delivery → aftercare` durum makinesi ve her aşamada zaman damgası gerekir.
- **Doğrudan gerçek:** Toplu/çocuk/birebir programların kapasite, yaş, süre, kanal ve fiyatları farklı. **Sistem çıkarımı:** Atölye kayıtları ürün adıyla değil `cohort`, `session`, `capacity`, `age_band`, `meeting_channel`, `schedule`, `guardian_contact`, `recording_consent` alanlarıyla modellenmeli.
- **Doğrudan gerçek:** Çocuk rızaları birbirinden bağımsız ve kayıt/not silme süresi altı ay. **Sistem çıkarımı:** Tek bir “veli onayı” checkbox’ı yerine sürümlü, ayrı amaçlı rıza kayıtları ve otomatik silme işi gerekir.
- **Doğrudan gerçek:** Yazar Sesleri ve Yazar Masası moderasyon, e-posta doğrulama, editör kararı ve yayıncı iletişimi kullanıyor. **Sistem çıkarımı:** `draft → email_verified → moderation → approved/changes/rejected → published → publisher_reply/report/takedown` ayrı bir iş akışı olmalı; karar veren editör, gerekçe ve koşul/lisans sürümü audit log’da tutulmalı.
- **Doğrudan gerçek:** Yayınevi e-postası yazara gösterilmiyor; yayınevinin mesajı Editör Bakış üzerinden aktarılıyor. **Sistem çıkarımı:** PII erişim katmanı ve platform içi relay/message abstraction zorunlu; yayınevi temsilcisi doğrudan yazar e-postasını görmemeli.
- **Doğrudan gerçek:** Yayınevi profili kaynak, kontrol tarihi, başvuru durumu ve cevap süresiyle yayınlanıyor. **Sistem çıkarımı:** Public directory için kaynak kanıtı, son kontrol kuyruğu, değişiklik geçmişi, yayınlama onayı ve “ücretli listeleme yok” denetimi gerekir.

### Gaps

- Kamu sayfaları gerçek ödeme sağlayıcısını, ödeme mutabakat ekranını, Zoom oda yönetimini, editör iç kapasite planını, görev/rol matrisini veya dosya depolama mimarisini açıklamıyor.
- Çocuk atölyesi KVKK’sı Zoom/YouTube/WhatsApp aktarımını ve saklamayı anlatıyor; fakat hangi teknik hesapta hangi erişim rolünün bulunduğunu açıklamıyor.
- İlk 5 Sayfa dönüş süresi “çoğunlukla 30 dakika” olarak pazarlama metninde var; bunun ölçülmüş SLA mı yoksa hedef/iddia mı olduğu kamuya açık içerikten doğrulanamaz.
- Yayınevi profilindeki resmi kaynakların canlı kaynakla hangi sıklıkta ve hangi editör onayıyla yenilendiği yazmıyor; yalnızca kontrol tarihi ve düzenli kontrol ifadesi var.

## 3. İç admin sistemi için doğrulanmış gerçekler, tasarım çıkarımları ve sınırlar

### Takeaway

Kamuya açık model beş operasyon eksenine ayrılıyor: ticari editoryal dosya, atölye kohortları, Yayın Yolu topluluk moderasyonu, yayınevi veri kataloğu ve yasal/rıza denetimi. Aşağıdaki tasarım maddeleri sitenin söylediği şeyler değil; doğrudan bulguların admin paneline çevrilmiş çıkarımlarıdır.

### Cited Findings

#### Doğrudan doğrulanmış gerçekler

- **Kapasite:** Toplu ve çocuk atölyesi grup başına en fazla 5; çocuk grupları 8–11 ve 12–15; birebir 12 hafta × 60 dakika. [Atölye](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/) · [Çocuk](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/) · [Birebir](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/birebir-yazarlik-dersi/)
- **Kanal:** Editoryal teslim elektronik; atölyeler Zoom; çocuk veli iletişimi WhatsApp; kaçırılan ders kaydı liste dışı/şifreli YouTube; dosya gizliliği insan editör akışıyla tanımlı. [Mesafeli sözleşme](https://www.xn--editrbak-q4a80d0p.com/mesafeli-hizmet-sozlesmesi/) · [Çocuk KVKK](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)
- **İçerik moderasyonu:** Yazar Sesleri’nde e-posta doğrulama ve editör okuması; kişi adı, kişisel veri, hakaret ve kanıtsız suç isnadı yok; yayınevi cevap hakkı var; bildiriler en geç 24 saatte değerlendirilir. [Topluluk İlkeleri](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/topluluk-ilkeleri/)
- **Yayın lisansı:** Yazar telifi korunur; izin ücretsiz/münhasır olmayan/geri alınabilir; kaldırma en geç 24 saat. [Yayın Lisansı](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayin-lisansi/)
- **Kimlik/erişim:** Yayın Yolu hesabı 18+, şifresiz; e-posta yayıneviyle paylaşılmaz; Yazar Masası iletisi platform üzerinden aktarılır. [Kullanım Koşulları](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kullanim-kosullari/) · [Yazar Masası](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar-masasi/)
- **Veri yaşam döngüsü:** Yazar Yolu doğrulanmamış başvurular 48 saat, IP özeti 24 saat, diğer kayıtlar son işlemden 12 ay; çocuk atölyesi ders kaydı/gözlem notu 6 ay; reklam ölçüm imzası/tıklama kimliği 30 gün. [KVKK](https://www.xn--editrbak-q4a80d0p.com/kvkk-aydinlatma-metni/) · [Çocuk KVKK](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/) · [Çerez Politikası](https://www.xn--editrbak-q4a80d0p.com/cerez-politikasi/)

#### Tasarım çıkarımları — site iddiası değil

1. **Modüller:** `Leads/teklif`, `editorial_projects`, `editors/capacity`, `workshops/cohorts`, `yayin_yolu_publish_queue`, `publisher_directory`, `messages/relay`, `consents/legal_versions`, `retention_jobs` ayrılmalı.
2. **Ortak kayıt kimliği:** Her başvuru `person_id`, `role` (yazar/veli/yayınevi temsilcisi/editör), `channel`, `source_page`, `consent_version`, `created_at`, `last_contact_at` ile izlenmeli; çocuk ve veli ayrı kişi kayıtları olmalı.
3. **Dosya güvenliği:** Eser dosyası public media alanından ayrı, insan editör rolüyle sınırlı bir depoda tutulmalı; AI/üçüncü taraf aktarımı için teknik engel ve audit kaydı bulunmalı. Bu öneri, sitenin “AI’ye yüklenmez/yalnız atanmış insan editör” beyanının teknik karşılığıdır; kamu sayfası mevcut depoyu açıklamıyor. [Gizlilik](https://www.xn--editrbak-q4a80d0p.com/gizlilik-politikasi/)
4. **Sürümleme:** Kullanım koşulları, Yayın Lisansı, topluluk ilkeleri ve çocuk rızası metinleri sürüm + onay zamanı ile saklanmalı; yeni sürümde yeniden onay gerektiren hesaplar işaretlenmeli. [Kullanım Koşulları](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/kullanim-kosullari/)
5. **Zamanlanmış iş kuyruğu:** 24 saatlik bildirim incelemesi, 2 iş günlük Yazar Masası incelemesi, 48 saatlik doğrulama silme, 6 aylık çocuk verisi silme, 12 aylık Yayın Yolu kayıt silme ve 30 günlük reklam ölçüm temizliği ayrı job/retention politikaları olmalı. Süreler sitede açık; job mimarisi çıkarımdır. [KVKK](https://www.xn--editrbak-q4a80d0p.com/kvkk-aydinlatma-metni/) · [Yazar Masası](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yazar-masasi/katil/) · [Topluluk](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/topluluk-ilkeleri/)
6. **Yayınevi veri tazeliği:** Profil alanlarını kaynak URL’si ve alıntı/evidence ile birlikte saklayıp `needs_review` kuyruğu oluşturmak gerekir; public sayıların ve “dosya kabul ediyor” durumunun kaynağı/son kontrol tarihi görünür kalmalı. Bu, 68 profilin şablonundan çıkarımdır. [Yayınevleri rehberi](https://www.xn--editrbak-q4a80d0p.com/yayin-yolu/yayinevleri/)
7. **Raporlama:** Hizmet tarafında lead→teklif→kabul→teslim; atölyede doluluk/katılım/kaçırılan ders; Yayın Yolu’nda gönderi→doğrulama→moderasyon→yayın/ret/kaldırma; yayınevi tarafında kaynak yaşlanması/cevap süresi ayrı KPI akışları olarak ölçülmeli. Bunlar kamu metnindeki durumların admin karşılığıdır.

### Gaps

- Admin panelinin gerçek veri modeli, mevcut endpoint’leri, kullanıcı rolleri, iş kuyruğu, ödeme durumu ve dosya depolama erişim politikası kamuya açık siteden doğrulanamadı.
- Auth gerektiren rotaların (`/masam/`, `/eserler/`, `/bildirimler/`, `/destek/`, `/temsilci/`, `/profil/duzenle/`) gerçek form/aksiyonları ve hata durumları anonim taramada görünmedi.
- İçerik sayfalarında görülen mevcut sayıların (68, 61, 37, yayınlanmış içerik/deneyim sayıları) tarihsel sürümleme ve veri kaynağı kamuya açık olarak tam açıklanmıyor; admin paneli bu sayıları elle sabit tutmamalı.
- Hukuk metinleri operasyonel kural veriyor; bunların hukuki geçerliliği veya mevzuata uygunluğu ayrıca hukuk incelemesi gerektirir. Bu not, site metinlerinin envanteridir; hukuki görüş değildir.
