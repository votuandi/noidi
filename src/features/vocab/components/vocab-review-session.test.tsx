import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { VocabNotebookItem } from "../notebook-filter";
import { VocabReviewSession } from "./vocab-review-session";

// The test runner has no DOM. Keep component state across renders, invoke the
// real button handlers, and inspect the markup produced by React DOM Server.
const hooks = vi.hoisted(() => ({ slots: [] as unknown[], index: 0 }));
vi.mock("react", async importOriginal => {
  const react = await importOriginal<typeof import("react")>();
  function useState(initial: unknown) {
    const i = hooks.index++;
    if (!(i in hooks.slots)) hooks.slots[i] = initial;
    return [hooks.slots[i], (next: unknown) => {
      hooks.slots[i] = typeof next === "function" ? next(hooks.slots[i]) : next;
    }];
  }
  return { ...react, useState, useRef: (current: unknown) => useState({ current })[0],
    useEffect: vi.fn(), useEffectEvent: (fn: unknown) => fn };
});
vi.mock("../use-clip-player", () => ({ useClipPlayer: () => ({ stop: vi.fn() }) }));
vi.mock("motion/react", () => ({ AnimatePresence: "div", motion: { div: "div" }, useReducedMotion: () => true }));
vi.mock("./vocab-speak-practice", () => ({ VocabSpeakPractice: () => null }));

const card: VocabNotebookItem = {
  id: "a", term: "deadline", meaningVi: "hạn chót", ipa: "/ded/", meaningSource: "approved",
  contextText: "Meet the deadline.", audioUrl: "/sentence.mp3", startMs: 0, endMs: 900,
  lessonId: null, lessonSlug: null, lessonTitle: null, lessonDurationMs: 1200,
  ease: 2.5, intervalDays: 0, dueAt: new Date(0).toISOString(), createdAt: new Date(0).toISOString(),
};

const request = vi.fn();
beforeEach(() => {
  hooks.slots.length = 0;
  vi.stubGlobal("fetch", request.mockReset().mockImplementation(async (_, init) => {
    const { id } = JSON.parse(init.body);
    return Response.json({ id, ease: 2.3, intervalDays: 0, dueAt: new Date().toISOString() });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); });

type ElementProps = { children?: ReactNode; onClick?: () => void | Promise<void>; disabled?: boolean };
function findButton(node: ReactNode, label: string): ElementProps | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<ElementProps>(child)) continue;
    if (child.props.onClick && renderToStaticMarkup(child).includes(label)) return child.props;
    const nested = findButton(child.props.children, label);
    if (nested) return nested;
  }
}

function mount(queue = [card]) {
  const props = { initialQueue: queue, totalDueCount: queue.length, learnerLevel: "B1" as const,
    speechThreshold: { good: 80, warn: 60 }, onCardReviewed: vi.fn(), onExit: vi.fn() };
  function render() {
    hooks.index = 0;
    return VocabReviewSession(props);
  }
  function button(label: string) {
    const found = findButton(render(), label);
    if (!found?.onClick) throw Error(label);
    return { click: found.onClick, disabled: found.disabled };
  }
  return { html: () => renderToStaticMarkup(render()), button,
    flip: () => button("Lật thẻ xem nghĩa").click(), reviewed: props.onCardReviewed };
}

it("keeps the entire answer out of the front HTML", () => {
  const html = mount().html();
  for (const value of ["deadline", "hạn chót", "Meet the", "/ded/"]) expect(html).not.toContain(value);
  expect(html).toContain("Nghe câu");
});
it("reveals pronunciation, translated meaning, sentence and four ratings", () => {
  const view = mount();
  view.flip();
  const html = view.html();
  for (const value of ["deadline", "/ded/", "hạn chót", "Quên", "Khó", "Nhớ", "Dễ"]) expect(html).toContain(value);
  expect(html.replace(/<[^>]*>/g, "")).toContain(card.contextText);
});
it("posts only id and rating, then repeats a forgotten card", async () => {
  const view = mount([card, { ...card, id: "b", term: "meeting" }]);
  view.flip();
  await view.button("Quên").click();
  expect(request).toHaveBeenCalledWith("/api/vocab/review", expect.objectContaining({
    method: "POST", body: JSON.stringify({ id: "a", rating: "again" }),
  }));
  expect(view.html()).not.toContain("deadline");
  view.flip();
  expect(view.html()).toContain("meeting");
  await view.button("Nhớ").click();
  view.flip();
  expect(view.html()).toContain("deadline");
  await view.button("Dễ").click();
  expect(view.html()).toContain("3 lượt ôn · Nhớ ngay lần đầu 50%");
});
it("blocks a second rating while pending", async () => {
  const pending = Promise.withResolvers<Response>();
  request.mockReturnValueOnce(pending.promise);
  const view = mount();
  view.flip();
  const good = view.button("Nhớ");
  const first = good.click();
  good.click();
  expect(view.button("Nhớ").disabled).toBe(true);
  expect(request).toHaveBeenCalledTimes(1);
  pending.resolve(Response.json({ id: card.id }));
  await first;
  expect(view.reviewed).toHaveBeenCalledTimes(1);
});
it("allows text review without audio", async () => {
  const view = mount([{ ...card, audioUrl: null }]);
  expect(view.html()).toContain("Chưa có âm thanh");
  view.flip();
  await view.button("Khó").click();
  expect(view.html()).toContain("Hoàn thành lượt ôn");
});
