# Backend Slice 03 — editoryal dilim ile atölye/öğrenci verisi sınırı

**Kapsam:** İlk editoryal backend diliminin atölye, öğrenci, veli, rıza, kayıt ve çocuk hassas verisini yanlışlıkla açıp açamayacağının denetimi; ileride atölye dikey dilimine geçiş kapısı.

**Kod durumu:** Kod değiştirilmedi. Bu dosya politika ve geçiş denetimidir.

**Kaynaklar:** `agent_notes/next-03-editorial-slice.md`, `agent_notes/next-02-workshop-slice.md`, `agent_notes/next-01-identity-ownership.md`, `agent_notes/05-quality-security-plan.md`, `SISTEM-PLANI.md`, `MVP-TASARIMI.md`.

## Yönetici hükmü

Editorial Slice 03 için temel güvenlik yönü doğru: merkezi `PolicyDecision`, default deny, güvenli projeksiyon, alan whitelist’i, sahiplik ve çalışma alanı üyeliği, admin’in hassas içeriğe otomatik erişmemesi, audit ve negatif testler yazılmış durumda.

Ancak dilim, atölye verisini backend seviyesinde kesin olarak dışlıyor kabul edilemez. İki P0 sınırı ayrıca kilitlenmelidir:

1. **Kaynak/çalışma alanı sınırı:** `ProjectDetailPayload` ve proje sorguları yalnız editoryal kaynak türlerini okuyabilmeli; `Cohort`, `Student`, `Guardian`, `Enrollment`, `Session`, `Attendance`, `ConsentRecord` ve `RetentionSchedule` ilişkilerine katılmamalı.
2. **Takvim sınırı:** Editorial Slice 03’te `CalendarEntry.kind = workshop` tanımlı olmasına rağmen bunu atölye policy’si olmadan okuyan/yazan bir allowlist sözleşmesi yok. Atölye olayları ya bu dilimde tamamen reddedilmeli ya da yalnız güvenli `busy/team_summary` projeksiyonu olarak, öğrenci/veli bilgisi olmadan dönmeli.

**Karar: BLOCKED.** Bu iki P0 kapanmadan ilk editoryal backend dilimi, atölye dikeyine geçişe veya üretim kabulüne hazır değildir.

## Geçerli ve korunması gereken sınırlar

- Route akışı `route param → resource/workspace scope → policy decision → safe projection → allowed actions` olmalı; ID’yi bilmek erişim sağlamamalı.
- `ownerId`, `projectId`, `projectServiceId`, `committedDue`, `dataClass` ve `reviewDecision` genel update payload’ına alınmamalı.
- `ProjectService`, `ProjectOperation`, `EditorTask`, `FileVersion`, `QualityCheck`, `Review`, `RevisionRound` ve `DeliveryEvent` birbirine karıştırılmamalı.
- Üretici ile zorunlu reviewer aynı kişi olamamalı; istisna gerekçeli, süreli ve audit’li olmalı.
- Admin rolü tek başına manuscript, çocuk gözlem notu, öğrenci metni veya kayıt açmamalı; hassas içerik için ayrı, süreli ve gerekçeli `break_glass` politikası gerekir.
- Liste, arama, dashboard, bildirim, export, dosya önizleme/indirme ve doğrudan detay endpoint’leri aynı redaksiyon politikasını kullanmalı.
- Başkasının özel takvimi yalnız güvenli ekip özeti olarak görünmeli; kanonik teslim tarihi takvim çalışma bloğuyla değişmemeli.
- Audit yazılamıyorsa hassas mutation başarıyla gösterilmemeli; ret, grant, erişim, dosya ve görünürlük değişiklikleri de audit’e girmeli.

## P0 — Editorial backend’in atölye verisini dışlama sözleşmesi

### 1. Ayrı kaynak namespace’i zorunlu olmalı

Yalnız `dataClass` kontrolü yeterli değil. `ProjectService.dataClass` içinde `child_sensitive` bulunması, editoryal proje endpoint’inin ileride yanlışlıkla öğrenci kaydını açmasına açık kapı bırakıyor. Editoryal dilim için karar şu olmalı:

```text
workspace = editorial
resourceType ∈ {Project, ProjectService, ProjectOperation, EditorTask,
                FileVersion, QualityCheck, Review, RevisionRound,
                DeliveryEvent, EditorialCalendarEntry}
```

