# Editör Bakış — OP-01–OP-08 operasyon katmanı düzeltme planı

**Ajan:** Tester 04 — operasyon koordinasyonu
**Tarih:** 16 Aralık 2026
**Kaynak:** `agent_notes/tester-04-operasyon.md`
**Kapsam:** Filtreleme, sıralama, kapasite, bildirim, erişim talebi, audit ve mobil çalışma yüzeyleri.
**Dosya sınırı:** Bu plan hazırlanırken prototype ve ortak dosyalar değiştirilmedi.

## Uygulama ilkesi

Mevcut `prototype/index.html` tek dosyalı prototipte state, türetilmiş operasyon verisi ve render birbirine karışıyor. Düzeltme sırası şu olmalı:

1. **Yetki ve sahiplik kaynağı:** `currentUser`, `permissions`, `redaction`.
2. **Tek operasyon state’i:** filtre, sıralama, tarih aralığı, kapasite, bildirim, erişim talepleri ve audit aynı state ağacında.
3. **Türetilmiş selector’lar:** hiçbir sayfa kendi sabit sayacını veya kendi filtre mantığını üretmemeli.
4. **Eylem seviyesi enforcement:** yalnız metin/banner değil, düğme/link/render kararı da `can()` sonucuna bağlanmalı.
5. **Kabul testleri:** her ekranda aynı fixture’dan liste, sayaç, rozet ve özet üretildiği doğrulanmalı.

## Önerilen operasyon state’i

Mevcut `const state` içine aşağıdaki sorumluluklar eklenmeli; gerçek uygulamada bunlar ayrı modüllere ayrılabilir:

```js
currentUser: {
  id: 'omer',
  name: 'Ömer B.',
  role: 'Yönetici',
  permissions: ['jobs.read', 'team.summary.read', 'calendar.team.read']
},
jobFilters: {
  status: 'all', owner: 'all', overdue: false, query: ''
},
jobSort: { field: 'due', direction: 'asc' },
dateRange: { start: '2026-12-14', end: '2026-12-20' },
calendarView: 'team',
notifications: [],
accessRequests: [],
audit: [],
mobileNavOpen: false
```

Önerilen selector/action katmanı:

```text
getVisibleJobs(state)       // arama + durum + owner + overdue
getSortedJobs(jobs, sort)   // due, priority, status, owner
getMetrics(jobs, range)     // dashboard sayıları
getCapacity(team, jobs, range)
getVisibleCalendar(events, view, currentUser)
can(currentUser, action, resource)
redact(resource, currentUser)
createNotification(event)
createAuditEntry(event)
```

Bu selector’lar `dashboard`, `jobsPage`, `calendarPage` ve `teamPage` tarafından ortak kullanılmalı. `jobFilter`, sabit `Zeynep Kaya` karşılaştırmaları ve sabit dashboard sayaçları kaldırılmalı.

## OP-01 — Filtre düzeltmesi

**Hedef:** Sorumlu, durum, geciken ve arama filtrelerinin aynı veri kümesini süzmesi.

**Bağlanacak mevcut fonksiyonlar:**

- `state`: `jobFilter` yerine `jobFilters` nesnesi.
- `jobsPage()`: mevcut `const filtered = state.jobs.filter(...)` bloğu `getVisibleJobs(state)` çağrısına dönüşmeli.
- `render()`: `#job-filter` yanında editör combobox’ına da `change` listener bağlanmalı; tercihen listener render sonrası ortak `bindJobControls()` fonksiyonuna taşınmalı.
- `document.addEventListener('click', ...)`: `data-job-quick-filter` yalnız `jobFilters` güncellemeli.
- `dashboard()`: “Benim işlerim” `currentUser.id` üzerinden hesaplanmalı; `Zeynep Kaya` sabiti kaldırılmalı.

**Operasyon kuralı:** `mine` filtresi sahiplik, `owner` filtresi seçilmiş editör ve `team` tüm ekip anlamına gelmeli. Filtre sonucu sayısı aynı selector’dan gelmeli.

**Kabul testleri:**

- `Zeynep Kaya` seçilince yalnız Zeynep’e ait 2 iş görünür; Ali/Merve satırı kalmaz.
- `Ali Demir` ve `Merve Çelik` aynı şekilde doğru satırları gösterir.
- `Devam ediyor + Zeynep Kaya` birleşik filtresi yalnız kesişimi gösterir.
- `Geciken` yalnız teslim tarihi geçmiş ve tamamlanmamış işleri gösterir.
- Arama iş adı, yazar, sorumlu ve hizmette çalışır; filtrelerle birleşir.
- Sonuç sayısı satır sayısıyla aynıdır; boş durumda `Filtreleri temizle` görünür.
- Filtre state’i route değişiminde korunur veya açıkça temizlenir; iki davranıştan biri ürün kuralı olarak sabitlenir.

