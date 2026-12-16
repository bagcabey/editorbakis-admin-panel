# Editör Bakış — Cycle 6 baş editör/reviewer retest

**Ajan:** Tester 03 — 12 yıllık baş editör / bağımsız reviewer persona  
**Tarih:** 16 Aralık 2026  
**Kapsam:** Güncel `prototype/index.html` içinde çoklu hizmet kapsamı, görev, dosya/kalite/review/teslim kapıları; 1440 px masaüstü ve 390×844 px mobil görünüm. Backend karşılaştırması: `backend/001_core.sql`, `backend/POLICY-SPEC.md`.  
**Kod durumu:** Kod değiştirilmedi. Yalnızca tarayıcı etkileşimi, snapshot/screenshot ve statik sözleşme karşılaştırması yapıldı.

## Test senaryosu ve görünüm matrisi

| Senaryo | Route | Görünüm | Sonuç |
|---|---|---|---|
| Çoklu hizmetli iş | `#/isler/1` — Kıyıda Bir Ev | 1440×900 | Dört hizmet kartı ve dört genel sekme görünüyor; operation/file/review/delivery yok |
| Yayına hazırlık işi | `#/isler/6` — Kayıp Zaman Atlası | 390×844 | Tek hizmet ve genel checkbox’lar; dosya/quality/review/teslim yok |
| Reviewer bekleyen iş | `#/isler/2` — Bir Şehrin Notları | 1440×900 / 390×844 | “Kontrolde” etiketi var; reviewer, sürüm ve karar yok |
| Yeni editoryal iş | `#/isler` → `＋ Yeni iş` | 390×844 | Dialog erişilebilir ve scroll edilebilir; yalnız fixture iş oluşturuyor |
| Status command | `#/isler/6` → `Durumu değiştir` | 390×844 | Dialog açılıyor; beş serbest durum, transition/önkoşul yok |

## Kısa hüküm

Güncel prototipte önceki turlara göre bazı yüzey iyileştirmeleri doğrulandı: `currentUser` ile Ömer’in sahip olduğu iş ayrılmış, eğitim kalemleri yeni iş modalından çıkarılmış, dialog semantics/focus eklenmiş, hizmet ekleme ve özel not dialogları eklenmiş, mobil hızlı gezinme ve takvim scope metni var.

Bunlar iş akışını güvenli hale getirmiyor. Proje detayı hâlâ `job.items` string dizisi + faz etiketi + genel checkbox’lardan oluşuyor. Dosya sürümü, quality checklist’i, bağımsız reviewer kararı, revision round, delivery event ve sert bağımlılık kapıları yok. Status command gerçek entity transition’ı değil, local fixture status seçimi. **Cycle 6 sonucu: NO-GO.**

## Bulgular

### C6-01 — Çoklu hizmet görünür, fakat kapsam değil; hizmet → operation → task zinciri yok

- **Route:** `#/isler/1`
- **Yeniden üretim:** 1440 px’de `Kıyıda Bir Ev` detayını aç; `Gelişim editörlüğü`, `Akış ve üslup çalışması`, `Redaksiyon`, `Son okuma / tashih` kartlarını ve `Görevler` sekmesini gez. Mobilde aynı işi 390 px’de açıp hizmet rail’ini kaydır.
- **Beklenen:** Her `ProjectService` için katalog snapshot’ı, owner, reviewer policy, deadline, deliverable ve status; her hizmetin altında `ProjectOperation` ve ona bağlı `EditorTask` listesi görünmeli.
- **Gerçekleşen:** Dört kart yalnız string hizmet adı ve index’ten türetilmiş `Aktif/Sırada/Planlandı` etiketi gösteriyor. Kartlar seçilebilir detay açmıyor. `Görevler` her hizmet için ayrıştırılmamış üç genel checkbox gösteriyor; operation, assignee, reviewer, input/output FileVersion ve dependency görünmüyor.
- **Önem:** **NO-GO / Critical** — baş editör hangi hizmetin hangi turda olduğunu, kimin iş yaptığını ve sonraki kapının ne olduğunu kanıtlayamaz.
- **Düzeltme:** `ProjectService[]`, `ProjectOperation[]` ve `EditorTask[]` ayrı projection/route olarak yüklenmeli. Hizmet kartı gerçek link/button olmalı; task satırı service/operation ID, assignee, status, progress, blocker ve dosya referansı taşımalı.
- **Kabul testi:** Aynı hizmette `pass_1 → query_resolution → clean_copy_review` gibi birden fazla operation görünür; her görev doğru operation altında listelenir. Bir task’ın tamamlanması service/review/delivery’yi otomatik tamamlamaz.
- **İlgili doküman:** `backend/001_core.sql` `project_service`, `project_operation`, `editor_task`; `agent_notes/02-editorial-model.md` §2–§5; `agent_notes/next-03-editorial-slice.md` §2–§4.

