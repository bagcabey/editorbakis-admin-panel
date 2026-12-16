# Cycle 6–03 — Workshop domain slice raporu

## Yapılan

- Yeni pure TypeScript domain modülü: `backend/src/workshop-policy.ts`
- Yeni sentetik domain testleri: `backend/tests/workshop-policy.test.mjs`
- Uygulama sınırı ve BLOCKED kapıları: `backend/WORKSHOP-DOMAIN-CONTRACT.md`

Uygulanan davranışlar:

- Cohort owner ayrıntısı; lead/admin/ordinary editor safe summary.
- Student-sensitive projection ve mutation için owner veya süreli explicit grant.
- Attendance, homework, student-visible/editor-private feedback ve weekly-plan close.
- Half-open private event conflict kontrolü.
- IANA timezone, version conflict ve iki reschedule kapsamı.
- Audit event ve audit hatasında atomic rollback.
- Editorial workshop resource’larının ayrı tutulması için domain sınırı.

## Doğrulama

- `npm run build` başarılı.
- `npm test`: **24 geçti / 0 başarısız / 1 skip**.
- Skip edilen test, `EDITORBAKIS_DATABASE_URL` yokluğu nedeniyle PostgreSQL migration/audit integration testidir; canlı kanıt sayılmaz.
- DB/API entegrasyonu yapılmadı ve yapılmış gibi sunulmuyor.

## BLOCKED

- PostgreSQL migration, Route Handler, OIDC, gerçek repository transaction ve DB-level policy bağlanmadı.
- Editorial endpoint’in workshop namespace’ine hiç join yapmadığı gerçek integration kanıtı yok.
- SQL’deki Enrollment/Guardian, calendar domain-link ve DB overlap kısıtları sonraki kapılardır.
- Consent evidence, recording share, guardian messaging ve retention worker bu dilimin dışındadır.

Saf domain testleri geçse bile release hükmü: **WORKSHOP DOMAIN PRODUCTION TRANSITION BLOCKED / NO-GO**.
