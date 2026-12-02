import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb, seedBaseData } from "~/test/setup";
import { rateCourse } from "./ratings.server";

let db: ReturnType<typeof createTestDb>;
let base: ReturnType<typeof seedBaseData>;

beforeEach(() => {
  db = createTestDb();
  base = seedBaseData(db);
});

describe("rateCourse", () => {
  it("tells the Instructor about a first rating", () => {
    const result = rateCourse(db, base.user.id, base.course.id, 4);

    expect(result.rating.rating).toBe(4);
    expect(result.notifications).toEqual([
      {
        kind: "course-rated",
        recipients: [{ id: base.instructor.id, name: "Test Instructor" }],
        actorId: base.user.id,
        data: {
          kind: "course-rated",
          url: `/instructor/analytics?tab=course&course=${base.course.id}`,
          studentName: "Test User",
          courseTitle: "Test Course",
          previousStars: null,
          stars: 4,
        },
      },
    ]);
  });

  it("carries the previous stars when a Student changes their rating", () => {
    rateCourse(db, base.user.id, base.course.id, 2);

    const result = rateCourse(db, base.user.id, base.course.id, 5);

    expect(result.rating.rating).toBe(5);
    expect(result.notifications).toHaveLength(1);
    expect(result.notifications[0].data).toMatchObject({
      kind: "course-rated",
      previousStars: 2,
      stars: 5,
    });
  });

  it("saves but sends nothing when the same stars are re-submitted", () => {
    const first = rateCourse(db, base.user.id, base.course.id, 3);

    const again = rateCourse(db, base.user.id, base.course.id, 3);

    expect(again.rating.id).toBe(first.rating.id);
    expect(again.rating.rating).toBe(3);
    expect(again.notifications).toEqual([]);
  });

  it("still rejects stars outside 1 to 5 and unknown courses", () => {
    expect(() => rateCourse(db, base.user.id, base.course.id, 0)).toThrow(
      "Rating must be a whole number between 1 and 5"
    );
    expect(() => rateCourse(db, base.user.id, base.course.id, 2.5)).toThrow(
      "Rating must be a whole number between 1 and 5"
    );
    expect(() => rateCourse(db, base.user.id, 9999, 4)).toThrow(
      "Course not found"
    );
  });
});
