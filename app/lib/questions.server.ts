import { eq } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "~/db/schema";
import { comments, courses, lessons, modules, users } from "~/db/schema";
import { MAX_COMMENT_LENGTH, MIN_COMMENT_LENGTH } from "~/lib/comments";
import {
  buildNotification,
  questionAsked,
  type Notification,
} from "~/lib/notifications";

// ─── Questions ───
// Posting on a lesson: a Question (top-level) or a Reply under one. Takes the
// database first so tests can hand in an in-memory one. Validation failures
// throw an Error whose message the lesson page shows as it stands.

export type Db = BetterSQLite3Database<typeof schema>;

type Comment = typeof comments.$inferSelect;

export type PostResult = { comment: Comment; notifications: Notification[] };

export function assertValidBody(body: string) {
  const trimmed = body.trim();
  if (trimmed.length < MIN_COMMENT_LENGTH) {
    throw new Error("Comment cannot be empty");
  }
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    throw new Error(
      `Comment must be ${MAX_COMMENT_LENGTH} characters or fewer`
    );
  }
  return trimmed;
}

function getLessonWithCourse(db: Db, lessonId: number) {
  return db
    .select({
      lessonTitle: lessons.title,
      courseTitle: courses.title,
      courseSlug: courses.slug,
      instructorId: courses.instructorId,
      instructorName: users.name,
    })
    .from(lessons)
    .innerJoin(modules, eq(lessons.moduleId, modules.id))
    .innerJoin(courses, eq(modules.courseId, courses.id))
    .innerJoin(users, eq(courses.instructorId, users.id))
    .where(eq(lessons.id, lessonId))
    .get();
}

/**
 * Posts a Question (`parentId` null) or a Reply on a lesson. A Question tells
 * the course's Instructor, unless they asked it themselves.
 */
export function postComment(
  db: Db,
  authorId: number,
  lessonId: number,
  parentId: number | null,
  body: string
): PostResult {
  const trimmed = assertValidBody(body);

  const lesson = getLessonWithCourse(db, lessonId);
  if (!lesson) {
    throw new Error("Lesson not found");
  }

  if (parentId !== null) {
    const parent = db
      .select()
      .from(comments)
      .where(eq(comments.id, parentId))
      .get();
    if (!parent) {
      throw new Error("Parent comment not found");
    }
    if (parent.lessonId !== lessonId) {
      throw new Error("Parent comment belongs to a different lesson");
    }
    if (parent.parentId !== null) {
      throw new Error("Replies can only be one level deep");
    }
  }

  const comment = db
    .insert(comments)
    .values({ userId: authorId, lessonId, parentId, body: trimmed })
    .returning()
    .get();

  if (parentId !== null) {
    return { comment, notifications: [] };
  }

  const author = db.select().from(users).where(eq(users.id, authorId)).get();

  return {
    comment,
    notifications: buildNotification(
      questionAsked({
        askerName: author?.name ?? "Someone",
        lessonTitle: lesson.lessonTitle,
        courseTitle: lesson.courseTitle,
        courseSlug: lesson.courseSlug,
        lessonId,
        questionId: comment.id,
        questionBody: trimmed,
      }),
      [{ id: lesson.instructorId, name: lesson.instructorName }],
      authorId
    ),
  };
}
