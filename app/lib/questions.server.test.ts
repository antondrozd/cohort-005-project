import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, seedBaseData } from "~/test/setup";
import * as schema from "~/db/schema";
import { postComment } from "./questions.server";

type TestDb = ReturnType<typeof createTestDb>;

let db: TestDb;
let base: ReturnType<typeof seedBaseData>;
let lessonId: number;

beforeEach(() => {
  db = createTestDb();
  base = seedBaseData(db);

  const module = db
    .insert(schema.modules)
    .values({ courseId: base.course.id, title: "Basics", position: 1 })
    .returning()
    .get();

  lessonId = db
    .insert(schema.lessons)
    .values({ moduleId: module.id, title: "Loops 101", position: 1 })
    .returning()
    .get().id;
});

describe("posting a Question", () => {
  it("writes the Question and tells the course Instructor", () => {
    const { comment, notifications } = postComment(
      db,
      base.user.id,
      lessonId,
      null,
      "  Why does my loop never end?  "
    );

    expect(comment).toMatchObject({
      lessonId,
      userId: base.user.id,
      parentId: null,
      body: "Why does my loop never end?",
    });
    expect(notifications).toEqual([
      {
        kind: "question-asked",
        recipients: [{ id: base.instructor.id, name: "Test Instructor" }],
        actorId: base.user.id,
        data: {
          kind: "question-asked",
          url: `/courses/test-course/lessons/${lessonId}#question-${comment.id}`,
          askerName: "Test User",
          lessonTitle: "Loops 101",
          courseTitle: "Test Course",
          excerpt: "Why does my loop never end?",
        },
      },
    ]);
  });

  it("tells nobody when the Instructor asks on their own course", () => {
    const { notifications } = postComment(
      db,
      base.instructor.id,
      lessonId,
      null,
      "A note for everyone"
    );

    expect(notifications).toEqual([]);
  });

  it("refuses an empty Question", () => {
    expect(() => postComment(db, base.user.id, lessonId, null, "   ")).toThrow(
      "Comment cannot be empty"
    );
  });
});
