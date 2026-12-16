# Editör Bakış — kalite, güvenlik ve teslim planı

**Kapsam:** `SISTEM-TASARIM-BRIFI.md`, `SISTEM-PLANI.md`, `UI-UX-KONTROL-SISTEMI.md` ve `research_notes/Yayın Yolu Operasyon Mimarisi/permissions_agile.md` birlikte incelendi.

## 1. Yönetici hükmü

Temel yön doğru: rol tek başına yetki sayılmıyor; sahiplik, çalışma alanı, veri hassasiyeti ve işlem birlikte değerlendiriliyor. Ancak bu ilke henüz uygulanabilir bir güvenlik sözleşmesi değil. Üretime giden yol; kaynak/alan/işlem matrisi, kanonik veri modeli, append-only audit, saklama-imha ve geri yükleme ölçütleri kilitlenmeden “frontend tamamlandı” kabul edilemez.

Belge setindeki başlıca uyumsuzluklar:

- `SISTEM-TASARIM-BRIFI.md` tam üründe Yayın Yolu’nu sayıyor; `SISTEM-PLANI.md` ve UI kontrol sistemi MVP navigasyonundan çıkarıyor. Faz ve veri modeli kararı tek bir kaynakta netleştirilmelidir.
- Sistem planı yöneticiyi “tüm kayıtları görüntüleme ve düzenleme” yetkisiyle tanımlıyor; yetki araştırması ve tasarım brifi ise admin’in sırf admin olduğu için manuscript, çocuk gözlem notu veya tam öğrenci kaydı açamamasını söylüyor. Güvenli kural ikinci yaklaşımdır: admin metadata ve grant yönetir, hassas içeriğe dar kapsamlı break-glass ile erişir.
- “Frontend akışları tamamen kesinleşsin, sonra backend” sırası UI üretimi için anlaşılır; güvenlik için eksiktir. Kimlik, politika karar noktaları, veri sözleşmeleri, audit ve test fikstürleri ekranlardan önce/ekranlarla birlikte kurulmalıdır.
- Audit, saklama, yedekleme ve bildirim başlıkları mevcut; fakat RPO/RTO, saklama tetikleyicisi, imha kanıtı, teslimat garantisi, idempotency, alarm ve sorumlu tanımlı değil.

## 2. Eksik sistem gereksinimleri ve zorunlu kontroller

### 2.1 Kimlik, oturum ve çalışma alanı

- Aktif/pasif kullanıcı, oturum iptali, süresi dolmuş token, rol değişimi ve grant iptalinin mevcut oturumlara etkisi kesin kural olmalı.
- Admin ve break-glass için güçlü ikinci doğrulama, yeniden kimlik doğrulama ve kısa oturum politikası karara bağlanmalı.
- Her istek için `workspace_id/work_area_id` kapsamı zorunlu olmalı; kullanıcıdan gelen kapsam ID’si yetki kaynağı kabul edilmemeli.
- Başarısız giriş, başarısız yetki ve şüpheli erişim denemeleri güvenlik olayına dönüşmeli; oran sınırlama ve alarm eşiği tanımlanmalı.

### 2.2 Yetki, sahiplik ve hassasiyet

Tek bir yetki matrisi şu eksenlerle tutulmalı: **özne rolü + çalışma alanı üyeliği + kayıt ilişkisi/sahiplik + veri sınıfı + işlem + alan + durum geçişi**. Her satırda `read/list/create/update/assign/review/archive/download/grant` ayrı ayrı belirtilmeli.

Kesinleştirilmesi gereken açıklar:

