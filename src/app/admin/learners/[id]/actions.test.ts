import { beforeEach, expect, it, vi } from "vitest";
import { adminCopy } from "../../../../content/admin";
import { deleteLearnerAccountAction as remove } from "./actions";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  system: vi.fn(),
  one: vi.fn(),
  query: vi.fn(),
  deleteUserAccount: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("next/cache", () => mocks);
vi.mock("../../../../lib/auth/session", () => mocks);
vi.mock("../../../../lib/db", () => mocks);
vi.mock("../../../../lib/privacy/account", () => mocks);

const admin = { id: "00000000-0000-4000-8000-00000000005a", email: "admin@example.org" };
const target = { id: "00000000-0000-4000-8000-000000000052", email: "learner@example.org", isAdmin: false };
const input = { userId: target.id, confirmEmail: " Learner@example.org ", reason: " request " };
const copy = adminCopy.learnersPage;
beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireAdmin.mockResolvedValue(admin);
  mocks.system.mockImplementation((fn) => fn({ one: mocks.one, query: mocks.query }));
  mocks.one.mockResolvedValue(target);
  mocks.deleteUserAccount.mockImplementation(async (_user, opts?: { onDelete?: (db: { query: typeof mocks.query }, files: number) => Promise<void> }) => {
    if (opts?.onDelete) await opts.onDelete({ query: mocks.query }, 3);
    return { deletedFiles: 3 };
  });
});

it("gates the action before lookup or deletion", async () => {
  mocks.requireAdmin.mockRejectedValue(new Error("redirect"));
  await expect(remove(input)).rejects.toThrow("redirect");
  expect(mocks.system).not.toHaveBeenCalled();
  expect(mocks.deleteUserAccount).not.toHaveBeenCalled();
});

it.each([
  ["invalid UUID", { userId: "bad" }, copy.invalid],
  ["self", { userId: admin.id }, copy.self],
  ["uppercase self", { userId: admin.id.toUpperCase() }, copy.self],
  ["long reason", { reason: "x".repeat(201) }, copy.tooLong],
] as const)("rejects %s before lookup", async (_, changes, message) => {
  expect(await remove({ ...input, ...changes })).toEqual({ ok: false, message });
  expect(mocks.system).not.toHaveBeenCalled();
  expect(mocks.deleteUserAccount).not.toHaveBeenCalled();
  expect(mocks.query).not.toHaveBeenCalled();
});

it.each([
  ["missing", null, input, copy.missing],
  ["admin", { ...target, isAdmin: true }, input, copy.otherAdmin],
  ["email mismatch", target, { ...input, confirmEmail: "wrong" }, copy.mismatch],
] as const)("blocks %s", async (_, row, request, message) => {
  mocks.one.mockResolvedValue(row);
  expect(await remove(request)).toEqual({ ok: false, message });
  expect(mocks.deleteUserAccount).not.toHaveBeenCalled();
  expect(mocks.query).not.toHaveBeenCalled();
});

it("skips logging when file deletion fails", async () => {
  mocks.deleteUserAccount.mockRejectedValue(new Error("storage"));
  expect(await remove(input)).toEqual({ ok: false, message: copy.failed });
  expect(mocks.query).not.toHaveBeenCalled();
  expect(mocks.revalidatePath).not.toHaveBeenCalled();
});

it("logs the masked target atomically inside deletion and scrubs email in reason", async () => {
  expect(
    await remove({ ...input, reason: " User LEARNER@example.org asked to delete " }),
  ).toEqual({ ok: true, deletedFiles: 3 });
  expect(mocks.deleteUserAccount).toHaveBeenCalledWith(
    { id: target.id },
    expect.objectContaining({ onDelete: expect.any(Function) }),
  );
  expect(mocks.query).toHaveBeenCalledWith(
    expect.stringContaining("insert into public.admin_account_deletion_log"),
    [target.id, "l***@example.org", admin.id, admin.email, "User l***@example.org asked to delete", 3],
  );
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/learners");
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/dashboard");
});

it("aborts and does not revalidate when atomic audit insert fails", async () => {
  mocks.query.mockRejectedValue(new Error("log"));
  expect(await remove(input)).toEqual({ ok: false, message: copy.failed });
  expect(mocks.revalidatePath).not.toHaveBeenCalled();
});

it("rejects reason that exceeds 200 chars after masking before touching files", async () => {
  const shortTarget = { ...target, email: "ab@example.org" };
  mocks.one.mockResolvedValue(shortTarget);
  const longAfterMask = `${"x".repeat(185)} ab@example.org`;
  expect(longAfterMask.length).toBe(200);
  expect(
    await remove({ userId: shortTarget.id, confirmEmail: shortTarget.email, reason: longAfterMask }),
  ).toEqual({ ok: false, message: copy.tooLong });
  expect(mocks.deleteUserAccount).not.toHaveBeenCalled();
  expect(mocks.query).not.toHaveBeenCalled();
});

it("returns missing and does not log or revalidate when target was concurrently deleted", async () => {
  mocks.deleteUserAccount.mockResolvedValue({ deletedFiles: 0 });
  expect(await remove(input)).toEqual({ ok: false, message: copy.missing });
  expect(mocks.query).not.toHaveBeenCalled();
  expect(mocks.revalidatePath).not.toHaveBeenCalled();
});
