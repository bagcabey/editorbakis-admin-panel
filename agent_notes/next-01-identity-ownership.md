# Frontend görev sözleşmesi — kimlik, sahiplik ve iş geçmişi

Kaynak: `agent_notes/tester-01-editor.md` bulguları EB-01, EB-02, EB-05, EB-07, EB-08, EB-09.  
Kapsam: `prototype/index.html` frontend prototipi. Bu sözleşme kod değişikliği değildir; uygulanacak işlerin sınırını, kabulünü ve riskini tanımlar.

## Ortak tasarım kararı

Tek bir `currentUser` kaynağı kullanılmalı. Dashboard, “Bana ait” filtresi, “Benim takvimim”, iş detayındaki mutation kontrolleri ve aktivite aktörü aynı kimlikten türemeli. Frontend’deki disabled/hidden kontroller kullanılabilirlik içindir; gerçek yetki backend’de de doğrulanmalıdır. Prototype backend’siz olduğu için kabul testlerinde frontend state ve görünür davranış doğrulanır; gerçek erişim güvenliği ayrıca API testi ister.

## Uygulama sırası

1. Kimlik modeli ve sahiplik selector’ları (EB-01, EB-02)
2. Ortak yetki yardımcıları ve detail action state’i (EB-05, EB-07, EB-08)
3. İş bazlı aktivite modeli ve geçmiş filtresi (EB-09)
4. Her mutation için hata/başarı/boş durumlarının eklenmesi

---

## NEXT-01A — Tekil kullanıcı kimliği ve “Bana ait” selector’ı

**İlgili bulgu:** EB-01 — “Benim işlerim” başka editörlerin işlerini gösteriyor.

**Mevcut prototype noktası**

- `state` içinde kullanıcı yok: `prototype/index.html:396-420`.
- Dashboard sabit olarak Zeynep’i filtreliyor: `dashboard()` içindeki `state.jobs.filter((job) => job.owner === 'Zeynep Kaya'...)`, `:452-453`.
- İşler sayfası `mine` filtresini yine sabit Zeynep’e bağlıyor: `jobsPage()`, `:475-481`.
- Header metni Ömer’i sabit yazıyor: `dashboard()`, `:456`; gerçek header markup’ı `:360-380` aralığında.

**Yapılacak değişiklik**

- `state.currentUser` veya eşdeğer immutable fixture ekle: en az `id`, `name`, `initials`, `role`.
- `job.owner` string karşılaştırması yerine normalize edilmiş `ownerId` kullan; mevcut örnek veriye geçiş için geçici bir normalize katmanı eklenebilir, kalıcı çözüm string isim bağımlılığını kaldırmaktır.
- `isMine(job)` ve `canEditJob(job)` yardımcılarını oluştur; dashboard ve quick filter yalnız bu selector’ları kullansın.
- Header, karşılama metni, avatar ve “Bana ait” sayacı aynı `currentUser` kaynağından beslensin.
- Kendi işi yoksa `Benim işlerim` içinde açık boş durum göster; ekipteki işleri “Tümü” görünümünde bırak.

**Kabul testi**

- Fixture kullanıcı Ömer olduğunda `#/isler` → `Bana ait` yalnız `ownerId = Ömer` işlerini gösterir.
- Ömer’e ait iş yoksa sonuç sayısı `0` olur ve “Henüz size atanmış iş yok” mesajı görünür; Zeynep’in işleri görünmez.
- Fixture kullanıcı Zeynep’e çevrildiğinde aynı ekran yalnız Zeynep’in işlerini gösterir; iki kullanıcı arasında kod içinde sabit isim değiştirerek düzeltme gerekmez.
- Dashboard’daki `Benim işlerim`, filtre sonucu ve kullanıcı adı birbiriyle tutarlıdır.

**Risk**

- Mevcut fixture’larda owner yalnız isim olarak tutulduğu için migration yanlış eşleşirse işler kaybolabilir. ID geçişinde bilinmeyen owner için görünür “sahibi eşleşmedi” durumu eklenmeli.
- Sadece frontend filtresi gerçek güvenlik sağlamaz; API/route authorization ayrıca zorunludur.