- Destek editörünün dosya, not, görev ve güvenli proje özeti sınırı.
- Proje sahibi, hizmet sahibi, görev sahibi, review sahibi ve takvim sahibinin birbirinden bağımsız yetkileri.
- Aynı kişinin üretici ve zorunlu ikinci reviewer olmasını engelleyen separation-of-duty kuralı; istisnanın kim tarafından, hangi gerekçeyle açılacağı.
- Atölye yardımcı eğitmeninin öğrenci, veli, yoklama, geri bildirim ve dosya alanı sınırı.
- `child_sensitive`, `financial_legal`, `private_editor`, `work_restricted` ve `public_content` sınıflarının alan bazlı miras/override davranışı.
- Admin override’ın varsayılan read-only, tek kaynak/işlem, süreli ve gerekçeli olması; hassas içerikte ikinci onay gerekip gerekmediği.
- Kullanıcı pasifleştirilince oturum, access grant, proje katılımcılığı ve bekleyen bildirimlerin nasıl sonlandırılacağı.

Kontrol: API handler’ı yalnız rol kontrolü yapmamalı; merkezi policy katmanı nesne, alan ve fonksiyon düzeyinde karar vermeli. Liste, arama, dashboard, bildirim, export ve dosya URL’si aynı redaksiyon politikasını kullanmalı. UI’da butonu gizlemek hiçbir zaman güvenlik kontrolü sayılmamalı.

### 2.3 Veri bütünlüğü ve iş akışı

- `Work`, `Project`, `ProjectService/ProjectItemSelection`, `ProjectOperation/WorkItem`, `CalendarEntry`, `Deliverable`, `FileVersion`, `Review`, `Blocker`, `Notification` ve `AuditEvent` birbirine karıştırılmamalı.
- Kapsam snapshot’ı, kanonik teslim tarihi ve dosya sürümü değiştirilemez geçmişe bağlanmalı; takvim çalışma bloğu kanonik deadline’ı değiştirememeli.
- Durum geçişleri whitelist olmalı; her geçiş için izin, önkoşul, audit olayı ve gerekirse bildirim tanımlanmalı.
- Eşzamanlı güncellemede son yazan sessizce kazanamamalı; sürüm/ETag veya optimistic-lock çatışması kullanıcıya gösterilmeli.
- ID’ler tahmin edilebilir olsa bile sunucu nesne kapsamını kontrol etmeli; “ID’yi biliyorum” erişim sağlamamalı.

### 2.4 Dosya güvenliği

Dosya depolama sağlayıcısı seçilmeden “dosya merkezi tamam” denemez. Zorunlu kararlar: kabul edilen MIME/uzantı, boyut, virüs taraması, sürüm ve bütünlük hash’i, şifreleme, yedek kapsamı, kısa ömürlü imzalı URL, önizleme/indirme ayrımı, indirme audit’i, revocation ve retention.

Ham depolama URL’si listede veya audit dışında hiçbir API yanıtına girmemeli. İmza üretimi de dosya erişim policy’sinden geçmeli; URL’nin kopyalanması erişim kontrolünü baypas etmemeli.

### 2.5 Saklama, arşiv ve imha

`RetentionSchedule` yalnız “silme tarihi” değildir. Her veri sınıfı için amaç, hukuki/operasyonel dayanak, başlangıç olayı, süre, gözden geçirme, legal hold, arşiv durumu, imha yetkilisi, imha yöntemi, imha sonucu ve kanıtı tutulmalı.

Çocuk/veli/rıza/gözlem verileri eser projelerinden ayrı politika ve ayrı imha kuyruğu kullanmalı. Rıza geri çekilmesi, kohort bitişi, sözleşme kapanışı ve erişim iptali ayrı tetikleyiciler olarak modellenmeli. Yedeklerdeki kopyaların ne zaman ve nasıl imha kapsamına girdiği ayrıca yazılmalı. Hukuki süreler doğrulanmadan kod içine sabitlenmemeli.

### 2.6 Audit ve gözlemlenebilirlik

Aktivite geçmişi kullanıcıya yararlı özet; güvenlik audit’i append-only ve uygulama kullanıcılarınca değiştirilemez olmalı. Minimum audit alanları:

