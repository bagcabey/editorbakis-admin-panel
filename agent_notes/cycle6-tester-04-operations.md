# Editör Bakış — Cycle 6 operasyon retest

**Ajan:** Tester 04 — operasyon koordinatörü
**Tarih:** 16 Aralık 2026
**Persona:** Ekip kapasitesi, teslimler, takvim ve güvenli görev özetlerini takip eder; özel manuscript ve öğrenci ayrıntılarına otomatik erişmez.
**Test edilen rotalar:** `#/`, `#/isler`, `#/takvim`, `#/ekip`, `#/atolyeler`, `#/not-a-route`
**Ortam:** Güncel prototip `http://127.0.0.1:4173/`, örnek veriler. Masaüstü canlı görünüm; 390 px canlı viewport CUA yüzeyinde kullanılamadı.

## Sonuç

Güncel görsel sistem ve güvenli özetler önceki döngülere göre daha tutarlı. Dashboard, iş filtreleri, Atölyeler redaksiyonu, bilinmeyen route, permission ve empty yüzleri geçiyor. Console temiz, yerel sunucu HTTP 200 veriyor.

Üretim/operasyon kabulini hâlâ engelleyen açıklar:

1. Takvimde `›`, `‹`, `Bugün` ve `Hafta/Ay` kontrolleri görünür ama state değiştirmiyor.
2. Modal Escape ile kapanınca focus açan düğmeye dönmüyor; `body` üzerinde kalıyor.
3. 390 px canlı görünüm doğrulanamadı; statik mobil CSS’te global arama gizli ve yoğun tablo/takvim yüzeyleri yatay genişlik istiyor.
4. Loading/async error state’i görünür bir prototip yüzü olarak yok.
5. İş tablosu sıralaması bu turda da görünür/çalışır bir kontrol olarak yok.

## PASS — doğrulanan yüzler

### Dashboard ve güncel görsel sistem

**Adımlar:** `#/` açıldı, masaüstü screenshot ve AX snapshot alındı.

**Gerçekleşen:**

- “İyi çalışmalar, Ömer.” ve “Benim işlerim” current user ile tutarlı.
- Dashboard metrikleri ve ekip hareketleri görünür.
- Görsel sistemde krem/paper zemin, mürekkep metin, sarı çalışma bandı, yeşil/sarı alan kartları ve mor aktif nav aynı dilde birleşiyor.
- Sol nav aktif öğeyi belirginleştiriyor; üst bar arama, yeni iş ve bildirim aksiyonlarını ayrı tutuyor.
- Tipografik hiyerarşi (Newsreader başlık + sade UI metni) masaüstü operasyon ekranında okunabilir.

**Değerlendirme:** **PASS / görsel yön.** Sarı hero güçlü ve baskın; fakat ilk görünümde görev ayrıntısından çok marka/alan özeti öne çıkıyor. Bu bir kabul engeli değil, yoğun operasyon kullanımında izlenecek görsel yoğunluk notudur.

### İş filtreleri, sayaçlar ve empty state

**Route:** `#/isler`

**Adımlar ve sonuçlar:**

- `Zeynep Kaya` editör filtresi → `2 iş gösteriliyor`, yalnız Zeynep işleri kaldı.
- `Tamamlandı + Zeynep Kaya` → `0 iş gösteriliyor` ve `Bu filtreyle eşleşen iş bulunamadı.`.
- `Filtreleri temizle` → `6 iş gösteriliyor`.
- `Bana ait 1` ve owner `Ömer B.` verisi tutarlı.
- Satırlar link olarak erişilebilir; başlıklar `columnheader` olarak okunuyor.

**Değerlendirme:** **PASS / filtre ve boş durum.** Sıralama aşağıdaki açık nedeniyle ayrı tutuluyor.

### Takvim kişisel/ekip redaksiyonu

**Route:** `#/takvim`

**Adımlar ve sonuçlar:**

- `Benim ayrıntım` → `Ömer B.’nın kendi çalışma takvimi`; `Kayıp Zaman Atlası` kişisel event ayrıntısıyla görünüyor.
- `Ekip özeti` → yalnız `Teslim`, `Meşgul · ekip özeti` ve ortak `Ekip kontrolü` görünüyor.
- Diğer editörlerin özel event başlığı/notu görünmüyor.

**Değerlendirme:** **PASS / redaksiyon.** Tarih ve görünüm kontrolleri işlevsel olmadığı için takvim operasyonu bütünüyle PASS sayılamaz.

