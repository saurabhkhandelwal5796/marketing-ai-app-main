"use client";

export default function Card({ className = "", children }) {
  return <div className={`rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs ${className}`}>{children}</div>;
}

