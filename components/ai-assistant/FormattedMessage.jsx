"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

function renderInline(text) {
  if (!text) return null;
  const tokens = String(text).split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#032d60]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-[#444444]">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#eef4ff] px-1 py-0.5 font-mono text-[11px] font-medium text-[#014486]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function CodeBlock({ code, lang }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  return (
    <div className="my-2 overflow-hidden rounded-md border border-[#dddbda] bg-[#fafaf9]">
      <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#f3f3f3] px-2.5 py-1">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#706e6b]">
          {lang || "Snippet"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#dddbda] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#444444] transition hover:border-[#0176d3] hover:text-[#0176d3]"
        >
          {copied ? <Check size={10} className="text-[#2e844a]" /> : <Copy size={10} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-2.5 font-mono text-[11px] leading-relaxed text-[#181818]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Formats markdown-lite assistant responses into clean scannable blocks
 * (headings, bullet/numbered lists, bold labels, code blocks, and quotes).
 */
export default function FormattedMessage({ content = "", isUser = false }) {
  if (isUser) {
    return <p className="whitespace-pre-line text-xs font-medium leading-relaxed">{content}</p>;
  }

  const raw = String(content || "");
  const segments = raw.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-[#181818]">
      {segments.map((segment, sIdx) => {
        if (!segment) return null;

        if (segment.startsWith("```") && segment.endsWith("```")) {
          const inner = segment.slice(3, -3);
          const newlineIdx = inner.indexOf("\n");
          const lang = newlineIdx > -1 ? inner.slice(0, newlineIdx).trim() : "";
          const code = newlineIdx > -1 ? inner.slice(newlineIdx + 1).trimEnd() : inner.trim();
          return <CodeBlock key={sIdx} code={code} lang={lang} />;
        }

        const lines = segment.split("\n");
        const elements = [];
        let listItems = [];
        let listType = null;

        const flushList = (keySuffix) => {
          if (!listItems.length) return;
          if (listType === "ol") {
            elements.push(
              <ol key={`ol-${sIdx}-${keySuffix}`} className="ml-4 list-decimal space-y-1 text-[#181818]">
                {listItems.map((item, idx) => (
                  <li key={idx} className="pl-0.5 leading-relaxed">
                    {renderInline(item)}
                  </li>
                ))}
              </ol>
            );
          } else {
            elements.push(
              <ul key={`ul-${sIdx}-${keySuffix}`} className="ml-4 list-disc space-y-1 text-[#181818]">
                {listItems.map((item, idx) => (
                  <li key={idx} className="pl-0.5 leading-relaxed">
                    {renderInline(item)}
                  </li>
                ))}
              </ul>
            );
          }
          listItems = [];
          listType = null;
        };

        lines.forEach((rawLine, lIdx) => {
          const line = rawLine.trimEnd();
          const trimmed = line.trim();

          if (!trimmed) {
            flushList(lIdx);
            return;
          }

          const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
          if (headingMatch) {
            flushList(lIdx);
            const level = headingMatch[1].length;
            const headingCls =
              level === 1
                ? "mt-2 text-sm font-bold text-[#032d60]"
                : level === 2
                ? "mt-1.5 text-[13px] font-bold text-[#032d60]"
                : "mt-1 text-xs font-bold uppercase tracking-wide text-[#0176d3]";
            elements.push(
              <p key={`h-${sIdx}-${lIdx}`} className={headingCls}>
                {renderInline(headingMatch[2])}
              </p>
            );
            return;
          }

          const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
          if (olMatch) {
            if (listType && listType !== "ol") flushList(lIdx);
            listType = "ol";
            listItems.push(olMatch[1]);
            return;
          }

          const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
          if (ulMatch) {
            if (listType && listType !== "ul") flushList(lIdx);
            listType = "ul";
            listItems.push(ulMatch[1]);
            return;
          }

          if (trimmed.startsWith(">")) {
            flushList(lIdx);
            elements.push(
              <blockquote
                key={`q-${sIdx}-${lIdx}`}
                className="border-l-2 border-[#0176d3] bg-[#eef4ff]/50 px-2.5 py-1 text-xs italic text-[#444444]"
              >
                {renderInline(trimmed.slice(1).trim())}
              </blockquote>
            );
            return;
          }

          flushList(lIdx);
          elements.push(
            <p key={`p-${sIdx}-${lIdx}`} className="leading-relaxed">
              {renderInline(trimmed)}
            </p>
          );
        });

        flushList("end");
        return <div key={sIdx} className="space-y-1.5">{elements}</div>;
      })}
    </div>
  );
}
