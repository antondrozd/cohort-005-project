import { and, eq } from "drizzle-orm";
import {
  coupons,
  courses,
  enrollments,
  purchases,
  users,
} from "~/db/schema";
import {
  buildNotification,
  studentEnrolled,
  type Notification,
} from "~/lib/notifications";
import { getSeatAvailability, type Db } from "~/lib/refunds.server";

// ─── Enrolling a Student ───
// The one place an Enrollment is created, whichever way it came: an Individual
// Purchase or claiming a Seat. A Lapsed Student enrolling again goes through
// the same paths. Returns the Notifications for the route to hand to
// `notify()` once the write has committed.
//
// Takes the database first, so tests can hand in an in-memory one. Uses
// positional parameters (project convention).

type Enrollment = typeof enrollments.$inferSelect;
type Seat = typeof coupons.$inferSelect;

export type EnrollVia =
  | {
      via: "individual-purchase";
      courseId: number;
      amountPaid: number;
      country: string | null;
    }
  | {
      via: "seat";
      code: string;
      /** The Student's country; "" when unknown. */
      country: string;
    };

export type EnrollResult =
  | { ok: true; enrollment: Enrollment; notifications: Notification[] }
  | { ok: false; error: string };

type Failure = { ok: false; error: string };

export const ALREADY_ENROLLED = "You are already enrolled in this course";
export const SEAT_ON_HOLD =
  "This seat can't be claimed right now. Ask the person who shared it with you.";
export const SEAT_REFUNDED =
  "This seat is no longer available. Ask the person who shared it with you.";

function isEnrolled(db: Db, studentId: number, courseId: number) {
  return !!db
    .select({ id: enrollments.id })
    .from(enrollments)
    .where(
      and(eq(enrollments.userId, studentId), eq(enrollments.courseId, courseId))
    )
    .get();
}

function checkSeat(
  db: Db,
  studentId: number,
  code: string,
  country: string
): { ok: true; seat: Seat } | Failure {
  const seat = db.select().from(coupons).where(eq(coupons.code, code)).get();
  if (!seat) {
    return { ok: false, error: "Coupon not found" };
  }

  if (seat.redeemedByUserId !== null) {
    return { ok: false, error: "Coupon has already been redeemed" };
  }

  const availability = getSeatAvailability(db, seat);
  if (availability === "on_hold") {
    return { ok: false, error: SEAT_ON_HOLD };
  }
  if (availability === "refunded") {
    return { ok: false, error: SEAT_REFUNDED };
  }

  if (isEnrolled(db, studentId, seat.courseId)) {
    return { ok: false, error: ALREADY_ENROLLED };
  }

  const purchase = db
    .select({ country: purchases.country })
    .from(purchases)
    .where(eq(purchases.id, seat.purchaseId))
    .get();

  if (purchase?.country && purchase.country !== country) {
    return {
      ok: false,
      error:
        "This coupon can only be redeemed from the same country as the purchaser",
    };
  }

  return { ok: true, seat };
}

export function enrollStudent(
  db: Db,
  studentId: number,
  how: EnrollVia
): EnrollResult {
  let courseId: number;
  let seat: Seat | null = null;

  if (how.via === "seat") {
    const check = checkSeat(db, studentId, how.code, how.country);
    if (!check.ok) return check;
    seat = check.seat;
    courseId = seat.courseId;
  } else {
    courseId = how.courseId;
    if (isEnrolled(db, studentId, courseId)) {
      return { ok: false, error: ALREADY_ENROLLED };
    }
  }

  const course = db
    .select({
      id: courses.id,
      title: courses.title,
      instructorId: users.id,
      instructorName: users.name,
    })
    .from(courses)
    .innerJoin(users, eq(courses.instructorId, users.id))
    .where(eq(courses.id, courseId))
    .get();
  const student = db.select().from(users).where(eq(users.id, studentId)).get();

  if (!course) {
    return { ok: false, error: "Course not found" };
  }
  if (!student) {
    return { ok: false, error: "Student not found" };
  }

  const enrollment = db.transaction((tx) => {
    if (seat) {
      tx.update(coupons)
        .set({ redeemedByUserId: studentId, redeemedAt: new Date().toISOString() })
        .where(eq(coupons.id, seat.id))
        .run();
    } else if (how.via === "individual-purchase") {
      tx.insert(purchases)
        .values({
          userId: studentId,
          courseId: course.id,
          amountPaid: how.amountPaid,
          country: how.country,
        })
        .run();
    }

    return tx
      .insert(enrollments)
      .values({ userId: studentId, courseId: course.id })
      .returning()
      .get();
  });

  return {
    ok: true,
    enrollment,
    // The amount paid stays out: the wording is the same however they came.
    notifications: buildNotification(
      studentEnrolled({
        studentName: student.name,
        courseId: course.id,
        courseTitle: course.title,
      }),
      [{ id: course.instructorId, name: course.instructorName }],
      studentId
    ),
  };
}
