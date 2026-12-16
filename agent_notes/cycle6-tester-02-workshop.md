# Cycle 6 — Atölye editörü retest raporu

Tarih: 16 Aralık 2026  
Uygulama: http://127.0.0.1:4173/  
Persona: Haftalık çocuk ve yetişkin atölyeleri yürüten editör; kendi kohortunu ve öğrencilerini düzenler, diğer kohortlarda yalnız redakte özet görür.  
Test kapsamı: Atölyeler, Takvim, owner-only öğrenci ayrıntısı, haftalık plan, oturum, takvim mutasyonları, mobil görünüm ve sahte/no-op eylemler.  
Kod değişikliği: Yapılmadı.

## Sonuç

NO-GO. Ekran redaksiyon metni ve ekip takvimi özeti doğru yöne gelmiş olsa da sistemde bir atölye haftasını güvenle yönetmek mümkün değil. Owner akışı ve hassas veri policy’si gerçek backend’e bağlı değil; kohort, hafta, oturum, yoklama, ödev, geri bildirim, rıza/saklama ve güvenli takvim mutasyonları çalışmıyor.

## Kanıt özeti

- Atölyeler ekranı Ömer B. / Yönetici bağlamında açıldı; “Kohort sahibi değilsin” ve öğrenci, veli, yoklama, ödev, geri bildirim, rıza kaydının görünmediği açıkça yazıyor.
- Ekip takvimi yalnız “Teslim” ve “Meşgul · ekip özeti” gösteriyor; öğrenci adı, veli, özel not, yoklama, ödev veya feedback görünmedi.
- #/atolyeler/cohorts/01 doğrudan açıldığında güvenli 404 döndü: rota çalışma alanında tanımlı değil.
- 4173 kaynakta Atölyeler yalnız #/atolyeler rotasına bağlı; owner dalı sabit currentUser zeynep olmadığında ekip özetine düşüyor. Mevcut kullanıcı sabit Ömer B. / Yönetici.
- Takvim event’leri etkileşimli link/button değil; etkinlik ekleme, tarih gezinme ve Today kontrollerinin sonucu değişmedi.
- “Ay” seçimi yalnız select değerini değiştirdi; takvim gövdesi 14–20 Aralık haftası olarak kaldı.
- Backend README, migration’ların PostgreSQL’e uygulanmadığını ve workshop route/policy katmanının tamamlanmadığını doğruluyor. Workshop sözleşmesi de mevcut durumu BLOCKED / NO-GO olarak belirtiyor.

## Bulgular

### C6-01 — Owner çalışma alanı ve operasyon rotaları yok
Önem: P0 / blocker  
Route: #/atolyeler, #/atolyeler/cohorts/01

Adımlar:
1. Atölyeler’e girildi.
2. Çocuk ve yetişkin program özetleri incelendi.
3. Kohort, haftalık plan veya oturum satırına tıklanacak bir link/button aranıp owner derin linki doğrudan açıldı.

Beklenen:
- Kohort sahibi kendi kohortunu açabilmeli.
- Haftalık plan, oturum, öğrenci ayrıntısı, yoklama, ödev/geri bildirim ve rıza/saklama akışlarına ilerleyebilmeli.
- Sahibi olmayan editör güvenli redakte kohort özetinde kalmalı.

Gerçekleşen:
- Mevcut bağlam yalnız ekip özetini gösteriyor.
- Kohort kartları ve “Salt okunur” satırları etkileşimli değil.
- #/atolyeler/cohorts/01 güvenli 404; owner ekranına geçiş yok.
- Atölye haftasını yönetmek için hiçbir operasyonel kayıt veya mutation kontrolü bulunmuyor.

Önerilen düzeltme:
Owner oturumunu gerçek kimlik/policy ile bağlayan cohort, week ve session route’ları oluşturulmalı. UI gizleme tek başına yetki kontrolü sayılmamalı; response projection ve server-side denial uygulanmalı.

Kabul testi:
- Zeynep owner fixture’ı kendi cohort/week/session verisini açar, yoklama ve feedback kaydeder; yeniden okuduğunda state korunur.
- Ömer/Ali aynı ID’yi açtığında 404 veya RedactedSessionSummary alır; öğrenci/veli alanları response, DOM ve accessibility tree’ye girmez.
- Bilinmeyen veya başka workspace ID’si hassas veri sızdırmadan reddedilir.

