import { describe, it, expect, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, seedBaseData } from "~/test/setup";
import * as schema from "~/db/schema";
import { enrollStudent } from "./enroll.server";

type TestDb = ReturnType<typeof createTestDb>;

let db: TestDb;
let base: ReturnType<typeof seedBaseData>;

beforeEach(() => {
  db = createTestDb();
  base = seedBaseData(db);
});

function listEnrollments() {
  return db
    .select({
      userId: schema.enrollments.userId,
      courseId: schema.enrollments.courseId,
    })
    .from(schema.enrollments)
    .all();
}

function listPurchases() {
  return db
    .select({
      userId: schema.purchases.userId,
      courseId: schema.purchases.courseId,
      amountPaid: schema.purchases.amountPaid,
      country: schema.purchases.country,
    })
    .from(schema.purchases)
    .all();
}

function studentEnrolledFor(courseId: number) {
  return [
    {
      kind: "student-enrolled",
      recipients: [{ id: base.instructor.id, name: "Test Instructor" }],
      actorId: base.user.id,
      data: {
        kind: "student-enrolled",
        url: `/instructor/${courseId}/students`,
        studentName: "Test User",
        courseTitle: "Test Course",
      },
    },
  ];
}

function buyTeamLicence(country: string | null = "GB") {
  const buyer = db
    .insert(schema.users)
    .values({
      name: "Team Buyer",
      email: "buyer@example.com",
      role: schema.UserRole.Student,
    })
    .returning()
    .get();
  const team = db.insert(schema.teams).values({}).returning().get();
  const purchase = db
    .insert(schema.purchases)
    .values({
      userId: buyer.id,
      courseId: base.course.id,
      amountPaid: 15800,
      country,
    })
    .returning()
    .get();
  db.insert(schema.coupons)
    .values({
      teamId: team.id,
      courseId: base.course.id,
      code: "SEAT-1",
      purchaseId: purchase.id,
    })
    .run();
  return { buyer, purchase };
}

function findSeat(code: string) {
  return db
    .select({ redeemedByUserId: schema.coupons.redeemedByUserId })
    .from(schema.coupons)
    .where(eq(schema.coupons.code, code))
    .get();
}

describe("enrollStudent by claiming a Seat", () => {
  it("claims the Seat, writes the Enrollment and tells the Instructor", () => {
    buyTeamLicence();

    const result = enrollStudent(db, base.user.id, {
      via: "seat",
      code: "SEAT-1",
      country: "GB",
    });

    expect(result).toMatchObject({
      ok: true,
      notifications: studentEnrolledFor(base.course.id),
    });
    expect(findSeat("SEAT-1")).toEqual({ redeemedByUserId: base.user.id });
    expect(listEnrollments()).toEqual([
      { userId: base.user.id, courseId: base.course.id },
    ]);
  });

  it("turns away a code that doesn't exist", () => {
    expect(
      enrollStudent(db, base.user.id, { via: "seat", code: "NOPE", country: "GB" })
    ).toEqual({ ok: false, error: "Coupon not found" });
  });

  it("turns away a Seat that is already claimed", () => {
    const { buyer } = buyTeamLicence();
    enrollStudent(db, buyer.id, { via: "seat", code: "SEAT-1", country: "GB" });

    expect(
      enrollStudent(db, base.user.id, { via: "seat", code: "SEAT-1", country: "GB" })
    ).toEqual({ ok: false, error: "Coupon has already been redeemed" });
  });

  it("turns away a Seat while its Team Licence has an Open Refund Request", () => {
    const { purchase } = buyTeamLicence();
    db.insert(schema.refunds)
      .values({ purchaseId: purchase.id, reason: "Changed our minds." })
      .run();

    expect(
      enrollStudent(db, base.user.id, { via: "seat", code: "SEAT-1", country: "GB" })
    ).toEqual({
      ok: false,
      error:
        "This seat can't be claimed right now. Ask the person who shared it with you.",
    });
    expect(listEnrollments()).toEqual([]);
  });

  it("turns away a Student who is already enrolled", () => {
    buyTeamLicence();
    enrollStudent(db, base.user.id, {
      via: "individual-purchase",
      courseId: base.course.id,
      amountPaid: 7900,
      country: "GB",
    });

    expect(
      enrollStudent(db, base.user.id, { via: "seat", code: "SEAT-1", country: "GB" })
    ).toEqual({ ok: false, error: "You are already enrolled in this course" });
    expect(findSeat("SEAT-1")).toEqual({ redeemedByUserId: null });
  });

  it("turns away a Student in a different country from the buyer", () => {
    buyTeamLicence("GB");

    expect(
      enrollStudent(db, base.user.id, { via: "seat", code: "SEAT-1", country: "IN" })
    ).toEqual({
      ok: false,
      error:
        "This coupon can only be redeemed from the same country as the purchaser",
    });
  });
});

