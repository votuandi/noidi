import { describe, expect, it } from "vitest";
import { learnerStates, stateOf } from "./status";

describe("learner states", () => {
  it("defaults to new", () => expect(stateOf(learnerStates([], []), "a")).toEqual({ kind: "new" }));
  it("marks progress", () => expect(stateOf(learnerStates([{ lesson_id: "a", completed_at: null }], []), "a")).toEqual({ kind: "in-progress" }));
  it("completes without score", () => expect(stateOf(learnerStates([{ lesson_id: "a", completed_at: "now" }], [{ lesson_id: "b", score: 100 }]), "a")).toEqual({ kind: "done", score: null }));
  it("rounds the best score for the same lesson", () => expect(stateOf(learnerStates([{ lesson_id: "a", completed_at: "now" }], [{ lesson_id: "a", score: 72.4 }, { lesson_id: "a", score: 88.6 }, { lesson_id: "b", score: 100 }]), "a")).toEqual({ kind: "done", score: 89 }));
});
