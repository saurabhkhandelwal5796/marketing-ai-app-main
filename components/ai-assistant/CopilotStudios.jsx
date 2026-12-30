"use client";

import { useRef, useState } from "react";
import {
  Bot,
  FileSpreadsheet,
  FileText,
  Lightbulb,
  Mail,
  Send,
  Share2,
  Sparkles,
  Upload,
  Users,
  Wand2,
  X,
} from "lucide-react";

export const COPILOT_EXPERTS = [
  {
    id: "marketing",
    label: "Marketing Expert",
    badge: "Agent",
    icon: Bot,
    desc: "B2B SaaS campaign & funnel strategies",
    framing: "Respond as a senior B2B SaaS Marketing Strategist focused on pipeline ROI, ICP targeting, and multi-channel execution.",
    prompts: [
      { category: "Strategy", text: "Build a 30-day multi-channel B2B lead generation plan for SaaS decision-makers." },
      { category: "Hooks", text: "Generate 5 high-converting campaign angles for IT consulting services." },
    ],
  },
  {
    id: "sales",
    label: "Sales Expert",
    badge: "Agent",
    icon: Users,
    desc: "Objection handling & discovery call prep",
    framing: "Respond as an Enterprise B2B Sales Coach with crisp talk tracks, discovery questions, and objection-handling frameworks.",
    prompts: [
      { category: "Outreach", text: "Create a B2B cold call script with 3 common price/timing objection responses." },
      { category: "Discovery", text: "List 8 high-impact discovery call questions for mid-market operations leaders." },
    ],
  },
  {
    id: "linkedin",
    label: "LinkedIn Generator",
    badge: "Copy",
    icon: Share2,
    desc: "Thought-leadership posts & DM sequences",
    framing: "Respond as a LinkedIn B2B Growth Copywriter crafting scroll-stopping hooks, scannable formatting, and non-salesy CTAs.",
    prompts: [
      { category: "Post", text: "Write 3 engaging LinkedIn posts with strong hooks for B2B SaaS founders." },
      { category: "DM", text: "Create 5 personalized LinkedIn connection + follow-up outreach messages." },
    ],
  },
  {
    id: "email",
    label: "Email Generator",
    badge: "Copy",
    icon: Mail,
    desc: "Cold outbound & nurture sequences",
    framing: "Respond as a B2B Cold Email Deliverability & Conversion Specialist writing short (<120 words), personalized emails with clear subject lines.",
    prompts: [
      { category: "Cold Email", text: "Write a 3-step cold email sequence for commercial real estate directors." },
      { category: "Follow-up", text: "Draft 3 polite no-reply follow-up emails that re-spark executive interest." },
    ],
  },
  {
    id: "prompt",
    label: "Prompt Generator",
    badge: "Tools",
    icon: Sparkles,
    desc: "Optimize & structure reusable prompts",
    framing: "Respond as an AI Prompt Engineer who transforms rough ideas into structured role/context/constraint/output prompts.",
    prompts: [
      { category: "Optimize", text: "Turn 'write ad copy for ERP consulting' into a reusable, high-precision prompt template." },
      { category: "Workflow", text: "Design an AI prompt chain to turn a client brief into a campaign calendar and 5 posts." },
    ],
  },
];

export const DEFAULT_STARTER_PROMPTS = [
  { category: "Cold Email", text: "Generate a concise B2B cold email for real estate decision-makers." },
  { category: "LinkedIn", text: "Create 5 LinkedIn outreach messages for IT & consulting prospects." },
  { category: "Cold Call", text: "Generate a B2B cold call opening script with objection handlers." },
  { category: "Strategy", text: "Suggest 5 high-ROI SaaS lead generation campaign ideas." },
  { category: "Content", text: "Generate 10 high-intent B2B blog and case study content ideas." },
  { category: "Framework", text: "Explain a full-funnel B2B lead generation framework step by step." },
];

