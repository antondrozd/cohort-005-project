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

describe("posting a Reply", () => {
  function addUser(name: string, role: schema.UserRole) {
    return db
      .insert(schema.users)
      .values({ name, email: `${name.replace(/\s/g, "")}@example.com`, role })
      .returning()
      .get();
  }

  function askQuestion() {
    return postComment(db, base.user.id, lessonId, null, "Why loops?").comment;
  }

  it("writes the Reply and tells the Question's author", () => {
    const question = askQuestion();
    const replier = addUser("Rita Replier", schema.UserRole.Student);

    const { comment, notifications } = postComment(
      db,
      replier.id,
      lessonId,
      question.id,
      "  Check your exit condition.  "
    );

    expect(comment).toMatchObject({
      parentId: question.id,
      userId: replier.id,
      body: "Check your exit condition.",
    });
    expect(notifications).toEqual([
      {
        kind: "question-answered",
        recipients: [{ id: base.user.id, name: "Test User" }],
        actorId: replier.id,
        data: {
          kind: "question-answered",
          url: `/courses/test-course/lessons/${lessonId}#question-${question.id}`,
          replierName: "Rita Replier",
          replierRole: null,
          lessonTitle: "Loops 101",
          excerpt: "Check your exit condition.",
        },
      },
    ]);
  });

  it("tells nobody when the author replies to their own Question", () => {
    const question = askQuestion();

    const { notifications } = postComment(
      db,
      base.user.id,
      lessonId,
      question.id,
      "Never mind, solved it."
    );

    expect(notifications).toEqual([]);
  });

  it("does not tell other people who replied under the Question", () => {
    const question = askQuestion();
    const earlier = addUser("Earlier Replier", schema.UserRole.Student);
    postComment(db, earlier.id, lessonId, question.id, "First reply");

    const { notifications } = postComment(
      db,
      base.instructor.id,
      lessonId,
      question.id,
      "Second reply"
    );

    expect(notifications.flatMap((n) => n.recipients)).toEqual([
      { id: base.user.id, name: "Test User" },
    ]);
  });

  describe("marks the replier's role", () => {
    function replierRoleFor(replierId: number) {
      const question = askQuestion();
      const [notification] = postComment(
        db,
        replierId,
        lessonId,
        question.id,
        "An answer"
      ).notifications;
      return notification.kind === "question-answered"
        ? notification.data.replierRole
        : undefined;
    }

    it("as instructor for this course's Instructor", () => {
      expect(replierRoleFor(base.instructor.id)).toBe("instructor");
    });

    it("as platform_admin for a Platform Admin", () => {
      const admin = addUser("Ada Admin", schema.UserRole.Admin);
      expect(replierRoleFor(admin.id)).toBe("platform_admin");
    });

    it("not at all for another course's Instructor", () => {
      const other = addUser("Other Instructor", schema.UserRole.Instructor);
      expect(replierRoleFor(other.id)).toBeNull();
    });

    it("not at all for a Student", () => {
      const student = addUser("Sam Student", schema.UserRole.Student);
      expect(replierRoleFor(student.id)).toBeNull();
    });
  });

  it("keeps refusing a Reply to a Reply", () => {
    const question = askQuestion();
    const reply = postComment(
      db,
      base.instructor.id,
      lessonId,
      question.id,
      "An answer"
    ).comment;

    expect(() =>
      postComment(db, base.user.id, lessonId, reply.id, "Nested")
    ).toThrow("Replies can only be one level deep");
  });
});
