# Cycle 7.02 — Atölye/takvim pure domain denetimi

**Kapsam:** Yalnız `backend/src/workshop-policy.ts`, `backend/tests/workshop-policy.test.mjs` ve `backend/WORKSHOP-DOMAIN-CONTRACT.md` üzerinde çalışıldı. Bu rapor `backend/WORKSHOP-DOMAIN-CONTRACT.md` ile birlikte okunmalıdır.

## Sonuç

Pure domain dilimi **PASS**. TypeScript typecheck geçti; toplam test sonucu **27 test / 26 pass / 0 fail / 1 skip**. Skip, `EDITORBAKIS_DATABASE_URL` olmadığı için gerçek PostgreSQL release gate’idir. Bu sonuç Postgres, Route Handler, OIDC veya production hazır olduğu anlamına gelmez; workshop release kararı **BLOCKED / NO-GO** olarak kalır.

## Düzeltilen ve kilitlenen davranışlar

- `ConsentSummaryProjection` ve `projectConsentSummary` tek kanonik tanıma indirildi.
- Consent summary politikası netleştirildi: cohort owner veya süresi geçmemiş `read_student_sensitive` grant sahibi okuyabilir; workspace üyesi olup grant’i olmayan aktör `WORKSHOP_GRANT_REQUIRED`, workspace dışı aktör `WORKSPACE_MEMBERSHIP_REQUIRED` alır.
- Owner/detail projection’a recording consent state eklendi; takım projection’ında öğrenci adı/ID, guardian ref, yoklama, ödev, geri bildirim, consent evidence veya özel metin bulunmuyor.
- Session, student, attendance, homework, feedback, consent ve weekly-plan sorgu/projection zincirlerine workspace/cohort parent scope kontrolleri eklendi. Feedback güncellemesinde başka homework/student kaydının feedback ID’si kabul edilmiyor.
- Attendance correction reason runtime doğrulamasına alındı; optimistic version conflict korunuyor.
- Homework submission için başlangıç ve ilerleme geçişleri sınırlandı; `feedback_ready` reviewed state’ine taşınıyor; yanlış geçiş state’i değiştirmeden reddediliyor.
- Haftalık kapanış; aktif session/student attendance, homework ve student-visible feedback kanıtlarını aynı workspace/cohort zincirinde kontrol ediyor. Eksik kanıt varken kapanış yok.
- Timezone yalnız geçerli IANA değerleri veya `UTC`; offset-only timezone reddediliyor. ISO timestamp timezone offset/Z içermeli ve cohort tarih aralığında olmalı.
- Half-open overlap korunuyor: `[start,end)` bitişe temas eden event ile çakışmıyor; aynı owner’ın workshop/private work/meeting/delivery event’leri çatışma kaynağı.
- `only_this_session` yalnız seçilen session’ı; `this_and_following` aynı `seriesId` içindeki seçilen ve sonraki tamamlanmamış session’ları taşıyor. Workshop calendar event’i dışında bağlı event mutasyona uğramıyor.
- Calendar entry audit’i ve session audit’i aynı pure-domain atomic scope içinde yazılıyor.
- Audit yazımı hata verirse attendance ve reschedule mutation’ları, calendar event değişimleri, audit listesi ve ID sayacı rollback oluyor.
- Eski entegrasyon adını korumak için `isEditorialWorkshopResource`, kanonik `isWorkshopResource` fonksiyonuna alias olarak bırakıldı.

## Test kapsamı

- Owner detail/team redaction ve başka workspace görünmezliği.
- Owner-only student-sensitive okuma, aktif grant, expired grant ve grant mutation sınırı.
- Guardian ref’in projection’a taşınmaması; consent summary owner/grant yolu.
- Attendance create/correction, safe denial ve stale version.
- Homework submission, feedback visibility ayrımı ve `guardian_visible` reddi.
- Weekly close: attendance/homework/student-visible feedback kapıları.
- Half-open adjacency ve private meeting conflict.
- Geçersiz IANA, offset-only timezone, missing scope, stale version ve cohort range.
- `only_this_session` / `this_and_following` seri davranışı.
- Audit failure rollback: attendance ve reschedule/calendar event state’i.

## Doğrulama

```text
npm run typecheck  PASS
npm test          26 pass, 0 fail, 1 skip
```

Skip edilen PostgreSQL testi gerçek DB URL’si bulunmadığı için çalışmadı. Pure domain tamamlanmış olsa da Route Handler/API, gerçek PostgreSQL transaction/lock, RLS, migration/rollback, OIDC ve negatif integration testleri ayrıca tamamlanmadan canlı workshop verisi açılmamalıdır.
