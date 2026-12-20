import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { shadowingCopy } from "../../../content/shadowing";
import {
  ScoreReportPanel,
  submitScoreReportRequest,
} from "./score-report-panel";

const ATTEMPT_ID = "11111111-1111-4111-8111-111111111111";

describe("ScoreReportPanel", () => {
  it("renders trigger button collapsed by default with aria-expanded=false", () => {
    const html = renderToStaticMarkup(
      <ScoreReportPanel attemptId={ATTEMPT_ID} />,
    );
    expect(html).toContain(shadowingCopy.repeat.report.openButton);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain(shadowingCopy.repeat.report.submit);
  });

  describe("submitScoreReportRequest", () => {
    it("returns validation error when reason is missing without calling fetch", async () => {
      const fetchMock = vi.fn();
      const res = await submitScoreReportRequest(
        { attemptId: ATTEMPT_ID, reason: null, note: "" },
        fetchMock as unknown as typeof fetch,
      );
      expect(res).toEqual({
        ok: false,
        message: shadowingCopy.repeat.report.missingReason,
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("submits POST /api/score-reports and returns thank-you message on 201", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: "22222222-2222-4222-8222-222222222222",
            attemptId: ATTEMPT_ID,
            reason: "correct_marked_wrong",
            createdAt: "2026-12-20T09:00:00.000Z",
          }),
          { status: 201 },
        ),
      );

      const res = await submitScoreReportRequest(
        {
          attemptId: ATTEMPT_ID,
          reason: "correct_marked_wrong",
          note: "  Đọc rõ âm cuối  ",
        },
        fetchMock as unknown as typeof fetch,
      );

      expect(fetchMock).toHaveBeenCalledWith("/api/score-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attemptId: ATTEMPT_ID,
          reason: "correct_marked_wrong",
          note: "Đọc rõ âm cuối",
        }),
      });
      expect(res).toEqual({
        ok: true,
        duplicate: false,
        message: shadowingCopy.repeat.report.thankYou,
      });
    });

    it("treats 409 duplicate as already reported", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ code: "duplicate", message: "Duplicate" }),
          { status: 409 },
        ),
      );

      const res = await submitScoreReportRequest(
        { attemptId: ATTEMPT_ID, reason: "other", note: "" },
        fetchMock as unknown as typeof fetch,
      );

      expect(res).toEqual({
        ok: true,
        duplicate: true,
        message: shadowingCopy.repeat.report.duplicate,
      });
    });

    it("returns server message on 4xx/5xx or generic error on network failure", async () => {
      const serverErrFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "Không tìm thấy lượt chấm này." }), {
          status: 404,
        }),
      );
      expect(
        await submitScoreReportRequest(
          { attemptId: ATTEMPT_ID, reason: "wrong_not_caught", note: "" },
          serverErrFetch as unknown as typeof fetch,
        ),
      ).toEqual({
        ok: false,
        message: "Không tìm thấy lượt chấm này.",
      });

      const networkErrFetch = vi.fn().mockRejectedValue(new Error("offline"));
      expect(
        await submitScoreReportRequest(
          { attemptId: ATTEMPT_ID, reason: "wrong_not_caught", note: "" },
          networkErrFetch as unknown as typeof fetch,
        ),
      ).toEqual({
        ok: false,
        message: shadowingCopy.repeat.report.genericError,
      });
    });
  });
});
