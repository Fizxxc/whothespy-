import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { makeCode } from "@/lib/game";

function makeToken() {
  return crypto.randomUUID().replaceAll("-", "");
}

export async function POST() {
  const code = makeCode(4);
  const host_token = makeToken();

  const { error } = await supabaseAdmin.from("rooms").insert({
    code,
    host_token,
    phase: "lobby",
    round_id: 1,
    min_players: 5,
    spy_count: 1,
  });

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  // ✅ set active room for overlays
  await supabaseAdmin.from("settings").upsert({
    id: 1,
    active_room_code: code,
    updated_at: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, code, host_token });
}
