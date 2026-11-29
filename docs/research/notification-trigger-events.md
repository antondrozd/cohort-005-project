# Which events in Cadence today could trigger a notification?

Research for [#3](https://github.com/antondrozd/cohort-005-project/issues/3), part of the map [#1 In-app notifications for Cadence](https://github.com/antondrozd/cohort-005-project/issues/1).

**Source:** this repo's code at `main` (979e285): `app/routes`, `app/lib`, `app/db/schema.ts`, with vocabulary from `GLOSSARY.md`. Every line reference below is to that commit. Where the glossary names something the code doesn't do yet, the finding says so.

## Answer

Cadence has **no event bus, outbox or audit log**. Every candidate event is a direct DB write inside a React Router `action` (or a `app/lib/*.server.ts` function that an action calls). A notification would have to be triggered at those call sites.

Only **three events send email today**, all through `sendEmail` (`app/lib/mailer.server.ts:67`), and all go to the buyer:

1. Refund Request raised (`app/routes/courses.$slug.refund.ts:75`)
2. Refund Request approved (`app/routes/admin.refunds.tsx:130`)
3. Refund Request declined (`app/routes/admin.refunds.tsx:130`)

The highest-value events with **no recipient today** are:

- **Open Refund Request raised → Platform Admins.** Nobody is told. The admin has to check `/admin/refunds`.
- **Question posted → the course's Instructor.** It only shows up when the Instructor opens `/instructor/questions`.
- **Reply posted → the author of the question.** Nothing tells them.

## Candidate events

"Actor = recipient?" asks whether the person who'd be notified is the one who did the thing. If they are, no notification is needed, though a confirmation may still be wanted.

### Refunds

| # | Event | Where | Actor | Natural recipient(s) | Actor = recipient? | Email today? |
|---|---|---|---|---|---|---|
| R1 | **Refund Request raised** (becomes an Open Refund Request) | `raiseRefundRequest` in `app/lib/refunds.server.ts:357`, called from `action` in `app/routes/courses.$slug.refund.ts:32` | Buyer (a Student for an Individual Purchase, a Team Admin for a Team Licence) | **All Platform Admins** (only they decide Refund Requests) | No | Only a confirmation to the buyer (`refunds.server.ts:394`). Platform Admins get nothing. |
| R2 | **Refund Request approved** (Approved Refund Request) | `approveRefundRequest`, `refunds.server.ts:614`, from `action` in `app/routes/admin.refunds.tsx:94` (`intent=approve`) | Platform Admin | **Buyer** | No | Yes, `buildDecisionEmail` (`refunds.server.ts:736`) |
| R2a | ↳ Enrollment ends (Individual Purchase, unless the buyer also holds a Claimed Seat on the course; ADR 0004) | same transaction, `refunds.server.ts:657` | Platform Admin | Buyer, who becomes Lapsed | No | Covered by R2's email |
| R2b | ↳ Unclaimed Seats on a Team Licence end for good (`coupons.refundedAt`) | same transaction, `refunds.server.ts:638` | Platform Admin | Buyer (Team Admin). No Student is affected, because approval is refused if any Seat is claimed (ADR 0003). | No | Covered by R2's email |
| R3 | **Refund Request declined** (Declined Refund Request, with a required note) | `declineRefundRequest`, `refunds.server.ts:692`, from `admin.refunds.tsx:94` (`intent=decline`) | Platform Admin | **Buyer** | No | Yes, `buildDecisionEmail` |
| R4 | Refund Issued / Failed (Pending Refund → Issued Refund or Failed Refund) | **Not in code.** The `refunds` table has only `open`/`approved`/`declined` (`schema.ts:35`, `:232`), and there is no payment-provider integration. | (would be the payment system) | Buyer; Platform Admins for a Failed Refund | No | No |

### Enrollment, Purchases and Seats

| # | Event | Where | Actor | Natural recipient(s) | Actor = recipient? | Email today? |
|---|---|---|---|---|---|---|
| E1 | **Individual Purchase** made and Enrollment created | `action` in `app/routes/courses.$slug.purchase.tsx:341` (`intent=confirm-purchase`) → `createPurchase` + `enrollUser` | Student | Student (as a receipt or welcome), the course's **Instructor** ("new Student") | Yes for the Student, no for the Instructor | No. `enrollUser` has a stub, `// Would send welcome email here` (`purchase.tsx:173`), and it is always called with `sendEmail=false`. |
| E2 | **Team Licence** bought and Seats created | same action, non-`confirm-purchase` branch → `createTeamPurchase` (`purchase.tsx:245`) | Team Admin | Team Admin (receipt), the course's Instructor (sale) | Yes for the buyer, no for the Instructor | No |
| E3 | **Seat claimed** and Enrollment created | `redeemCoupon` in `app/routes/redeem.$code.tsx:47`, from `action` at `:185` | Student (the claimant) | **Team Admin who bought the Team Licence** ("a Seat was claimed"), the course's Instructor (new Student), the Student (welcome) | No for the Team Admin and Instructor | No |

### Comments and questions (lesson threads)

`comments` are one level deep. A top-level comment is what the Instructor's queue calls a "question", and a comment with a `parentId` is a reply (`schema.ts:329`). The Instructor's unanswered-question queue (`getUnansweredQuestions`, `app/routes/instructor.questions.tsx:42`) treats a question as answered once it has a live reply from the course's Instructor or a Platform Admin.

| # | Event | Where | Actor | Natural recipient(s) | Actor = recipient? | Email today? |
|---|---|---|---|---|---|---|
| C1 | **Question posted** (top-level comment on a lesson) | `createComment` (`app/routes/courses.$slug.lessons.$lessonId.tsx:404`), from `action` at `:872`, `intent=create-comment`, with no `parentId` | Student (or staff) | **The course's Instructor** (`courses.instructorId`) | No, unless the Instructor posted it | No |
| C2 | **Reply posted on a lesson page** | same `createComment` with a `parentId` | Any enrolled Student, the Instructor or a Platform Admin | **Author of the question** (the parent comment). Possibly other people in the thread. The Instructor, when a Student replies. | Skip when the replier wrote the question | No |
| C3 | **Instructor or Platform Admin answers from the question queue** | `createComment` in `app/routes/instructor.questions.tsx:118`, from `action` at `:188` (`intent=reply`, `requireStaff`) | Instructor / Platform Admin | **Author of the question** | No | No |
| C4 | Comment deleted by staff (soft delete) | `deleteComment`, `courses.$slug.lessons.$lessonId.tsx:459` (`isStaff` lets staff delete other people's comments) | Instructor / Platform Admin | Author of the comment | No, when staff delete someone else's comment | No |
| C5 | Comment edited | `updateComment`, `:437` (only the author can edit) | Author | none | Yes | No |

### Course and lesson changes

| # | Event | Where | Actor | Natural recipient(s) | Actor = recipient? | Email today? |
|---|---|---|---|---|---|---|
| K1 | **Course status changed** (Draft / Published / Archived) by its Instructor | `updateCourseStatus`, `app/routes/instructor.$courseId.tsx:154`, `action` at `:645`, `intent=update-status` | Instructor | Platform Admins (a newly Published course), enrolled Students (course Archived) | No | No |
| K2 | **Course status changed by a Platform Admin** | `updateCourseStatus`, `app/routes/admin.courses.tsx:76`, `action` at `:120` | Platform Admin | **The course's Instructor** | No | No |
| K3 | **New lesson added** to a course | `createLesson`, `instructor.$courseId.tsx:265`, `intent=add-lesson` | Instructor (or Platform Admin) | **Students with an Enrollment** on the course | No | No |
| K4 | Lesson content or video updated | `updateLesson`, `app/routes/instructor.$courseId.lessons.$lessonId.tsx:66`, `action` at `:156` | Instructor | Students with an Enrollment (low value: edits are frequent and lessons have no draft state) | No | No |
| K5 | Course created (always as a draft) | `createCourse`, `app/routes/instructor.new.tsx:46`, `action` at `:112` | Instructor | Platform Admins (low value) | No | No |
| K6 | Price or PPP changed | `instructor.$courseId.tsx`, `intent=update-price` / `update-ppp-enabled` | Instructor | Platform Admins (low value) | No | No |

### Student activity (of interest to Instructors)

| # | Event | Where | Actor | Natural recipient(s) | Actor = recipient? | Email today? |
|---|---|---|---|---|---|---|
| A1 | **Course rated** (1 to 5 stars, create or update) | `rateCourse`, `app/routes/courses.$slug.tsx:330`, `action` at `:453` | Student with an Enrollment | **The course's Instructor** | No | No |
| A2 | Lesson marked complete | `markLessonComplete`, `courses.$slug.lessons.$lessonId.tsx:218`, `intent=mark-complete` | Student | Self (a "course completed" milestone is derived, not a stored event); the Instructor at most | Yes for the milestone | No |
| A3 | Quiz submitted | `computeResult`, `:531`, `intent=submit-quiz` | Student | Self (the result is shown inline already) | Yes | No |
| A4 | Video watched (feeds Watched and the Watch Limit) | `app/routes/api.video-tracking.ts:15` | Student | none. Too frequent. Crossing the Watch Limit is not a stored event. | Yes | No |

### Accounts and admin

| # | Event | Where | Actor | Natural recipient(s) | Actor = recipient? | Email today? |
|---|---|---|---|---|---|---|
| U1 | **User's role changed** by a Platform Admin (e.g. made an Instructor) | `updateUserRole`, `app/routes/admin.users.tsx:60`, `action` at `:98`, `intent=update-role` | Platform Admin | **The affected user** | No | No |
| U2 | User's name or email edited by a Platform Admin | `updateUser`, `admin.users.tsx:46`, `intent=update-user` | Platform Admin | The affected user | No | No |
| U3 | Signup | `app/routes/signup.tsx:41` | the new user | Platform Admins (low value) | No | No |
| U4 | Own profile edited | `app/routes/settings.tsx:66` | user | none | Yes | No |
| U5 | Category created, renamed or deleted | `app/routes/admin.categories.tsx:167` | Platform Admin | none meaningful | — | No |

## Time-based events (no action fires them)

These would need a scheduled job, which Cadence doesn't have.

- **Refund window closing.** `REFUND_WINDOW_DAYS = 14` (`app/lib/refund-rules.ts:5`) is checked only when a Refund Request is raised.
- **Stale question.** `STALE_AFTER_DAYS = 3` (`instructor.questions.tsx`) is used only to style the queue.
- **Open Refund Request waiting a long time.** Nothing tracks this.

## Notes for the map

- **Team Admin overlap.** v1 excludes notifications aimed at Team Admins in their Team Admin role. R1–R3 go to the *buyer*, and for a Team Licence the buyer is a Team Admin. Is a refund decision on a Team Licence in or out? E3 ("a Seat was claimed") is aimed purely at the Team Admin, so it is out by the map's rule.
- **"Instructor" means `courses.instructorId`.** A course has exactly one Instructor (`schema.ts:65`), so "notify the Instructor" has a single recipient.
- **"Platform Admins" means `users.role = 'admin'`.** There is no assignment, so R1 would fan out to every Platform Admin.
- **Single choke points.** Refund events already go through one module (`refunds.server.ts`) that returns an `email` for the route to send, and a notification could sit alongside it. Comment creation is **duplicated** in `courses.$slug.lessons.$lessonId.tsx:404` and `instructor.questions.tsx:118`, so a hook there would need adding twice or the code consolidating first.
- **Glossary terms the code doesn't implement yet:** Pending Refund, Issued Refund, Failed Refund (R4).
