# İlk uygulanabilir Atölye dikey dilimi

**Kaynak:** agent_notes/tester-02-atolye.md — AT-01…AT-09  
**Amaç:** Bir kohort sahibinin tek bir haftayı güvenli biçimde planlayıp yürütmesi; başka editörün aynı alanı yalnız redakte özet olarak görmesi.

## 1. Dilimin sınırı

İlk dilim şu kapalı döngüyü tamamlar:

```
Atölyelerim
  → kendi kohortum
    → 4. hafta
      → oturum
        → yoklama
        → ödev/teslim
        → öğrenciye açık geri bildirim + editöre özel not
        → haftayı kapat

Takvim → aynı oturum → yalnız bu oturum / bu ve sonraki oturumlar → çakışma + saat dilimi + audit
```

Bu dilimde yapılmayacaklar:

- 12 haftalık program şablonu editörü ve sürümleme
- veliye mesaj gönderme veya kayıt/video paylaşma
- dosya yükleme ve teslim dosyası yönetimi
- tam ay görünümü, sürükle-bırak takvim ve bildirim merkezi
- rıza kanıtının değiştirilmesi; yalnız güvenli durum özeti ve kayıt paylaşım kapısı

Kapsam dışı bir kontrol arayüzde görünmemeli. Ay görünümü henüz yoksa “Ay” düğmesi sahte şekilde bırakılmamalı; hafta ve liste görünümüyle sınırlı takvim gösterilmeli.

## 2. Route sözleşmesi

| Rota | Amaç | Yetki | Başarı durumu |
|---|---|---|---|
| /atolyeler | Benim Atölyelerim, açık aksiyon kuyruğu ve kohort kartları | Her üye; ayrıntı veri projeksiyonu role göre | Kullanıcı aktif kimliğine göre kendi/ekip görünümünü görür |
| /atolyeler/kohortlar/:cohortId | Kohort özeti, sahiplik, bu haftanın planı ve oturumları | Sahip: ayrıntı; diğerleri: redakte özet | Geçerli ID’de kohort açılır; yetkisiz ID’de güvenli erişim ekranı gelir |
| /atolyeler/kohortlar/:cohortId/haftalar/:weekId | Haftalık plan ve açık aksiyonlar | Sahip: düzenle; diğerleri: yalnız güvenli özet | Plan/oturum/ödev kuyruğu tek hafta bağlamında görünür |
| /atolyeler/oturumlar/:sessionId | Oturum öncesi/sırası/sonrası çalışma alanı | Kohort sahibi | Yoklama, ödev, geri bildirim ve kapanış kaydedilir |
| /takvim | Sahibin hafta/liste görünümü ve ekip meşguliyet özeti | Sahip: kendi oturumu; diğerleri: redakte | Oturum açılır; reschedule kapsamı seçilerek kaydedilir |
| /atolyeler/kohortlar/:cohortId/izinler | Rıza/saklama kapısı özeti | Sahip: sınırlı ayrıntı; diğerleri: erişemez | Kayıt paylaşım izni ve saklama tarihi net görünür |

Geçersiz veya yetkisiz rota çalışma masasına sessizce düşmemeli. Kullanıcıya güvenli bir genel mesaj gösterilmeli: “Bu atölye ayrıntısı bu çalışma alanında kullanılamıyor.” Bu mesaj kaydın var/yok ayrımını açığa çıkarmamalı.

## 3. State sözleşmesi

State tek bir sabit Zeynep verisine bağlanmamalı; bütün ayrıntı viewer ve yetki projeksiyonundan türemeli.

```ts
type Viewer = {
  id: 'zeynep' | 'ali' | 'omer';
  role: 'editor' | 'admin';
  defaultScope: 'mine' | 'team';
};

type WorkshopState = {
  viewer: Viewer;
  calendarView: 'week' | 'list';
  scope: 'mine' | 'team';
  selectedCohortId?: string;
  selectedWeekId?: string;
  selectedSessionId?: string;
  cohorts: Cohort[];
  weeks: WeekPlan[];
  sessions: Session[];
  students: Student[];
  attendance: Attendance[];
  assignments: Assignment[];
  submissions: Submission[];
  feedback: Feedback[];
  consentSummaries: ConsentSummary[];
  auditEvents: AuditEvent[];
};
```