---

## NEXT-01B — “Benim takvimim” scope’unu kimliğe bağlama

**İlgili bulgu:** EB-02 — “Benim takvimim” Zeynep’in ayrıntılarını gösteriyor.

**Mevcut prototype noktası**

- Takvim state’i yalnız görünüm adı tutuyor: `state.calendarView`, `:396-400`.
- Etkinlikler tek sabit obje ve owner/scope bilgisi yok: `calendarPage()`, `:498-502`; özellikle `:500`.
- “Benim” açıklaması sabit Zeynep: `:501`.
- `data-calendar-view` yalnız `state.calendarView` değiştiriyor: click listener `:556`.

**Yapılacak değişiklik**

- Takvim event modeline `ownerId`, `visibility` (`private`, `team-summary`, `team`) ve izin verilen özet alanlarını ekle.
- `calendarEventsFor(currentUser, state.calendarView)` selector’ı oluştur.
- `mine` görünümünde yalnız current user’ın ayrıntılı event’lerini; `team` görünümünde yalnız izin verilen summary event’lerini döndür.
- Scope açıklamasını kullanıcı adı ve gerçek event setiyle aynı kaynaktan üret.
- “Benim ayrıntım” ve “Ekip özeti” kontrollerine aktif state ve erişilebilir seçili durumu ekle.

**Kabul testi**

- Ömer oturumunda `Benim takvimim` metni Ömer’i gösterir ve yalnız Ömer event’leri görünür.
- Zeynep oturumunda metin ve event seti Zeynep’e döner.
- Ekip özetinde diğer editörün özel event adı/notu görünmez; yalnız izin verilen teslim/meşguliyet bilgisi görünür.
- Scope değiştirince event listesi gerçekten değişir; yalnız açıklama değişmez.

**Risk**

- Aynı event’in hem kendi hem ekip görünümünde farklı alanlara ihtiyaç duyması veri modelini büyütür. İzin verilmeyen alanlar CSS ile gizlenmemeli; render selector’ına hiç girmemeli.
- Sabit demo takvimi eski görsel karşılaştırmaları bozabilir; fixture’lar kabul testine göre yeniden adlandırılmalı.

---

## NEXT-01C — İş detayında gerçek yetkili eylem durumu

**İlgili bulgu:** EB-05 — `Düzenle` ve `Durumu değiştir` sessiz no-op.

**Mevcut prototype noktası**

- Detay eylemleri yalnız çıplak button olarak render ediliyor; `data-action` yok: `jobDetail()`, `:495`.
- Event delegation yalnız `new-job`, `service-picker`, `close-modal`, calendar/filter/tab action’larını ele alıyor: `:548-559`; detail action handler yok.
- CSS görsel button stillerini veriyor fakat disabled/loading/error state’i tanımlamıyor: `.button`, `.detail-actions`, `:83-90` ve `:198`.

**Yapılacak değişiklik**

- `getJobPermissions(job, currentUser)` ile `canEdit`, `canChangeStatus`, `canAddNote`, `canToggleTask` üret.
- Detay button’larına stable `data-action` ve `aria-disabled`/`disabled` state ekle.
- `Düzenle` için iş alanlarını düzenleyen modal veya inline form; `Durumu değiştir` için izin verilen geçişleri gösteren menü/modal ekle.
- Başarılı işlem sonrası state’i güncelle, route/detail render’ını yenile ve başarı bildirimini göster.
- Yetkisiz durumda button’ı pasif veya salt-okunur yap; tooltip/banner ile nedenini açıkla. Sessiz no-op yasak.
- `.button:disabled`, `.detail-actions` ve erişilebilir focus/error stillerini ekle.

**Kabul testi**

