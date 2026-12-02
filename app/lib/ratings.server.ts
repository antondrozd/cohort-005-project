import { and, eq } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "~/db/schema";
import { courseRatings, courses, users } from "~/db/schema";
import { MAX_RATING, MIN_RATING } from "~/lib/ratings";
import {
  buildNotification,
  courseRated,
  type Notification,
} from "~/lib/notifications";

// ─── Ratings ───
// A Student rating a course, and the Course Rated Notification it sends the
// course's Instructor. Takes the database first so tests can hand in an
// in-memory one.

type Db = BetterSQLite3Database<typeof schema>;

export type CourseRating = typeof courseRatings.$inferSelect;

export type RateCourseResult = {
  rating: CourseRating;
  notifications: Notification[];
};

export function findRating(db: Db, userId: number, courseId: number) {
  return db
    .select()
    .from(courseRatings)
    .where(
      and(
        eq(courseRatings.userId, userId),
        eq(courseRatings.courseId, courseId)
      )
    )
    .get();
}

/**
 * Records a Student's stars for a course. Sends Course Rated on a first rating
 * or a change of stars; re-submitting the same stars sends nothing.
 */
export function rateCourse(
  db: Db,
  userId: number,
  courseId: number,
  stars: number
): RateCourseResult {
  if (!Number.isInteger(stars) || stars < MIN_RATING || stars > MAX_RATING) {
    throw new Error(
      `Rating must be a whole number between ${MIN_RATING} and ${MAX_RATING}`
    );
  }

  const course = db
    .select()
    .from(courses)
    .where(eq(courses.id, courseId))
    .get();

  if (!course) {
    throw new Error("Course not found");
  }

  const existing = findRating(db, userId, courseId);
  const previousStars = existing?.rating ?? null;

  const rating = existing
    ? db
        .update(courseRatings)
        .set({ rating: stars, updatedAt: new Date().toISOString() })
        .where(eq(courseRatings.id, existing.id))
        .returning()
        .get()
    : db
        .insert(courseRatings)
        .values({ userId, courseId, rating: stars })
        .returning()
        .get();

  if (previousStars === stars) {
    return { rating, notifications: [] };
  }

  const student = db.select().from(users).where(eq(users.id, userId)).get();
  const instructor = db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.id, course.instructorId))
    .get();

  if (!student || !instructor) {
    return { rating, notifications: [] };
  }

  return {
    rating,
    notifications: buildNotification(
      courseRated({
        studentName: student.name,
        courseId: course.id,
        courseTitle: course.title,
        previousStars,
        stars,
      }),
      [instructor],
      student.id
    ),
  };
}