Minimum alan sözleşmeleri:

```ts
type Cohort = {
  id: string;
  ownerId: string;
  kind: 'child' | 'adult' | 'one_to_one';
  title: string;
  ageBand?: '8-11' | '12-15';
  timezone: 'Europe/Istanbul';
  capacity: number;
  enrolledCount: number;
  visibility: 'owner_detail' | 'team_summary';
};

type WeekPlan = {
  id: string;
  cohortId: string;
  number: number;
  title: string;
  status: 'planned' | 'ready' | 'in_progress' | 'closed';
  assignmentDueAt?: string;
};

type Session = {
  id: string;
  cohortId: string;
  weekId: string;
  recurrenceGroupId: string;
  startsAtUtc: string;
  timezone: string;
  durationMinutes: number;
  status: 'scheduled' | 'started' | 'closed' | 'rescheduled';
  meetingLink?: string;
};

type Student = {
  id: string;
  cohortId: string;
  displayName: string;
  dataClass: 'child_participant';
  guardianRef: string;
};

type Attendance = {
  sessionId: string;
  studentId: string;
  status: 'pending' | 'present' | 'late' | 'excused' | 'absent';
  note?: string;
};

type Assignment = {
  weekId: string;
  studentId: string;
  title: string;
  dueAt: string;
  status: 'assigned' | 'submitted' | 'reviewed' | 'excused';
};

type Feedback = {
  weekId: string;
  studentId: string;
  studentVisibleText: string;
  privateEditorNote?: string;
  status: 'draft' | 'ready';
};
```

State invariants:

1. startsAtUtc gerçek zamanın kanonik değeridir; arayüz timezone ile yerel saat üretir.
2. Oturumu taşımak, rescheduleScope seçilmeden kaydedilemez: this_session veya this_and_following.
3. Aynı editör, öğrenci veya kohort için çakışma kaydetmeyi engeller.
4. privateEditorNote ekip özeti veya öğrenciye açık geri bildirim projeksiyonuna karışmaz.
5. guardianRef yalnız rıza özetiyle ilişkilidir; ham veli iletişim bilgisi bu dilime girmez.
6. Sayaçlar sabit metin değil state türevidir: açık yoklama + bekleyen teslim + bekleyen geri bildirim.
7. Her düzenleme aktör, önceki/yeni değer, zaman, kapsam ve gerekçe ile audit’e yazılır.

## 4. Component sözleşmesi

### Sayfa ve kapsam

- WorkshopHome: viewer, scope, actionQueue ve cohorts alır; görünüm değişimi veri erişimini genişletemez.
- ScopeBar: aktif kullanıcı, rol ve mine/team kapsamını açıkça gösterir.
- ActionQueue: her satırı hafta/oturum deep-link’ine bağlar; açıklamasız sabit sayaç kabul etmez.
- CohortCard: sahip görünümünde ayrıntıya, ekip görünümünde güvenli özete gider; öğrenci satırlarını ekipte hiç render etmez.
- WeekPlanCard: hedef, oturum ve açık aksiyonları gösterir; haftalık rotayı açar.

### Oturum ve takvim

- CalendarShell: bu dilimde week ve list görünümü sağlar; ham Session değil SessionProjection alır.
- SessionCard: yerel saat + IANA saat dilimi, süre, güvenli kohort etiketi ve durumu gösterir.
- SessionDetail: ders öncesi/sırası/sonrası akışını taşır; yetkisiz kullanıcıya RedactedSessionSummary verir.
- AttendanceGrid: öğrenci bazlı yoklamayı kaydeder; eksik durum varken kapanış uyarısı verir.
- HomeworkBoard: haftalık ödevi, teslimi ve inceleme durumunu günceller.
- FeedbackEditor: öğrenciye açık metin ile özel editör notunu iki ayrı alanda tutar.
- RescheduleDialog: başlangıç/bitiş, saat dilimi, çakışma sonucu ve kapsam seçimini zorunlu kılar.
- TimezoneBadge: 18:00 Europe/Istanbul ve gerekiyorsa izleyenin yerel saatini gösterir.
- ConsentGate: yalnız recordingShareAllowed gibi ihtiyaç kadar durum özeti verir; izin yoksa link üretmez.
- AuditTimeline: reschedule, yoklama kesinleştirme ve hafta kapatma olaylarını gösterir; özel not metnini ekip özetine taşımaz.

