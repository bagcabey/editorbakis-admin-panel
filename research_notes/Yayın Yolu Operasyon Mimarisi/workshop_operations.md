# Workshop operational model

Research date: 16 December 2026. Public facts are labelled **Public fact**; proposed internal-system decisions are labelled **Recommended architecture**. The existing local research is used as background and is cited where it supplies already-established Editör Bakış operating context: [DERIN-ARASTIRMA-RAPORU.md](../../DERIN-ARASTIRMA-RAPORU.md).

## Publicly stated formats, audiences, durations, group sizes, and channels

### Takeaway

Editör Bakış currently presents three education products: an adult small-group creative-writing workshop, a one-to-one writing course, and a children’s writing workshop split into two age bands. The public operating pattern is a fixed 12-week path with recurring Zoom sessions, weekly writing work, and WhatsApp-based coordination; the children’s path adds guardian communication, optional camera use, separate consent choices, and an educational observation report.

### Cited Findings

- **Public fact:** The public workshop overview lists three formats: a creative-writing workshop, a one-to-one private writing lesson, and a children’s writing workshop. The adult group and children’s group are listed as 12 weeks, once per week, 90 minutes, on Zoom, with a maximum of five participants; the one-to-one course is 12 weeks, once per week, 60 minutes, on Zoom, for one person. [Official workshop overview](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/)

- **Public fact:** The adult group is described as serving adults who want to work regularly on a story, novel, essay, or nonfiction text. It has a 12-week curriculum, weekly writing homework, a same-day/same-time rhythm for the cohort, and example evening slots of 19:00–20:30 and 21:00–22:30. Each evening slot is treated as a separate group; once a group reaches five people, a new applicant is placed in the next available session rather than being rejected. [Adult group workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/)

- **Public fact:** The adult group session is described as 5 minutes of opening/questions, 25 minutes of explanation with examples, 10 minutes of shared reading, 15 minutes of live writing, 30 minutes of editor commentary, and 5 minutes of closing. The public page also says that texts produced in the session are read together on screen and that questions can be sent by WhatsApp between lessons. [Adult group workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/)

- **Public fact:** The adult group page lists a current price of 8,000 TL per participant and says that theory documents and the reading collection are included without a separate charge. These are commercial terms, not stable data-model constants. [Adult group workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/)

- **Public fact:** For missed adult-group lessons, the public rule is that each lesson recording is uploaded to YouTube as an unlisted, password-protected recording and shared only with participants of that group. The page does not state the same recording rule for the one-to-one course. [Adult group workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/)

- **Public fact:** The one-to-one course starts by selecting a personal goal—such as a story file, a novel opening, an essay, or general writing skill—and then chooses topics from the 12-topic curriculum according to that goal and the submitted text. The participant may send up to 3,000 words before each lesson; a weekly writing assignment is given and reviewed in the following lesson. [One-to-one writing course](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/birebir-yazarlik-dersi/)

- **Public fact:** The one-to-one page lists 18,000 TL for upfront payment or 20,000 TL split across two six-week payments. The public page says the day and time are agreed through WhatsApp. [One-to-one writing course](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/birebir-yazarlik-dersi/)

- **Public fact:** The children’s program has two separate age bands, 8–11 and 12–15. Both are described as 12 weeks, once per week, 90 minutes, on Zoom, with a maximum of five children. The preferred timing is weekend daytime or early weekday evening, selected with the guardian through WhatsApp. [Children’s workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/)

- **Public fact:** The children’s page says the camera may remain off, communication is only with the guardian, missed-lesson recordings are shared only with the same group, and the course is an educational writing activity rather than a clinical evaluation or diagnosis. At week 12, the guardian receives a written educational observation report covering writing skills, expression and emotion, in-class attitude, a week-1/week-12 comparison, home-support suggestions, and a reading list; an optional 15-minute follow-up call is offered. [Children’s workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/)

- **Public fact:** The children’s page lists a current price of 8,000 TL per child. The page does not state a certificate, minimum attendance threshold, make-up lesson policy, or completion rule. [Children’s workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/)

- **Public fact:** The public site names Meliha Hemedan as the instructor for the workshop, children’s workshop, and one-to-one course. It does not publicly document a multi-editor teaching roster, substitute-teacher policy, or cross-editor workshop permissions. [Official workshop overview](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/); [Children’s workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/); [One-to-one writing course](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/birebir-yazarlik-dersi/)

- **Public fact:** The public site’s current workshop pages are online/Zoom pages. I found no public workshop statement establishing an in-person workshop channel, a public start-date calendar, or a public attendance/completion policy. This is a research gap, not evidence that in-person delivery or such policies never occur.

