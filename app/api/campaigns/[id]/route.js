import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabaseServer";
import { getSessionFromCookies } from "../../../../lib/authSession";
import { fallbackAutoNumberFromId } from "../../../../lib/objectUtils";

const UUID_RE = /^[0-9a-f-]{36}$/i;

const isMissingUpdatedByError = (message = "") =>
  /column .*updated_by.* does not exist/i.test(message) ||
  /Could not find the 'updated_by' column of 'campaigns' in the schema cache/i.test(message);

export async function GET(_req, { params }) {
  try {
    const { id } = await params;
    if (!id) return NextResponse.json({ error: "Campaign id is required." }, { status: 400 });

    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("campaigns")
      .select("*")
      .eq("id", id)
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const actorIds = [data?.created_by, data?.updated_by].filter((v) => typeof v === "string" && UUID_RE.test(v));
    let userById = {};
    if (actorIds.length) {
      const { data: users } = await supabase.from("users").select("id,name").in("id", actorIds);
      userById = Object.fromEntries((users || []).map((u) => [u.id, u.name]));
    }
    const enriched = {
      ...data,
      auto_number: data?.campaign_no || fallbackAutoNumberFromId("C", data?.id),
      created_by_name: userById[data?.created_by] || (data?.created_by && !UUID_RE.test(data.created_by) ? data.created_by : "-"),
      last_modified_by_name: userById[data?.updated_by] || (data?.updated_by && !UUID_RE.test(data.updated_by) ? data.updated_by : "-"),
    };
    return NextResponse.json({ campaign: enriched });
  } catch (error) {
    return NextResponse.json({ error: error?.message || "Failed to fetch campaign." }, { status: 500 });
  }
}

export async function PATCH(req, { params }) {
  try {
    const { id } = await params;
    if (!id) return NextResponse.json({ error: "Campaign id is required." }, { status: 400 });

    const body = await req.json();
    const session = await getSessionFromCookies();
    const currentActor = session?.id || session?.name || session?.email || null;
    if (!currentActor) {
      return NextResponse.json({ error: "Unauthorized. Please log in again." }, { status: 401 });
    }
    const allowedKeys = new Set([
      "name",
      "company",
      "goal",
      "website",
      "attachment_name",
      "description",
      "chat_messages",
      "marketing_plan",
      "selected_step_ids",
      "recommended_actions",
      "selected_actions",
      "outputs",
      "status",
    ]);
    const updates = Object.fromEntries(
      Object.entries(body || {}).filter(([key]) => allowedKeys.has(key))
    );
    updates.last_activity_at = new Date().toISOString();

    const supabase = getSupabaseServerClient();
    let data = null;
    let error = null;
    // ({ data, error } = await supabase
    //   .from("campaigns")
    //   .update({ ...updates, updated_by: currentActor })
    //   .eq("id", id)
    //   .select("*")
    //   .single());

    // if (error && isMissingUpdatedByError(error.message || "")) {
    //   return NextResponse.json(
    //     {
    //       error:
    //         "Audit column updated_by is missing in campaigns table. Please add created_by/updated_by in Supabase, then retry.",
    //     },
    //     { status: 500 }
    //   );
    // }

    // if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    // return NextResponse.json({ ok: true, campaign: data });
    ({ data, error } = await supabase
  .from("campaigns")
  .update({ ...updates, updated_by: currentActor })
  .eq("id", id)
  // .select("id,name,status,updated_at,updated_by")
  .select("*")
  .single());

if (error) return NextResponse.json({ error: error.message }, { status: 500 });
return NextResponse.json({ ok: true, campaign: data });

  } catch (error) {
    return NextResponse.json({ error: error?.message || "Failed to update campaign." }, { status: 500 });
  }
}

export async function DELETE(_req, { params }) {
  try {
    const { id } = await params;
    if (!id) return NextResponse.json({ error: "Campaign id is required." }, { status: 400 });

    const supabase = getSupabaseServerClient();
    const { error } = await supabase.from("campaigns").delete().eq("id", id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error?.message || "Failed to delete campaign." }, { status: 500 });
  }
}