### C6-02 — Gerçek backend ve policy kapısı yok
Önem: P0 / blocker  
Route: Atölyeler ve Takvim’in tüm operasyonları

Kanıt:
- backend/README.md migration’ların henüz veritabanına uygulanmadığını, PostgreSQL integration ve production kanıtı olmadığını söylüyor.
- backend/WORKSHOP-CALENDAR-SLICE-CONTRACT.md mevcut durumun tasarım sözleşmesi olduğunu, gerçek route/policy/repository bağlantısının kanıtlanmadığını ve başlangıç kararının BLOCKED / NO-GO olduğunu söylüyor.
- 4173 prototipi yalnız statik/mock state render ediyor; gerçek workshop API çağrısı ve audit sonucu gözlenmedi.

Önerilen düzeltme:
Workshop route handler/server action, merkezi owner/grant policy, safe projection, PostgreSQL migration/rollback, audit ve negatif integration testleri aynı dikey dilimde tamamlanmalı.

Kabul testi:
- İki workspace ve iki owner fixture’ı ile owner/team/admin negatif testleri geçer.
- Hassas mutation audit yazılamazsa commit olmaz.
- Gerçek OIDC + PostgreSQL integration olmadan “canlıya hazır” kabul edilmez.

### C6-03 — Takvimde ekleme, gezinme ve event ayrıntısı no-op
Önem: P1 / blocker

Adımlar:
1. #/takvim açıldı.
2. “＋ Etkinlik ekle” tıklandı.
3. İleri tarih, geri tarih ve “Bugün” kontrolleri tıklandı.
4. Görünen “Kayıp Zaman Atlası” event’lerinde ayrıntı açılmaya çalışıldı.

Beklenen:
- Yeni oturum/event formu açılmalı.
- Tarih aralığı değişmeli.
- Event ayrıntısı, sahiplik ve izin durumuna göre açılmalı.
- Workshop session için çakışma, saat dilimi ve erteleme seçenekleri görünmeli.

Gerçekleşen:
- “＋ Etkinlik ekle” tıklaması modal, route veya state değişimi üretmedi.
- İleri/geri/Today tıklamalarında 14–20 Aralık 2026 aralığı değişmedi.
- Event’ler a11y ağacında yalnız metin; link/button değiller, ayrıntı route’u yok.
- “Ay” seçimi değer olarak değişti fakat görünüm hafta grid’i olarak kaldı.

Önerilen düzeltme:
Takvim state’i gerçek tarih aralığı ve view mode ile modellenmeli; event/session detail ve create command’ları backend policy’ye bağlanmalı. Desteklenmeyen ay görünümü ya uygulanmalı ya da seçenek olarak sunulmamalı.

Kabul testi:
- Event ekleme başarılı mutation ve audit sonucu gösterir.
- Ay/hafta görünümü gerçekten değişir.
- Bilinmeyen event detayına hassas içerik taşımayan güvenli 404 döner.

### C6-04 — Çakışma, saat dilimi ve kontrollü erteleme yok
Önem: P0 / blocker

Adımlar:
1. Takvimde mevcut atölye oturumu ve iş event’i incelendi.
2. Yeni event ekleme veya mevcut oturumu açma mümkün olmadığı için aynı zaman aralığında çakışma ve erteleme akışı denenemedi.
3. Ekranda timezone badge/alanı, “yalnız bu oturum” veya “sonrakiler” seçimi arandı.

Beklenen:
- IANA saat dilimi açıkça taşınmalı.
- Aynı owner’ın event’leriyle çakışma güvenli biçimde engellenmeli.
- “Yalnız bu oturum” ve “bu ve sonraki oturumlar” ayrı seçenekler olmalı.
- Conflict mesajı başka event’in hassas ayrıntısını sızdırmamalı.

Gerçekleşen:
- Saat dilimi, çakışma sonucu ve erteleme kapsamı UI’da yok.
- Oturum veya seri üzerinde mutation yapılabilecek bir kontrol yok.
- Bu nedenle takvim operasyonunun zaman doğruluğu kanıtlanamadı.