### Atölyeler güvenli ekip özeti

**Route:** `#/atolyeler`

**Gerçekleşen:**

- Ekran “Ekip özeti” ve “öğrenci, veli, yoklama, ödev ve özel not ayrıntıları yalnızca kohort sahibi editöre açılır” açıklamasıyla açılıyor.
- Oturum zamanı, program türü, meşguliyet ve kapasite görünüyor.
- Öğrenci adları, yoklama, ödev, geri bildirim ve rıza kaydı görünmüyor.
- Kohortler `Salt okunur` olarak işaretleniyor.

**Değerlendirme:** **PASS / persona gizliliği.** Koordinatör için güvenli ekip özeti beklentisini karşılıyor.

### Bilinmeyen route

**Route:** `#/not-a-route`

**Gerçekleşen:** `Sayfa bulunamadı.`, bilinmeyen rota açıklaması ve iki link (`Çalışma Masası’na dön`, `Eserler & İşler’e dön`) gösteriliyor; dashboard render edilmiyor.

**Değerlendirme:** **PASS.** Önceki döngüdeki sessiz dashboard fallback’i kapanmış.

### Permission ve özel alan

**Route:** `#/isler/1`

**Adımlar ve sonuçlar:**

- Zeynep’e ait işte koordinatör `Düzenle` seçince `Salt okunur iş` dialog’u açılıyor.
- Sahibin adı ve değişiklik yetkisi olmadığı açıkça yazılıyor.
- Çalışma kontrolü checkbox’ları disabled.
- `Notlar` sekmesinde özel metin yok; `Özel alan · salt okunur` disabled kontrolü var.

**Değerlendirme:** **PASS / UI permission guard.** Backend enforcement bu prototipte test edilemez; UI sınırı doğru görünüyor.

### Console ve sunucu

- Browser console error/warn: `[]`.
- `127.0.0.1:4173` portu listen ediyor.
- `GET /` sonucu HTTP `200`.

**Değerlendirme:** **PASS / çalışma ortamı sağlığı.**

## OPEN — kalan bulgular

### C6-01 — Takvim ileri/geri ve Hafta/Ay kontrolleri state değiştirmiyor

- **Route:** `#/takvim`
- **Adımlar:** Ekip özeti açıldı → `›` tıklandı → `Hafta` combobox’ı `Ay` seçildi.
- **Beklenen:** Tarih aralığı ileri gitmeli; Ay görünümü ay ızgarası/özetine dönmeli.
- **Gerçekleşen:** Tarih hâlâ `14–20 Aralık 2026`; gün başlıkları `Pzt–Paz` aynı; `Ay` seçili görünse de grid haftalık kaldı.
- **Önem:** **P1 / yüksek.** Koordinatör gelecek haftayı veya ay görünümünü güvenilir biçimde planlayamıyor.
- **Düzeltme:** `calendarRange`, `selectedDate`, `calendarMode` state’i ekle; `‹`, `Bugün`, `›` ve combobox’ı aynı selector/render akışına bağla. Ekip/personel redaksiyonu her modda korunmalı.
- **Kabul testi:** `›` bir sonraki dönem tarihini ve event’lerini getirir; `‹` geri döner; `Bugün` güncel döneme döner; Ay seçimi haftalık yedi kolon yerine ay görünümü render eder.

### C6-02 — Modal kapanışında focus restore yok

- **Route:** `#/isler` → `＋ Yeni iş`
- **Adımlar:** Modal açıldı → active element `job-title`; `Tab` sonrası active element `job-author`; `Escape` basıldı.
- **Beklenen:** Focus modal içinde ilerlemeli ve kapanışta modalı açan `Yeni iş` düğmesine dönmeli.
- **Gerçekleşen:** İlk focus ve modal içi Tab geçişi doğru; Escape sonrası `document.activeElement` `BODY` oldu.
- **Önem:** **P2 / orta.** Klavye kullanan koordinatör bağlamını kaybediyor.
- **Düzeltme:** `openModal()` öncesi active opener’ı sakla; `close-modal` ve Escape sonrası focus’u opener’a geri ver; Tab/Shift+Tab trap’ini dialog içinde tut.
- **Kabul testi:** Açılış `job-title`; Tab/Shift+Tab dialog içinde döner; Escape/backdrop kapanışında focus tam olarak açan düğmeye geri gelir.

