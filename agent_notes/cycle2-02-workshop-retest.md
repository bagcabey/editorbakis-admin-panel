# Döngü 2 retest — Atölye sahibi persona ve P0 sözleşmesi

**Tarih:** 16 Aralık 2026  
**İncelenen arayüz:** prototype/index.html  
**Karşılaştırılan politika:** agent_notes/next-02-workshop-slice.md, agent_notes/next-01-identity-ownership.md, agent_notes/01-ia-ux-denetim.md P0 maddeleri ve agent_notes/05-quality-security-plan.md  
**Kapsam:** /atolyeler, /takvim; kohort/oturum/öğrenci bağlantıları, redaksiyon ve no-op kontrolü. Kod değiştirilmedi.

## Sonuç

Retest kısmi ilerleme gösteriyor, fakat Atölye P0’ları kapanmış değil.

Doğrulanan iyileştirmeler:

- currentUser artık prototype state’inde Ömer B. olarak tanımlı; dashboard “Benim işlerim” sayısı Ömer’e göre türetiliyor.
- /takvim “Benim takvimim” açıklaması artık “Ömer B.’nın kendi çalışma takvimi” diyor.
- Takvim “Ekip özeti” görünümünde iş adlarını “Teslim” ve “Meşgul · ekip özeti” olarak redakte ediyor.
- Üst takvim yedi gün (Cmt/Paz dahil) gösteriyor ve mine/team geçişi etkinlik setini gerçekten değiştiriyor.

Kalan kritik gerçek:

- /atolyeler hâlâ sabit öğrenci adlarını ve durumlarını doğrudan ekrana basıyor.
- Profil Ömer B. · Yönetici iken ekran “Sahibi olduğun kohortları” diyor ve çocuk öğrencileri gösteriyor; atölye state’i currentUser/scope’tan türemiyor.
- Kohort başlığı, öğrenci satırları, “Öğrencileri gör”, “Yeni program” ve haftalık plan satırları rota veya state değişimi üretmiyor.
- /takvimde “Etkinlik ekle”, ileri/geri, Bugün, Hafta/Ay ve etkinlik kartları hâlâ gerçek oturum akışına bağlı değil.
- Oturum, yoklama, ödev, geri bildirim, özel not, rıza/saklama rotaları ve redaksiyon projeksiyonu yok.

**Karar:** İlk dikey dilim kabul edilemez. Kodlanması gereken tek akış, bir sentetik çocuk kohortunun 4. haftasını kohort kartından açıp oturuma, yoklamaya, ödeve/geri bildirime ve güvenli tek-oturum ertelemesine kadar kapatan owner/team negatif testiyle birlikte çalışan akıştır.

## Retest kanıtları

### C2-01 — Kimlik ve Takvim P0’sı kısmen düzeldi

- **Rota:** /takvim
- **Adımlar:** Profil okundu; “Benim ayrıntım” açıldı; “Ekip özeti” seçildi.
- **Beklenen:** Kimlik tek currentUser’dan türemeli; ekip görünümü redakte olmalı.
- **Gerçekleşen:** Profil Ömer B. · Yönetici. Mine görünümü “Ömer B.’nın kendi çalışma takvimi” diyor. Team görünümünde etkinlikler “Teslim” ve “Meşgul · ekip özeti” olarak değişiyor; öğrenci/özel iş başlıkları görünmüyor.
- **Durum:** Kısmi geçti.
- **Kalan kabul:** Bu düzeltme yalnız genel Takvim’de görüldü. Atölyeler ekranının scope’u hâlâ currentUser’dan türetilmiyor. Ömer’in atölye sahibi olmadığı fixture ile aynı alanın team summary göstermesi doğrulanamadı.

### C2-02 — Atölye sahibi bağlamı kimlikle çelişiyor

- **Rota:** /atolyeler
- **Adımlar:** Profil ve ekran başlığı birlikte okundu; çocuk kohortu öğrenci satırları incelendi.
- **Beklenen:** Owner persona açıkça seçilmeli; Ömer/Yönetici team scope’taysa öğrenci adı görünmemeli. Zeynep owner fixture’ında ayrıntı açılmalı.
- **Gerçekleşen:** Profil Ömer B. · Yönetici; başlık “Sahibi olduğun kohortları...” diyor ve Deniz A., Ela K., Arda T., Nil E. adlarını/durumlarını gösteriyor. Ekranda owner/team selector yok.
- **Önem:** Kritik — yeni currentUser politikasının Atölyeler’e taşınmadığını ve çocuk verisinin yanlış bağlamda basıldığını gösteriyor.
- **Kodlama sonucu:** Atölye view model’i currentUser + ownerId + scope’tan üretilmeden başka bir UI düzeltmesi kabul edilmemeli.