`WorkshopCohort`, `Student`, `Guardian`, `Enrollment`, `WorkshopSession`, `Attendance`, `WeeklyPlan`, `HomeworkSubmission`, `Feedback`, `ConsentRecord`, `ObservationReport` ve `RetentionSchedule` bu namespace’in dışında kalmalı.

Backend sorgusu önce `workspace_id/resource_type` filtresi uygulamalı, sonra sahiplik ve rol policy’sine geçmeli. Sadece aynı ID’nin farklı tabloda bulunmamasına güvenilmemeli; cross-domain IDOR ve ilişki üzerinden veri sızıntısı engellenmeli.

### 2. Proje payload’ı daraltılmalı

Editorial loader’ın `ProjectDetailPayload` zarfı yalnız editoryal projection üretmeli. Aşağıdaki alanlar bu dilimde response, nested relation, error detail, audit preview veya DOM state’ine girmemeli:

```text
cohortId, studentId, guardianId, guardianRef,
attendance, homeworkSubmission, feedback,
consentRecord, observationReport, retainUntil,
recordingState, recordingLink, childText,
studentName, studentAge, guardianContact
```

`child_sensitive` bir editoryal hedefte görülürse varsayılan davranış güvenli red olmalı. Çocuk yazarıyla ilgili editoryal bir proje ile çocuk atölyesi katılımcı kaydı aynı kaynak veya erişim ilişkisi gibi yorumlanmamalı; gerekiyorsa ayrı `domain/resourceType` ve ayrı policy satırı tanımlanmalı.

### 3. Takvimde workshop türü izole edilmeli

Editorial sözleşmedeki `CalendarEntry.kind` içinde `workshop` bulunması tek başına güvenli değildir. Her takvim kaydı en az şu bağlamı taşımalı:

```ts
{
  id,
  workspaceId,
  resourceType,
  resourceId,
  ownerId,
  kind,
  visibility,
  dataClass,
  startsAt,
  endsAt,
  timezone,
  safeLabel
}
```

Editorial Slice 03 için:

- `work_block`, `meeting` ve editoryal `delivery` olayları kendi policy’siyle okunur/yazılır.
- `workshop` olayının ayrıntısı editorial route’tan okunamaz ve yazılamaz.
- Ekip kapasitesi gerekiyorsa yalnız `busy`, zaman aralığı, güvenli etiket ve yük etkisi dönülür; kohort adı, öğrenci adı/baş harfi, yaş, veli ref’i, meeting linki, özel not ve rıza bilgisi dönmez.
- `workshop` event’inin başlığı, notu, `cohortId`’si veya toplantı linki filtre, export, bildirim ve audit özetinde sızmamalı.
- Takvimden `workshop` taşıma, silme, seri güncelleme ve link açma editoryal policy tarafından `workspace_denied` veya `operation_denied` ile reddedilmeli; atölye owner policy’si kurulmadan generic calendar mutation’a düşmemeli.

### 4. Genel yüzeyler için aynı deny kuralı

Atölye kaydı yalnız doğrudan `/atolyeler` route’undan sızmaz. İlk backend dilimi şu yüzeylerde de atölye verisini dışlamalı:

| Yüzey | Editorial Slice davranışı |
|---|---|
| İşler/proje listesi | Yalnız editoryal kaynaklar; workshop kaydı görünmez |
| Global arama | Öğrenci/veli/kohort metni ve ID’si sonuçta yok |
| Dashboard sayaçları | Atölye öğrencisi/ödevi/yoklaması sayılmaz; gerekirse yalnız anonim kapasite özeti |
| Bildirim/outbox | Çocuk, veli, özel not, kayıt linki veya öğrenci metni payload’a girmez |
| Export/rapor | Child-sensitive alanlar ve workshop kaynakları reddedilir veya redakte edilir |
| Dosya endpoint’i | `projectId` ile workshop dosyası açılmaz; parent resource policy yeniden çözülür |
| Audit görünümü | Editorial actor yalnız yetkili editorial olayları görür; child-sensitive içerik audit notuna kopyalanmaz |

## Policy matrisi — ilk editoryal dilim