### C6-03 — İş tablosunda sıralama kontrolü hâlâ yok

- **Route:** `#/isler`
- **Adımlar:** `TESLİM` başlığı incelendi ve tıklandı.
- **Beklenen:** Teslim tarihi/öncelik/durum/sorumlu sıralaması ve yön state’i.
- **Gerçekleşen:** Başlıklar yalnız `columnheader`; `aria-sort`, sort button ve görünür yön işareti yok. Tıklama satır sırasını değiştirmedi.
- **Önem:** **P1 / yüksek.** Günlük önceliklendirme filtreye bağımlı kalıyor.
- **Düzeltme:** `jobSort` state’i, `getSortedJobs()` ve `aria-sort` ekle; varsayılan teslim artan, geciken üstte olsun.
- **Kabul testi:** Her desteklenen başlık fare/klavye ile artan-azalan sıralar; filtreyle birlikte çalışır; aktif yön erişilebilir snapshot’ta görünür.

### C6-04 — 390 px canlı viewport doğrulanamadı; statik mobil risk devam ediyor

- **Canlı kanıt:** CUA Chrome yüzeyinde viewport emulation/resize API bulunmadığı için 390 px screenshot ve gerçek drawer aç/kapa bu döngüde çalıştırılamadı. Bu alan **PASS sayılmadı**.
- **Statik kanıt:** `max-width:780px` altında mobil drawer ve dört öğeli `.mobile-quick-nav` eklenmiş; `aria-expanded`/`aria-controls` handler’ı mevcut. Buna karşılık global `.search` gizleniyor, tablo `min-width:780px`, takvim kolonları `minmax(100px, 1fr)` ile yatay genişlik istiyor.
- **Önem:** **P2 / doğrulama açığı.** Mobil operasyon akışının gerçekten kullanılabilir olduğu kanıtlanmadı.
- **Düzeltme:** 390×844 ve 768×1024 gerçek emülasyonunda drawer, bottom quick nav, search erişimi, tablo ve takvimi test et; gerekirse mobil search sheet, stacked row/sticky ilk kolon ve agenda görünümü ekle.
- **Kabul testi:** 390 px’te menu düğmesi görünür; aç/kapa `aria-expanded` ile değişir; search erişilebilir; filtre, empty ve permission yüzleri taşmadan çalışır; takvim event bağlamı kaybolmaz.

### C6-05 — Loading/async error yüzleri hâlâ kanıtlanmış değil

- **Kanıt:** Güncel yerel fixture senkron açılıyor; console temiz. Buna rağmen loading skeleton, retry error veya `aria-live` ile duyurulan async hata yüzü bu retestte görünmedi.
- **Önem:** **P1 / açık kabul koşulu.** Gerçek veri gecikmesi/hatasında kullanıcı loading, empty ve error durumlarını ayırt edemeyebilir.
- **Düzeltme:** Route state’lerine `loading`, `success`, `empty`, `error`, `forbidden` ekle; error yüzüne kaynak + `Yeniden dene`, loading’e skeleton, her state’e `aria-live` ekle.
- **Kabul testi:** Yapay gecikmede loading görünür; fetch/fixture hatasında error + retry; sıfır sonuçta empty; yetkisizde permission; bu state’ler birbirine karışmaz.

## 390 px sınıflandırma

390 px canlı cihaz emülasyonu olmadığı için aşağıdakiler **PASS değildir**:

- drawer’ın gerçek açılıp kapanması,
- bottom quick-nav’ın dokunma hedefleri,
- search’in mobilde erişilebilir alternatifi,
- tablo ve takvim taşma davranışı,
- modal/permission/empty yüzlerinin küçük ekranda sıralaması.

CSS ve DOM niyeti olumlu olsa da bu maddeler gerçek viewport testi bekliyor.

## Nihai karar

**Masaüstü operasyon kullanımı: KISMEN HAZIR.** Dashboard, filtre, empty, permission, Atölyeler redaksiyonu, unknown route ve temel görsel sistem güven veriyor. Ancak Takvim navigasyonu ve iş sıralaması günlük planlama için kritik olduğundan, bunlar düzeltilmeden tam gün koordinasyon aracı olarak kabul edilmemeli.

**Mobil operasyon kullanımı: DOĞRULANMADI.** 390 px canlı test kanıtı olmadan mobil için PASS verilmiyor.

Kod ve ortak dosyalar değiştirilmedi; yalnız bu rapor oluşturuldu.
