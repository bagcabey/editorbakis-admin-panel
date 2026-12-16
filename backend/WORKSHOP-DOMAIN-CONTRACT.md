# Workshop Domain Slice — Pure Domain Contract

**Durum:** İlk saf domain dilimi. DB, Route Handler, OIDC ve PostgreSQL entegrasyonu değildir.  
**Uygulama:** `src/workshop-policy.ts`  
**Test:** `tests/workshop-policy.test.mjs`

## Kapsam

Bu dilim yalnızca sentetik domain state üzerinde policy, projection, mutation ve hata kararlarını uygular:

- Cohort sahibi ayrıntısı; lead/admin ve ordinary editor için güvenli takım özeti.
- Owner veya aktif, süreli grant ile student-sensitive okuma/yazma.
- Attendance, homework submission, student-visible/editor-private feedback ve weekly-plan close.
- Private work/workshop/meeting/delivery event’leriyle half-open takvim çakışması.
- IANA timezone doğrulaması, optimistic version conflict ve `only_this_session` / `this_and_following` reschedule.
- Audit event üretimi ve audit yazma hatasında atomic rollback.

## Policy kararı

Policy şu sırayla çalışır:

```text
active actor → workspace membership → cohort scope
→ owner veya açık, süresi geçmemiş grant → action/field
→ version/state/consent gate
```

Owner kendi cohort’unda ayrıntılı student projection ve mutation alır. Diğer üyeler yalnız `safeLabel`, program türü, kapasite, zaman, durum ve busy özeti görür. Lead/admin rolü tek başına öğrenci/veli/attendance/homework/feedback/consent ayrıntısı açmaz; açık, süresi geçmemiş action grant gerekir. Consent summary de aynı güvenli kuralı izler: owner veya `read_student_sensitive` grant sahibi okuyabilir; grant olmayan üye `WORKSHOP_GRANT_REQUIRED`, workspace üyesi olmayan aktör `WORKSPACE_MEMBERSHIP_REQUIRED` alır. Ordinary editor mutation yapamaz.

Private projection ham `guardianRef`, consent evidence, recording link veya dosya URL’si taşımaz. Feedback visibility yalnız `student_visible` ve `editor_private` olabilir; guardian/public/open-source visibility reddedilir.

## Takvim

Çakışma half-open aralıkla hesaplanır:

```text
[startA, endA) ∩ [startB, endB) ≠ ∅
iff startA < endB && startB < endA
```

Bu nedenle bitişe temas eden bir sonraki event çakışma değildir. Aynı owner’ın private `work`, `workshop`, `meeting` ve `delivery` event’leri çakışma kaynağıdır. Reschedule scope belirtilmeden yazma yapılamaz. `this_and_following`, seçilen ve sonraki aynı seri oturumlarını taşır; completed/cancelled geçmişi değiştirmez.

## Editorial izolasyonu

Bu saf modül workshop kararlarını taşır; editorial task endpoint’ine join veya otomatik bağ içermez. Editorial endpoint’in workshop namespace’ine hiç katılmaması ve yalnız redakte projection üretmesi ayrı release gate olarak kalır. Bu dosyada DB/API entegrasyonu uygulanmış kabul edilmez.

## BLOCKED kapıları

- PostgreSQL migration/rollback ve gerçek repository transaction uygulanmadı.
- Route Handler, OIDC session ve DB-level authorization bağlanmadı.
- SQL’deki `Enrollment/Guardian` model eksikliği, calendar domain-link tutarlılığı ve DB overlap constraint’i çözülmedi.
- Consent evidence mutation, recording share, guardian messaging ve retention worker kapsam dışıdır.
- Gerçek öğrenci/veli verisi kullanılamaz; yalnız sentetik fixture geçerlidir.

Bu nedenle saf domain testleri geçse bile workshop production release kararı **BLOCKED / NO-GO** kalır.
