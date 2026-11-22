import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";

export default function Forbidden() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      <div className="w-16 h-16 rounded-2xl bg-[#FCE8E6] flex items-center justify-center mb-5 text-[#B3261E]">
        <Lock size={26} />
      </div>
      <h1
        className="text-xl font-bold text-black mb-2"
        style={{ fontFamily: "'Space Grotesk', sans-serif" }}
      >
        403 — Access denied
      </h1>
      <p className="text-[#5C5C5C] text-sm max-w-sm mb-6 leading-relaxed">
        You don&apos;t have permission to view this section. Contact your administrator if you
        believe this is a mistake.
      </p>
      <Link
        href="/admin"
        className="no-btn-slide inline-flex items-center gap-2 text-sm font-semibold text-[#1F3A0B] bg-[#E8F3DA] hover:bg-[#D5EAC0] border border-[#C3E49E] px-4 py-2 rounded-xl transition"
      >
        <ArrowLeft size={15} />
        <span>Back to dashboard</span>
      </Link>
    </div>
  );
}
