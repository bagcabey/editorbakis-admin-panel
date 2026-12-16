# Editör Bakış — P0 Uygulama Sırası ve Güncel Release Gate

**Tarih:** 16 Aralık 2026  
**Rol:** CEO / baş mimar karar notu  
**Kapsam:** Beş `agent_notes` raporu ve mevcut sistem/MVP/UI dokümanlarının birlikte değerlendirmesi  
**Kural:** Ortak dosyalara dokunulmadı. Bu dosya uygulama sırasını ve veto edilebilir release risklerini tanımlar.

## Yönetici kararı

P0 sırası “önce bütün frontend, sonra bütün backend” olamaz. Doğru sıra, güvenlik omurgasını ilk ekranla birlikte kuran dikey dilimlerdir. Aşağıdaki kapılardan biri geçmeden sonraki kapıya geçilmez; veto riski açık kalıyorsa iş `Done` sayılamaz.

**Mevcut release kararı: NO-GO.**

## Belgelerdeki bağlayıcı çelişkiler

### C-01 — MVP kapsamı

- `MVP-TASARIMI.md:21-31`: Atölyeler ve Yayın Yolu ilk sürüm dışı.
- `UI-UX-KONTROL-SISTEMI.md:5-19`: Atölyeler MVP’nin iki ana operasyonundan biri; Yayın Yolu dışarıda.
- `SISTEM-TASARIM-BRIFI.md:20,713-790,1231-1236`: Yayın Yolu tam ürün/faz içinde.
- `AGENT-SENTEZ-RAPORU.md:23-29,102-108`: Yayın Yolu bu panelden tamamen ayrılmalı; Atölyeler ayrı çalışma alanı olarak kalmalı.

**CEO kararı:** Bu panel için kaynak gerçek `AGENT-SENTEZ-RAPORU.md` kararlarıdır: günlük çekirdek Çalışma Masası, Eserler & İşler, Takvim ve Atölyeler; Ekip ve Ayarlar rol bazlıdır. Yayın Yolu route/katalog/seed/dashboard olarak bu üründen çıkarılır. Atölyeler aynı release’te kalacaksa aşağıdaki çocuk veri kapısı eksiksiz geçer; geçemiyorsa ayrı release’e alınır.

### C-02 — Navigasyon hiyerarşisi

- Tam brif `SISTEM-TASARIM-BRIFI.md:123-138` sekiz ana alan tanımlıyor.
- MVP tasarımı beş alan öneriyor.
- Sentez dört günlük alan + rol bazlı Ekip/Ayarlar kararı veriyor.
- Prototip `prototype/index.html:387-393` altı görünür öğe gösteriyor; gizli `/yayinyolu` route’u da kodda kalıyor.

**CEO kararı:** Günlük menü ile yönetim menüsü ayrılacak. Yönetimsel route’lar yalnız rol yetkisiyle erişilecek; menüden gizlemek güvenlik kabul edilmeyecek. Proje içindeki Dosyalar, Kontrol, Revizyon ve Teslimat bağlamsal sekmelerdir; ana menüye tekrar eklenmez.

### C-03 — Frontend/backend sırası

- `SISTEM-TASARIM-BRIFI.md:22,1241-1251` frontend alanları kesinleştikten sonra backend diyor.
- `AGENT-SENTEZ-RAPORU.md:29,108,154-164` güvenlik omurgası, veri sözleşmesi ve policy testlerinin önce/beraber kurulmasını kararlaştırıyor.
- `agent_notes/05-quality-security-plan.md` aynı nedenle dikey dilim modelini zorunlu tutuyor.

**CEO kararı:** İlk ekranla aynı anda auth, workspace scope, policy, audit ve hata sözleşmesi kurulmadan hiçbir hassas alan açılmaz.

### C-04 — Admin erişimi

- `SISTEM-PLANI.md:79-95` yöneticiyi geniş kullanıcı/rol/ayar erişimiyle tanımlıyor.
- `SISTEM-TASARIM-BRIFI.md:1171-1177` ve `AGENT-SENTEZ-RAPORU.md:93-108` admin’in hassas manuscript veya çocuk gözlemine otomatik erişmemesini söylüyor.

