# Editör Bakış — Beş Codex Ajanı Yönetici Sentezi

**Tarih:** 16 Aralık 2026  
**Yönetici:** Codex ana ajanı  
**Kapsam:** Sistem tasarım brifi, bilgi mimarisi, editoryal model, atölye/takvim, frontend kalite ve güvenlik/teslim denetimi.

## 1. Delegasyon kaydı

Beş ayrı Codex ajanı aynı proje altında, birbirinden ayrılmış görevlerle çalıştırıldı. Ortak proje dosyalarını doğrudan değiştirmemeleri istendi; her biri yalnızca kendi inceleme notunu üretti.

| Ajan | Sorumluluk | Çıktı |
|---|---|---|
| Ajan 1 | Bilgi mimarisi ve UX denetimi | [01-ia-ux-denetim.md](agent_notes/01-ia-ux-denetim.md) |
| Ajan 2 | Hizmet kataloğu ve editoryal iş akışı | [02-editorial-model.md](agent_notes/02-editorial-model.md) |
| Ajan 3 | Atölye, takvim, sahiplik ve çocuk gizliliği | [03-workshop-calendar.md](agent_notes/03-workshop-calendar.md) |
| Ajan 4 | Frontend görsel kalite, erişilebilirlik ve etkileşim | [04-frontend-review.md](agent_notes/04-frontend-review.md) |
| Ajan 5 | Güvenlik, kalite, test ve teslim sırası | [05-quality-security-plan.md](agent_notes/05-quality-security-plan.md) |

## 2. Yönetici kararı

Temel yön doğru; ancak sistem henüz yalnızca görsel bir prototip seviyesinde. Ortak karar şudur:

1. Günlük editör kullanımı dört ana alanda sadeleşecek: **Çalışma Masası, Eserler & İşler, Atölyeler, Takvim**.
2. **Ekip & Yetki** ve **Ayarlar** rol bazlı ikincil alan olacak; her editöre aynı menü gösterilmeyecek.
3. **Yayın Yolu**, bu operasyon panelinin MVP’sinden tamamen ayrılacak. Renk ve marka referansı dokümanlarda kalabilir; route, dashboard kartı ve hizmet kataloğu verisi olarak kalmayacak.
4. Proje detay ekranı; eser, seçilmiş hizmetler, operasyonlar, görevler, dosyalar, kalite, revizyon ve teslimin ana çalışma merkezi olacak.
5. Atölyeler tek dashboard değil; kohort, oturum, haftalık plan, öğrenci, yoklama, ödev/geri bildirim, rıza ve saklama akışlarına sahip ayrı bir çalışma alanı olacak.
6. “Rolü var” yaklaşımı tek başına yetki sayılmayacak. Karar; kimlik + rol + çalışma alanı + kayıt sahipliği + veri sınıfı + işlem/alan birleşimiyle verilecek.
7. Frontend ekranları güvenlik sözleşmesi olmadan tamamlanmış sayılmayacak. Backend tek seferde sonradan döşenmeyecek; güvenlik omurgası ve veri sözleşmeleri ekran dilimleriyle birlikte kurulacak.

## 3. Ajanlar arası ortak bulgular

### 3.1 Bilgi mimarisi

- Tek kanonik Takvim olmalı; farklı ekranlarda ayrı takvim davranışları üretilmemeli.
- Hizmet kalemleri ana menüye ayrı ayrı çıkarılmamalı; proje bağlamında seçilmeli.
- Proje detayında hizmet, dosya, görev, review, kalite, revizyon ve teslim sekmeleri bulunmalı.
- Atölyeler kohort detayına ve oturum ayrıntısına ayrılmalı; tek sayfalık özet operasyon için yetersiz.
- Ekip görünümü, başkasının özel içeriğini açmadan iş yoğunluğu ve uygunluk özetini göstermeli.
- Her ekranın yükleniyor, boş, hata, yetkisiz ve salt-okunur hali olmalı.

### 3.2 Kanonik editoryal model

Kilitlenecek zincir:

```text
Work
└── Project
    └── ProjectService
        └── ProjectOperation
            └── EditorTask
```

Yan varlıklar `FileVersion`, `QualityCheck`, `Review`, `DeliverableDefinition`, `DeliveryEvent`, `RevisionRound`, `OperationDependency` ve `AuditEvent` olarak ayrı tutulacak.