`actor_id`, gerçek aktör/override aktörü, UTC zaman, action, target type/id, workspace, result, denial reason, changed fields, güvenli önce/sonra değerleri, request/correlation ID, session/device bilgisi, grant/break-glass ID.

Audit’e en az şu olaylar girmeli: giriş/çıkış ve başarısız giriş, yetki reddi, rol/üyelik/grant değişimi, sahip/atanma değişimi, hassas kayıt okuma, dosya önizleme/indirme, deadline/görünürlük değişimi, durum geçişi, review kararı, arşivleme, retention/imha ve yedek geri yükleme. Audit yazılamıyorsa hassas işlem başarıyla tamamlanmamalı; alarm üretilmeli.

### 2.7 Bildirim

Tetikleyici listesi yeterli değil. Her bildirim için alıcı policy’si, hassasiyet redaksiyonu, kanal, öncelik, tercih/opt-out, deduplication anahtarı, idempotent delivery, yeniden deneme, başarısız teslim alarmı, okundu/eylem durumu ve retention yazılmalı.

Bildirim gövdesi çocuk, finans, özel not veya dosya içeriği taşımamalı; yalnız yetkili kullanıcı tıkladığında sunucunun yeniden kontrol ettiği kayda yönlendirmeli. Zaman yaklaşması ve yoklama gibi işler saat dilimi/iş günü kuralına bağlanmalı.

### 2.8 Yedekleme ve geri dönüş

Yayına kabul için “yedek alınıyor” yetmez. Her ortam için RPO, RTO, yedek sıklığı, saklama süresi, şifreleme, anahtar kurtarma, erişim ayrımı, immutable/off-site kopya, başarısız yedek alarmı ve restore sorumlusu tanımlanmalı. Restore testinde veritabanı, dosya referansları, audit bütünlüğü, uygulama açılışı ve erişim politikaları birlikte doğrulanmalı. Sonuç ölçülüp kayıt altına alınmadan yayın kapısı geçilmemeli.

## 3. Negatif yetki testleri

Her test hem API/servis seviyesinde hem de liste, arama, dashboard, bildirim ve dosya uçlarında çalıştırılmalı. Beklenen sonuç “404 veya policy’nin seçtiği güvenli red; veri sızıntısı yok; audit’te deneme var” olmalı.

| Kim / saldırı | Deneme | Beklenen kontrol |
|---|---|---|
| Editör A | Editör B’nin görev ID’siyle GET/PATCH | BOLA engeli; A yalnız kendi görev alanlarını günceller |
| Editör A | PATCH içine `owner_id`, `project_id`, `classification`, `committed_due`, `review_decision` ekleme | Mass assignment/property-level engeli; kanonik alanlar değişmez |
| Editör A | Takvimde B’nin `private` kaydını arama, filtreleme, export etme | Kayıt varmış gibi görünmez; yalnız güvenli uygunluk özeti |
| Editör A | `is_system_deadline=true` kaydını sürükleyerek değiştirme | UI ve API reddi; proje/hizmet deadline’ı korunur |
| Editör A | Başka kohortun öğrenci, veli, yoklama ve haftalık tamamlanmasını ID ile sorgulama | Çalışma alanı + cohort sahipliği reddi |
| İçerik editörü | Kitap dosyası, finans veya öğrenci kaydı endpoint’i çağırma | Function/object/field-level red; yanıt şekli de sızıntı yapmaz |
| Workshop owner A | Workshop owner B’nin öğrenci metnini ve özel notunu açma | Varsayılan reddetme; baş editör özeti ile tam içerik ayrıdır |
| Admin | Break-glass olmadan manuscript/çocuk gözlem dosyası açma | Admin rolü tek başına yetmez |
| Admin | Süresi dolmuş veya iptal edilmiş grant ile GET/download | Reddedilir; grant ve deneme audit’e girer |
| İki aynı kullanıcı | Üretim + zorunlu review/approve | Separation of duty reddi |
| Pasif kullanıcı | Eski token, açık sekme, eski imzalı URL ile erişim | Oturum/grant/URL iptali etkili olur |
| Yetkili kullanıcı | Arama, dashboard, bildirim veya export üzerinden hassas alan çıkarma | Redakte projeksiyon; ham alan dönmez |
| Saldırgan | Sıralı ID, farklı workspace ID, pagination ve filtre kombinasyonu | Enumeration ve cross-workspace sızıntısı yok |
| Eşzamanlı istemciler | Aynı görevi iki kullanıcı aynı anda güncelleme | Conflict kontrolü; audit’te iki deneme ve tek geçerli sonuç |
| Dosya kullanıcısı | MIME/uzantı kandırma, zararlı dosya, süresi geçmiş signed URL | Tarama/izin/expiry; ham depolama açılmaz |
| Audit kullanıcısı | Audit satırı güncelleme/silme veya geçmişi ezme | Append-only; ters işlem yeni olaydır |