**CEO kararı:** İkinci yaklaşım geçerlidir. Admin metadata ve grant yönetebilir; hassas içerik için süreli, gerekçeli, dar kapsamlı ve audit’li break-glass gerekir.

### C-05 — Kanonik alan modeli ve durumlar

- `agent_notes/02-editorial-model.md:9-15,20-52,151-191` `Work → Project → ProjectService → ProjectOperation → EditorTask` zincirini ve ayrı review/delivery/revision seviyelerini belirliyor.
- `SISTEM-PLANI.md:39` tek genel durum zinciri veriyor.
- `SISTEM-TASARIM-BRIFI.md:962-990` proje, hizmet, görev ve içerik durumlarını aynı dokümanda farklı seviyelerde tanımlıyor.
- Prototip `state.jobs` içinde iş, hizmet, ilerleme ve durumları tek fixture’a sıkıştırıyor.

**CEO kararı:** `agent_notes/02-editorial-model.md` kanonik model kabul edilir. Katalog item’ı ile kabul edilmiş proje snapshot’ı, görev ile operasyon, editör tamamlaması ile müşteri kabulü ve teslim ile baskıya hazır birbirine birleştirilemez.

### C-06 — Retention ve çocuk verisi

- `DERIN-ARASTIRMA-RAPORU.md:69` çocuk ders kayıtları/gözlem notları için kamu metninde 6 ay örneği veriyor.
- `agent_notes/03-workshop-calendar.md:358-371` sürelerin politika sürümü, tetikleyici, legal hold ve imha kanıtıyla yönetilmesini istiyor.
- `SISTEM-PLANI.md:250-257` saklama/imha kararını açık bırakıyor.

**CEO kararı:** “6 ay” kod içine sabitlenemez. Hukuki/operasyonel politika, veri sınıfı ve başlangıç olayı kilitlenmeden çocuk verisi canlıya alınmaz.

## P0 uygulama sırası

### P0-0 — Release kapsamı ve kaynak gerçek

**Amaç:** Tek ürün, tek MVP ve tek terim sözlüğü oluşturmak.

**Çıktılar:** Karar tablosu; kapsam içi/dışı liste; kanonik route listesi; gerçek kullanıcı/rol/workspace listesi; change log; Yayın Yolu ayrıştırma kararı; Atölye aynı release mi ayrı release mi kararı.

**Veto:** Aynı kavram iki dokümanda farklı kapsamda duruyorsa; gerçek kullanıcı/rol listesi yoksa; Yayın Yolu route/katalog kalıntısı varsa ilerlenmez.

**Kabul:** G0 doküman incelemesinde çelişki kalmaz; her release kaleminin bir sahibi ve geri alma kararı vardır.

### P0-1 — Kimlik, workspace ve default-deny policy

**Amaç:** Görsel sahiplik vaadini gerçek erişim sınırına çevirmek.

**Çıktılar:** Auth/session/revocation; workspace üyeliği; rol/capability; kayıt sahipliği; veri sınıfı; işlem/alan whitelist’i; güvenli redakte projeksiyon; denial audit; rate limit; secrets/env ayrımı.

**Veto:** UI buton gizlemesi backend policy yerine geçiyorsa; ID bilen kullanıcı başka kaydı okuyabiliyorsa; admin otomatik hassas read ise; export/search/dashboard/bildirim ayrı policy kullanıyorsa ilerlenmez.

**Kabul:** Editör A, B’nin iş/kohort/takvim/dosyasını ID ile okuyamaz veya değiştiremez; mass assignment reddedilir; reddedilen deneme audit’e yazılır; pasif kullanıcı token/grant/signed URL ile erişemez.

### P0-2 — Kanonik veri ve durum sözleşmesi

**Amaç:** Proje, hizmet, görev, review ve teslimin veri kaybı olmadan ayrılması.

