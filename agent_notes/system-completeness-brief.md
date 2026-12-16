# Editör Bakış yönetim sistemi — kapsamlı ürün ve uygulama brifi

Durum: Araştırma fazı / uygulama öncesi kabul sözleşmesi  
Tarih: 16 Aralık 2026  
Kapsam: Çok editörlü ortak çalışma alanı, editörlük operasyonu, atölye yaşam döngüsü, yönetici denetimi ve canlıya çıkış.

## 1. Ürün hedefi

Panel bir web broşürü değil, Editör Bakış ekibinin günlük operasyon sistemi olmalı. Her editör ortak özeti okuyabilmeli; yalnızca kendi iş, takvim, atölye ve profil verisini değiştirebilmeli. Baş yönetici sistemi denetleyebilmeli; bu erişim hedef editörün kimliğine bürünmeden, varsayılan olarak salt okunur ve süreli olmalı. Öğrenci/veli verisi genel ekip görünümüne çıkmamalı.

## 2. Kanonik bilgi mimarisi

### Çalışma masası

Yalnızca yönlendiren ve önceliklendiren özet ekranıdır. Ayrıntılı listeler burada çoğaltılmaz.

- Bana ait işler: sayı, geciken/engelli özetleri ve “Eserler & işler’e git”.
- Yaklaşan etkinlikler: en fazla sonraki üç kişisel etkinlik ve “Takvim’e git”.
- Atölye uyarıları: yaklaşan oturum, eksik haftalık plan, kapasite/incident uyarısı ve “Atölyeler’e git”.
- Bekleyen review/teslim/blokaj özetleri.
- Ekip kapasitesi: yalnız güvenli toplamlar ve “Ekip & yetki’ye git”.
- Hızlı işlemler: yeni iş, etkinlik, atölye; ayrıntı ilgili sekmede açılır.

Çalışma masasında tam takvim, öğrenci listesi, uzun iş tablosu, kişisel not veya başkasının özel çalışma ayrıntısı bulunmaz.

### Eserler & işler

Eser ana kayıt; hizmet kapsamı esere bağlı seçilir. Her işin ayrıntısı şu alt sekmelerden oluşur:

1. Genel bilgi — eser, yazar/müşteri görünürlüğü, sorumlu, durum, teslim tarihi.
2. Hizmet kapsamı — katalogdan birden çok hizmet, snapshot/sürüm, kapsam değişikliği geçmişi.
3. Operasyonlar — her hizmetin işlem adımları, sorumlu, durum, ilerleme.
4. Görevler — yapılabilir işler, blokaj, beklenen girdi, tamamlanma kanıtı.
5. Dosyalar ve sürümler — yükleme, sürüm, checksum, görünürlük, teslim dosyası.
6. Kalite kontrol — kontrol listesi, reviewer, bulgular, karar.
7. Review ve revizyon — müşteri/editör geri bildirimi, revizyon turu, karar ve son tarih.
8. Teslimatlar — teslim olayı, kanal, tarih, alıcı, kanıt ve durum.
9. Audit geçmişi — yalnız yetkili güvenli olay özeti.

Sorumlu editör kendi işinin düzenleme yüzeyini görür. Başka editörün işi salt okunur güvenli özet olarak açılır; işlem, özel not, dosya ve görev ayrıntısı API’de de reddedilir.

### Takvim

- Benim takvimim: kişisel etkinlikler, atölye oturumları ve editörün düzenleyebildiği bloklar.
- Ekip özeti: diğer editörlerde yalnız başlık/saat/tür veya politika tarafından izin verilen özet.
- Çakışmalar: sahip, bağlı kaynak, zaman dilimi ve çözüm önerisi.
- Teslim tarihleri ve bloklu zamanlar.
- Tekrarlı seri ve seri içinden “bu/following/all” güncelleme seçimi.

Başkasının özel açıklaması, toplantı bağlantısı, öğrenci verisi veya bağlı iş ayrıntısı gösterilmez.

### Atölyeler

