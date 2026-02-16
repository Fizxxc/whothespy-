import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(req: Request) {
  const { roomCode, playerId } = await req.json();
  const code = String(roomCode || "").toUpperCase().slice(0, 8);

  const { data: player } = await supabaseAdmin.from("players").select("*").eq("id", playerId).maybeSingle();
  if (!player || player.room_code !== code) {
    return NextResponse.json({ ok: false, error: "Player tidak terdaftar." }, { status: 404 });
  }

  await supabaseAdmin.from("players").update({ revealed: true }).eq("id", playerId);

  return NextResponse.json({
    ok: true,
    role: { type: player.role, location: player.role_location }
  });
}