**Çıktılar:** `Work`, `Project`, `ProjectService`, `ProjectOperation`, `EditorTask`, `Review`, `RevisionRound`, `DeliverableDefinition`, `DeliveryEvent`, `FileVersion`, `CalendarEntry`, `Notification`, `AuditEvent`, `RetentionRecord`; enum/transition tablosu; katalog snapshot; optimistic locking; migration/rollback planı.

**Veto:** `WorkItem` ve `EditorTask` aynı kalıcı kaydı iki kez temsil ediyorsa; `ProjectItemSelection`/`ProjectService` ayrımı çözülmemişse; “Kontrolde/Revizyonda/Teslim edildi” seviyeleri belirsizse; takvim teslim tarihini değiştirebiliyorsa ilerlenmez.

**Kabul:** Dört hizmet kalemi, farklı operasyon turları, görev, review, revizyon ve teslim olayları aynı projede bağımsız yaşar; katalog güncellemesi kabul edilmiş snapshot’ı değiştirmez; eşzamanlı çakışma son yazanı sessizce kazandırmaz.

### P0-3 — İlk güvenli dikey iş dilimi

**Akış:** `İşler → Yeni iş → kapsam seçimi → sahip/tarih → oluştur → proje detayı → görev → durum geçişi → review/teslim kuyruğu`.

**Çıktılar:** Gerçek API’ye bağlı liste, filtre, yeni iş, proje detayı, görev ve aktivite/audit; her ekranın loading/empty/error/no-access/unsaved/conflict state’i; erişilebilir link/table/dialog.

**Veto:** `Düzenle`, `Durumu değiştir`, `Not ekle` veya başka birincil kontrol dekoratif kalıyorsa; sabit sayaçlar canlı veriymiş gibi gösteriliyorsa; kişisel alan yanlış kullanıcıya render ediliyorsa ilerlenmez.

**Kabul:** İki farklı kullanıcı aynı kaydı doğru projeksiyonla görür; izinli alan güncellenir, yasak alan reddedilir; liste/detay/dashboard/audit aynı sonucu verir; sayfa yenilenince veri kaybolmaz.

### P0-4 — Tek kanonik takvim ve bildirim

**Amaç:** İş, atölye ve toplantı zamanını sahiplik sınırlarıyla birleştirmek.

**Çıktılar:** `mine/team` görünümleri; iş/atölye/toplantı/teslim kapsamı; gün/hafta/ay/ajanda; timezone; gerçek başlangıç/bitiş; recurrence; conflict; reschedule scope; outbox/idempotent notification.

**Veto:** Kişisel/ekip toggle yalnız metin değiştiriyorsa; özel başlık ekipte görünüyorsa; takvim çalışma bloğu kanonik deadline’ı değiştirebiliyorsa; bildirim retry duplicate üretiyorsa ilerlenmez.

**Kabul:** Çakışma uyarısı çalışır; hafta sonu ve farklı saatler görünür; “yalnız bu / bundan sonrası” reschedule ayrıdır; ekip yalnız redakte özet görür; teslim tarihi takvimden değişmez.

### P0-5 — Atölye güvenlik dilimi veya kapsam dışı çıkarma

**Seçenek A — Aynı release:** `ProgramTemplate → Cohort → Student/Guardian → Session → WeeklyPlan → Attendance → Feedback → Consent/Retention` zinciri; owner/read-only; 7 günlük saat dilimli takvim; yoklama ve oturum yaşam döngüsü.

**Seçenek B — Sonraki release:** `/atolyeler` route’u, çocuk seed’leri ve öğrenci isim/status verileri MVP’den çıkarılır; yalnız ürün backlog’unda tasarım referansı kalır.

**Veto:** Genel atölye ekranında çocuk adı, veli, özel not, ödev metni veya rıza kanıtı görünüyorsa; “Öğrencileri gör” gibi handler’sız kontroller varsa; retention/consent politikası yoksa aynı release’e alınmaz.

**Kabul:** Kohort sahibi ayrıntıya erişir; başka editör güvenli özet görür; admin break-glass olmadan hassas içeriği açamaz; eksik rıza kayıt paylaşımını/iletişimi kilitler; tüm değişiklikler audit/retention’a bağlanır.

### P0-6 — Dosya, kalite ve teslim kapısı