### C6-02 — Dosya sürümü kapısı yok; quality/review/delivery sürüme bağlanamıyor

- **Route:** `#/isler/6`, `#/isler/2`
- **Yeniden üretim:** İş detayında `Dosyalar`, dosya yükleme, sürüm seçimi, scan state, `Kontrol`, quality maddeleri, reviewer ve teslim sürümü arayın.
- **Beklenen:** `FileVersion` ayrı görünümde olmalı; clean scan olmayan dosya review veya delivery için seçilememeli. `QualityCheck` kanıtla tamamlanmalı; `Review` belirli operation + FileVersion’a bağlanmalı; `DeliveryEvent` approved sürümü seçmeli.
- **Gerçekleşen:** Detayda yalnız `Özet`, `Görevler`, `Notlar`, `Geçmiş` var. `Çalışma kontrolü` içindeki “Dosya kapsamı ve teslim beklentisi netleştirildi” checkbox’ı dosya kaydı değil. `Kontrol ve teslim notu oluşturuldu` quality/review/delivery ayrımını yok ediyor. SQL’de `file_version`, `review`, `quality_check` tabloları bulunsa da UI bunları hiç yüklemiyor; `DeliveryEvent` UI/SQL’de yok.
- **Önem:** **NO-GO / Critical** — hangi sürümün kontrol edildiği ve müşteriye gönderildiği kanıtlanamaz.
- **Düzeltme:** `/dosyalar`, `/kontrol`, `/teslimatlar` route’ları; FileVersion listesi, scan/access status, quality evidence, reviewer paneli ve delivery composer eklenmeli. Approved karar seçili FileVersion ID’sine bağlanmalı.
- **Kabul testi:** Sürüm seçmeden review başlatılamaz; zorunlu quality maddeleri pass olmadan approve edilemez; `changes_requested` revision round açar; yalnız approved clean sürüm teslim edilebilir.
- **İlgili doküman:** `backend/001_core.sql` `file_version`, `quality_check`, `review`; `backend/POLICY-SPEC.md` §5; `agent_notes/next-03-editorial-slice.md` §2.4–§2.7.

### C6-03 — “Kontrolde/Revizyonda/Tamamlandı” gerçek review ve teslim kapısı değil

