import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(req: Request) {
  const { roomCode, name, text } = await req.json();
  const code = String(roomCode || "").toUpperCase().slice(0, 8);
  const n = String(name || "Anon").slice(0, 18);
  const t = String(text || "").trim().slice(0, 200);
  if (!t) return NextResponse.json({ ok: false, error: "Pesan kosong." }, { status: 400 });

  await supabaseAdmin.from("messages").insert({ room_code: code, name: n, text: t });
  return NextResponse.json({ ok: true });
}