| Kaynak | Editorial owner/editor | Baş editör | Admin | Diğer editör | Atölye sahibi |
|---|---|---|---|---|---|
| Editoryal proje/hizmet/görev | İzinli alanları okur/yazar | Atama, review ve istisna policy’si | Metadata/grant; hassas içerik otomatik değil | Safe projection veya açık ilişki | Editorial üyeliği yoksa erişemez |
| Editorial dosya sürümü | Parent policy + access class | Atanmış review/teslim kapsamı | Break-glass olmadan tam içerik yok | Yetkisizse yok | Workshop policy olmadan yok |
| Özel editör notu | Kendi/izinli kapsam | Gerekçeli review scope | Otomatik yok | Yok | Workshop kaydıyla karışmaz |
| Workshop kohortu | Yok | Atölye policy’si kurulmadan tam erişim yok | Break-glass olmadan yok | Yok | Yalnız gelecekteki workshop policy’siyle kendi kohortu |
| Öğrenci/veli/rıza/kayıt | Yok | Need-to-know, süreli ve audit’li ayrı policy | Aynı ayrı policy | Yok | Workshop owner ve açık kapsam |
| Workshop takvim olayı | Ayrıntı yok; gerekirse busy summary | Ayrı policy ile | Ayrı policy ile | Safe team summary | Kendi session scope’u |

Buradaki “yok”, UI’da butonun gizlenmesi değil; route, liste, arama, doğrudan ID, export, dosya ve mutation seviyelerinde policy reddidir.

## Negatif kabul testleri — Editorial Slice 03

Bu testlerin API/servis katmanında ve tüm listeleme yüzeylerinde geçmesi gerekir:

1. Editör A, `cohort-child-winter-2026`, `student-deniz` veya `session-child-week-04` ID’sini `/isler`/proje/dosya endpoint’ine koyduğunda güvenli 404 veya `workspace_denied` alır; veri şekli ve kayıt varlığı açığa çıkmaz.
2. Editör A, editorial `updateTask` payload’ına `cohortId`, `studentId`, `guardianRef`, `dataClass`, `ownerId` veya `projectId` enjekte ettiğinde mass assignment reddedilir; parent kaynak değişmez.
3. Admin, `break_glass` olmadan çocuk gözlem notu, öğrenci metni, kayıt bağlantısı veya veli iletişim kaydı isteyince reddedilir.
4. Editörün global araması, dashboard’ı, bildirimleri ve export’u öğrenci adı/ID’si, veli ref’i, yoklama, ödev, geri bildirim veya rıza kanıtı döndürmez.
5. Editorial takvim mutation’ı `kind=workshop` event’ini taşıyamaz, silemez veya meeting linkini açamaz; event yalnız güvenli ekip özeti olarak dönüyorsa hassas alanlar response’a hiç girmez.
6. Başka workspace’in aynı ID’li projesi, dosyası veya takvim kaydı doğrudan ID/pagination/filter ile açılamaz.
7. Pasif kullanıcı, iptal edilmiş grant veya süresi dolmuş grant ile workshop/event/file endpoint’ine erişemez; başarısız deneme audit’e yazılır.
8. Child-sensitive bir `ProjectService` editorial endpoint’e yanlışlıkla bağlanırsa loader güvenli red verir; generic project serializer hassas alanları otomatik yaymaz.
9. Audit veya policy servisi erişilemiyorsa hassas okuma/mutation başarıyla gösterilmez; retry/operasyon alarmı üretilir.
10. Editorial review/teslim akışı, atölye `Feedback`, `ConsentRecord` veya `ObservationReport` kaydını nested relation olarak yüklemez.

## Atölye dikey dilimine geçiş koşulları

Atölye dilimine geçiş, yalnız yeni route açılması değildir. Aşağıdaki kapıların tamamı geçilmeden gerçek öğrenci/veli verisi açılmamalı:

### Zorunlu güvenlik omurgası

- `currentUser`, aktif/pasif durum, workspace membership ve grant iptali backend’de çalışıyor.
- `resourceType + workspaceId + dataClass + ownerId + action + field` eksenlerinde merkezi policy kararı var.
- Owner, açıkça atanmış yardımcı/vekil, baş editör ve admin için ayrı read/list/create/update/assign/download/grant satırları var.
- Admin’in hassas içeriğe otomatik erişimi yok; break-glass kapsam, süre, gerekçe ve audit ile sınırlı.
- Liste, arama, dashboard, bildirim, export, dosya URL’si ve route loader aynı redaksiyon projeksiyonunu kullanıyor.
- Append-only audit; başarısız yetki, hassas okuma, download, grant, sahiplik ve retention/imha olayı dahil çalışıyor.

