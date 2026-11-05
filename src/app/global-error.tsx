"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import "./globals.css";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);

  return (
    <html lang="vi">
      <head><title>Đã có lỗi · NóiĐi</title></head>
      <body className="flex min-h-full items-center justify-center bg-white p-8 font-sans text-ink">
        <div className="flex max-w-md flex-col gap-4 text-center">
          <h1 className="font-display text-3xl font-bold">Đã có lỗi xảy ra</h1>
          <p className="text-ink-soft">NóiĐi gặp sự cố. Lỗi đã được ghi lại để sửa.</p>
          <Button tone="blue" onClick={retry}>Thử lại</Button>
        </div>
      </body>
    </html>
  );
}