- **Route:** `#/isler/2`, `#/isler/4`, `#/isler/6` → `Durumu değiştir`
- **Yeniden üretim:** `Bir Şehrin Notları` için `Kontrolde`, `Küçük Kâşifler` için `Revizyonda`, `Kayıp Zaman Atlası` için `Devam ediyor` durumlarını karşılaştır; Ömer’in sahibi olduğu `/isler/6` işinde status dialogunu aç.
- **Beklenen:** UI label’ı hangi entity’ye ait olduğunu, izinli geçişleri, önkoşulları, gerekçeyi ve reviewer/delivery etkisini göstermeli. `task.completed`, `review.approved`, `delivery.sent` ve `project.completed` ayrı kararlar olmalı.
- **Gerçekleşen:** Status dialogu beş genel seçenek sunuyor: `Planlandı`, `Devam ediyor`, `Kontrolde`, `Revizyonda`, `Tamamlandı`. `Tamamlandı` seçimi local `job.progress = 100` yapıyor; quality, reviewer, FileVersion, revision veya delivery kontrolü yok. Backend’in ayrı `project_service_status`, `operation_status`, `task_status`, `review_status` enum’ları UI’ya yansımıyor.
- **Önem:** **NO-GO / Critical** — üretim bitişi, review onayı ve teslim hazır kararı karışıyor.
- **Düzeltme:** Status command’ı entity/type/transition/requiredPreconditions/version ile tipli hale getir. Dialog yalnız server/policy’den gelen `allowedTransitions` seçeneklerini göstersin; geçersiz/ret geçişte reason ve audit sonucu dönsün.
- **Kabul testi:** Task tamamlanınca service `approved` veya delivery `sent` olmaz. `Review.approved` olmadan delivery `ready/sent` reddedilir. `changes_requested` revision state’i olmadan `approved` olamaz.
- **İlgili doküman:** `backend/001_core.sql` status enum’ları; `backend/POLICY-SPEC.md` §1 ve §3; `agent_notes/next-03-editorial-slice.md` §3–§4.

### C6-04 — Bağımsız reviewer ve separation-of-duty görünür değil

- **Route:** `#/isler/2`, `#/isler/6`, `#/isler/1`
- **Yeniden üretim:** “Kontrolde” işi ve çoklu hizmetli işi aç; reviewer adı, review atama, üretici-reviewer ayrımı, decision note veya waiver ara.
- **Beklenen:** `ProjectService.reviewer_id`, `ProjectOperation.reviewer_id` ve `Review.reviewer_id` ayrı gösterilmeli. Üretici aynı kişi olarak seçilemez; waiver varsa gerekçe, yetkili ve süre görünür.
- **Gerçekleşen:** Ekran yalnız genel `Sorumlu` gösteriyor. “Kontrolde” etiketi Ali’nin işi için reviewer’ın kim olduğunu söylemiyor. Yeni iş/hizmet ekleme dialoglarında reviewer alanı yok. Status dialogu aynı owner’ın işi `Kontrolde` yapmasına izin verebilecek şekilde reviewer/SoD kontrolü yapmıyor.
- **Önem:** **NO-GO / Critical** — kalite kararının üretenden bağımsızlığı kanıtlanamaz.
- **Düzeltme:** Review assignment paneli ekle; reviewer policy’sini hizmet snapshot’ından türet; SoD kararını mutation öncesi ve backend’de uygula. Reviewer olmayan “Kontrolde” state’ini gösterme veya açıkça “reviewer atanmadı” blocker’ı göster.
- **Kabul testi:** `requested_by === reviewer_id` reddedilir; owner ve reviewer aynı olamaz; review kararı reviewer, sürüm, quality özeti ve zamanla audit’e kaydolur.
- **İlgili doküman:** `backend/001_core.sql` reviewer check’leri ve `review`; `backend/POLICY-SPEC.md` §2 ve negatif test 5; `agent_notes/05-quality-security-plan.md` §2.2.

### C6-05 — Safe projection yalnız local owner kontrolü; baş editör ve yönetici policy’si modellenmiyor