- `ProjectItemSelection` ve `ProjectService` tek kanonik kavrama indirgenecek: **ProjectService / Seçili hizmet**.
- `WorkItem` ile `EditorTask` aynı işi temsil eden iki kalıcı tablo olmayacak.
- Redaksiyon; imla, noktalama ve dil bilgisini kapsayan ana hizmet olacak. Akış/üslup ayrı fiyat, sahip, teslim veya sıra gerektiriyorsa ayrı seçilebilir hizmete dönüştürülebilecek.
- Proje durumu ile hizmet, operasyon, görev, review ve teslim durumu birbirine karıştırılmayacak.
- “Bu hafta” bir durum değil, `WeekPlanItem` ilişkisi olacak.
- Beklenen teslim kalemi ile gerçekten gönderilen teslim olayı ayrılacak.
- Katalog sürümü ile kabul edilmiş proje kapsamı ayrılacak; katalog değişince eski teklifin kapsamı geriye dönük değişmeyecek.

### 3.3 Atölye ve takvim

- Editör yalnız kendi kohortunun öğrenci, oturum, yoklama, haftalık plan, ödev ve özel notlarını düzenleyebilir.
- Diğer editörler güvenli ekip özetini görebilir; öğrenci ve veli ayrıntısına erişemez.
- Takvim oturum sahibi, gerçek saat, saat dilimi, tekrar kuralı, çakışma ve “yalnız bu oturum / bundan sonrası” erteleme davranışını taşımalı.
- Haftalık plan, yoklama, ödev ve geri bildirim birbirine bağlı fakat ayrı ekran/varlıklar olmalı.
- Çocuk rızası tek kutu olmayacak; eğitim, veli iletişimi, gözlem raporu, kayıt paylaşımı ve görsel/ses kullanımı amaç bazında tutulacak.
- Rıza yoksa eylem sessizce kaybolmayacak; neden ve kapalı işlem açıkça gösterilecek.
- Saklama ve imha; veri sınıfı, amaç, politika sürümü, `delete_after` ve audit ile yönetilecek.

### 3.4 Frontend kalite

Görsel yön onaylandı: krem zemin, koyu mürekkep, mor ana aksiyon, sarı plan, yeşil olumlu durum, kırmızı risk; Newsreader + DM Sans ikilisi korunacak.

Fakat kalite kapısı olarak şu bulgular kabul edildi:

- Kullanıcı kimliği ve “benim işlerim” aynı kaynaktan render edilmeli; Ömer/Zeynep çelişkisi kalmamalı.
- Görsel duran her birincil düğme gezilebilir bir akış üretmeli; üretmeyecekse buton gibi sunulmamalı.
- İş satırları klavye ile açılmalı; görünür focus, gerçek link/button ve `aria` ilişkileri eklenmeli.
- Modal dialog semantiği, odak yakalama, Escape ve kapatma sonrası odağın geri dönmesi uygulanmalı.
- Sağ inceleme paneli veya mobil alt çekmece ile hızlı karar akışı eklenmeli.
- Proje hizmet kartı sahip, durum, teslim, ilerleme, review ve kalite bilgisini taşımalı.
- Mobilde `Bugün / İşler / Takvim / Atölyeler / Daha fazla` hızlı navigasyonu ve en az 44×44 px dokunma hedefi olmalı.
- Yardımcı metin kontrastı, tablo/takvim semantiği ve renk dışı durum göstergeleri düzeltilmeli.

### 3.5 Güvenlik ve teslim

- UI’da buton gizlemek güvenlik değildir; API/servis ve alan düzeyinde default-deny uygulanmalı.
- Editör A’nın Editör B işini ID ile açması/değiştirmesi, mass assignment, cross-workspace sorgu, export ve signed URL testleri negatif test olarak yazılmalı.
- Admin rolü hassas manuscript veya çocuk gözlem verisine otomatik erişim vermemeli; gerekirse süreli ve gerekçeli break-glass olmalı.
- Audit append-only olmalı; reddedilen erişim denemeleri de kaydedilmeli.
- Bildirimler redakte, idempotent, yeniden denemeli ve eylem anında tekrar yetki kontrollü olmalı.
- Backup/restore, RPO/RTO, saklama tetikleyicisi, imha kanıtı ve alarm sahibi yazılı hale getirilmeli.