## OP-06 — Sıralama ve ileri filtre

**Hedef:** Koordinatörün “bugün neyi ele almalıyım?” kararını tek listede verebilmesi.

**Bağlanacak mevcut fonksiyonlar:**

- `state`: `jobSort` eklenmeli.
- `jobsPage()`: `<th>` başlıkları `data-sort-field` ile üretmeli; aktif başlık `aria-sort="ascending|descending"` almalı.
- `document.addEventListener('click', ...)`: `data-sort-field` tıklamasında yön değiştirip `render()` çağırmalı.
- `jobsPage()`: `getSortedJobs(getVisibleJobs(state), state.jobSort)` kullanmalı.
- Mevcut `＋ Filtre` butonu gerçek `data-action="open-filters"` paneline bağlanmalı veya eylem gibi görünmemeli.

**Önerilen sıralama alanları:** `due`, `priority`, `status`, `owner`. Varsayılan `due asc`; gecikenler eşit tarihte üstte, tamamlananlar operasyon kuyruğunun altında olabilir.

**Kabul testleri:**

- Teslim başlığına iki kez basınca artan/azalan sıra değişir.
- Aktif sıra `aria-sort` ile duyurulur.
- Sıralama filtre sonucu üzerinde çalışır; filtreyi sıfırlamaz.
- Çoklu filtre paneli açılır, uygulanır, chip olarak görünür ve tek `Filtreleri temizle` eylemiyle kapanır.
- Tablo başlıkları klavye ile odaklanıp Enter/Space ile çalışır.

## OP-02 — Kapasite katmanı

**Hedef:** Yüzde yerine dönem, payda, kullanılan kapasite, teslim baskısı ve eşik gösteren karar özeti.

**Bağlanacak mevcut fonksiyonlar:**

- `teamPage()`: sabit `team` dizisi yerine `getCapacity(state.jobs, state.dateRange)` sonucu kullanmalı.
- `dashboard()`: sabit `6`, `3`, `1`, `1` metriklerini `getMetrics(...)` ile üretmeli.
- `calendarPage()`: aynı tarih aralığını ve kapasite olaylarını kullanmalı.
- `formatToday()`: sabit tarih yerine tarih state/clock adapter’ına bağlanmalı.

**Veri sözleşmesi önerisi:**

```text
{
  personId,
  period: { start, end },
  availableMinutes,
  plannedMinutes,
  utilizationPercent,
  activeJobCount,
  dueCount,
  overdueCount,
  risk: 'normal' | 'near-limit' | 'overloaded'
}
```

Özel not veya manuscript içeriği kapasite hesaplamasına girmemeli; yalnız iş, hizmet kalemi, teslim ve güvenli süre/puan özeti kullanılmalı.

**Kabul testleri:**

- Ekip ekranında her kişi için `18/25 saat · %72 · 2 aktif · 1 teslim` gibi paydalı gösterim vardır.
- Dönem değişince tüm kişi kartları, dashboard ve takvim aynı döneme göre yenilenir.
- Toplam aktif iş, geciken ve teslim sayısı iş listesiyle eşleşir.
- Eşik aşımında yalnız güvenli operasyon uyarısı görünür; özel çalışma notu görünmez.
- Demo verisi değiştiğinde hardcoded sayaç kalmaz.

## OP-03 — Yetki, özel alan ve öğrenci redaksiyonu

**Hedef:** Koordinatörün güvenli özeti görmesi; özel not ve öğrenci ayrıntısının otomatik açılmaması.

**Bağlanacak mevcut fonksiyonlar:**

- `state.currentUser` ve `permissions` eklenmeli.
- `jobDetail(job)`: `Düzenle`, `Durumu değiştir`, `Notlar` ve `Not ekle` render’ı `can(...)` ile koşullandırılmalı.
- `workshopsPage()`: öğrenci satırları, `Öğrencileri gör` ve kohort ayrıntıları `redact(...)` üzerinden üretilmeli.
- `renderNav()`: Atölyeler menüsü persona için erişilebilirlik politikasına göre görünür/özet olmalı; route’u bilmek yetkiyi aşmamalı.
- `document.addEventListener('click', ...)`: yetkisiz eylem için sessiz no-op yerine güvenli erişim talebi akışı açmalı.

**Önerilen izinler:**

```text
jobs.read.safe-summary
jobs.edit.owned
jobs.status.change.authorized
private-notes.read.owner-or-chief-editor
students.read.owner
access-requests.create
audit.read.admin
```

**Kabul testleri:**