Test veri seti en az iki editör, iki kohort, iki çalışma alanı, bir çocuk kaydı, bir finans kaydı, bir private takvim, bir dosya ve bir zorunlu ikinci review içermeli. Pozitif testler negatif testlerden ayrı başarı kapısı değildir; ikisi aynı CI güvenlik paketinde koşmalıdır.

## 4. Definition of Ready (DoR)

Bir iş geliştirmeye alınmadan önce:

1. Kullanıcı işi, kapsamı, fazı ve kapsam dışı açıkça yazılıdır.
2. Kanonik kayıt ve ilişki (`Work`/`Project`/`Service`/`WorkItem` vb.) bellidir; duplicate kaynak yoktur.
3. Sahip, çalışma alanı, veri sınıfı ve erişecek roller bellidir.
4. Kaynak–alan–işlem yetki matrisi ve durum geçişleri yazılıdır; default deny kararı bellidir.
5. Kabul payload’ları, alan whitelist’i, hata/boş/yükleniyor/yetkisiz durumları ve mobil davranış tanımlıdır.
6. Audit olayları, bildirim tetikleri/redaksiyonu ve retention etkisi belirlenmiştir.
7. En az bir pozitif ve tüm ilgili negatif yetki senaryoları kabul kriterine eklenmiştir.
8. Veri migration/backfill, idempotency, eşzamanlılık ve geri alma planı vardır.
9. Gerekli hukuki/operasyonel kararlar (özellikle çocuk verisi, finans, saklama ve dosya) kayıtlıdır.
10. Ölçülebilir test verisi, gözlemlenebilirlik sinyali ve teslim sahibi atanmıştır.

## 5. Definition of Done (DoD)

Bir iş ancak şu koşullarda tamamdır:

- UI, API ve veri katmanı aynı sözleşmeye göre çalışıyor; yetki kararı sunucu tarafında ve alan whitelist’iyle uygulanıyor.
- Pozitif, negatif, policy, API, concurrency ve uygunluk/gizlilik testleri geçiyor; testte hassas veri sızıntısı yok.
- Liste/arama/dashboard/bildirim/export/dosya URL’si aynı redaksiyon kurallarını uyguluyor.
- Durum ve sahiplik değişimi, reddedilen deneme dahil audit’e yazılıyor; audit append-only doğrulanıyor.
- Bildirim idempotent, redakte, tekrar denemeli ve eylem anında yeniden yetki kontrollü.
- Dosya taraması, sürüm, imzalı erişim ve indirme audit’i doğrulanıyor; retention ve arşiv davranışı testli.
- UI kabul formu geçiyor: tek birincil eylem, klavye odağı, kontrast, renk dışı durum işareti, hata sonraki adımı, mobil kırılım.
- Migration geri alınabilir; backup/restore veya ilgili release’in restore etkisi kanıtlı; hata izleme ve alarm aktif.
- Üretim checklist’inde güvenlik, veri aktarımı, rollback, destek sahibi ve kullanıcı iletişimi tamam.

