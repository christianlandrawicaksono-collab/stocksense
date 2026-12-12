"use client";

import { useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { buildWorkspacePath } from "@/lib/auth-ui";

function TerminalRedirectContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const targetUrl = buildWorkspacePath({
      pathname: "/",
      currentSearchParams: searchParams,
      mode: "terminal",
    });
    router.replace(targetUrl);
  }, [searchParams, router]);

  return (
    <div className="min-h-screen bg-[#0C1017] flex items-center justify-center text-slate-400 text-xs font-mono">
      Memuat Terminal...
    </div>
  );
}

export default function TerminalPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0C1017]" />}>
      <TerminalRedirectContent />
    </Suspense>
  );
}