- Sorumlu/yetkili kullanıcı `Düzenle`ye bastığında form açılır; kaydetme sonrası başlık/açıklama değişir ve görünür başarı durumu oluşur.
- Yetkisiz kullanıcıda `Düzenle` mutation başlatmaz; düğme disabled/read-only ve gerekçe görünür.
- Yetkili kullanıcı `Durumu değiştir` ile yalnız tanımlı geçişlerden birini seçer; seçilen durum badge, filtre sonucu ve geçmişte görünür.
- Geçersiz veya reddedilmiş geçişte mevcut durum korunur ve hata açıklanır.

**Risk**

- Prototipte kalıcı API olmadığı için modal içinde güncelleme yalnız memory state’te kalır; bu sınır kullanıcıya “demo state” olarak açıkça belirtilmeli.
- Durum geçişleri tanımsız bırakılırsa UI ile domain kuralı ayrışır; geçiş tablosu tek kaynak olmalı.

---

## NEXT-01D — Görevlerde sahiplik kilidi ve mutation geri bildirimi

**İlgili bulgu:** EB-07 — Başkasının görev checkbox’ı değişebiliyor.

**Mevcut prototype noktası**

- `jobDetail()` görevleri ham checkbox olarak render ediyor; `disabled`, `data-task-id`, owner veya permission bilgisi yok: `:494`.
- Görev değişikliğini kaydeden event listener yok; form state’i render döngüsünde tutulmuyor: `:548-574`.
- Sahiplik banner’ı yalnız metin: `.permission-banner`, `:183-185`; `jobDetail()`, `:495`.
- Checkbox görseli yalnız accent color ile biçimleniyor: `.check-row input`, `:207-209`.

**Yapılacak değişiklik**

- Görevleri `{ id, label, completed, ownerId/jobId }` modeliyle render et.
- `canToggleTask(job, currentUser)` sonucuna göre checkbox’ı disabled/read-only yap; disabled durumda `aria-describedby` ile sahiplik açıklamasına bağla.
- `change` listener ile görevi state’e yaz, job activity’ye olay ekle ve başarı/hata bildirimi göster.
- Yetkili kullanıcı için klavye erişimini, focus stilini ve optimistic update başarısızlığında geri almayı tanımla.
- “Özet” checkbox’ları ile “Görevler” checkbox’larının aynı görevi iki farklı state olarak kopyalamamasını sağla.

**Kabul testi**

- Başkasının işinde görev checkbox’ı klavye veya mouse ile değişmez; sahiplik gerekçesi görünür.
- Kendi işinde checkbox değişir, sayfa yeniden render edilse de state korunur ve aktiviteye yalnız bir olay eklenir.
- Yetkisiz mutation denemesinde iş durumu/progress değişmez.
- Erişilebilir snapshot’ta disabled kontrol ve açıklaması okunur.

**Risk**

- `checked` değerini yalnız HTML string’inden okumak yanlış state üretebilir; görev state’inin tek kaynağı açıkça tanımlanmalı.
- Gerçek backend olmadan authorization simülasyonu güvenlik garantisi vermez.

---

## NEXT-01E — Özel not ekleme akışı

**İlgili bulgu:** EB-08 — `＋ Not ekle` sessiz no-op.

**Mevcut prototype noktası**

- Notlar sekmesi yalnız sabit metin ve çıplak button render ediyor: `jobDetail()`, `:494`; button’da `data-action` yok.
- Document listener’da not action’ı yok: `:548-559`.
- `state` içinde notes koleksiyonu bulunmuyor: `:396-420`.
- Permission banner’ı `.permission-banner` ile yalnız görsel açıklama sağlıyor: `:183-185`.

**Yapılacak değişiklik**

- `state.notes` veya job içi `notes` koleksiyonu ekle: `id`, `jobId`, `authorId`, `body`, `createdAt`, `visibility`.
- `＋ Not ekle`ye `data-action="add-note"` ekle; yetkili kullanıcı için form/modal aç.
- Kaydetme, iptal, boş içerik doğrulaması, başarı ve hata durumlarını uygula.
- Not listesini yalnız yetkili kapsamda render et; yetkisiz kullanıcıya metin yerine salt-okunur açıklama göster.
- CSS’e modal/form hata, disabled ve boş durum stilleri ekle.