/** Structured form studio that builds tailored prompts and dispatches them into a Copilot thread. */
export function CopyStudioView({ campaigns = [], selectedCampaignId = "", onSelectCampaignId, onRunPrompt, loading }) {
  const [copyType, setCopyType] = useState("LinkedIn Post");
  const [audience, setAudience] = useState("B2B SaaS Founders & Ops Leaders");
  const [tone, setTone] = useState("Executive & Consultative");
  const [offer, setOffer] = useState("");
  const [extraNotes, setExtraNotes] = useState("");

  const activeCampaign = campaigns.find((c) => c.id === selectedCampaignId) || null;

  const handleGenerate = (e) => {
    e.preventDefault();
    const lines = [
      `Create a high-converting ${copyType}.`,
      activeCampaign
        ? `Linked Campaign: ${activeCampaign.name}${activeCampaign.company ? ` (${activeCampaign.company})` : ""}${activeCampaign.goal ? ` — Goal: ${activeCampaign.goal}` : ""}.`
        : null,
      audience.trim() ? `Target Audience / ICP: ${audience.trim()}.` : null,
      `Tone & Style: ${tone}.`,
      offer.trim() ? `Core Offer / CTA: ${offer.trim()}.` : null,
      extraNotes.trim() ? `Additional Context: ${extraNotes.trim()}` : null,
      "Provide 2 ready-to-use variations plus recommended subject lines or hooks.",
    ].filter(Boolean);

    const expertHint =
      copyType === "LinkedIn Post" || copyType === "LinkedIn DM Sequence"
        ? "linkedin"
        : copyType === "Cold Email Sequence"
        ? "email"
        : copyType === "Cold Call Script"
        ? "sales"
        : "marketing";

    onRunPrompt(lines.join("\n"), {
      titleHint: `${copyType}${activeCampaign ? ` · ${activeCampaign.name.slice(0, 18)}` : ""}`,
      expertId: expertHint,
    });
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#fafaf9]/60 p-4 custom-sidebar-scroll">
      <div className="mx-auto max-w-3xl space-y-3">
        <div className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#f3f3f3] pb-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#eef4ff] text-[#0176d3]">
                <Wand2 size={14} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#032d60]">Prompt &amp; Copy Studio</h2>
                <p className="text-[11px] text-[#706e6b]">
                  Configure structured parameters and launch straight into an active Copilot thread.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#eef4ff] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0176d3]">
              2 Variations Output
            </span>
          </div>

          <form onSubmit={handleGenerate} className="space-y-3">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">
                Asset Format
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "LinkedIn Post",
                  "LinkedIn DM Sequence",
                  "Cold Email Sequence",
                  "Cold Call Script",
                  "Ad Copy & Hooks",
                  "Campaign Launch Plan",
                ].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCopyType(type)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      copyType === type
                        ? "border-[#0176d3] bg-[#0176d3] text-white"
                        : "border-[#dddbda] bg-white text-[#444444] hover:border-[#0176d3] hover:text-[#0176d3]"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">
                  Link Campaign (Optional)
                </label>
                <select
                  value={selectedCampaignId}
                  onChange={(e) => onSelectCampaignId?.(e.target.value)}
                  className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                >
                  <option value="">No specific campaign</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.campaign_no ? `C-${String(c.campaign_no).padStart(3, "0")} · ` : ""}
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">
                  Voice &amp; Tone
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                >
                  <option value="Executive & Consultative">Executive &amp; Consultative</option>
                  <option value="Bold & Direct">Bold &amp; Direct</option>
                  <option value="Storytelling & Relatable">Storytelling &amp; Relatable</option>
                  <option value="Data-Driven & Analytical">Data-Driven &amp; Analytical</option>
                  <option value="Warm & Conversational">Warm &amp; Conversational</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">
                  Target Audience / ICP
                </label>
                <input
                  type="text"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  placeholder="e.g., VP Marketing at 50-500 employee SaaS"
                  className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">
                  Key Value Prop / CTA
                </label>
                <input
                  type="text"
                  value={offer}
                  onChange={(e) => setOffer(e.target.value)}
                  placeholder="e.g., Book a 15-min pipeline audit"
                  className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">
                Specific Pain Points, Proof Metrics, or Constraints
              </label>
              <textarea
                rows={3}
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
                placeholder="Optional: paste client metrics, case study wins, event hook (e.g., Diwali B2B outreach), or words to avoid..."
                className="w-full rounded-md border border-[#c9c9c9] bg-white p-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#f3f3f3] pt-3">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#0176d3] px-4 text-xs font-semibold text-white transition hover:bg-[#014486] disabled:opacity-55"
              >
                <Send size={12} />
                {loading ? "Generating..." : "Generate in Chat"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

/** In-browser brief/CSV analyzer that summarizes text files and dispatches grounded prompts to chat. */
export function BriefAnalyzerView({ onRunPrompt, loading }) {
  const fileInputRef = useRef(null);
  const [fileName, setFileName] = useState("");
  const [briefText, setBriefText] = useState("");
  const [readError, setReadError] = useState("");

  const handleFile = (file) => {
    if (!file) return;
    setReadError("");
    const maxBytes = 250 * 1024;
    if (file.size > maxBytes) {
      setReadError("File exceeds 250 KB limit. Paste the key section below or upload a smaller text/CSV brief.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setFileName(file.name);
      setBriefText(String(reader.result || ""));
    };
    reader.onerror = () => setReadError("Could not read file. Try .txt, .md, .csv, or .json.");
    reader.readAsText(file);
  };

  const wordCount = briefText.trim() ? briefText.trim().split(/\s+/).length : 0;
  const lineCount = briefText ? briefText.split(/\r?\n/).length : 0;

  const runBriefAction = (instruction, expertId = "marketing") => {
    const trimmed = briefText.trim();
    if (!trimmed || loading) return;
    const clipped = trimmed.length > 7500 ? `${trimmed.slice(0, 7500)}\n...[truncated]` : trimmed;
    const prompt = `${instruction}\n\n${fileName ? `Source File: ${fileName}\n` : ""}Brief / Data Content:\n${clipped}`;
    onRunPrompt(prompt, {
      titleHint: fileName ? `Brief · ${fileName.slice(0, 20)}` : "Brief Analysis",
      expertId,
    });
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#fafaf9]/60 p-4 custom-sidebar-scroll">
      <div className="mx-auto max-w-3xl space-y-3">
        <div className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#f3f3f3] pb-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#eef4ff] text-[#0176d3]">
                <FileSpreadsheet size={14} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#032d60]">Document &amp; CSV Brief Analyzer</h2>
                <p className="text-[11px] text-[#706e6b]">
                  Upload or paste a campaign brief, client notes, or leads CSV snippet to analyze with AI Copilot.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.csv,.json,.log"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
              >
                <Upload size={12} />
                Upload .txt / .csv / .md
              </button>
            </div>
          </div>

          {readError ? (
            <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-[#ba0517]">
              {readError}
            </div>
          ) : null}

          {fileName ? (
            <div className="mb-2 flex items-center justify-between rounded-md border border-[#0176d3]/30 bg-[#eef4ff] px-3 py-1.5 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-[#032d60]">
                <FileText size={13} className="text-[#0176d3]" />
                {fileName}
              </span>
              <button
                type="button"
                onClick={() => {
                  setFileName("");
                  setBriefText("");
                }}
                className="cursor-pointer rounded p-0.5 text-[#706e6b] hover:text-[#ba0517]"
                title="Clear file"
              >
                <X size={13} />
              </button>
            </div>
          ) : null}

          <textarea
            rows={7}
            value={briefText}
            onChange={(e) => setBriefText(e.target.value)}
            placeholder="Paste meeting notes, product positioning brief, target account CSV rows, or campaign specs here..."
            className="w-full rounded-md border border-[#c9c9c9] bg-white p-2.5 font-mono text-xs text-[#181818] outline-none focus:border-[#0176d3]"
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#706e6b]">
            <span>
              {wordCount} words · {lineCount} lines
            </span>
            <span>Analyzed directly via AI Assistant chat</span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#f3f3f3] pt-3 sm:grid-cols-2">
            {[
              {
                label: "Summarize & Extract Takeaways",
                instruction: "Summarize this brief into executive bullet takeaways, target audience, and key goals.",
                expertId: "marketing",
              },
              {
                label: "Extract Pain Points & Angles",
                instruction: "Identify the top 5 buyer pain points and strongest messaging angles from this document.",
                expertId: "sales",
              },
              {
                label: "Build Campaign & Milestones",
                instruction: "Turn this brief into a structured B2B campaign plan with milestones and channel mix.",
                expertId: "marketing",
              },
              {
                label: "Draft LinkedIn + Email Outreach",
                instruction: "Based on this brief, write 1 LinkedIn post and 1 short cold email tailored to the audience.",
                expertId: "linkedin",
              },
            ].map((action) => (
              <button
                key={action.label}
                type="button"
                disabled={!briefText.trim() || loading}
                onClick={() => runBriefAction(action.instruction, action.expertId)}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2 text-left text-xs font-semibold text-[#032d60] transition hover:border-[#0176d3] hover:bg-[#eef4ff] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="flex items-center gap-1.5">
                  <Lightbulb size={13} className="shrink-0 text-[#0176d3]" />
                  {action.label}
                </span>
                <Send size={11} className="shrink-0 text-[#0176d3]" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