**Amaç:** Eser dosyasını güvenli ve denetlenebilir iş nesnesine dönüştürmek.

**Çıktılar:** MIME/uzantı/boyut allowlist; antivirüs; hash; şifreleme; versiyon; preview/download ayrımı; kısa ömürlü signed URL; download audit; revocation; kalite checklist; review; teslim olayı; retention/legal hold/imha kuyruğu.

**Veto:** Ham depolama URL’si dönüyorsa; signed URL policy’den geçmiyorsa; indirme audit’sizse; virüs taraması veya imha kanıtı yoksa canlıya çıkılmaz.

**Kabul:** Yetkisiz kullanıcı dosya açamaz/indiremez; süresi dolan link çalışmaz; zorunlu kalite kontrolü geçmeden teslim oluşmaz; imha işlemi kanıtlanır.

### P0-7 — İşletim, restore ve pilot

**Amaç:** Ürünün yalnız çalışmasını değil, arıza ve veri olayında yönetilebilir olmasını kanıtlamak.

**Çıktılar:** RPO/RTO; şifreli immutable/off-site yedek; restore runbook; monitoring/alert; incident response; audit bütünlük kontrolü; destek sahibi; migration seed/rollback; eğitim; pilot planı.

**Veto:** Restore denenmemişse; alarm sahibi yoksa; audit yazılamadığında hassas işlem durmuyorsa; rollback ve veri iletişimi yoksa yayın yoktur.

**Kabul:** Sentetik pilot verisiyle iki editör, baş editör/yönetici ve gerekiyorsa kohort sahibi uçtan uca çalışır; restore sonrası veritabanı, dosya referansı, audit ve policy birlikte ayağa kalkar; ölçülen RPO/RTO hedef içindedir; açık blocker yoktur.

## Güncel canlıya hazır release gate metni

> Editör Bakış yalnız aşağıdaki kanıtların tamamı mevcutsa canlıya hazır ilan edilebilir:
>
> 1. **Kapsam:** Tek MVP, tek kanonik route, tek terim sözlüğü ve kapsam dışı liste kilitlidir; Yayın Yolu ya ayrıştırılmıştır ya da bağımsız release’tir.
> 2. **Kimlik/yetki:** Auth, session revocation, workspace izolasyonu, merkezi default-deny policy, alan whitelist’i, güvenli projeksiyon ve denial audit üretimde çalışır.
> 3. **Veri/durum:** Kanonik varlık zinciri, katalog snapshot’ı, izinli durum geçişleri, ownership/separation-of-duty ve optimistic locking testlidir.
> 4. **İlk değer akışı:** Yeni işten review/teslime kadar UI, API, policy, audit ve hata/boş/yükleniyor/yetkisiz durumları birlikte geçer.
> 5. **Takvim/bildirim:** Kişisel ve ekip görünümü redakte çalışır; timezone, recurrence, conflict, kanonik deadline koruması ve idempotent bildirim kanıtlıdır.
> 6. **Hassas veri/dosya:** Çocuk/veli ve manuscript verisi sınıflandırılmıştır; dosya taraması, signed URL, download audit, retention/legal hold ve imha kanıtı vardır.
> 7. **İşletim:** Backup/restore, RPO/RTO, monitoring, alarm, incident/runbook, destek sahibi, migration rollback ve pilot eğitimi tamamdır.
> 8. **Bağımsız release kararı:** Tüm blocker ve kritik negatif yetki testleri geçmiştir; pilotta veri sızıntısı, kalıcı veri kaybı, yanlış sahiplik veya sessiz kanonik tarih değişikliği yoktur.

Bu maddelerden biri eksikse karar **NO-GO** olarak kalır.

## Son hüküm

P0’nun ilk işi ekran çoğaltmak değil, kapsamı ve güvenlik sözleşmesini kilitlemektir. Prototipteki görsel bütünlük, veri sahipliği ve işletim kanıtının yerine geçmez. Yukarıdaki sırayı bozan her plan — özellikle önce tüm frontend’i bitirip backend/policy/audit’i sona bırakmak — CEO/mimar seviyesinde veto edilir.