## 5. Hassas veri ve redaksiyon

Veri erişimi viewer.id + role + cohort.ownerId + dataClass + action birleşimiyle belirlenir. UI’da buton gizlemek güvenlik kontrolü değildir.

**Sahip ayrıntısı:** kendi kohortunun öğrenci görünen adları, yoklama, ödev durumu, öğrenciye açık geri bildirim, özel operasyon notu, rıza/saklama özeti ve izin uygunsa toplantı linki.

**Ekip özeti:** güvenli kohort etiketi, gün/saat aralığı, süre, kapasite ve meşguliyet durumu. Hiçbir öğrenci ID’si, ad/baş harf, yaş, yoklama, ödev metni, geri bildirim, özel not, veli ref’i, toplantı linki veya rıza kanıtı gönderilmez.

**Yetkisiz ayrıntı:** öğrenci/veli/özel not ekranı açılmaz. Redakte response içinde hassas alanlar null olarak gönderilmek yerine hiç gönderilmez; DOM’da gizlenmiş hassas veri bulunmaz.

**Çocuk ve veli:** mock’ta gerçek kişi bilgisi kullanılmaz; Deniz A. ve Ela K. gibi sentetik adlar, guardian-demo-01 gibi opak ref kullanılır. Veli adı, telefon, e-posta, adres ve serbest özel not bu dilimin state’ine giremez. Rıza durumu valid/missing/withdrawn ve retainUntil ile özetlenir.

## 6. Mock veri ihtiyacı

### Kullanıcılar

| ID | Görünen ad | Rol | Beklenen varsayılan |
|---|---|---|---|
| zeynep | Zeynep Kaya | Editör | mine; çocuk kohortu sahibi |
| ali | Ali Demir | Editör | team; Zeynep’in kohortunda ayrıntı yok |
| omer | Ömer B. | Yönetici | team; otomatik öğrenci ayrıntısı yok |

### Kohortlar ve oturumlar

- cohort-child-winter-2026: “Çarşamba grubu”, çocuk 8–11, sahibi zeynep, kapasite 5, kayıtlı 4, Europe/Istanbul.
- cohort-adult-selin-2026: “Yetişkin yazı çalışması”, yetişkin/birebir, sahibi zeynep, cuma 15:00; çakışma testi için.
- week-child-04: “Karakterin isteği”, in_progress.
- session-child-week-04: 16 Aralık 2026 18:00–19:30 Europe/Istanbul; UTC 2026-12-16T15:00:00Z; series-child-winter-2026.
- Sonraki iki çocuk oturumu, this_and_following erteleme testi için sentetik kayıt.
- Çakışma için cuma 15:00’te session-adult-selin-05 bulunur; mesaj öğrenci adı veya özel not göstermeden üretilebilir.

### Öğrenciler ve haftalık kayıtlar

- student-deniz, student-ela, student-arda, student-nil; görünen adlar yalnız sahip projeksiyonunda.
- Yoklama: Deniz present, Ela pending, Arda excused, Nil present.
- Ödev: Deniz reviewed, Ela submitted, Arda excused, Nil assigned.
- Geri bildirim: Deniz ready, Ela draft, diğerleri açık aksiyon.
- Her öğrenciye guardian-demo-* ref; gerçek iletişim alanı yok.
- Rıza özeti: Deniz/Ela valid, Arda missing, Nil withdrawn; kayıt paylaşımı otomatik açılamaz.
- Saklama için geçmiş ve yaklaşan retainUntil fixture’ları.

### Audit fixture’ları

- yalnız bu hafta ertelendi
- bu ve sonraki oturumlar ertelendi
- yoklama kesinleştirildi
- öğrenciye açık geri bildirim hazırlandı
- özel not kaydedildi; ekip görünümünde metin sızmadı
- yetkisiz kullanıcı öğrenci rotasında güvenli erişim ekranı aldı

## 7. Kabul senaryoları

### AS-01 — Sahip kohortu açar ve aksiyon kuyruğundan ilerler