Liste uzun kartlar yerine kompakt satır/küme görünümüdür. Her satır: ad, sahip, gün/saat, mevcut hafta/toplam hafta, aktif öğrenci/kapasite, sonraki oturum, durum ve incident rozeti.

Atölye detayında:

1. Program özeti — tür, dönem, saat dilimi, konum, kapasite, sahibi.
2. Oturum takvimi — tarih, başlangıç/bitiş, hafta numarası, durum, iptal/erteleme nedeni.
3. Öğrenciler — yalnız sahip veya aktif açık grant; aktif/çekildi ayrımı ve güvenli öğrenci durumu.
4. Yoklama — oturum bazında attendance ve düzeltme audit’i.
5. Haftalık plan — hedef, materyal, ödev, kapanış önkoşulları, mevcut hafta.
6. Ödevler ve teslimler — öğrenci görünürlüğü ile özel editör notu ayrımı.
7. Geri bildirim — öğrenciye açık / yalnız editöre özel ayrımı.
8. Consent ve kayıt — rıza durumu, saklama süresi, kayıt paylaşım politikası.
9. Olaylar — etkilenen oturum/öğrenci/iş, önem, sorumlu, çözüm ve kapanış kanıtı.
10. Audit — kim, neyi, ne zaman değiştirdi.

Ekip özeti öğrenci PII’sini içermez. Kartlar yatay taşma üretmez; 320/375/768/1280 px kırılımları test edilir.

### Ekip & yetki

- Editör dizini ve güvenli profil özeti.
- Kapasite/doluluk özeti.
- Davetler: bekleyen, gönderildi, başarısız, süresi dolmuş; yeniden gönderme ve iptal.
- Roller: editör, baş editör, koordinatör, yönetici; rol değişikliği audit’i.
- Erişim grant’leri: kaynak, veri sınıfı, eylem, gerekçe, başlangıç/bitiş, veren, iptal.
- Baş yönetici için “Editör görünümü”: hedef editörü seç, salt okunur güvenli projection aç, süre sonunda otomatik kapat.

### Denetim merkezi — yalnız yönetici

- Incident/olay kuyruğu.
- Audit olayları ve erişim reddi.
- View-as oturumları.
- Break-glass talepleri ve onayları.
- E-posta/SMTP ve sistem teslimat hataları.
- Retention/legal hold durumu.
- Raporlar: SLA, gecikme, kapasite, atölye devamlılığı.

### Profilim

- Profil fotoğrafı (güvenli yükleme, boyut/MIME/magic-byte kontrolü, özel nesne anahtarı, audit, silme).
- Görünen ad, uzmanlık, kısa bio.
- Zaman dilimi.
- Haftalık uygunluk aralıkları.
- Kişisel bildirim tercihleri.

### Ayarlar

- Oturum ve güvenlik: aktif oturumlar, güvenli çıkış, MFA/step-up durumu.
- Workspace: ad, zaman dilimi, çalışma haftası, varsayılan görünürlük.
- Hizmet kataloğu: hizmet, alan, sürüm, DoR/DoD, review/teslim politikası.
- Entegrasyonlar: SMTP, takvim, dosya depolama; sırlar okunmaz.
- Bildirimler ve varsayılanlar.
- Veri koruma, retention ve tehlikeli işlemler.

## 3. Domain yaşam döngüleri

### Editoryal zincir

`Work → Project → ProjectService → ProjectOperation → EditorTask → FileVersion → QualityCheck → Review → RevisionRound → DeliveryEvent`

Her halkada durum, sürüm, owner/assignee, audit ve başarısız/geri alma davranışı tanımlı olmalıdır. Hizmet seçimi yalnız ad etiketi değil; katalog snapshot’ı, zorunlu teslimler, Definition of Ready/Done, review politikası, revizyon hakkı ve teslim kuralı taşımalıdır.

### Atölye zinciri

`Program template → Cohort → Session → Student record → Weekly plan → Homework → Submission → Feedback → Attendance → Consent → Retention`