### Inferences

- **Recommended architecture:** Treat the public products as versioned `ProgramTemplate` records rather than hard-coded screens. A template should hold format, audience/age band, default duration, default session length, maximum group size, channel, curriculum version, homework policy, and price/version metadata. This follows the same structural product differences shown by the adult group, one-to-one, and child pages, while keeping changing commercial terms out of the core attendance model. [Adult group workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/); [Children’s workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/); [One-to-one writing course](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/birebir-yazarlik-dersi/)

- **Recommended architecture:** A `Cohort` should be the concrete run of a program for a fixed group, owner editor, day/time, timezone, start date, end date, channel, and roster. An adult group cohort normally has up to five students and 12 planned weekly sessions; a one-to-one enrollment can use the same program machinery with a cohort size of one and individualized weekly-plan overrides. This is an architectural generalization, not a public claim that the website already uses these terms.

- **Recommended architecture:** Keep three different concepts separate: a weekly plan is the content/learning plan for week N; a session is the scheduled delivery instance; attendance is the student’s participation record for that session. The public pages support this split because they describe a fixed 12-week curriculum, recurring live lessons, and weekly work, while the one-to-one course selects topics according to the student’s actual text. [Adult group workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/); [One-to-one writing course](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/birebir-yazarlik-dersi/)

- **Recommended architecture:** Store a `completion_status` and the underlying attendance/homework evidence, but do not invent an automatic pass threshold or certificate rule until Editör Bakış defines one. The public pages describe a 12-week endpoint and a week-12 report for children, but not a completion calculation. [Children’s workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/)

### Gaps

- The public sources do not establish whether every editor may own a workshop, whether a workshop may have co-teachers, how replacements are authorized, or whether the current single-instructor presentation is only a marketing simplification.
- The public sources do not establish an attendance status vocabulary, a make-up policy, a completion threshold, certificates, or what happens when a student withdraws mid-cohort.
- The public sources do not establish whether the internal system should store full lesson recordings, only external links, or no recording for any format other than the stated missed-lesson sharing.
- The public sources do not establish an in-person workshop variant or a published schedule inventory.

## Relationship model and editor-owned workspace

### Takeaway

The safest internal model is a private, editor-owned workspace around a concrete cohort, with a shared program template and explicitly linked students. A guardian is a contact/consent relationship for a minor, not the student record itself; a session is an event instance, while plans, homework, feedback, attendance, and notes attach to the student and/or session with separate visibility.

### Cited Findings