## 4. Çelişkiler ve verilen kararlar

| Çelişki | Yönetici kararı |
|---|---|
| MVP’de dört alan mı, tam brifte daha çok alan mı? | Günlük ana menü dört alan; editoryal operasyon proje bağlamında; yönetim alanları rol bazlı. Bu kapsam azaltımı değil, bilgi mimarisi kararıdır. |
| Yayın Yolu gizli rota mı, ayrı alan mı? | Bu panelden tamamen ayrılır. İleride ayrı ürün/çalışma alanı olarak ele alınır. |
| `ProjectItemSelection` mi `ProjectService` mi? | `ProjectService` kanonik isim; diğeri yalnız migration alias olabilir. |
| `WorkItem` mı `EditorTask` mı? | Kalıcı editoryal görev `EditorTask`; ortak kuyruk gerekiyorsa `WorkItem` yalnız projection olur. |
| Akış/üslup ayrı hizmet mi? | Varsayılan olarak redaksiyon alt kapsamı; ayrı fiyat/sahip/teslim/sıra varsa katalog item’ı. |
| Admin her şeyi görebilir mi? | Hayır. Hassas veri için dar kapsamlı, süreli, gerekçeli erişim ve audit gerekir. |
| Backend frontend’den sonra mı? | Güvenlik omurgası, veri sözleşmesi ve policy testleri önce/beraber; dikey dilimler halinde ilerlenir. |

## 5. Uygulanacak sıra

### P0 — Ortak dosyalara ve frontend’e hemen uygulanacak

1. Tek `currentUser` fixture’ı tanımla; dashboard, takvim, işler ve izin banner’ı aynı kullanıcıdan beslensin.
2. Yayın Yolu domain verisini, kartını ve route’unu MVP prototipinden çıkar.
3. Ana navigasyonu dört günlük alana indir; Ekip & Yetki ve Ayarlar’ı rol bazlı göster.
4. Proje detayını kanonik çalışma merkezi yap; hizmet kalemi rail’ini sahip/durum/teslim/ilerleme/review bilgisiyle tamamla.
5. İş satırlarını link/button semantiğine taşı; klavye, focus, dialog ve modal odak yönetimini düzelt.
6. Takvimde gerçek görünen ilk akışları bağla: etkinlik ekle, tarih gezinme, görünüm seçimi, çakışma uyarısı.
7. Atölye için kohort detay, oturum detay, haftalık plan ve owner/read-only durumlarını gezilebilir yap.
8. Her kritik rotaya `LoadingState`, `EmptyState`, `ErrorState`, `PermissionState` örneklerini ekle.

### P1 — Frontend bütünlüğü ve backend sözleşmesi

1. Kanonik varlık, alan whitelist’i, status enum’ları ve geçiş tablosunu yazılı şema olarak kilitle.
2. OwnershipBadge, PermissionBanner, ReviewPanel, ConflictDialog ve AuditSummary bileşenlerini ortaklaştır.
3. Atölye yoklama, ödev, geri bildirim, veli iletişimi, rıza ve kayıt durumlarını bağla.
4. Service/operation bağımlılık grafiği, kalite kapıları, teslim olayları ve revizyon turlarını prototiple.
5. API policy katmanı ve negatif yetki test fikstürünü, her dikey dilimle birlikte geliştir.

### P2 — Güvenli kullanım kanıtlandıktan sonra

- program şablonu sürümleme ve kohort kopyalama,
- yardımcı editör/süreli vekâlet,
- öğrenci/veli portalı,
- entegrasyonlar, waitlist, sertifika ve gelişmiş analiz,
- kayıt/transkripsiyon/AI gibi yeni hassasiyet getiren özellikler.

## 6. Frontend tamamlanma kapısı

Frontend “tamamlandı” sayılmayacak; aşağıdakiler doğrulanmadan backend genişlemesine geçilmeyecek:

- Aynı kullanıcı bağlamıyla “benim” ve “ekip” ekranları doğru ayrılıyor.
- Editör B’nin işine doğrudan URL/hash ile erişim UI’da da güvenli biçimde temsil ediliyor.
- Bir eser üzerinde birden fazla hizmet seçilebiliyor ve her hizmetin ayrı durum/sahip/teslim alanı görünüyor.
- Bir hizmetin kalite kontrolü geçmeden teslim edilemeyeceği akışta anlaşılır.
- Atölye sahibi bir oturum açıp haftalık planı, yoklamayı ve geri bildirimi gezebiliyor.
- Başka editörün kohortu ekip özeti olarak görünüyor; öğrenci/veli özel verisi açılmıyor.
- Takvim çakışmayı engelliyor ve erteleme kapsamını “yalnız bu / bundan sonrası” olarak ayırıyor.
- Rıza yoksa kayıt/veli iletişimi engelleniyor ve neden gösteriliyor.
- Klavye, focus, kontrast, mobil kırılım, loading/empty/error/permission durumları çalışıyor.
- Ana düğmelerin tamamı ya gerçek bir akışa gidiyor ya da düğme olarak sunulmuyor.

## 7. Backend başlangıç kapısı

Backend’e geçişten önce şu artefaktlar kaynak gerçek olarak kilitlenecek:

1. Varlık sözlüğü ve ilişki diyagramı.
2. Her varlık için durum makinesi ve izinli geçişler.
3. Kaynak–alan–işlem–rol–sahiplik–veri sınıfı matrisi.
4. Katalog sürümü ile proje snapshot’ı kuralı.
5. Dosya, teslim, revizyon ve kalite kapısı sözleşmesi.
6. Audit, retention, imha, backup/restore ve bildirim politikası.
7. Pozitif/negatif yetki test veri seti ve DoR/DoD.

## 8. Son hüküm

Beş rapor birbiriyle büyük ölçüde uyumlu. Sistem yönü doğru; kritik eksik yeni ekran sayısı değil, sahiplik ve durum sınırlarının gerçek etkileşime dönüşmemiş olmasıdır. Bundan sonraki yönetici sırası: **P0 frontend düzeltmeleri → tekrar tarayıcı doğrulaması → kanonik veri/policy sözleşmesi → dikey backend dilimleri**. Bu sıra tamamlanmadan “frontend bitti” veya “backend’e geçebiliriz” kararı verilmeyecek.

## 9. Döngü 1 sonucu ve yeni görev turu

Dört deneyci persona ve CEO/mimar ikinci turda bulguları uygulanabilir görev sözleşmelerine dönüştürdü:

- [Kimlik ve sahiplik görevleri](agent_notes/next-01-identity-ownership.md)
- [Atölye dikey dilimi](agent_notes/next-02-workshop-slice.md)
- [Editoryal dikey dilimi](agent_notes/next-03-editorial-slice.md)
- [Operasyon dikey dilimi](agent_notes/next-04-operations-slice.md)
- [CEO release planı](agent_notes/next-ceo-release-plan.md)

Bu raporlar yönetici tarafından mevcut kod ve release belgeleriyle karşılaştırıldı. Döngü 1’de şu düzeltmeler uygulandı ve tarayıcıda kontrol edildi:

1. `currentUser` kaynağı ile “Benim işlerim” ve “Benim takvimim” Ömer bağlamına bağlandı.
2. Editör sahibi filtresi gerçek türetilmiş listeye bağlandı; sonuç sayısı dinamik oldu.
3. Genel yeni iş formu yalnız editoryal hizmetleri gösteriyor; eğitim ve Yayın Yolu seçimi bu forma sızmıyor.
4. İş sahibi için düzenleme ve durum değişikliği akışları açıldı; başkasının işinde salt-okunur açıklaması gösteriliyor.
5. Ekip takvimi diğer editörlerin eser başlıklarını redakte edilmiş `Teslim / Meşgul` özetine indiriyor.
6. Route değişiminde açık modal kapanıyor; liste satırları ve navigasyon klavye ile odaklanabilir hale getirildi.
7. Yayın Yolu route’u artık içerik ekranı açmıyor; ayrı ürün/faz mesajı döndürüyor.
8. Değişiklik sonrası Playwright konsol kontrolü: **0 JavaScript error**.

### Döngü 1’in kapatmadığı NO-GO kapıları