- **Route:** `#/isler/2` (Ali sahibi), `#/isler/6` (Ömer sahibi); `#/ekip`
- **Yeniden üretim:** `Ömer B. · Yönetici` oturumunda Ali’nin işini aç; başlık, yazar, açıklama, teslim, hizmet, Notlar ve Geçmiş alanlarını kontrol et. Sonra Ömer’in sahip olduğu işi karşılaştır.
- **Beklenen:** `PolicyDecision` workspace + identity + role + relation + dataClass + action + field + transition ile `visibleFields`, redaction ve allowedActions üretmeli. Yönetici rolü tek başına manuscript/private note tam içeriği açmamalı; baş editör atanmış kapsamda reviewer/atama görebilmeli.
- **Gerçekleşen:** `canEditJob(job)` yalnız `job.owner === currentUser.name`. Owner olmayan işte checkbox’lar disable ve özel not butonu salt okunur yapılıyor; ancak proje metadata’sı ve açıklaması aynı projection’dan geliyor. `role`, workspace membership, `data_class`, grant, reviewer relation ve action-level policy yok. `#/ekip` kartları yük yüzdesi gösteriyor, fakat atama/audit/policy kararı yok.
- **Önem:** **NO-GO / Critical** — UI’daki disable state server-side safe projection veya erişim kontrolü değildir.
- **Düzeltme:** Route loader’da policy kararı olmadan detail render etme. `SafeProjectProjection` alan whitelist’iyle üret; action bazlı karar kullan. Yönetici için metadata/grant, baş editör için atanmış review scope, editör için owner task scope ayrılmalı.
- **Kabul testi:** Yetkisiz kullanıcı restricted/private alanı DOM veya response’ta alamaz; yalnız redakte ekip özeti görür. Admin break-glass olmadan manuscript/child-sensitive tam içeriği açamaz. Reddedilen GET/PATCH audit’e girer.
- **İlgili doküman:** `backend/POLICY-SPEC.md` §1–§2 ve §4–§5; `backend/001_core.sql` `workspace_membership`, `data_class`, `audit_event`.

### C6-06 — Yeni iş ve “projeye hizmet ekle” dialogları gerçek kapsam snapshot’ı üretmiyor

- **Route:** `#/isler` → `Yeni iş`; `#/isler/1` → `＋ Hizmet kalemi`
- **Yeniden üretim:** 390 px’de yeni iş dialogunu aç; ilk iki hizmetin artık otomatik seçilmediğini doğrula; birden fazla hizmet seçmeden/seçerek oluştur. Sonra çoklu işe hizmet ekleme dialogunu aç.
- **Beklenen:** Her hizmet kalemi için katalog version/snapshot, scope, owner, reviewer policy, service deadline, expected deliverable, workflow template ve dependency oluşturulmalı.
- **Gerçekleşen:** Mobil dialog erişilebilir, scroll edilebilir ve eğitim kalemlerini dışarıda bırakıyor; ancak yalnız başlık, author, tek owner, düz hizmet checkbox’ları, tek due ve açıklama alıyor. Submit yine `state.jobs.unshift()` ile `id: Date.now()` fixture kaydı yaratıyor. Hizmet ekleme de yalnız `job.items` dizisine string ekliyor; service owner/reviewer, catalog snapshot, operation template, deliverable ve dependency yok.
- **Önem:** **NO-GO / High** — yeni kapsam güvenilir review/teslim akışına dönüşemez.
- **Düzeltme:** Work/Project oluşturmayı hizmet kapsamından ayır; hizmet başına adımlı scope formu ve snapshot üret. Yeni/ek hizmet için ayrı idempotent command, katalog sürümü ve audit kullan.
- **Kabul testi:** Seçilen her hizmet ayrı ProjectService olarak kaydolur; katalog değişikliği kabul edilmiş snapshot’ı değiştirmez; seçilmeyen hizmet oluşturulmaz; eklenen hizmet için operation/quality/review policy görünür.
- **İlgili doküman:** `backend/001_core.sql` `work`, `project`, `service_catalog_item`, `project_service`; `agent_notes/02-editorial-model.md` §3–§4.

### C6-07 — 1440 px görünüm okunabilir ama karar yüzeyi değil

