import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(req: Request) {
  const { roomCode, playerId, name } = await req.json();

  const code = String(roomCode || "").toUpperCase().slice(0, 8);
  const cleanName = String(name || "").trim().slice(0, 18);

  if (!code || !playerId || !cleanName) {
    return NextResponse.json({ ok: false, error: "Data join tidak lengkap." }, { status: 400 });
  }

  const { data: room } = await supabaseAdmin.from("rooms").select("*").eq("code", code).maybeSingle();
  if (!room) return NextResponse.json({ ok: false, error: "Kode room salah." }, { status: 404 });
  if (room.phase !== "lobby") return NextResponse.json({ ok: false, error: "Game sedang berjalan." }, { status: 400 });

  const { error } = await supabaseAdmin.from("players").upsert({
    id: playerId,
    room_code: code,
    name: cleanName,
    last_seen: new Date().toISOString()
  });

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