Çekilme sonrası geçmiş korunur, aktif sayılar çekilmiş öğrenciyi saymaz. İptal edilen oturum takvim ve atölye sayılarında aynı kuralla filtrelenir. Haftalık plan kapanmadan yoklama/ödev/geri bildirim önkoşulları kontrol edilir.

### Incident zinciri

`Incident → source → severity → owner → status timeline → affected resources → containment → resolution → evidence → closure`

Kaynaklar iş, hizmet, görev, takvim etkinliği, atölye, oturum, davet veya güvenlik olayı olabilir. Incident kişisel notun yerine geçmez; hassas içerik veri sınıfına göre korunur.

## 4. Yetki matrisi

| Alan | Sahip editör | Diğer editör | Koordinatör | Baş yönetici |
|---|---|---|---|---|
| Kendi iş/takvim/atölye | okur + düzenler | — | güvenli özet | güvenli view-as |
| Diğer iş/takvim/atölye | güvenli özet | güvenli özet | güvenli özet | salt okunur view-as |
| Öğrenci/veli PII | kendi kaynağı | yok | yok | varsayılan yok; süreli break-glass |
| Davet gönderme | yok | yok | editör rolleri | tüm izinli roller |
| Yönetici rolü verme | yok | yok | yok | yalnız admin |
| Grant yönetimi | kendi kaynağı için politika dahilinde | yok | açık politika | audit + süreli |
| Incident | kendi kaynağını bildirir/günceller | bildirir | koordine eder | denetler/kapatır |

Baş yönetici hiçbir zaman hedef editörün cookie/JWT kimliğine dönüşmez. View-as payload’ında actor gerçek admin, subject hedef editördür; tüm okumalar audit edilir. Break-glass için gerekçe, veri sınıfı, süre, step-up MFA; öğrenci/veli verisinde ikinci yönetici onayı ve export yasağı gerekir.

## 5. Tasarım sistemi

- Ana palet: plum/dark plum + sarı marka yüzeyi; yüzeyler sıcak kâğıt ve beyaz. Griyi anlamsız istatistik yüzeyi olarak kullanma; renkler durum anlamı taşımalı: sage başarı, sky bilgi, amber bekleme, red hata.
- Tipografi: mevcut Newsreader başlık + DM Sans arayüz çifti korunur; başlıklar cümle biçiminde, eyebrow kullanımı sınırlı.
- Navigasyon: tek çizgi/stroke standardına sahip inline SVG ikon ailesi; 18 px kutu, `currentColor`, `aria-hidden`; Unicode semboller kaldırılır.
- Logo: gerçek Editör Bakış SVG’si, sidebar ve giriş ekranında doğru kontrastla kullanılır; metin fallback’i erişilebilir kalır.
- Butonlar: birincil/ikincil/tehlikeli ayrımı; işlem sırasında disabled + açıklayıcı durum; form hatası yanında tekrar dene.
- Kartlar: içerik yoğunluğu bağlama göre; dashboard kısa özet, detay ekranı tablo/drawer; uzun adlar `min-width:0`, `overflow-wrap:anywhere` ile kırılır.
- Responsive: 320, 375, 768, 1280 px; yatay scroll yok; drawer formu mobilde tek kolona iner; tablolar erişilebilir kompakt karta dönüşür.
- Erişilebilirlik: gerçek button/label, keyboard focus, `aria-live` hata/success, ikonlara görünür/etiketli anlam, renk tek başına anlam taşımaz.

## 6. Önceliklendirilmiş eksik listesi

### P0 — canlıya çıkış kapısı

1. Gerçek PostgreSQL migration/RLS ve iki kullanıcı izolasyon kanıtı.
2. Davet production migration + SMTP + başarılı/başarısız teslimat smoke’u.
3. View-as ve break-glass için server-side actor/subject/audit sözleşmesi.
4. Öğrenci/veli PII’nin genel admin görünümünden kapalı olduğunun gerçek DB testi.
5. Incident temel modeli ve güvenlik/öğrenci olayı için kapanış audit’i.
6. Editoryal zincirin dosya/quality/review/revision/delivery uçları için güvenli API sözleşmesi.

