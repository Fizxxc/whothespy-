import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(req: Request) {
  const { roomCode, playerId, toPlayerId } = await req.json();
  const code = String(roomCode || "").toUpperCase().slice(0, 8);

  const { data: room } = await supabaseAdmin.from("rooms").select("*").eq("code", code).maybeSingle();
  if (!room) return NextResponse.json({ ok: false, error: "Room tidak ditemukan." }, { status: 404 });
  if (room.phase !== "voting") return NextResponse.json({ ok: false, error: "Belum fase voting." }, { status: 400 });

  await supabaseAdmin.from("players").update({ vote_to: toPlayerId }).eq("id", playerId);
  return NextResponse.json({ ok: true });
}
