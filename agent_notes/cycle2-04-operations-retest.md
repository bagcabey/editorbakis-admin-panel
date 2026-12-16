# Editör Bakış — Döngü 2 operasyon retest

**Ajan:** Tester 04 — operasyon koordinatörü
**Tarih:** 16 Aralık 2026
**Persona:** Yönetici koordinatörü; ekip yükü, teslim ve güvenli özetleri görür, özel manuscript/öğrenci notlarına otomatik erişmez.
**Retest kapsamı:** `/isler` filtreleri ve sayaçları, `/takvim` mine/team redaksiyonu, `#/yayinyolu`, yeni iş modalı, klavye ve ARIA semantiği.
**Ortam:** `prototype/index.html`, Chrome’da yerel HTTP; örnek veriler.

## Sonuç özeti

Bu döngüde önceki bulguların bir bölümü gerçekten düzeltildi:

- Editör filtresi ve `Bana ait` dinamik sayacı doğru çalışıyor.
- Kişisel takvim artık Ömer’in verisini, ekip takvimi ise redakte edilmiş teslim/meşguliyet özetini gösteriyor.
- `#/yayinyolu` artık içerik göstermeyen güvenli bir kapsam dışı ekranına düşüyor.
- Yeni iş modalı dialog semantiğine, başlangıç focus’una ve Escape ile kapanmaya sahip; katalog yalnız editoryal hizmetleri içeriyor.
- İş tablosu satırları erişilebilir link olarak render ediliyor.

Kalan gerçek açıklar:

1. İş tablosunda sıralama yok.
2. Özel not sekmesinde yetkisiz koordinatör için `Not ekle` hâlâ görünür.
3. Aktif navigasyonda `aria-current` yok; mobil drawer’da `aria-expanded/aria-controls` yok.
4. Mobilde arama gizleniyor; tablo/takvim yatay yoğun yüzey olarak kalıyor.
5. Dialog focus trap/focus restore ve bildirim/erişim talebi/audit yüzleri bu sürümde tamamlanmış görünmüyor.

## Kapatılan bulgular

### OP-01 — Editör filtresi: KAPANDI

- **Route/adımlar:** `#/isler` → editör combobox’ı `Zeynep Kaya`.
- **Beklenen/gerçekleşen:** Seçim sonrası `2 iş gösteriliyor`; yalnız `Kıyıda Bir Ev` ve `Küçük Kâşifler` kaldı. Ali, Merve ve Ömer satırları listeden çıktı.
- **Kanıt:** Seçili option `Zeynep Kaya`; iki satırın sorumlusu da Zeynep Kaya.
- **Kabul:** Bu fixture için geçti. Farklı editörler ve birleşik durum filtresi backend/gerçek veriyle ayrıca regresyon testine alınmalı.

### Dinamik sayaç ve “Bana ait”: KAPANDI

- **Route/adımlar:** `#/isler` → `Bana ait 1`.
- **Gerçekleşen:** Liste `1 iş gösteriliyor`; tek satır `Kayıp Zaman Atlası`, sorumlu `Ömer B.`.
- **Kanıt:** Başlıkta `Bana ait 1`; sonuç satırı ve owner aynı kaydı gösteriyor. `Tümü 6`, `Devam eden 2`, `Kontrolde 1`, `Geciken 1` sayaçları da mevcut fixture’dan türetiliyor.
- **Kabul:** Geçti. Yeni iş oluşturma/ durum değişimi sonrası sayaçların aynı selector’dan güncellendiği ayrıca test edilmeli.

### OP-04 scope redaksiyonu: KISMEN/KAPSAM İÇİ KAPANDI

- **Route/adımlar:** `#/takvim` → `Benim ayrıntım` → `Ekip özeti`.
- **Benim ayrıntım:** Başlık `Ömer B.’nın kendi çalışma takvimi`; `Kayıp Zaman Atlası` event’i `Başlangıç · Benim işim` ve `Ara kontrol · Benim işim` olarak görünür.
- **Ekip özeti:** Başlık `Ekip görünümü`; diğer kişiler için yalnız `Teslim` + `Meşgul · ekip özeti` görünür. `Ekip kontrolü` ortak event olarak kalır.
- **Karar:** Mine/team redaksiyonu geçti. Bu retestte hafta/ay/tarih navigasyonunun davranışı doğrulanmadı; sabit tarih ve kontrol işlevleri ayrı açık olarak kaldı.

### Yayın Yolu kapsam güvenliği: KAPANDI