### P1 — günlük operasyon başlamadan

1. Atölye yoklama, ödev, feedback, consent ve incident ekranları.
2. Davet listeleme/iptal/yeniden gönderme ve üyelik askıya alma.
3. Grant ve rol değişikliği yönetimi.
4. İş ayrıntısında dosya, kalite, review, revizyon ve teslim sekmeleri.
5. Profile photo için gerçek medya route’u/depolama.
6. Bildirim merkezi, e-posta başarısızlık kuyruğu ve kullanıcıya retry görünümü.

### P2 — ölçek ve verimlilik

1. Global arama, filtreler ve kayıtlı görünümler.
2. Toplu operasyonlar ve haftalık/aylık kapasite raporu.
3. SLA/gecikme/atölye devamlılığı raporları.
4. Mobil ikincil navigasyon, performans ve görsel regression matrisi.

## 7. Beş uygulama dilimi

### A — Veri ve yetki temeli

Migration, RLS, actor/subject, grant, incident çekirdeği ve audit. Kabul: cross-editor/cross-workspace negatif testleri gerçek PostgreSQL’de geçer.

### B — İşler ve editoryal operasyon

Works edit drawer, hizmet snapshot/operasyonlar, dosya sürümü, quality/review/revision/delivery uçları. Kabul: owner düzenler; başkası 403/safe projection; version conflict ve audit çalışır.

### C — Atölye yaşam döngüsü

Kompakt liste, detay sekmeleri, oturum/yoklama/plan/ödev/feedback/consent/incident. Kabul: aktif sayılar, hafta ve iptal/çekilme kuralları tüm ekran/API’de tutarlı.

### D — Ekip, admin ve medya

Davet kuyruğu, rol/grant, salt okunur view-as, break-glass kapıları, fotoğraf yükleme ve denetim merkezi. Kabul: admin actor değişmez, PII varsayılan kapalı, tüm erişimler audit’li.

### E — Tasarım, kalite ve yayın

Gerçek logo, SVG ikonlar, dashboard IA, renk/kontrast, responsive, form hata/boş durumları, QA smoke, migration ve deploy. Kabul: typecheck, test, build, gerçek DB/RLS, SMTP davet smoke ve production UI smoke.

## 8. Release kapıları

`npm run typecheck` → `npm test` → `npm run next:build` sırası zorunludur. Testlerin skip olması PASS sayılmaz. Production öncesi:

- Neon backup/branch ve migration checksum doğrulaması.
- 001–006 migration’larının production’da uygulanmış kanıtı.
- SMTP host/port/secure/user/from ve parola Vercel secret olarak mevcut; parola koda veya sohbete girmez.
- Üretim URL’sinde unauthenticated 401, authenticated safe projection, davet gönderimi ve e-posta teslimat kaydı.
- İki gerçek test editörüyle sahiplik/PII/view-as negatifleri.
- Vercel build’in migration çalıştırmadığı kanıtı; migration ayrı onaylı iş olarak yürür.

Bu kapılardan biri eksikse release durumu NO-GO’dur; kullanıcıya “canlıda düzeldi” denmez.

## 9. Mevcut davet hatası için kalıcı çözüm notu

Canlıdaki eski ekran “Davet oluştur” ve generic 500 gösteriyordu. Yeni akışta:

- Ham davet URL’si response/DOM’a dönmez.
- Eksik 005 şeması SQL metni sızdırmadan sınıflandırılmış 503 döner.
- UI `INVITATION_DELIVERY_UNAVAILABLE`, `DATABASE_MIGRATION_REQUIRED`, `EMAIL_PROVIDER_NOT_CONFIGURED` ve SMTP gönderim hatalarını ayrı gösterir.
- Önce migration, sonra source deploy, sonra gerçek SMTP davet smoke uygulanır.

Bu kod düzeltmesi tek başına production e-postası kanıtı değildir; Neon migration ve Vercel secret/SMTP doğrulaması tamamlanmadan bu akış release edilmiş sayılmaz.