- **Viewport:** 1440×900, `#/isler/1`
- **Yeniden üretim:** Çoklu hizmetli iş detayını masaüstünde aç; üst bağlam, hizmet rail’i, sekmeler, çalışma kontrolü ve yan bilgiyi tek ekranda incele.
- **Beklenen:** Baş editör tek bakışta her hizmetin owner/reviewer/status/progress/deadline/review sinyalini; sonraki kapıyı ve blocker’ı görebilmeli.
- **Gerçekleşen:** Dört hizmet kartı yatay görünür, fakat kartlar yalnız ad/faz etiketi taşır. Tek primary `Durumu değiştir` tüm entity’leri temsil ediyor. Sağ panel yalnız sorumlu, başlangıç, teslim ve öncelik gösteriyor. Dosya, reviewer, quality, revision, delivery ve dependency sinyali yok; görünüm temiz olsa da karar için yetersiz.
- **Önem:** **NO-GO / High** — masaüstü düzeni görsel olarak uygun olsa da yayın/teslim kararı için eksik veri yüzeyi var.
- **Düzeltme:** ServiceCard’a owner/reviewer, operation progress, dependency, selected FileVersion, quality/review badge ve next action ekle. Üstte “review/teslim blocker” özetini ayrı göster.
- **Kabul testi:** 1440 px’de seçili hizmetin kapsamı ve birincil sonraki adımı karttan açılır; blocker açıklaması ve kapı durumu görünür; status command doğru entity paneline yönlendirir.
- **İlgili doküman:** `agent_notes/04-frontend-review.md` §3.5; `agent_notes/next-03-editorial-slice.md` §6–§7.

### C6-08 — 390 px mobil kabuk çalışıyor; fakat operasyonel erişim ve modal karar akışı NO-GO bırakıyor

- **Viewport:** 390×844, `#/isler/1`, `#/isler/6`, `Yeni iş`, `Durumu değiştir`
- **Yeniden üretim:** Mobil menüyü aç/kapat; hızlı gezinmeyi kullan; çoklu hizmetli detayda hizmet rail’ini incele; yeni iş dialogunu ve status dialogunu aç.
- **Beklenen:** Mobilde baş editör dosya/sürüm/review/teslim kararlarını tamamlayabilmeli; primary action, blocker ve kapı durumu görünür olmalı; dialog footer ve error sonraki adım olarak erişilebilir olmalı.
- **Gerçekleşen:** Menü, hızlı gezinme ve dialog semantics çalışıyor. Yeni iş modalı içerik yüksek olduğu için ilk viewport’ta alt eylemler görünmüyor; iç scroll ile erişilebilir, ancak service scope/reviewer/dependency alanları zaten yok. Detayda dört service card iki kolon halinde ve sekmeler yatay kaydırılıyor; dosya/review/teslim route’u bulunmadığından mobilde de zincirin ilerleyeceği sonraki adım yok. Status dialog beş serbest durum sunuyor; mobilde transition blocker veya review prerequisite göstermiyor.
- **Önem:** **NO-GO / High** — mobil kabuk erişilebilir olsa da editoryal teslim/review işi mobilde tamamlanamaz.
- **Düzeltme:** Mobilde service/task/quality/review/teslimi tek kolon karar kartlarına dönüştür; sabit alt eylem çubuğu `next allowed action` ve blocker’ı göstersin. Dialoglarda scroll konumu, footer erişimi, validation error focus ve selected service summary görünür olsun.
- **Kabul testi:** 390 px’de bir review başlatma, quality maddesi tamamlama, revision açma veya delivery readiness kontrolü baştan sona yapılır; hiçbir kritik eylem yalnız yatay scroll/viewport dışı footer’a bağlı kalmaz.
- **İlgili doküman:** `agent_notes/04-frontend-review.md` §6–§7 ve backlog M-04; `agent_notes/next-03-editorial-slice.md` §6–§7.

### C6-09 — Audit ve değişmez geçmiş kapısı yok; “Son hareket” güvenlik kanıtı değil

