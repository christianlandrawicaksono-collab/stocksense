import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft, Compass, Loader2, Lock } from "lucide-react";
import { SharedCanvasViewer } from "@/components/canvas/SharedCanvasViewer";
import { getPublicCanvasSnapshot } from "@/lib/user-data-server";

interface CanvasSharePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: CanvasSharePageProps): Promise<Metadata> {
  const { slug } = await params;
  const snapshot = await getPublicCanvasSnapshot(slug);

  if (!snapshot) {
    return {
      title: "Snapshot Canvas Tidak Ditemukan",
      description:
        "Tautan snapshot Research Canvas StocksSense tidak ditemukan atau telah dicabut oleh pembuatnya.",
    };
  }

  return {
    title: `${snapshot.title} — Canvas Snapshot`,
    description: `Papan investigasi riset BEI read-only oleh ${snapshot.authorLabel} (${snapshot.board.nodes.length} kartu, ${snapshot.board.edges.length} relasi).`,
    openGraph: {
      title: `${snapshot.title} — StocksSense Research Canvas`,
      description: `Snapshot riset saham IDX oleh ${snapshot.authorLabel}. Buka untuk meninjau atau menyalin ke papan Anda.`,
      type: "article",
    },
  };
}

function CanvasShareLoadingShell() {
  return (
    <main className="min-h-screen bg-[#F2EFE7] text-[#1D1B18] flex items-center justify-center p-4">
      <div className="max-w-sm w-full rounded-[10px] border border-[#D8D1C2] bg-[#FCFBF7] p-6 shadow-lg flex items-center justify-center gap-2.5 text-xs font-mono text-[#5C564C]">
        <Loader2 className="w-4 h-4 animate-spin text-[#1E7B85]" aria-hidden="true" />
        <span>Memuat Snapshot Research Canvas...</span>
      </div>
    </main>
  );
}

async function CanvasShareContent({ params }: CanvasSharePageProps) {
  await connection();
  const { slug } = await params;
  const snapshot = await getPublicCanvasSnapshot(slug);

  if (!snapshot) {
    return (
      <main className="min-h-screen bg-[#F2EFE7] text-[#1D1B18] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-[10px] border border-[#D8D1C2] bg-[#FCFBF7] p-6 shadow-xl space-y-4 text-center">
          <div className="mx-auto w-10 h-10 rounded-full bg-[#EFECE3] border border-[#D8D1C2] flex items-center justify-center text-[#5C564C]">
            <Lock className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#1E7B85] font-semibold">
              Research Canvas Snapshot
            </p>
            <h1 className="font-serif font-bold text-lg text-[#1D1B18]">
              Snapshot Tidak Ditemukan atau Sudah Dicabut
            </h1>
            <p className="text-xs leading-relaxed text-[#5C564C]">
              Tautan papan investigasi ini mungkin sudah dihapus oleh pemiliknya atau kode tautan
              tidak valid.
            </p>
          </div>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/?mode=canvas"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-[#1E7B85] hover:bg-[#17646D] text-white text-xs font-semibold transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buka Research Canvas</span>
            </Link>
            <Link
              href="/?mode=berita"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] border border-[#D8D1C2] bg-white hover:bg-[#EFECE3] text-[#1D1B18] text-xs font-medium transition"
            >
              <Compass className="w-3.5 h-3.5 text-[#1E7B85]" aria-hidden="true" />
              <span>Ke Berita Global</span>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <SharedCanvasViewer snapshot={snapshot} />;
}

export default function CanvasSharePage({ params }: CanvasSharePageProps) {
  return (
    <Suspense fallback={<CanvasShareLoadingShell />}>
      <CanvasShareContent params={params} />
    </Suspense>
  );
}