- Backend kimlik, workspace ve default-deny policy yok.
- Görev, özel not, dosya sürümü, kalite, bağımsız review, revizyon, teslim ve audit zinciri gerçek değil.
- Atölye kohort/oturum/öğrenci/yoklama/ödev/rıza/retention akışları statik.
- Takvim etkinlik ekleme, çakışma, saat dilimi ve erteleme kapsamı gerçek değil.
- Dosya depolama, virüs taraması, signed URL, retention, backup/restore ve RPO/RTO kanıtı yok.

Bu nedenle güncel karar hâlâ **NO-GO**’dur. Bir sonraki yönetici sırası: P0-0 kapsam ve sözleşme kilidi → kimlik/policy omurgası → ilk güvenli editoryal dikey dilim → takvim → atölye güvenlik dilimi → dosya/teslim kapısı → pilot/restore.

## 10. Döngü 2 retest sonucu

İkinci retestte dört persona ve CEO aşağıdaki dosyalarla tekrar çalıştı:

- [Editoryal retest](agent_notes/cycle2-01-editor-retest.md)
- [Atölye retest](agent_notes/cycle2-02-workshop-retest.md)
- [Review retest](agent_notes/cycle2-03-review-retest.md)
- [Operasyon retest](agent_notes/cycle2-04-operations-retest.md)
- [CEO gate retest](agent_notes/cycle2-ceo-gate.md)

### Geçen kontroller

- Ömer’in kişisel kuyruğu, iş filtresi ve kişisel takvim bağlamı doğru.
- Sahibi olunan işte düzenleme/durum modalı açılıyor; başkasının işinde salt-okunur sınır çalışıyor.
- Modal Escape, klavye odaklanabilir route yüzeyleri ve yeni işte editoryal hizmet kapsamı doğru.
- Ekip takvimi redakte `Teslim/Meşgul` özeti veriyor.
- Yönetici/ekip Atölyeler görünümü artık öğrenci adlarını basmıyor.

### Kalan veto noktaları

- Atölye kohort/oturum/ödev/yoklama/geri bildirim akışı hâlâ no-op/statik.
- Proje detayı kanonik review/delivery/revision/file/policy zincirine bağlı değil.
- Bildirim, erişim talebi ve audit yüzleri yok; tablo sıralaması ve mobil operasyon eksik.
- SQL migration taslakları var, ancak henüz çalıştırılmış PostgreSQL, Route Handler, session/policy enforcement veya integration test yok.
- Çekirdek/gated migration artık teslim, takvim, grant, workshop, consent, retention ve homework/feedback varlıklarını kapsıyor; uygulama katmanı bunları henüz kullanmıyor.

CEO’nun döngü 2 kararı yine **NO-GO**. Bir sonraki gerçek hedef, SQL’i çalıştırmak değil; ilk dikey iş dilimini `UI → Route Handler → policy → PostgreSQL transaction → audit → retest` zinciriyle kalıcı hale getirmektir.

## 11. Döngü 3 — backend domain dilimi ve yönetici kararı

Beş ajan, ilk backend dilimini bağımsız olarak denetledi:

- [Dikey dilim mimari denetimi](agent_notes/review-backend-slice-01.md)
- [EditorTask model denetimi](agent_notes/review-backend-slice-02.md)
- [Atölye izolasyon denetimi](agent_notes/review-backend-slice-03.md)
- [Operasyon UX denetimi](agent_notes/review-backend-slice-04.md)
- [CEO/mimar release gate](agent_notes/review-backend-slice-ceo.md)

### Uygulanan ve test edilen kararlar

1. Genel görev PATCH’i yalnız `progress` ve `progressNote` kabul ediyor; korunan/bilinmeyen alanlar kısmi yazma olmadan reddediliyor.
2. Durum değişikliği ayrı `transitionEditorTask` komutuna alındı; `status` genel PATCH ile değiştirilemiyor.
3. `If-Match` zorunlu; stale sürüm sessizce ezilmiyor, 409 ve conflict audit’i üretiliyor.
4. Yetkisiz görev mutation’ı güvenli 404 dönüyor ve denial audit’i üretiyor.
5. Audit olayları correlation ID ve expected/current version bilgisi taşıyor.
6. `in_progress → ready_for_review`, çıktı ve DoD bağlanana kadar kapalı tutuluyor.
7. 14 domain contract testi `npm test` ile geçti.

### CEO’nun kabul etmediği noktalar