- Koordinatör `#/isler/1` açtığında özel not içeriği, `Not ekle` ve not düzenleme düğmesi görünmez.
- Koordinatör iş durumunu değiştiremez; güvenli `Erişim talep et` eylemi görünür.
- `#/atolyeler` açıldığında öğrenci özel notu ve ayrıntılı durum redakte edilir; yalnız kohort sayısı ve güvenli oturum/kapasite özeti görünür.
- Sorumlu editör aynı kayıtta izinli eylemleri görür.
- Her reddedilen erişim `audit` kaydına kullanıcı, kaynak, eylem, zaman ve sonuçla yazılır.

## OP-04 — Takvim görünüm state’i

**Hedef:** Kişisel ayrıntı ve ekip özetinin gerçekten farklı veri kapsamı göstermesi; tarih navigasyonunun çalışması.

**Bağlanacak mevcut fonksiyonlar:**

- `state.calendarView`: `mine|team` yanında `calendarRange`, `calendarMode` ve `selectedDate` eklenmeli.
- `calendarPage()`: sabit `days`, `events` ve `14–20 Aralık 2026` yerine `getVisibleCalendar(...)` kullanmalı.
- Mevcut `data-calendar-view` click handler korunup scope değişiminde selector yeniden çalıştırılmalı.
- Takvim `‹`, `Bugün`, `›` ve Hafta/Ay kontrollerine `data-calendar-nav` / `data-calendar-mode` eklenmeli.
- `teamPage()` kapasite ve takvim period state’ini paylaşmalı.

**Kabul testleri:**

- `Benim ayrıntım` yalnız current user’ın ayrıntılı event’lerini gösterir.
- `Ekip özeti` aynı günlerde yalnız redakte edilmiş teslim/meşguliyet/atölye bloklarını gösterir.
- `‹` ve `›` hafta/ay state’ini bir dönem değiştirir; `Bugün` current date’e döner.
- Hafta ve Ay seçimi farklı gün aralığı ve event listesi render eder.
- Event açıldığında koordinatör yalnız izinli özet görür; editlenebilirlik açıkça belirtilir.

## OP-05 — Bildirim, erişim talebi ve audit

**Hedef:** Günlük operasyon sinyallerini, yetki taleplerini ve değişiklik geçmişini izlenebilir hale getirmek.

**Bağlanacak mevcut fonksiyonlar:**

- Üst bardaki `Bildirimler` düğmesi `data-action="open-notifications"` almalı; `render()` sonrası bind edilmesi gereken global header kontrolü olarak ele alınmalı.
- `state.notifications` için `createNotification()` ve `notificationsPanel()` eklenmeli.
- `jobDetail()` ve `dashboard()` son hareketleri `state.audit`/notification selector’ından almalı; yalnız sabit `state.activities` metni kullanılmamalı.
- `settingsPage()`: `Kullanıcılar ve roller` ve yeni `Erişim talepleri` / `Audit` satırları gerçek route’a bağlanmalı.
- `document.addEventListener('click', ...)`: `open-notifications`, `mark-notification-read`, `create-access-request` ve `close-panel` action’larını yönetmeli.

**Bildirim türleri:** geciken iş, 48 saat içindeki teslim, kapasite eşiği, erişim talebi, atama/değişiklik. Özel not içeriği bildirim metnine taşınmamalı.

**Erişim talebi sözleşmesi:** `requester`, `resourceType`, `resourceId`, `reason`, `requestedAt`, `status`, `reviewer`; varsayılan `pending`.

**Audit sözleşmesi:** `actor`, `action`, `resource`, `timestamp`, `result`, `redaction`; özel içeriğin kendisi değil eylem ve sonuç tutulmalı.

**Kabul testleri:**

- Bildirim düğmesi unread count ve panel açar; her satır kaynak route’a gider.
- Geciken iş için tekilleştirilmiş bildirim oluşur; aynı render’da çoğalmaz.
- Yetkisiz not/öğrenci erişiminde erişim talebi oluşturulur, içerik açılmaz.
- Talep `pending/approved/denied` state’lerini gösterir; onay yetkili role bağlıdır.
- Audit ekranı kullanıcı, tarih, eylem, kaynak ve sonucu filtreleyebilir.
- Bildirim ve audit metinleri manuscript/öğrenci notu taşımaz.

## OP-07 — Mobil operasyon yüzeyi

**Hedef:** 390 px telefonda arama, menü, iş kuyruğu ve takvim bağlamını kaybetmeden çalışmak.

**Bağlanacak mevcut fonksiyonlar:**