### C2-03 — Öğrenci isimleri statik, öğrenci ayrıntısı yok

- **Rota:** /atolyeler
- **Adımlar:** Deniz A. satırına ve diğer öğrenci satırlarına tıklandı.
- **Beklenen:** Owner için öğrenci ayrıntısı/hafta aksiyonu; team için satır hiç render edilmemeli.
- **Gerçekleşen:** Snapshot aynı kaldı; URL, panel veya state değişmedi. İsimler sabit kart metni olarak kalıyor.
- **Önem:** Kritik.
- **Redaksiyon sonucu:** İsimler kısaltılmış olsa da bu rol bazlı güvenlik kanıtı değil. CSS/isim kısaltması, unauthorized response/DOM redaksiyonunun yerine geçemez.

### C2-04 — Kohort ve program CTA’ları hâlâ no-op

- **Rota:** /atolyeler
- **Adımlar:** “Çarşamba grubum” başlığına, “Öğrencileri gör” ve “＋ Yeni program” düğmelerine tıklandı.
- **Beklenen:** Kohort, öğrenci listesi veya program akışı açılmalı; kapsam dışıysa düğme pasif/açıklamalı olmalı.
- **Gerçekleşen:** Tıklama sonrası aynı URL ve aynı içerik kaldı. Hiçbir modal, route veya güvenli erişim açıklaması oluşmadı.
- **Önem:** Kritik.
- **Politika çelişkisi:** P0 kararı “ya gerçek akış ya açıkça pasif etiket” diyor; mevcut birincil düğmeler işliyormuş gibi duruyor.

### C2-05 — Haftalık plan ve operasyon kuyruğu statik kaldı

- **Rota:** /atolyeler
- **Adımlar:** “Karakterin isteği”, “Sahne kurmak” ve “Bakış açısı denemesi” satırlarına tıklandı; Bekliyor/Geri bildirim bekliyor durumları incelendi.
- **Beklenen:** Kohort/hafta veya oturum rotası açılmalı; yoklama, ödev ve geri bildirim aksiyonu başlatılmalı.
- **Gerçekleşen:** Satırlar statik metin. 4 / 5 öğrenci, 6 / 8 ve Geri bildirim bekliyor değerleri state türevi operasyon kuyruğuna bağlı değil.
- **Önem:** Kritik.
- **Kalan tek akış:** Bir öğrenci satırından yoklama → ödev teslimi → öğrenciye açık geri bildirim + özel not → hafta kapatma zinciri yok.

### C2-06 — Özel not ve rıza/saklama için pozitif/negatif test yüzeyi yok

- **Rota:** /atolyeler
- **Adımlar:** Özel çalışma alanı banner’ı okundu; öğrenci ve akış alanlarından özel not/rıza/veli ayrıntısı açılmaya çalışıldı.
- **Beklenen:** Owner için ayrı private note ve consent/retention özeti; team için hiçbir hassas alan ve güvenli erişim reddi.
- **Gerçekleşen:** Yalnız “öğrenci, veli ve özel not ayrıntıları yalnızca kohort sahibi editöre görünür” metni var. Özel not, veli, rıza veya saklama rotası/alanı yok.
- **Önem:** Yüksek — koruma iddiası uygulanabilir policy/route ile kanıtlanamıyor.
- **Kabul sınırı:** Sızıntı olmadığı söylenemez; veri akışı hiç kurulmadığı için yalnız “test edilemeyen koruma” denebilir.

### C2-07 — Takvim redaksiyonu düzeldi, oturum operasyonu hâlâ yok

- **Rota:** /takvim
- **Adımlar:** Mine/team görünümleri karşılaştırıldı; “＋ Etkinlik ekle”, “‹”, “Bugün”, “›”, Hafta/Ay ve event alanları kontrol edildi.
- **Beklenen:** Redakte ekip özeti yanında owner için oturum açma, saat dilimi, çakışma ve “yalnız bu/sonrakiler” reschedule akışı.
- **Gerçekleşen:** Mine/team event listesi artık değişiyor; fakat “＋ Etkinlik ekle”, tarih düğmeleri, Hafta/Ay select’i ve event kartları route/modal üretmiyor. Takvim event’leri DIV olarak render ediliyor; sessionId, timezone, recurrence veya reschedule state yok.
- **Önem:** Kritik.
- **Kısmi olumlu:** Team görünümünde “Teslim/Meşgul” redaksiyonu ve hafta sonu sütunları artık mevcut.
- **Kalan kabul:** SessionDetail, TimezoneBadge, RescheduleDialog, çakışma engeli ve audit yok.

### C2-08 — Atölye iç takvimi hâlâ beş günlük ve no-op