- **Route/adımlar:** Doğrudan `#/yayinyolu` açıldı.
- **Gerçekleşen:** İçerik kuyruğu yerine `Bu alan bu çalışma panelinde bulunmuyor` mesajı ve `Eserler & İşler’e dön` bağlantısı gösterildi. Sol navigasyonda Yayın Yolu yok.
- **Kabul:** Geçti. Bu ekranda yayınevi, moderasyon veya içerik işi verisi görünmüyor.

### Modal ve tablo temel semantiği: KISMEN KAPANDI

- **Modal kanıtı:** `Yeni editoryal iş` dialog’u `role=dialog`, `aria-modal=true`, `aria-labelledby` ile geldi; `İş adı` alanı açılışta active/focus oldu; Escape ile modal kapandı.
- **Katalog kanıtı:** Modal yalnız `İlk okuma`, `Gelişim editörlüğü`, `Akış ve üslup`, `Redaksiyon`, `Son okuma`, `Yayına hazırlık`, `Yazar danışmanlığı` seçeneklerini gösterdi; Yayın Yolu ve eğitim hizmetleri yok.
- **Tablo kanıtı:** İş satırları artık `link` olarak render ediliyor; Kıyıda Bir Ev satırı doğrudan açılabiliyor.
- **Kalan:** Dialog focus trap ve kapanınca açan düğmeye focus dönüşü doğrulanmadı. `aria-current` eksikliği aşağıda açık bulgu olarak kaldı.

## Kalan bulgular

### R-01 — İş tablosunda sıralama hâlâ yok

- **Route:** `#/isler`
- **Adımlar:** `TESLİM` columnheader’ı tıklandı; DOM yeniden okundu.
- **Beklenen:** Teslim tarihine göre sıralama, yön göstergesi ve klavye eylemi.
- **Gerçekleşen:** Başlık yalnız `columnheader`; buton, `data-sort` veya `aria-sort` yok. Tıklama sonrası satır sırası değişmedi.
- **Önem:** **P1 / yüksek.** Koordinatör geciken/öncelikli işi sıralı biçimde seçemiyor.
- **Düzeltme:** `jobSort` state’i, `getSortedJobs()` selector’ı, `data-sort-field` ve `aria-sort` eklenmeli. Varsayılan teslim artan; gecikenler üstte olmalı.
- **Kabul testi:** Teslim/Priority/Durum/Sorumlu başlıkları klavye ve fareyle iki yönlü sıralar; aktif yön duyurulur; filtre sonucu üzerinde çalışır.

### R-02 — Özel not sekmesinde yetkisiz eylem görünür kalıyor

- **Route:** `#/isler/1` → `Notlar`
- **Adımlar:** Yönetici/koordinatör persona ile Zeynep’e ait `Kıyıda Bir Ev` açıldı.
- **Beklenen:** Özel not alanı ve not ekleme eylemi koordinatöre otomatik açılmamalı; güvenli erişim talebi sunulmalı.
- **Gerçekleşen:** “Bu alan yalnızca yetkili editörün özel notlarını gösterir” metni var; fakat `＋ Not ekle` düğmesi hâlâ görünür. `Düzenle` ve `Durumu değiştir` tıklanınca salt okunur modal ile engelleniyor; not eylemi için aynı guard görünmüyor.
- **Önem:** **P0 / kritik gizlilik affordance’ı.** Not içeriği bu turda açılmadı; ancak korumalı alana yanlış yetki algısı veren eylem görünür.
- **Düzeltme:** `jobDetail()` içinde `canReadPrivateNotes/canEditJob` ile Notlar içeriğini ve `Not ekle`yi koşullu render et. Koordinatöre yalnız “Özel notlar — erişim talep et” eylemi göster; not metni hiçbir notification/audit içine taşınmasın.
- **Kabul testi:** Koordinatör `Notlar` sekmesinde `Not ekle` görmez ve not içeriği okuyamaz; yetkili editör görür; koordinatör talep oluşturabilir; reddedilen erişim audit’e yazılır.

### R-03 — Aktif navigasyon ARIA’sı eksik

- **Route:** `#/isler/1` içinde sol navigasyon.
- **Adımlar:** Aktif `Eserler & İşler` nav linkinin `aria-current` niteliği okundu.
- **Beklenen:** Aktif sayfa `aria-current="page"` ile duyurulmalı.
- **Gerçekleşen:** Element link/tabindex taşıyor ancak `aria-current=null`.
- **Önem:** **P2 / orta.** Ekran okuyucu kullanan koordinatör bulunduğu bölümü güvenilir ayırt edemiyor.
- **Düzeltme:** `renderNav()` aktif öğeye `aria-current="page"` eklemeli; aktif olmayanlarda niteliği kaldırmalı.
- **Kabul testi:** Her route’ta yalnız bir nav öğesi `aria-current=page` taşır; detay route’u `Eserler & İşler`i aktif duyurur.