- `renderNav()`: aktif route için `aria-current="page"`; mobile menu state için `aria-expanded`/`aria-controls` üretmeli.
- Mevcut `document.getElementById('mobile-menu').addEventListener(...)` yerine `setMobileNav(open)` kullanılmalı; backdrop, Escape ve focus geri dönüşü eklenmeli.
- `global-search` mobilde gizlenmemeli; `open-mobile-search` sheet/modal action’ına bağlanmalı.
- `jobsPage()`: 640 px altında responsive stacked row veya sticky ilk sütun render’ı için sınıf/markup sağlamalı.
- `calendarPage()`: küçük ekranda grid yerine `agenda` görünümü seçmeli; `calendarMode` ile yönetilmeli.

**Kabul testleri:**

- 390×844’te arama menüden açılır, sorgu `getVisibleJobs` ile çalışır ve sonuç sayısı görünür.
- Drawer açıldığında backdrop vardır; Escape/backdrop ile kapanır; focus menü düğmesine döner.
- Aktif route ekran okuyucuya duyurulur.
- İş satırında başlık, sorumlu, durum ve teslim tarihi yatay kaydırmadan anlaşılır.
- Takvim agenda görünümünde tarih, saat, event, sahip/özet ve read-only durumu tek blokta görünür.
- 768 px tablet ve 1440 px masaüstünde aynı operasyon state’i korunur.

## OP-08 — Eylem semantiği ve klavye güvenliği

**Hedef:** Görsel olarak buton/link olan her yüzün gerçek davranışı ve rol kısıtı olması.

**Bağlanacak mevcut fonksiyonlar:**

- `dashboard()`: `task-row` için gerçek `<a href="#/isler/:id">` kullanmalı.
- `jobsPage()`: `<tr data-route>` yerine ilk hücrede gerçek anchor; tablo başlıkları `scope="col"` ve `aria-sort` ile üretilmeli.
- `jobDetail()`: `Düzenle`, `Durumu değiştir`, `Not ekle` gerçek `data-action` ve `can()` ile koşullu olmalı.
- `settingsPage()`: `items` dizisine route/action eklenmeli; düz button yerine route link veya gerçek panel action’ı kullanılmalı.
- `openModal()`: modal için `role="dialog"`, `aria-modal`, label, focus başlangıcı, Escape ve focus restore eklenmeli.

**Kabul testleri:**

- Tab sırası görünür ve mantıklıdır; hiçbir iş satırı yalnız fareyle açılmaz.
- İlk hücre linki Enter ile açılır; focus geri dönüşü nettir.
- Yetkisiz kullanıcıda eylem hiç render edilmez veya disabled + neden metniyle görünür; sahte tıklanabilirlik olmaz.
- Ayarlar’daki her satır gerçek alt route’a gider veya düğme olarak sunulmaz.
- Yeni iş modalı açıldığında ilk alan focus alır; Escape kapatır; kapanınca açan düğmeye focus döner.
- Filtre/sıralama sonucu ve bildirim toast’ı `aria-live="polite"` ile duyurulur.

## Önerilen teslim sırası

### Dilim 1 — Güvenlik ve veri doğruluğu

`currentUser/can/redact` → OP-03 → OP-01 → OP-08.

Bu dilim tamamlanmadan yeni operasyon ekranı eklenmemeli; çünkü yanlış kullanıcıya ait işler ve özel alan eylemleri mevcut.

### Dilim 2 — Günlük karar yüzeyi

`getMetrics/getCapacity` → OP-02 → OP-04 → OP-06.

Bu dilim sonunda koordinatör geciken iş, kişi kapasitesi, tarih ve öncelik sırasını aynı state’ten okuyabilmeli.

### Dilim 3 — İzlenebilirlik

Bildirim modeli → erişim talebi → audit → OP-05.

Bu dilim onay/mesaj göndermez; yalnız güvenli talep oluşturma, görünür kuyruk ve kayıt üretir.

### Dilim 4 — Mobil ve erişilebilirlik sertleştirmesi

OP-07 ve kalan OP-08 kabul testleri 390×844, 768×1024 ve 1440×900 ölçülerinde yürütülmeli.

## Geçiş kapısı

Operasyon katmanı “kullanılabilir” sayılmadan önce şu altı test aynı fixture üzerinde yeşil olmalı:

1. Editör filtresi doğru satır ve sayaç üretir.
2. Teslim sıralaması ve geciken filtresi aynı selector’dan çalışır.
3. Kapasite paydası ve dönem tüm ekranlarda tutarlıdır.
4. Koordinatör özel not/öğrenci alanına ulaşamaz; erişim talebi oluşturabilir.
5. Bildirim, erişim talebi ve audit kayıtları birbirine bağlanır.
6. Mobilde arama, drawer, iş kuyruğu ve agenda takvimi klavye/ekran okuyucu ile kullanılabilir.

Bu kapı geçilmeden panelin “bir iş gününü güvenli biçimde koordine eder” şeklinde sunulması uygun değildir.