- **Rota:** /atolyeler
- **Adımlar:** Atölye içindeki “Hafta/Ay” düğmeleri ve sabit mini takvim incelendi.
- **Beklenen:** Dikey dilim sözleşmesine göre gerçek week/list görünümü; çocuk oturumları için 7 günlük kapsam veya açık kapsam sınırı.
- **Gerçekleşen:** Atölye mini takvimi Pazartesi–Cuma beş sütunlu sabit grid. “Hafta” ve “Ay” düğmeleri data action olmadan render ediliyor. Üst Takvim’deki yedi günlük iyileştirme bu ekrana taşınmamış.
- **Önem:** Yüksek.
- **Düzeltme:** İlk dilimde /atolyeler mini grid’i gerçek /takvim?scope=workshop linkine dönüştürülmeli ya da sahte takvim kaldırılıp yaklaşan oturum listesi kullanılmalı.

### C2-09 — Derin rota ve oturum linki hâlâ sözleşmede yok

- **Rota:** /atolyeler/kohortlar/1, /atolyeler/oturumlar/:id
- **Beklenen:** Geçerli kohort/oturum ayrıntısı veya güvenli yetkisiz ekranı.
- **Gerçekleşen:** Browser retestinde ortak Chrome sekmeleri eşzamanlı başka rotalara taşındı; bu nedenle doğrudan URL retesti ikinci kez sabitlenemedi. Statik route parser yalnız /isler/:id özel rotasını tanıyor; Atölye alt rotaları render içinde eşleşmediğinde dashboard’a düşüyor. workshopsPage içinde cohortId, weekId veya sessionId linki bulunmuyor.
- **Önem:** Yüksek.
- **Doğrulama sınırı:** Bu maddede browser kanıtı yerine aynı dosyanın güncel route/render incelemesi kullanıldı. Yeni P0 sözleşmesinin AS-07 kabulü geçerli sayılmaz.

## İlk kodlanacak tek akış

Kodlanacak fixture ve sıra tek bir sentetik çocuk kohortuyla sınırlandırılmalı:

1. Açık owner fixture’ı ile Atölyeler ana ekranını aç: zeynep owner; omer admin/team negatif fixture’ı.
2. “Çarşamba grubum” kartını gerçek linkle /atolyeler/kohortlar/cohort-child-winter-2026 rotasına bağla.
3. 4. hafta planını /atolyeler/kohortlar/cohort-child-winter-2026/haftalar/week-child-04 rotasına bağla.
4. Oturumu /atolyeler/oturumlar/session-child-week-04 rotasına bağla.
5. Aynı ekranda yalnız owner için AttendanceGrid, HomeworkBoard, öğrenciye açık FeedbackEditor, ayrı privateEditorNote, consent/retention özeti ve haftayı kapatma önkoşulunu çalıştır.
6. Takvim event’ini aynı sessionId’ye bağla; RescheduleDialog ile yalnız bu oturum / bu ve sonraki oturumlar seçimini, Europe/Istanbul saat dilimini ve çakışma reddini çalıştır.
7. Ali/Ömer fixture’ında aynı kohort için yalnız RedactedTeamEvent ve kapasite/zaman özeti göster; öğrenci adı, özel not, veli ref’i, rıza kanıtı ve meetingLink DOM/response’a hiç girmesin.

Bu akışın dışındaki “Yeni program”, “Ay”, sürükle-bırak, veli iletişimi ve tam program şablonu bu dilimde görünmemeli veya açıkça sonraki faz olarak etiketlenmeli.

## Retest kabul kapısı

- AT-01/AT-02: cohort → week → session linkleri çalışıyor; yoklama/ödev/geri bildirim state’e yazılıyor.
- AT-03/AT-04: event açılıyor; timezone görünür; reschedule kapsamı ve çakışma çalışıyor.
- AT-05: Atölyeler de currentUser/scope ile Takvim gibi tutarlı davranıyor.
- AT-06/AT-08: team/admin projeksiyonunda hassas alanlar response, DOM ve accessibility tree’de yok.
- AT-07: geçerli, geçersiz ve yetkisiz Atölye alt rotaları dashboard’a sessizce düşmüyor.
- Hiçbir görünen birincil düğme sessiz no-op değil.

## Doğrulama sınırı

Chrome sekmeleri ortak başka test akışları tarafından eşzamanlı yönlendirildi; bu nedenle ikinci retest için yeni bir sekme açıldı ve /atolyeler ile /takvim yeniden okundu. Sekme yön değişimleri arasında eski UID’lerle yapılan tıklamalar geçerli kanıt sayılmadı; karar yalnız taze snapshot’lar, tekil tıklama sonrası snapshot’lar ve güncel prototype route/render incelemesine dayandırıldı.