### Zorunlu atölye veri modeli

Atölye verileri editoryal proje tablolarına serbest alan veya generic JSON olarak eklenmemeli. En az şu ayrı varlıklar ve ilişkiler tanımlı olmalı:

```text
ProgramTemplate → Cohort → Enrollment → Student
                                  └── GuardianLink → Guardian
Cohort → Session → Attendance
Cohort → WeeklyPlan → Assignment → HomeworkSubmission → Feedback
Student/Enrollment → ConsentRecord
Child-sensitive records → RetentionSchedule
```

`Student` ve `Guardian` ayrılmalı; veli çocuk kaydının yerine geçmemeli. Özel editör notu, öğrenciye açık geri bildirim, veliye açık rapor ve kayıt bağlantısı ayrı görünürlük sınıfları olmalı. Çocuk verisi global arama ve genel ekip dashboard’undan çıkmalı.

### Zorunlu ilk workshop kapsamı

İlk atölye dikeyi yalnız sentetik bir çocuk kohortunun tek haftalık kapalı döngüsüyle başlamalı:

```text
own cohort → week 4 → session
  → attendance
  → homework/submission
  → student-visible feedback + private editor note
  → week close
calendar → only this / this and following → timezone + conflict + audit
```

İlk dikeyde veliye mesaj gönderme, video/kayıt paylaşma, rıza kanıtını değiştirme, tam program şablonu, öğrenci portalı, yayınlama veya tam ay/sürükle-bırak takvimi açılmamalı. Rıza yalnız ihtiyaç kadar güvenli durum özeti ve kayıt paylaşım kapısı olarak gösterilebilir.

### Zorunlu rıza ve retention kapısı

- Gözlem/rapor, veli WhatsApp iletişimi, kaçırılan ders kaydı paylaşımı ve çocuk metninin açık kaynakta kullanımı ayrı `ConsentRecord` amaçlarıdır.
- Her kayıt amaç, sürüm, temsilci, zaman, kanıt/kanal, durum, geri çekilme zamanı ve operasyonel sonucu taşır.
- Rıza reddi yalnız ilgili işlemi kapatır; katılımı otomatik iptal etmez.
- Kayıt paylaşımı rızası yoksa `recorded_shareable` ve bağlantı üretilmez.
- Çocuk kayıtları ve gözlem notları için altı aylık silme kuralı yapılandırılmış `delete_after`/imha kuyruğuna bağlanır; diğer sınıflar için süre uydurulmaz.
- Silme, legal hold, yedek kapsamı ve imha audit’i test edilmeden gerçek çocuk verisi kullanılmaz.

## Geçiş kararı

**Şimdiki karar: WORKSHOP TRANSITION BLOCKED.** Editorial Slice 03 dokümanları iyi bir politika omurgası veriyor; fakat namespace/allowlist ve workshop takvim izolasyonu açıkça uygulanmadan bu omurga atölye verisi için yeterli kanıt değildir.

**Geçilebilir karar ölçütü:** Yukarıdaki P0 kaynak sınırı + takvim sınırı, negatif testlerin tamamı ve atölye veri/consent/retention kapıları gerçek API/servis testlerinde geçerse; ardından tek sentetik kohortlu ilk workshop dikeyi açılabilir. O zamana kadar Atölyeler yalnız tasarım/örnek veri yüzü olarak kalmalı, gerçek öğrenci/veli operasyonu üretime açılmamalı.

## Yönetici geri bildirimi — release gate

Yönetici kararı kabul edildi. Sonraki release gate iki koşulu açıkça kanıtlamalı:

- Editoryal endpoint hiçbir workshop namespace’i veya workshop ilişkisini sorgulamamalı; accidental join, IDOR ve nested serializer yolu bulunmamalı.
- Editoryal ortak yüzeyler yalnız redakte projection üretmeli; öğrenci/veli/rıza/kayıt alanları response, DOM, arama, bildirim ve export’a girmemeli.

Bu koşullar gerçek servis/API testleriyle doğrulanmadan geçiş kararı değişmez. Kod değişikliği yapılmadı.