```gherkin
Given viewer is "zeynep"
And cohort "cohort-child-winter-2026" is owned by "zeynep"
When the viewer opens /atolyeler
Then "Çarşamba grubu" is visible with a real link
And pending attendance, homework and feedback counts are derived from state
When the viewer opens the cohort and week 4
Then the URL contains the cohort and week IDs
And the session card opens /atolyeler/oturumlar/session-child-week-04
```

### AS-02 — Yoklama, ödev ve geri bildirim tek haftayı kapatır

```gherkin
Given the viewer is the cohort owner on session-child-week-04
When the viewer marks each student's attendance
And assigns or confirms the weekly homework
And saves student-visible feedback separately from a private editor note
Then the corresponding records persist
And the private note is not present in student-visible feedback
When all required actions are complete
Then week 4 changes to "closed" and action counts update
```

### AS-03 — Ekip özeti öğrenci verisini taşımaz

```gherkin
Given viewer is "ali" or "omer"
When the viewer opens /atolyeler in team scope
Then the child cohort is represented by a safe label, time and capacity summary
And no student name, student ID, guardianRef, attendance, homework, feedback or private note is rendered
When the viewer opens the owner-only session URL
Then a safe access screen is returned
```

### AS-04 — Kimlik “benim” görünümünü belirler

```gherkin
Given the active viewer is "omer"
When the viewer opens /takvim
Then the page does not say "Zeynep Kaya'nın kendi takvimi"
And the default scope is the viewer's permitted scope
When the active viewer changes to "zeynep"
Then owner detail and student actions become available only for Zeynep's cohort
```

### AS-05 — Oturum erteleme kapsamı ve çakışma

```gherkin
Given session-child-week-04 starts at 18:00 Europe/Istanbul
When the owner chooses a new time
Then the UI shows local time, IANA timezone and UTC instant
And Save is disabled until "only this session" or "this and following" is selected
When the new time overlaps session-adult-selin-05
Then saving is blocked without private student data in the message
When the owner selects "only this session"
Then only week 4 moves and an audit event is created
When the owner selects "this and following"
Then week 4 and later sessions move while earlier sessions remain unchanged
```

### AS-06 — Rıza kapısı kayıt/link sızıntısını önler

```gherkin
Given the cohort has missing or withdrawn recording consent
When the owner opens the session
Then the consent gate explains that recording/share is unavailable
And no meeting recording or share link is rendered
When the owner closes the week
Then consent status and retainUntil remain visible in owner audit context
```

### AS-07 — Derin bağlantı ve hata davranışı

```gherkin
Given a valid, invalid, and unauthorized cohort URL
When each URL is opened directly
Then valid returns the cohort screen
And invalid/unauthorized returns the safe access/not-found screen
And none silently renders the dashboard
```

### AS-08 — Ekip projeksiyonunda hassas metin hiç üretilmez

```gherkin
Given a private editor note exists for student-deniz
When the team calendar and team cohort summary are rendered
Then the note text, student name and student ID are absent from response, DOM and accessibility tree
And the owner view can still read the note
```

## 8. Uygulama sırası ve bitiş kapısı

1. viewer + permission projection + route guard; sabit Zeynep verisini kaldır.
2. Cohort → week → session rotalarını ve gerçek deep-link’leri kur.
3. Haftalık aksiyon kuyruğu, yoklama, ödev ve iki kanallı geri bildirim state’ini bağla.
4. Takvim hafta/liste görünümü, saat dilimi, çakışma ve reschedule kapsamını ekle.
5. Team projection ve consent gate’i ekle; hassas alanları response seviyesinde kes.
6. AS-01…AS-08’i owner ve team/admin fixture’larıyla çalıştır; DOM/a11y ve response içinde hassas alan araması yap.

İlk dilim ancak şu koşullarda kabul edilir:

- AT-01, AT-02, AT-03, AT-04 ve AT-05’in kritik akışları tamamlanmış.
- AT-06 ve AT-08 için ekip görünümünde hassas veri yokluğu testle kanıtlanmış.
- AT-07’de hiçbir bilinmeyen rota sessizce çalışma masasına düşmüyor.
- Takvimde çalışan düğmelerin her biri state değiştiriyor; çalışmayan kapsam arayüzden çıkarılmış.
- Bir editör, sentetik çocuk kohortunun tek haftasını baştan sona yönetip haftayı kapatabiliyor; diğer editör aynı kohortu yalnız redakte özet olarak görebiliyor.