**Kabul testi**

- Yetkili editör not formunu açar, boş not kaydedemez, geçerli notu kaydeder ve not iş detayında görünür.
- Notun yazarı ve zamanı görünür; yeniden render sonrası not kaybolmaz (prototype state sınırı içinde).
- Yetkisiz editör not metnini göremez ve not ekleme mutation’ı başlatamaz.
- İptal, modalı kapatır ve state’i değiştirmez.

**Risk**

- Özel notların yanlışlıkla global `activities` içine yazılması gizlilik ihlalidir; activity summary ile private note ayrı koleksiyon ve ayrı render yolu olmalı.
- XSS riski nedeniyle not metni `esc()` ile render edilmeli; HTML kabul edilmemeli.

---

## NEXT-01F — İş bazlı geçmiş ve review/teslim olayları

**İlgili bulgu:** EB-09 — Geçmiş sekmesi global aktiviteleri gösteriyor.

**Mevcut prototype noktası**

- `state.activities` olaylarında `jobId` yok: `:414-419`.
- Geçmiş sekmesi her işte `state.activities.slice(0, 3)` render ediyor: `jobDetail()`, `:494`.
- Yeni iş submit’i `state.jobs.unshift(...)` yapıyor fakat iş aktivitesi eklemiyor: `:560-570`; özellikle `:567`.
- Sağdaki `Son hareket` de her işte sabit Zeynep metni: `jobDetail()`, `:495`.

**Yapılacak değişiklik**

- Activity modelini `{ id, jobId, actorId, type, payload, createdAt, visibility }` haline getir.
- `activitiesForJob(job.id, currentUser)` selector’ı ile yalnız iş bazlı, izinli olayları getir.
- Yeni iş oluşturma, edit, durum geçişi, görev değişimi, not ve review/teslim olaylarını tek helper üzerinden yaz.
- `Geçmiş` sekmesinde iş bazlı boş durum göster; global ekip akışını dashboard ayrı görünümünde bırak.
- Sağdaki `Son hareket`i aynı filtered activity listesinin en güncel kaydından üret; sabit Zeynep metnini kaldır.
- Olay türlerini kullanıcı diline çeviren mapping ekle; ham `payload` doğrudan HTML’e basılmasın.

**Kabul testi**

- İş A’nın geçmişinde yalnız `jobId = A` olayları görünür; İş B’nin durumu veya aktörü görünmez.
- Yeni iş oluşturulunca geçmişte “Ömer yeni iş oluşturdu” olayı iş ID’siyle görünür.
- Görev/not/durum/review/teslim eylemlerinin her biri bir kez ve doğru aktörle kaydolur.
- Olayı olmayan işte “Henüz hareket yok” boş durumu görünür.
- Yetkisiz kullanıcı private note olayını göremez; güvenli summary olayı gerekiyorsa yalnız izin verilen alanlar çıkar.

**Risk**

- Eski global activity fixture’larını `jobId` olmadan kullanmak ya tüm işlerde yanlış olay göstermeye ya da olayları kaybetmeye yol açar; migration fallback’i açıkça tanımlanmalı.
- Activity payload’ında eser adı/not gibi özel veri varsa `visibility` uygulanmadan render edilmesi bilgi sızıntısı yaratır.

## Definition of Done

- Altı sözleşmenin her kabul testi hem Ömer hem Zeynep fixture’ında çalışır.
- `currentUser`, owner, calendar scope, task, note ve activity aynı ID tabanlı modele bağlıdır; sabit kullanıcı adı karşılaştırması kalmaz.
- Yetkisiz her mutation görünür biçimde engellenir; hiçbir ana düğme sessiz no-op değildir.
- Geçmiş yalnız ilgili işin olaylarını gösterir ve özel alanlar ekip özetinden ayrıdır.
- Frontend testleri tamamlandıktan sonra gerçek API authorization ve kalıcı veri testleri ayrı iş olarak açılır.