- **Route:** `#/isler/6` → status, hizmet ekleme veya özel not → `Geçmiş`
- **Yeniden üretim:** Ömer’in işinde status değiştir, hizmet ekle veya özel not kaydet; `Geçmiş` sekmesine dön.
- **Beklenen:** Her command `audit_event` ile actor/effective actor, resource, before/after, allowed/denied, reason, version, correlation ID ve audit ID üretmeli. User activity, security audit’in yerine geçmemeli.
- **Gerçekleşen:** Eylemler `state.activities.unshift()` ile “Az önce” metni ekliyor; `Geçmiş` üç genel fixture hareketi gösteriyor. Dosya preview/download, quality, review, delivery, private note ve denial olayları için append-only kayıt görünmüyor.
- **Önem:** **NO-GO / High** — kalite kararı ve hassas erişim sonradan denetlenemez.
- **Düzeltme:** `ActivityTimeline` ve `AuditTimeline` ayır; command sonucu audit ID + etag döndürsün. Audit yazılamıyorsa mutation başarı mesajı verme.
- **Kabul testi:** Her geçerli ve reddedilen eylem tek ilgili audit event üretir; proje geçmişi yalnız target scope’u gösterir; app rolü audit’i update/delete edemez.
- **İlgili doküman:** `backend/001_core.sql` `audit_event`; `backend/POLICY-SPEC.md` §1 ve §5; `agent_notes/05-quality-security-plan.md` §2.6.

## NO-GO kapıları

| Kapı | Durum | Gerekçe |
|---|---|---|
| Kimlik/workspace/safe projection | **NO-GO** | Local owner kontrolü policy kararının yerine geçiyor; role/dataClass/grant yok |
| Çoklu hizmet → operation → task | **NO-GO** | Hizmetler string/faz etiketi; görevler service/operation’a bağlı değil |
| Dosya sürümü ve scan | **NO-GO** | FileVersion UI’da yok; review/delivery sürüm seçemiyor |
| Quality checklist | **NO-GO** | Tek checkbox; zorunlu madde/kanıt/checked-by yok |
| Bağımsız review / SoD | **NO-GO** | Reviewer alanı/kararı yok; “Kontrolde” serbest status |
| Revizyon | **NO-GO** | RevisionRound yok; changes requested ile yeni tur kurulamaz |
| Teslim | **NO-GO** | DeliveryEvent, alıcı, kanal, gönderilen sürüm ve kabul yok |
| Status command | **NO-GO** | Entity ayrımı, transition guard, reason, etag ve audit yok |
| Audit | **NO-GO** | Local activity, append-only audit değil |
| 1440 görsel düzen | Koşullu geçer | Yerleşim okunabilir; karar verisi eksik olduğu için release kapısını geçmez |
| 390 mobil kabuk | Koşullu geçer | Menü/dialog erişilebilir; kritik operasyon zinciri mobilde yok |

## Doğrulama sınırı

- Tarayıcı retest’i mevcut fixture/UI üzerinde yapıldı; 1440×900 ve 390×844 viewport’ları emüle edildi. Ekran yapısı snapshot ve mobil dialog screenshot’ıyla kontrol edildi.
- `backend/001_core.sql` migration taslağı ve `backend/POLICY-SPEC.md` statik olarak karşılaştırıldı. Canlı API/route handler, PostgreSQL policy enforcement, storage scan, signed URL, audit writer, delivery provider ve integration test çalıştırılmadı.
- Bu nedenle server-side ret “çalışıyor” sonucu verilemez; UI’nin güvenlik metnini veya disabled state’ini enforcement kanıtı saymadım.

## Son karar

**Cycle 6: NO-GO.** Masaüstü ve mobil kabuk prototip olarak gezilebilir; ancak baş editör/reviewer’ın yayın veya teslim kararı verebilmesi için FileVersion → QualityCheck → Review → RevisionRound → DeliveryEvent zinciri, entity bazlı status command’ları, default-deny safe projection ve append-only audit tamamlanmalıdır. Bu kapılar geçmeden görsel düzenin veya modal erişilebilirliğinin kabul edilmesi güvenli değildir.
