"use client";

export default function Loading() {
  return (
    <div className="flex min-h-[calc(100vh-88px)] w-full items-center justify-center bg-[#f3f3f3] px-4 py-8">
      <div className="flex items-center gap-2.5 rounded-lg border border-[#dddbda] bg-white px-4 py-2.5 shadow-2xs">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#dddbda] border-t-[#0176d3]" />
        <p className="text-xs font-semibold text-[#032d60]">Loading workspace...</p>
      </div>
    </div>
  );
}