Bu kod gerçek PostgreSQL, session provider, migration runner, append-only DB rolü,
negative integration suite veya prototype Route Handler entegrasyonu değildir.
Atölye verisi bu dilime katılmıyor; workshop geçişi ayrıca **BLOCKED**. Bu nedenle
release kararı hâlâ **NO-GO**.

Bir sonraki yönetici işi: schema/policy drift’ini kapatmak, gerçek session/workspace
adapter’ını ve PostgreSQL repository’sini kurmak, temiz migration/rollback kanıtı
almak, sonra dört persona ile yeniden uçtan uca denemek.

## 12. Döngü 3 ek düzeltmeleri ve kalan CEO veto noktaları

CEO’nun bağımsız retestinde yakalanan P0 response projection sızıntısı kapatıldı:
`http.ts` artık `visibleFields` whitelist’inden güvenli projection üretir; test,
`workspaceId`, `assigneeId` ve diğer politika dışı alanların response’a girmediğini
assert eder.

Eklenen kanıtlar:

- `backend/src/postgres-repository.ts`: `pg` Pool checked-out client ile aynı
  transaction’da update + audit; parametreli sorgular ve version conflict.
- `backend/src/repository.ts`: test adapterında exception rollback.
- `backend/src/http.ts`: audit/transaction hatasında güvenli 500 ve request ID.
- `backend/src/read-service.ts`: owner/team-summary GET projection; cross-workspace
  kapsam repository’ye taşındı ve PostgreSQL sorgusu `FOR UPDATE` ile kilitleniyor.
- `backend/003_security_enforcement.sql`: audit append-only rol/trigger sözleşmesi.
- `backend/tests/vertical-slice.test.mjs`: toplam 14 domain testi yeşil.

Ancak son CEO gate henüz yeniden imzalanmadı. Gerçek session/OIDC, temiz PostgreSQL
migration + rollback, DB trigger/role testleri ve gerçek Route Handler/okuma route’u
çalıştırılmadan **NO-GO** kararı korunur. `MemoryEditorTaskRepository` yalnız contract
test adapterıdır; canlı veri kaynağı değildir.

UI son karşı kontrolü: `/atolyeler` ekip projection’ı taze 4173 sekmesinde öğrenci
adlarını döndürmüyor; `Not ekle` ve mevcut işe `Projeye ekle` artık no-op değil;
bilinmeyen route için güvenli 404 yüzü eklendi. Bu prototip iyileştirmeleri backend
kanıtı sayılmıyor. Atölye API/policy, takvim mutation, loading/error ve gerçek
PostgreSQL/session kapıları açık kaldığından yönetici hükmü yine **NO-GO**.

Son bağımsız CEO raporu: [release gate 03](agent_notes/review-backend-release-gate-03.md).
Ek P1 savunma düzeltmesi olarak repository sorgusuna session workspace kapsamı ve
`FOR UPDATE` kilidi eklendi; cross-workspace ID testi de geçti. Buna rağmen gerçek DB
çalıştırması olmadığı için bu, üretim kanıtı değil statik/domain kanıtıdır.

Son CEO gate 04 ([rapor](agent_notes/review-backend-release-gate-04.md)) aynı nedenle
**VETO / NO-GO** verdi. CEO’nun tespit ettiği savunma derinliği açığı sonrasında
`PostgresEditorTaskRepository` içindeki `UPDATE` ve conflict-version sorgularına da
workspace `EXISTS/WHERE` kapsamı eklendi. Güncel yerel doğrulama 15 testte 14 geçti /
1 DB integration skip ve başarılı Next build’dir; gerçek PostgreSQL/OIDC/HTTP
kanıtı bulunmadığı için release hükmü değişmedi.

## 13. Route Handler, OIDC ve migration gate’i

Yönetici sonraki bağımsız dilimi de ekledi:

- `backend/src/app/api/editor-tasks/[taskId]/route.ts` gerçek Next.js GET/PATCH/transition
  adaptörü olarak derlendi.
- `backend/src/oidc-session.ts` JWT imzasını JWKS üzerinden, issuer/audience/exp ve
  aktif kullanıcı-workspace üyeliğini doğrulayan provider-bağımsız oturum adaptörüdür.
- `backend/scripts/migrate.mjs` migration checksum’lerini kaydeder ve her dosyayı ayrı
  transaction içinde uygular; paralel runner yarışını PostgreSQL advisory lock ile
  seri hale getirir.