### R-04 — Mobil drawer ARIA ve alternatif arama eksikleri sürüyor

- **Kanıt:** CSS’te `@media (max-width:780px)` altında `.search { display:none; }`; mobile menu yalnız `aria-label="Menüyü aç"` taşıyor. `aria-expanded` ve `aria-controls` bulunmuyor.
- **Beklenen:** Telefon ekranında arama erişilebilir olmalı; drawer aç/kapa state’i yardımcı teknolojiye bildirilmeli.
- **Gerçekleşen:** Mobil arama gizleniyor ve menü state’i ARIA ile ifade edilmiyor. Tablo `min-width:780px`, takvim kolonları `minmax(100px, 1fr)` ile yatay yoğun kalıyor.
- **Önem:** **P2 / orta-yüksek.** Mobilde günlük iş triage’ı ve menü kullanımı zorlaşır.
- **Doğrulama sınırı:** Bu döngüde gerçek 390 px cihaz emülasyonu çalıştırılmadı; bulgu statik CSS/ARIA kanıtıdır.
- **Düzeltme:** Mobil search sheet/menu ekle; drawer’a `aria-expanded`, `aria-controls`, backdrop, Escape ve focus restore ekle. 640 px altında iş listesi stacked row/sticky ilk kolon; takvim agenda görünümü kullanmalı.
- **Kabul testi:** 390×844’te search açılır ve çalışır; drawer state’i duyurulur; Escape ile kapanır; takvim event bağlamı kaybolmaz.

### R-05 — Dialog erişilebilirliği tamamlanmış değil

- **Kanıt:** Yeni iş dialog’u doğru role/focus/Escape davranışına sahip; ancak bu turda focus trap ve kapanış sonrası focus restore doğrulanmadı. Modal açılış düğmesi de DOM’da açıkça restore hedefi olarak tutulmuyor.
- **Önem:** **P2 / orta.** Klavye kullanıcısı modal dışına kaçabilir veya kapandıktan sonra bağlamını kaybedebilir.
- **Düzeltme:** `openModal()` önceki active element’i saklamalı; Tab/Shift+Tab focus trap uygulamalı; Escape/backdrop kapanışında focus geri dönmeli; modal açılırken body scroll kilitlenmeli.
- **Kabul testi:** İlk focus ilk alanda; Tab modal içinde döner; Shift+Tab ilk elemana sarar; Escape sonrası focus `Yeni iş` düğmesine döner.

### R-06 — Bildirim/erişim talebi/audit yüzleri hâlâ görünür değil

- **Durum:** Bu retest turunun doğrudan akışı dışında tekrar etkileşim testi yapılmadı; mevcut prototype kaynak taramasında bildirim merkezi, erişim talebi kuyruğu ve ekip düzeyi audit route’u bulunmadı.
- **Karar:** Önceki OP-05 bulgusu **açık** kalır; çözülmüş sayılmaz.
- **Kabul kapısı:** Bildirim düğmesi unread panel açmalı; erişim talebi `pending/approved/denied` state’iyle görünmeli; audit kullanıcı/tarih/eylem/kaynak/sonuç filtreleri sunmalı; özel içerik taşımamalı.

## Önceliklendirilmiş kalan iş

1. **R-02 / P0:** Özel not eylemini role göre kaldır veya erişim talebine dönüştür.
2. **R-01 / P1:** İş sıralaması ve `aria-sort`.
3. **R-06 / P1:** Bildirim, erişim talebi ve audit yüzleri.
4. **R-04 / P2:** Mobil arama/drawer ve yoğun yüzeyler.
5. **R-03 / P2:** `aria-current`.
6. **R-05 / P2:** Focus trap/restore.

## Retest kararı

Filtre, dinamik sayaç, kişisel/ekip takvim redaksiyonu, Yayın Yolu izolasyonu, modal temel semantiği ve tablo link semantiği bu döngüde olumlu sonuç verdi. Buna rağmen **özel not affordance’ı, sıralama, bildirim/erişim/audit ve mobil/ARIA eksikleri kapanmadan panel güvenli tam-gün operasyon aracı olarak kabul edilmemeli.**

Kod ve ortak dosyalar değiştirilmedi; yalnız bu retest raporu oluşturuldu.
