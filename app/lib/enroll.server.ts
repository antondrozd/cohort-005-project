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
import type { Db } from "~/db";
import { getSeatAvailability } from "~/lib/refunds.server";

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

/** How the Enrollment came. `country` is the Student's; null when unknown. */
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
      country: string | null;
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
  country: string | null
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

function courseExists(db: Db, courseId: number) {
  return !!db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.id, courseId))
    .get();
}

export function enrollStudent(
  db: Db,
  studentId: number,
  source: EnrollVia
): EnrollResult {
  let courseId: number;
  let seat: Seat | null = null;

  // Each path fails exactly as it did before Notifications: a Seat's course
  // comes from the Seat, a Purchase's is checked as buying always checked it.
  if (source.via === "seat") {
    const check = checkSeat(db, studentId, source.code, source.country);
    if (!check.ok) return check;
    seat = check.seat;
    courseId = seat.courseId;
  } else {
    courseId = source.courseId;
    if (isEnrolled(db, studentId, courseId)) {
      return { ok: false, error: ALREADY_ENROLLED };
    }
    if (!courseExists(db, courseId)) {
      return { ok: false, error: "Course not found" };
    }
  }

  const enrollment = db.transaction((tx) => {
    if (seat) {
      tx.update(coupons)
        .set({ redeemedByUserId: studentId, redeemedAt: new Date().toISOString() })
        .where(eq(coupons.id, seat.id))
        .run();
    } else if (source.via === "individual-purchase") {
      tx.insert(purchases)
        .values({
          userId: studentId,
          courseId,
          amountPaid: source.amountPaid,
          country: source.country,
        })
        .run();
    }

    return tx
      .insert(enrollments)
      .values({ userId: studentId, courseId })
      .returning()
      .get();
  });

  return {
    ok: true,
    enrollment,
    notifications: studentEnrolledNotifications(db, studentId, courseId),
  };
}

/**
 * Tells the course's Instructor. Only reads what the Notification needs, so a
 * lookup that comes back empty sends nothing rather than failing the
 * Enrollment. The amount paid stays out: the wording is the same however
 * they came.
 */
function studentEnrolledNotifications(
  db: Db,
  studentId: number,
  courseId: number
): Notification[] {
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
  const student = db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, studentId))
    .get();

  if (!course || !student) return [];

  return buildNotification(
    studentEnrolled({
      studentName: student.name,
      courseId: course.id,
      courseTitle: course.title,
    }),
    [{ id: course.instructorId, name: course.instructorName }],
    studentId
  );
}