describe("enrollStudent through an Individual Purchase", () => {
  it("records the Purchase and Enrollment and tells the Instructor", () => {
    const result = enrollStudent(db, base.user.id, {
      via: "individual-purchase",
      courseId: base.course.id,
      amountPaid: 7900,
      country: "GB",
    });

    expect(result).toMatchObject({
      ok: true,
      notifications: studentEnrolledFor(base.course.id),
    });
    expect(listPurchases()).toEqual([
      {
        userId: base.user.id,
        courseId: base.course.id,
        amountPaid: 7900,
        country: "GB",
      },
    ]);
    expect(listEnrollments()).toEqual([
      { userId: base.user.id, courseId: base.course.id },
    ]);
  });

  it("never puts the amount paid in the Notification", () => {
    const result = enrollStudent(db, base.user.id, {
      via: "individual-purchase",
      courseId: base.course.id,
      amountPaid: 7900,
      country: null,
    });

    expect(JSON.stringify(result.ok && result.notifications)).not.toMatch(
      /79|amount/i
    );
  });

  it("turns away a Student who is already enrolled", () => {
    const buy = () =>
      enrollStudent(db, base.user.id, {
        via: "individual-purchase",
        courseId: base.course.id,
        amountPaid: 7900,
        country: null,
      });
    buy();

    expect(buy()).toEqual({
      ok: false,
      error: "You are already enrolled in this course",
    });
    expect(listPurchases()).toHaveLength(1);
  });

  it("turns away a course that doesn't exist", () => {
    expect(
      enrollStudent(db, base.user.id, {
        via: "individual-purchase",
        courseId: 9999,
        amountPaid: 7900,
        country: null,
      })
    ).toEqual({ ok: false, error: "Course not found" });
    expect(listPurchases()).toEqual([]);
  });
});

describe("enrollStudent for a Lapsed Student", () => {
  function lapse() {
    // An approved Refund Request ends the Enrollment but keeps the progress.
    const module = db
      .insert(schema.modules)
      .values({ courseId: base.course.id, title: "Basics", position: 1 })
      .returning()
      .get();
    const lesson = db
      .insert(schema.lessons)
      .values({ moduleId: module.id, title: "Lesson 1", position: 1 })
      .returning()
      .get();
    db.insert(schema.lessonProgress)
      .values({
        userId: base.user.id,
        lessonId: lesson.id,
        status: schema.LessonProgressStatus.Completed,
      })
      .run();
  }

  it("enrolls them again and tells the Instructor the same way", () => {
    enrollStudent(db, base.user.id, {
      via: "individual-purchase",
      courseId: base.course.id,
      amountPaid: 7900,
      country: null,
    });
    lapse();
    db.delete(schema.enrollments).run();

    const result = enrollStudent(db, base.user.id, {
      via: "individual-purchase",
      courseId: base.course.id,
      amountPaid: 7900,
      country: null,
    });

    expect(result).toMatchObject({
      ok: true,
      notifications: studentEnrolledFor(base.course.id),
    });
    expect(listEnrollments()).toEqual([
      { userId: base.user.id, courseId: base.course.id },
    ]);
  });

  it("enrolls them again through a Seat", () => {
    lapse();
    buyTeamLicence();

    const result = enrollStudent(db, base.user.id, {
      via: "seat",
      code: "SEAT-1",
      country: "GB",
    });

    expect(result).toMatchObject({
      ok: true,
      notifications: studentEnrolledFor(base.course.id),
    });
  });
});