- **Public fact:** The public team page describes an 11-person structure—one head editor and ten editors—for book-editing operations. It says files are assigned to an editor appropriate to the type and field, the working editor’s name is communicated in writing, and the head editor manages and audits the process. [Team and assignment page](https://www.xn--editrbak-q4a80d0p.com/ekibimiz/)

- **Public fact:** The same public team page states that a manuscript is read only by the assigned editor and the head editor, and not shared with third parties or AI systems. That statement is about manuscript/editing work; it does not explicitly define workshop-record access. [Team and assignment page](https://www.xn--editrbak-q4a80d0p.com/ekibimiz/); [Privacy and work security policy](https://www.xn--editrbak-q4a80d0p.com/gizlilik-politikasi/)

- **Public fact:** For children, the public flow is guardian-led: the guardian asks for information, WhatsApp communication is with the guardian, the guardian gives the relevant consent, and the guardian receives the end-of-program observation report. [Children’s workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/); [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)

- **Public fact:** The existing local research already identifies the workshop-specific entities as program, cohort/period, group, participant, guardian, session, attendance, homework, feedback, consent, observation report, and retention/destruction date. [DERIN-ARASTIRMA-RAPORU.md](../../DERIN-ARASTIRMA-RAPORU.md)

- **Public fact:** The public contact flow distinguishes an adult workshop applicant from a child applicant: for a child it asks for the child’s first name and age group, states that the application is made by the guardian, and says WhatsApp communication is conducted with the guardian. [Official contact/application page](https://www.xn--editrbak-q4a80d0p.com/iletisim/)

### Inferences

- **Recommended architecture — relationship map:**

  ```text
  Editor (owner)
    └── ProgramTemplate (shared definition, versioned)
          └── Cohort (one concrete run, fixed schedule and channel)
                ├── Enrollment (student ↔ cohort)
                │     ├── Student
                │     │     ├── HomeworkSubmission → Feedback
                │     │     ├── Attendance[per Session]
                │     │     ├── PrivateNote / ProgressNote
                │     │     └── ConsentRecord[per purpose, when relevant]
                │     └── GuardianLink[only when needed, especially minors]
                ├── Session[week 1..12] → CalendarEvent
                └── WeeklyPlan[week 1..12] → HomeworkAssignment
  ```

- **Recommended architecture:** `Editor` owns the workshop area; `ProgramTemplate` defines the educational product; `Cohort` owns the concrete roster and recurring calendar; `Enrollment` is the auditable join between a student and a cohort. This prevents a student from being duplicated merely because they attend several programs and prevents a program template from being confused with a particular run.

- **Recommended architecture:** Use `Student` for the learner in every format. Link a `Guardian` only when the learner is a minor or when a guardian is otherwise legally/operationally required. The guardian link should record relationship, communication channel, authorized actions, and relevant consent records; it should not replace the child’s own participation, attendance, homework, or feedback records. This preserves the public distinction between child participant and guardian contact. [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)

- **Recommended architecture:** Keep `WeeklyPlan` separate from `Session`. A plan stores week number, learning objective, topic, live activity, reading/materials, homework assignment, and due date. A session stores actual start/end time, channel/link, delivery status, attendance capture, recording-link status, and session notes. A one-to-one cohort may override a default plan without changing the shared program template. This is supported by the public distinction between the fixed group/child curricula and the individualized one-to-one topic selection. [Adult group workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/); [Children’s workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/); [One-to-one writing course](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/birebir-yazarlik-dersi/)

- **Recommended architecture — what the owning editor can view/edit:**
  - Own program instances and cohorts: format, cohort status, dates, recurring day/time, timezone, channel, meeting link, capacity, roster, and enrollment status.
  - Own sessions and weekly plans: create/reschedule/cancel sessions, revise the cohort’s plan, record what was delivered, and attach the approved recording link when recording is allowed.
  - Own student operations: attendance, homework receipt/status, feedback, progress notes, questions, and completion status.
  - Guardian operations for child cohorts: guardian contact details, communication log, consent status, report delivery status, and the optional follow-up meeting.
  - Private notes must be clearly separated from guardian-visible observation reports and from any student-visible feedback. The editor should not be able to publish a child’s text from a private note screen.

- **Recommended architecture — what other editors can view:**
  - Default deny for another editor’s student roster, guardian contacts, attendance details, homework text, private notes, observation notes, recordings, and consent evidence.
  - Shared program templates and approved curriculum versions may be visible to the team; this is educational content, not participant data.
  - A second editor or substitute receives access only through an explicit cohort assignment with a start/end time and an audit entry. The assignment should expose the minimum needed for delivery and should not silently grant access to all cohorts.
  - The head editor/admin may have supervisory access to cohort metadata and quality-control records because the public operating model places process management and quality control with the head editor; access to sensitive child notes should still be need-to-know and logged. [Team and assignment page](https://www.xn--editrbak-q4a80d0p.com/ekibimiz/)

- **Recommended architecture — learner and guardian views:** A student should see only their own schedule, weekly plan, homework, feedback, attendance summary, and approved materials. A guardian should see only the linked child’s schedule, attendance/participation summary, homework status, communications, and the guardian-facing report. Neither should see another participant’s personal data or private editor notes. This is a proposed internal permission model; the public site does not document a portal today.

- **Recommended architecture — calendar ownership:** A `ProgramTemplate` has no actual calendar events. The `Cohort` owns the recurring anchor schedule and channel; each `Session` owns the actual occurrence, status, meeting link, and optional recording link; `CalendarEvent` is the integration/display object. The owning editor can edit their cohort sessions, the head editor can override or reassign them, and other editors have read access only when assigned or when viewing an approved shared availability layer. Store timezone explicitly rather than deriving it from a user’s browser.

### Gaps

- Public sources do not state the internal permission matrix, whether all ten listed editors have teaching roles, or whether head-editor access to workshop-level child notes is required.
- Public sources do not state whether students/guardians will receive an internal portal, whether communications will remain in WhatsApp, or how Zoom/YouTube links will be provisioned and revoked.
- Public sources do not state how adult group text sharing is governed among participants. The children’s page gives a specific rule for public/open-source sharing, but the internal group-workshop rule for participant-to-participant visibility should be written explicitly.
- Public sources do not state whether an editor can own multiple simultaneous cohorts or whether calendar conflicts should block assignment.

## Privacy, consent, retention, and prototype scope

### Takeaway

Child education requires purpose-specific consent and a retention-aware data model, not one generic “KVKK accepted” flag. The first prototype should cover editor-owned cohorts, sessions, plans, attendance, homework, feedback, guardian links, consent status, private notes, and deletion deadlines; external integrations, portals, analytics, payment automation, and publication workflows can follow after the permission and retention model is tested.

### Cited Findings

- **Public fact:** The children’s KVKK notice identifies the data controller as Meliha Hemedan/Editör Bakış and lists child identity/age information, guardian identity and WhatsApp contact information, selected age group and schedule, participation status, guardian correspondence, child writings and verbal contributions, educational observation notes, possible image/audio data, and technical records from Zoom, YouTube, and WhatsApp. [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)

- **Public fact:** The children’s notice separates the legal/operational purposes. Creating the enrollment, communicating with the guardian, and running the Zoom lesson are tied to contract performance; observation and the end report, sharing missed-lesson recordings, publishing child texts in the open-source package, and WhatsApp communication with the guardian are each described as separate explicit-consent purposes. [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)

- **Public fact:** The same notice says that refusal of one consent item does not prevent the child from participating; only the refused operation is not performed. It also says the camera may remain off. [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)

- **Public fact:** The notice says that data needed for the online service may be transferred to Zoom, YouTube, and WhatsApp infrastructure outside Türkiye, and that provider terms also apply. [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)

- **Public fact:** The stated child-workshop retention rule is that lesson recordings and observation notes are deleted six months after the workshop ends; data for a refused consent purpose is not retained, and observation notes never enter the open-source package. Records required by law are retained only for the relevant obligation and purpose. [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)

- **Public fact:** Child texts may be included in the open-source package only with written permission from both the child and guardian, and only under a first name or pseudonym. The public workshop page separately says that participant texts are shared only with the writer’s written permission. [Children’s workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/); [Adult group workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/)

- **Public fact:** The site-wide privacy policy says submitted manuscript files are not public, are read only by the assigned editor and head editor for the agreed editorial work, are not shared with third parties or AI systems, and are deleted from the web server after form submission. This policy is written for manuscript/editing submissions; workshop homework and recordings should not be assumed to have identical treatment without an explicit product decision. [Privacy and work security policy](https://www.xn--editrbak-q4a80d0p.com/gizlilik-politikasi/)

- **Official legal principle:** The Turkish Personal Data Protection Authority’s general-principles page states that data must be processed for specified, explicit and legitimate purposes; be relevant, limited and proportionate; and be stored only for the period required by legislation or the processing purpose. [KVKK — General Principles in Processing of Personal Data](https://www.kvkk.gov.tr/Icerik/6606/General-Principles-in-Processing-of-Personal-Data)

- **Public fact:** The site’s general KVKK notice describes rights to learn whether data is processed, obtain information, request correction or deletion where conditions apply, and submit a written request; it says requests are answered within 30 days. The child-specific notice gives the same rights framework for the guardian/representative. [General KVKK notice](https://www.xn--editrbak-q4a80d0p.com/kvkk-aydinlatma-metni/); [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)

- **Public fact:** The existing local research recommends role-based access, project-level file access, logging of downloads/previews and permission changes, protected backups, access review, same-day access removal for departing editors, and retention/destruction controls. [DERIN-ARASTIRMA-RAPORU.md](../../DERIN-ARASTIRMA-RAPORU.md)

### Inferences

- **Recommended architecture — consent model:** Use a versioned `ConsentRecord` per purpose, not a single boolean. At minimum, child enrollment should be able to record separately: observation/report, missed-lesson recording sharing, child-text open-source publication, and guardian WhatsApp communication. Each record should store purpose code, notice/consent version, subject, guardian/representative, captured time, channel/evidence, status, withdrawal time, and the resulting operational restriction. This mirrors the public page’s independent consent items and its rule that refusal disables only the related operation. [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)

- **Recommended architecture — data minimization:** Do not add national ID, home address, school, health, clinical, or emergency fields to the first workshop model merely because the learner is a child. Add a field only after a specific operational purpose, legal basis, visibility rule, and retention period are documented. The public child flow needs age band, child name/identifier, guardian contact, schedule, participation, writing/feedback, and consent status; the official KVKK principles support keeping collection purpose-limited and proportionate. [Official contact/application page](https://www.xn--editrbak-q4a80d0p.com/iletisim/); [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/); [KVKK — General Principles in Processing of Personal Data](https://www.kvkk.gov.tr/Icerik/6606/General-Principles-in-Processing-of-Personal-Data)

- **Recommended architecture — visibility boundaries:** Store private editor notes, student-visible feedback, and guardian-visible observation reports as different record types or visibility classes. Do not make a guardian report a projection of all private notes. Do not expose one child’s text, attendance, or recording access to another child. This is the minimum design consistent with the public distinction between private observation notes, guardian reports, and separately consented open-source child texts. [Children’s workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/cocuk-yazarlik-atolyesi/); [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)

- **Recommended architecture — retention:** Store a retention class and `delete_after` date on recordings, observation notes, homework artifacts, guardian communications, consent evidence, and audit entries. Implement the public six-month rule for child recordings and observation notes as a configurable policy anchored to cohort end, while keeping other records in separate classes because the public sources do not give one universal duration. Deletion must be logged, and legal holds or legally required records must be handled as exceptions rather than silently retained forever. [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/); [KVKK — General Principles in Processing of Personal Data](https://www.kvkk.gov.tr/Icerik/6606/General-Principles-in-Processing-of-Personal-Data)

- **Recommended architecture — recording safety:** A session should have an explicit recording state such as `not_recorded`, `recorded_not_shareable`, or `recorded_shareable`, derived from the relevant consent. The system should not generate a participant recording link when the recording-sharing consent is absent. Store only the approved external link and expiry/deletion metadata if the internal system does not need to retain the video itself. This follows the public consent and six-month deletion commitments; the exact technical storage choice remains an implementation decision. [Children’s workshop KVKK notice](https://www.xn--editrbak-q4a80d0p.com/cocuk-kvkk-aydinlatma-metni/)

### First prototype

**Recommended architecture — include in the first design prototype:**

1. **Editor-owned workshop home:** “My workshops” with the editor’s owned cohorts, upcoming sessions, attendance needing entry, homework needing feedback, consent warnings, and retention/deletion warnings.
2. **Program templates:** adult group, one-to-one, child 8–11, and child 12–15 presets with editable versioned defaults for session length, maximum size, channel, and curriculum.
3. **Cohorts and enrollments:** owner editor, start/end dates, recurring schedule, timezone, channel, capacity, status, student roster, and explicit owner/co-editor assignment.
4. **Student and guardian records:** minimal identity/contact data, a child-to-guardian link where needed, communication preference, and no unnecessary child profile fields.
5. **Twelve planned sessions:** session status, actual time, Zoom link, attendance per student, recording state/link, and cancellation/reschedule history.
6. **Weekly plans and homework:** week number, objective, lesson content, live activity, assignment, due date, submission state, and student-specific feedback.
7. **Notes with visibility classes:** private editor note, student-visible feedback, and guardian-visible observation/report content kept separate.
8. **Consent and retention controls:** purpose-specific consent checklist, notice version, withdrawal state, `delete_after`, deletion queue, and audit log.
9. **Calendar ownership:** editor can edit own cohort events; head editor/admin can reassign or override; other editors see only assigned or explicitly shared events.
10. **Role and access tests:** owner, assigned co-editor/substitute, head editor/admin, operations, student, and guardian permission scenarios, including a negative test that another editor cannot open child notes or recordings.

### Later

**Recommended architecture — defer until the first permission/retention prototype is validated:**

- Student and guardian self-service portals; start with controlled internal views and explicit links.
- Direct Zoom, YouTube, WhatsApp, email, and calendar integrations; the public pages prove these channels are used, not that API integration is required.
- Automated reminders, recurring messages, payment reconciliation, invoices, and financial reporting; current public payment terms should be configurable rather than embedded in the cohort model. [Adult group workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/); [One-to-one writing course](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/birebir-yazarlik-dersi/)
- Public/open-source publishing workflow for participant texts, including dual child-and-guardian approval and withdrawal handling.
- Cross-editor analytics, capacity forecasting, certificates, waitlist automation, and multi-instructor scheduling. The public adult page currently describes next-slot placement rather than a waitlist, so these should not be assumed as existing requirements. [Adult group workshop page](https://www.xn--editrbak-q4a80d0p.com/editorluk-atolyelerimiz/)
- Full recording storage, transcription, AI-assisted feedback, or automatic observation scoring. These would create new privacy, consent, retention, and brand-commitment decisions; the public site explicitly states that manuscript work is not shared with AI systems. [Privacy and work security policy](https://www.xn--editrbak-q4a80d0p.com/gizlilik-politikasi/)

### Gaps

- The public materials do not state retention periods for ordinary adult homework, adult attendance, guardian contact history, payment records, consent evidence after withdrawal, or audit logs. These need a documented retention schedule rather than a guessed default.
- The public materials do not establish whether a child’s verbal contribution, camera image, or audio is recorded by default in every session; the notice describes possible image/audio data and says the camera may be off.
- The public materials do not establish whether an open-source package is mandatory for adult participants, optional for all participants, or only a post-course resource-sharing practice.
- This note identifies operational and design implications; it is not a legal opinion. Before production, the final data inventory, consent wording, international-transfer basis, deletion policy, and child-safety process should be reviewed against the current legal and contractual position.