Önerilen düzeltme:
UTC transport + IANA local projection, transaction/lock tabanlı overlap kontrolü, version conflict ve audit ile session reschedule command’ı uygulanmalı.

Kabul testi:
- Europe/Istanbul ile verilen oturum local/UTC dönüşümünde aynı anı korur.
- Çakışan işlem CALENDAR_CONFLICT döndürür ve başka event adı/öğrenci/özel not göstermez.
- only_this_session yalnız bir oturumu; this_and_following yalnız yetkili seri kuyruğunu değiştirir.

### C6-05 — Hassas veri izolasyonu UI’da redakte, backend’de doğrulanmamış
Önem: P0 / blocker

Olumlu gözlem:
- Ekip görünümünde öğrenci isimleri, veli bilgisi, yoklama, ödev, feedback, özel not ve rıza kanıtı görünmedi.
- Atölyeler ekranındaki izin banner’ı ve Takvim’de “yalnız teslim ve meşguliyet bilgisi” metni doğru sınırı anlatıyor.
- #/atolyeler/cohorts/01 doğrudan erişimde hassas içeriği olmayan 404 görüldü.

Risk:
- Bu sonuç yalnız prototip DOM’u ve statik route davranışını kanıtlıyor; gerçek response/API policy’sini kanıtlamıyor.
- Backend migration’ları uygulanmamış ve workshop route’ları gerçek kullanıcı/policy ile çalışmıyor.
- Owner ekranı test edilemediği için öğrenci özel notu ile ekip redaksiyonunun birbirine karışmadığı uçtan uca doğrulanamadı.

Önerilen düzeltme:
Team projection hassas alanları hiç üretmemeli; null ile maskelemek yerine response’tan çıkarmalı. Owner/team/admin, expired grant ve cross-workspace negatif testleri gerçek API ve DOM/a11y seviyesinde eklenmeli.

Kabul testi:
Team response ve accessibility tree içinde öğrenci/veli/yoklama/ödev/feedback/private note/meeting link/consent evidence bulunmaz.
Owner detail yalnız kendi cohort scope’unda bu alanları alır.
Notification, activity, export ve audit preview aynı redaksiyon politikasını uygular.

### C6-06 — Mobil görünüm temel gezinmeyi taşıyor, operasyon yine yok
Önem: P2 görsel / P0 işlevsel blocker  
Viewport: 390 × 844, mobile/touch emulation

Gözlem:
- Atölyeler ve Takvim ekranları mobil snapshot’ta render oldu.
- “Menüyü aç” düğmesi ve alt “Hızlı gezinme” bağlantıları görünüyor.
- Takvim başlığı, scope düğmeleri ve haftalık günler erişilebilir a11y ağacında kaldı.
- Mobilde ayrıca owner/hafta/oturum/takvim mutation akışı olmadığı için operasyonel başarı doğrulanamadı.

Önerilen düzeltme:
Mobil acceptance testleri gerçek owner akışıyla tamamlanmalı; takvim event kartları, redakte özet ve session detail dokunmatik etkileşimle açılmalı.

Kabul testi:
390 × 844’te owner kendi haftasını açar, yoklama/feedback kaydeder, takvim çakışması ve erteleme modalını tamamlar; ekip görünümünde hassas alan görünmez.

## Son karar

Atölye operasyonunun bir haftasını bu sistemde güvenle yönetemem. Güncel renk/izin dili ve ekip redaksiyonu prototip seviyesinde olumlu; fakat owner-only çalışma alanı, gerçek backend/policy, takvim mutasyonları, timezone/çakışma/erteleme ve hassas veri için uçtan uca kanıt yok. C6-01, C6-02, C6-04 ve C6-05 kapanmadan gerçek çocuk/veli verisi kullanılmamalı.

## Doğrulama sınırı

4173, ortak Chrome oturumunda sayfa 25 üzerinden test edildi. Başka çalışan retest’ler aynı sayfanın hash rotasını test sırasında değiştirdi; bu yüzden bazı eski UID tıklamaları stale oldu. HTTP/4173 yükleme engeli yaşanmadı; kanıt, anlık a11y snapshot’ları ve kod/backend sözleşmesinin salt-okunur incelemesiyle tamamlandı.
