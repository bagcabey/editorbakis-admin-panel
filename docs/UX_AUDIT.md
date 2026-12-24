# UX denetimi

## Kabul ölçütleri

- Kullanıcı her ekranda hangi kaydı değiştirebildiğini sahiplik banner'ından anlar.
- Başkasının iş, takvim ve atölye ayrıntıları salt-okunur güvenli özet olarak kalır.
- Hata ekranı nedeni ve yeniden deneme eylemini gösterir; hata başarıya çevrilmez.
- Uzun liste filtrelenebilir; detay drawer'ı bağlamı kaybetmeden açılır.
- Ortak takvimde kişisel notlar ve özel ayrıntılar görünmez.

## Bulgu günlüğü

| Öncelik | Bulgu | Durum |
|---|---|---|
| P0 | Yetkisiz yazma ve kişisel veri sızıntısı riski | TESTED; yerel PostgreSQL/RLS ve güvenli projeksiyon senaryoları geçti |
| P1 | İş ve atölye audit sekmeleri henüz gerçek endpoint'e bağlı değil | TESTED; resource-scoped endpoint, UI sekmeleri ve 001–046 audit migration zinciri doğrulandı |
| P1 | Uzun navigasyon bağımsız scroll/drawer kurallarına sahip | TESTED |
| P1 | Ortak takvim mutasyonlardan ayrıldı | TESTED |
| P1 | Kişisel takvim Ay/Hafta/Gün görünümü yalnızca etiket değiştiriyordu | TESTED; görünüm sınıfı ve responsive layout eklendi |
| P1 | Atölye izin sekmesi kayıt gösteriyor ancak kayıt oluşturamıyordu | TESTED; sahip editör için öğrenci, amaç, politika ve saklama tarihi formu eklendi |
| P2 | Birçok modül hâlâ ortak operasyon ekranı yerine daha derin özel akışlara ayrılabilir | NEEDS_IMPROVEMENT |
| P2 | `window.confirm/prompt` kullanılan akışlar uygulama içi dialog bileşenine taşınmalı | TESTED; ActionDialog/PromptDialog, Escape, odak geri dönüşü ve zorunlu ret gerekçesi eklendi |
| P1 | Ayarlar ekranı gerçek kişisel ve yönetici ayarlarına bağlandı | TESTED; gerçek DB UNVERIFIED |
| P1 | Belgelerim temiz private dosyalar için indirme eylemi sunuyor | TESTED; gerçek storage UNVERIFIED |
| P1 | Teslim onayı bypass edilebiliyor | TESTED; transaction kapısı ve negatif kontrat testi eklendi |
| P1 | Work-file yüzeyi platform kuralını ihlal ederek `internal` kayıt kabul ediyordu | TESTED; tüm work-file route'ları ortak 403 kapsam kapısıyla parse/storage/audit öncesi reddediyor, Dosyalar sekmesi kaldırıldı ve `/api/documents` ayrımı korunuyor |
| P1 | İş/atölye sekmelerinde klavye gezinmesi ve panel ilişkisi eksikti | TESTED; roving `tabIndex`, ok/Home/End ve `aria-labelledby` eklendi |
| P1 | Dashboard ekip özeti boşken panel içeriksiz kalıyordu | TESTED; yönlendirmeli empty state eklendi |
| P1 | Takvim başlığında tanımsız `--muted` token’ı kullanılıyordu | TESTED; semantik `--soft` token’ına taşındı |
| P1 | Workspace yükleme hatasında `data` yokken sonsuz loading riski vardı | TESTED; hata ekranı ve yeniden dene eylemi ayrıştırıldı |
| P2 | View-as eski üyelik/rol durumunu yeniden doğrulamıyordu | TESTED; aktif üyelik, kullanıcı durumu ve hedef rolü grant okumasında yeniden doğrulanıyor |
| P2 | Audit yanıtlarında cache sınırı açık değildi | TESTED; resource audit route'larına `no-store` ve `Vary: cookie` eklendi |
| P1 | Bildirim, mesaj ve yardım ekranlarında hata/loading durumları birbirine karışıyordu | TESTED; bildirim popover'ı focus/dış tıklama/retry akışına, mesaj detayları ve yardım makale/talep bölümleri bağımsız durum yönetimine taşındı |
| P2 | İletişim formlarında hızlı çift gönderim ve okundu işlemlerinde yarış riski vardı | TESTED; busy kilidi, disabled/aria-busy geri bildirimi ve hata sonrası tekrar deneme akışı eklendi |
| P2 | Profil uygunlukları yalnız gün/saat gösteriyor, aralık yaşam döngüsü ve hata bağlamı zayıf kalıyordu | TESTED; etiket, aktif/pasif, 24:00 ve sınıflandırılmış çakışma/versiyon mesajları eklendi |
| P2 | Kullanıcı cihaz temasını seçemiyor, koyu tema token'ları eksik kalabiliyordu | TESTED; Ayarlar'a cihaz-başına Sistem/Açık/Koyu seçicisi, erken SSR uygulaması ve eksiksiz koyu token/kontrast kontratı eklendi |
| P2 | Aktif route ağacında kullanılmayan legacy ekran bileşenleri tutuluyordu | TESTED; route import grafiği kontratıyla tespit edilip kaldırıldı |
| P1 | Shell JS breakpoint'i CSS drawer breakpoint'inden farklıydı | TESTED; tek 820 px sözleşmesi ve mobil klavye/inert kontratı eklendi |
| P1 | Hizmet kataloğunda yönetici yaşam döngüsü ve editör salt-okur sınırı görünür değildi | TESTED (kontrat); katalog ekranı rolüne göre yönetim banner'ı veya salt-okur açıklaması, normal/boş/loading/hata form durumları, sürüm ve pasif/arşiv eylemleri taşıyor |
| P1 | Arşivlenen iş ve atölyeler güvenli biçimde geri alınamıyordu | TESTED (kontrat); owner/admin, optimistic version, idempotency, ayrı audit restore action'ları ve iş/atölye arşiv filtreleri ile drawer geri alma UI'sı eklendi; gerçek DB/browser UNVERIFIED |
| P1 | Yazar API yaşam döngüsü UI'da düzenleme, arşivleme ve durum filtresi olmadan kalıyordu | TESTED (kontrat); sürüm kontrollü drawer, 409 yenileme, zorunlu arşiv gerekçesi dialog'u, idempotent restore, 403 açıklaması, busy/focus akışları ve Aktif/Arşiv/Tümü URL filtresi eklendi; gerçek DB/browser UNVERIFIED |
| P1 | URL görünümü ve drawer kimliği ilk render'da tarayıcı URL'sinden okunuyordu | TESTED; SSR sabit state başlangıcı ve hydration sonrası `syncLocation` eklendi |
| P1 | CEO özel rol oluşturma ve izin seçme ekranına sahip değildi | TESTED; ekip ekranında sürümlü rol oluşturma/düzenleme/arşivleme ve izin checkbox akışı `/api/admin/roles` ile bağlandı |
| P1 | Yerel dev sunucusunda HMR cross-origin reddi ve başlangıçta sonsuz yükleme riski vardı | TESTED; `allowedDevOrigins` eklendi, auth başlangıç isteğine 10 saniye abort ve genel API isteklerine 15 saniye timeout kondu |
| P2 | Görev filtresi gerçek DB’de enum/text tür uyuşmazlığıyla 500 üretiyordu | TESTED; sorgu sınırı açık cast ile düzeltildi ve görsel QA kontratı eklendi |
| P2 | Mesaj ekranı thread/member policy döngüsü nedeniyle RLS sorgusunu tamamlayamıyordu | TESTED; 046 göçünde SECURITY DEFINER yardımcılarıyla policy döngüsü kesildi ve gerçek oturumla doğrulandı |
| P2 | Avatar kaydı olmayan kullanıcılar her ekranda 404 resim isteği üretiyordu | TESTED; avatar varlığı workspace projeksiyonuna alındı, UI yalnız mevcut URL’de görsel yüklüyor |
| P2 | Gerçek görsel QA kanıtı eksikti | TESTED local; 4 hesap, 534 route/tema/genişlik koşulu, 534/534 PASS ve 534 screenshot üretildi; production smoke ayrı kapsamda UNVERIFIED |
| P2 | Platform ayarları ve arşiv/kurtarma yüzeyleri API yeteneklerinin tamamını göstermiyordu | TESTED; session yönetimi eklendi, CEO alanı kilitlendi, iş/atölye/katalog action'ları idempotency-key ve 409 yenileme akışına bağlandı; her hata gerçek API sonucuyla gösteriliyor |
| P1 | Brif G’de mobil takvim, yazar/notification satırları, belge bilgileri ve eser filtreleri dar ekranda kırılıyordu | TESTED; hafta görünümü liste düzenine, yazar satırı alt alta düzene, bildirim eylemleri sarılabilir düzene, belge tarih/byte/etiketleri ortak biçimlendiriciye ve 820px tablo sınırı mobil grid’e taşındı |
| P1 | Brif G’de ham tarih/durum kodları ve koyu tema yüzey kontrastı kullanıcıyı zorluyordu | TESTED; `tr-TR`/`Europe/Istanbul` tarih aralıkları, merkezi Türkçe enum etiketleri ve açık/koyu vurgu tokenları uygulandı; güçlendirilmiş QA 534/534 PASS verdi |
| P1 | Brif G2’de Belgelerim satırı 390 px koyu temada dosya/meta bilgisini dikey sıkıştırıyor; eser başlık şeridi ve Mesajlar editör select’i tema dışında kalıyordu | TESTED; belge satırı grid ile dosya/meta sütununu koruyor, koyu tablo başlığı alfa-kompozit kontrastta okunuyor, `input/select/textarea` ve placeholder tokenları koyu yüzeye bağlandı; baseline hedef probe 52/44, final QA 534/0 |

## Sonraki kök iyileştirme

Production smoke, hosting SMTP ve 030–046 PostgreSQL-RLS doğrulaması tamamlanmalı; sıradaki
kök iş gerçek tarayıcıda arşiv/kurtarma senaryolarını çalıştırmaktır.