- `backend/tests/postgres.integration.mjs` gerçek DB değişkeni yoksa bunu açık skip
  olarak raporlar; bağlandığında migration ve audit şemasını doğrular.

Son yerel kanıt: typecheck geçti; 15 testten 14’ü geçti, 1’i DB yokluğu nedeniyle
bilinçli atlandı; Next build gerçek dynamic API route’unu derledi; eksik runtime
konfigürasyonu güvenli 500 + request ID verdi. Bu kanıt gerçek PostgreSQL migration,
OIDC sağlayıcısı, DB trigger/role negatif testi veya authenticated request değildir.
Atölye/takvim mutation’ları, tam dosya-review-teslim zinciri, frontend API bağlantısı,
loading/error durumları ve mobil operasyon da açık olduğundan yönetici kararı **NO-GO**
olarak korunur.

## 14. Döngü 5 — frontend yeniden tasarım ve güvenlik sözleşmeleri

Kullanıcının tasarım reddi üzerine frontend ajanına canlı `/yayin-yolu/` referans
ailesi ve gerçek CSS token’ları verildi. `prototype/index.html` artık krem/mürekkep,
sarı/mor/mercan/yeşil Editör Bakış diliyle; dashboard, işler, iş detayı, takvim,
atölye ve mobil hızlı gezinme yüzleriyle yeniden düzenlendi. Yönetici karşı kontrolü
1440×900 ve 390×844 görünümleri, altı rota ve console 0 hata/uyarı ile geçti.
Detay: [frontend redesign](agent_notes/cycle5-04-frontend-redesign.md).

Bu görsel PASS yalnız prototype seviyesindedir. UX retesti gerçek loading/error/409,
API kalıcılığı ve modal focus trap eksiklerini açık blocker olarak korudu
([UX/state](agent_notes/cycle5-01-ux-state.md)). Editoryal zincir raporu da
FileVersion → QualityCheck → bağımsız Review → RevisionRound → DeliveryEvent
kapılarını henüz uygulanmamış gösterdi ([chain](agent_notes/cycle5-04-editorial-chain.md)).

DB güvenlik ajanı RLS/tenant isolation, trusted audit context, role ownership,
backup/restore ve gerçek PostgreSQL fixture kapılarını P0/P1 olarak doğruladı;
RLS/audit tasarım sözleşmesi ayrıca yazıldı. Atölye/takvim sözleşmesi owner-only
student-sensitive projection, consent/retention, timezone/conflict/reschedule ve
audit kapılarını tanımladı; uygulama BLOCKED. Genel hüküm **NO-GO** olmaya devam eder.

## 15. Döngü 7 — yönetici sentezi

Beşli ajan turu kullanıcı isteği doğrultusunda yeniden açıldı: frontend uzmanı,
workshop domain uzmanı, security release gate, dört editör personası ve CEO/mimar.
Bu turun kanıtları:

- [Cycle 7 frontend](agent_notes/cycle7-01-frontend.md) — prototype etkileşim kapısı GO.
- [Cycle 7 workshop](agent_notes/cycle7-02-workshop-domain.md) — pure domain PASS;
  gerçek API/DB entegrasyonu hâlâ yok.
- [Cycle 7 security](agent_notes/cycle7-03-security-gate.md) — runner ve test gate
  iyileşti; DB-level güvenlik uygulanmadığı için VETO.
- [Cycle 7 CEO](agent_notes/cycle7-05-ceo-gate.md) — 10 maddelik production
  acceptance checklist; genel karar VETO / NO-GO.

Yönetici karşı testinden ölçülebilir sonuç: `npm test` 27 testte 26 pass, 0 fail,
1 bilinçli PostgreSQL skip; `npm run typecheck` ve `npm run next:build` PASS.
Frontend’de modal klavye sınırı, focus restore, takvim hafta/ay state’i, route-scoped
arama, empty CTA ve responsive taşma kapandı. Buna rağmen mock/in-memory UI, sınırlı
EditorTask API, uygulanmamış RLS/FORCE RLS/trusted context/append function, gerçek
PostgreSQL yokluğu, workshop owner route’ları, dosya-review-delivery zinciri ve
operasyonel backup/restore kapıları açık kaldı. Sistem canlıya hazır değildir.