## 6. Frontend sonrası backend sırası

“Bütün frontend → sonra bütün backend” uygulanmamalı. Doğru sıra, frontend akışını doğrularken her dilimi hemen gerçek backend sözleşmesine bağlamaktır:

0. **Güvenlik omurgası önce:** kimlik/oturum, workspace kapsamı, policy motoru iskeleti, audit event sözleşmesi, hata sözleşmesi, test fikstürleri, ortam/gizli anahtar ayrımı.
1. **Frontend kabuğu + sözleşme:** rota, yükleniyor/boş/hata/yetkisiz durumları ve mock veriler; aynı anda `User/Role/WorkAreaMembership`, güvenli liste projeksiyonu ve policy testleri.
2. **Eserler & İşler dilimi:** frontend filtre/yeni iş/proje detayı; hemen ardından `Work/Project/Service/Participant/WorkItem` API, durum geçişleri, alan whitelist’i, audit ve negatif testler.
3. **Atölye dilimi:** frontend takvim/kohort/öğrenci/haftalık plan; hemen ardından `Cohort/Student/Guardian/Enrollment/Session/Attendance/WeeklyPlan/Consent` API, cohort izolasyonu ve child-sensitive audit/retention.
4. **Takvim ve bildirim dilimi:** kişisel ayrıntı/güvenli ekip özeti; hemen ardından canonical deadline, private/team_summary/project_shared policy, outbox/idempotent notification ve saat dilimi testleri.
5. **Dosya/kalite/teslim dilimi:** ekranlar; hemen ardından storage, scan, `FileVersion`, signed URL, review/DoD/Deliverable ve download audit.
6. **Ekip & yönetim dilimi:** ekranlar; hemen ardından rol/capability, access request, süreli grant/break-glass, deactivation/revocation, audit arama ve export redaksiyonu.
7. **Yayın Yolu dilimi:** ancak MVP/faz kararı kilitliyse; içerik, kaynak kontrolü, moderasyon ve takedown policy’si kitap/atölye verisinden ayrı.
8. **Pilot kapısı:** uçtan uca fixture, negatif yetki paketi, restore testi, performans/erişilebilirlik, migration provası ve kontrollü geçiş.

Her dilimde kural aynıdır: frontend prototipi → veri/API sözleşmesi → backend policy/validation → audit/bildirim → pozitif+negatif test → UI kabulü → pilot. Bir ekran backend sözleşmesi ve negatif testi yoksa “tamamlandı” sayılmaz.

## 7. En yüksek üç risk ve kontrolü

1. **Yetki omurgasının frontend sonrasına itilmesi — kritik.** Kontrol: kimlik, workspace kapsamı, merkezi policy, güvenli projeksiyon ve audit sözleşmesi ilk dikey dilimden önce kurulacak; UI gizleme kabul kriteri olmayacak.
2. **Sahiplik/hassasiyet/admin override belirsizliği — kritik.** Kontrol: kaynak–alan–işlem matrisi, destek/reviewer/yardımcı eğitmen sınırları, süreli read-only grant, ikinci onay ve negatif IDOR/mass-assignment/SoD testleri yayın kapısı olacak.
3. **Saklama–yedek–audit’in kanıtsız işletilmesi — yüksek.** Kontrol: veri sınıfı bazlı retention, legal hold ve imha kanıtı; RPO/RTO; immutable/off-site yedek; düzenli restore tatbikatı; audit ve teslimat alarmı ölçülmeden canlıya çıkılmayacak.

**Hüküm:** Editör Bakış ancak bu üç kontrol ve ilgili negatif testler geçtiğinde güvenli, denetlenebilir ve teslim edilebilir bir sistem sayılmalıdır; aksi halde görünen frontend tamamlanmış olsa bile ürün üretime hazır değildir.
