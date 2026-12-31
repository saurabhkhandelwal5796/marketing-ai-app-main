import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../../lib/authSession";

const OPENAI_URL = "https://api.openai.com/v1/responses";

function extractText(data) {
  if (typeof data?.output_text === "string" && data.output_text.trim()) return data.output_text;
  const outputs = Array.isArray(data?.output) ? data.output : [];
  const chunks = [];
  for (const out of outputs) {
    const content = Array.isArray(out?.content) ? out.content : [];
    for (const item of content) {
      if (typeof item?.text === "string") chunks.push(item.text);
      if (typeof item?.output_text === "string") chunks.push(item.output_text);
    }
  }
  return chunks.join("\n").trim();
}

function parseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callOpenAI(apiKey, systemPrompt, userPrompt) {
  const res = await fetch(OPENAI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      input: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      text: { format: { type: "text" } },
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || "OpenAI request failed.");
  return extractText(data);
}

export async function POST(req) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const mode = String(body?.mode || "generate");
    const platform = body.platform === "Instagram" ? "Instagram" : "LinkedIn";
    const task = body?.task && typeof body.task === "object" ? body.task : {};
    const prompt = String(body?.prompt || "").trim();
    const tone = String(body?.tone || "Executive & Engaging").trim();
    const currentContent = String(body?.currentContent || "").trim();
    const chatMessage = String(body?.chatMessage || "").trim();
    const chatHistory = Array.isArray(body?.chatHistory) ? body.chatHistory : [];

    const taskBrief = [
      "Publishing platform: " + platform,
      platform === "Instagram" ? "Write a visual-first feed caption under 2,200 characters including up to five relevant hashtags. Put the hook first, keep paragraphs short and suggest a natural call to action." : "",
      `Task No: ${task.auto_number || "TSK"}`,
      `Task Title: ${task.title || "Untitled Task"}`,
      `Task Type: ${task.task_type || platform + " Post"}`,
      `Priority: ${task.priority || "Medium"}`,
      task.campaign_name ? `Campaign: ${task.campaign_name}` : null,
      task.milestone_name ? `Milestone: ${task.milestone_name}` : null,
      task.description ? `Description: ${task.description}` : null,
      task.campaign_context ? `Context: ${task.campaign_context}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const apiKey = process.env.OPENAI_API_KEY;

    if (mode === "summarize_task") {
      if (!apiKey) {
        return NextResponse.json({
          summary: {
            objective: task.title || "Deliver the marketing task outcome clearly.",
            targetAudience: "B2B decision-makers and target campaign prospects",
            keyMessage: task.description || "Share practical insights tied to the campaign goal.",
            suggestedAngles: [
              "Problem-to-solution story tailored to the task goal",
              `Actionable checklist post for ${platform} audience engagement`,
              "Case insight + clear soft CTA to start conversations",
            ],
          },
        });
      }

      const raw = await callOpenAI(
        apiKey,
        "You analyze B2B marketing tasks and extract clear post briefs. Return ONLY valid JSON.",
        `Read this task carefully and return ONLY valid JSON:
{
  "objective": "1-2 clear sentences summarizing what the task requires",
  "targetAudience": "Who this post should speak to",
  "keyMessage": "Core takeaway or value proposition",
  "suggestedAngles": ["Angle 1", "Angle 2", "Angle 3"]
}

Task Details:
${taskBrief}`
      );
      const parsed = parseJson(raw);
      return NextResponse.json({
        summary: parsed || {
          objective: raw || task.title,
          targetAudience: "Target B2B buyers",
          keyMessage: task.description || task.title,
          suggestedAngles: [],
        },
      });
    }

    if (mode === "refine_chat") {
      if (!chatMessage) {
        return NextResponse.json({ error: "Please enter a message to refine the post." }, { status: 400 });
      }

      if (!apiKey) {
        const revised = currentContent
          ? `${currentContent}\n\n[${chatMessage}]`
          : `Draft update for "${task.title}": ${chatMessage}`;
        return NextResponse.json({
          reply: "Updated your post draft with your feedback (OPENAI_API_KEY not set, applied offline helper).",
          revisedTitle: task.title || `${platform} Post`,
          revisedContent: revised,
          hashtags: ["#B2BMarketing", `#${platform}`],
        });
      }

      const recentHistory = chatHistory
        .slice(-8)
        .map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${m.content}`)
        .join("\n");

      const raw = await callOpenAI(
        apiKey,
        `You are an expert B2B ${platform} Copywriter helping a marketer refine a ${platform} post through chat. Return ONLY valid JSON.`,
        `Return ONLY valid JSON:
{
  "reply": "Short friendly explanation of what you changed (1-2 sentences)",
  "revisedTitle": "Short internal post title",
  "revisedContent": "The full updated publish-ready ${platform} post body (plain text with line breaks, no markdown bold **)",
  "hashtags": ["#Tag1", "#Tag2", "#Tag3"]
}

Task Context:
${taskBrief}

Current Post Draft:
${currentContent || "(No draft yet — create one based on the task and user request)"}

Recent Conversation:
${recentHistory || "(First edit)"}

User Request:
${chatMessage}`
      );
      const parsed = parseJson(raw);
      if (!parsed?.revisedContent) {
        return NextResponse.json({
          reply: raw || "Here is an updated suggestion.",
          revisedTitle: task.title || `${platform} Post`,
          revisedContent: currentContent || raw,
          hashtags: [],
        });
      }
      return NextResponse.json({
        reply: String(parsed.reply || "Updated the post draft."),
        revisedTitle: String(parsed.revisedTitle || task.title || `${platform} Post`),
        revisedContent: String(parsed.revisedContent || ""),
        hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.map(String).slice(0, 6) : [],
      });
    }

    // Default: mode === "generate"
    if (!apiKey) {
      return NextResponse.json({
        title: `${task.title || platform + " Post"}`,
        content: `Here is a draft ${platform} post for ${task.title || "your campaign"}:\n\n${
          task.description || "Share your key insight and invite discussion in the comments."
        }\n\n${prompt ? `Focus: ${prompt}` : ""}`.trim(),
        hashtags: ["#B2BMarketing", "#Growth", `#${platform}`],
        note: "Draft generated with offline fallback (configure OPENAI_API_KEY for full AI writing).",
      });
    }

    const raw = await callOpenAI(
      apiKey,
      `You are an expert B2B ${platform} Content Strategist. Write scroll-stopping, authentic, publish-ready ${platform} posts in plain readable formatting (avoid markdown ** symbols since ${platform} renders plain text). Return ONLY valid JSON.`,
      `Create a ${platform} post tailored to this task. Return ONLY valid JSON:
{
  "title": "Short descriptive internal title for this post",
  "content": "Full publish-ready ${platform} post text with strong opening hook, short scannable paragraphs, clear value points, and engaging CTA.",
  "hashtags": ["#RelevantTag1", "#RelevantTag2", "#RelevantTag3"],
  "note": "One short tip explaining why this angle works for the task"
}

Tone: ${tone}
User Custom Prompt / Instructions: ${prompt || `Create a high-engagement ${platform} post matching the task deliverables.`}

Task Details:
${taskBrief}`
    );

    const parsed = parseJson(raw);
    if (!parsed?.content) {
      throw new Error("AI did not return a valid post draft. Please try again.");
    }

    return NextResponse.json({
      title: String(parsed.title || task.title || `${platform} Post`),
      content: String(parsed.content || ""),
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.map(String).slice(0, 6) : [],
      note: String(parsed.note || ""),
    });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to run AI post assistant." }, { status: 500 });
  }
}
