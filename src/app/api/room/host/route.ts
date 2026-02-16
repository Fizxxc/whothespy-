import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { LOCATIONS_NUSANTARA, PROMPTS, pickRandom } from "@/lib/game";

const PRESTART = 10;
const DISCUSSION = 120;
const VOTING = 45;

export async function POST(req: Request) {
  const body = await req.json();
  const { roomCode, hostToken, action, minPlayers } = body;

  const code = String(roomCode || "").toUpperCase().slice(0, 8);
  if (!code || !hostToken) return NextResponse.json({ ok: false, error: "Missing roomCode/hostToken" }, { status: 400 });

  const { data: room } = await supabaseAdmin.from("rooms").select("*").eq("code", code).maybeSingle();
  if (!room) return NextResponse.json({ ok: false, error: "Room not found" }, { status: 404 });
  if (room.host_token !== hostToken) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  const updateRoom = async (patch: any) => {
    patch.updated_at = new Date().toISOString();
    const { error } = await supabaseAdmin.from("rooms").update(patch).eq("code", code);
    if (error) throw new Error(error.message);
  };

  try {
    if (action === "setMinPlayers") {
      const mp = Number(minPlayers);
      if (![5, 10].includes(mp)) return NextResponse.json({ ok: false, error: "minPlayers must be 5 or 10" }, { status: 400 });
      await updateRoom({ min_players: mp });
      return NextResponse.json({ ok: true });
    }

    if (action === "reset") {
      await supabaseAdmin.from("messages").delete().eq("room_code", code);
      await supabaseAdmin.from("players").update({ role: null, role_location: null, revealed: false, vote_to: null }).eq("room_code", code);

      await updateRoom({
        phase: "lobby",
        round_id: room.round_id + 1,
        prompt: null,
        location: null,
        spy_count: 1,
        phase_ends_at: null,

        // reset results
        result_eliminated_id: null,
        result_eliminated_name: null,
        result_is_spy: null,
        result_spy_ids: null,
        result_spy_names: null,
        result_tally: null
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "start") {
      const { count } = await supabaseAdmin.from("players").select("*", { count: "exact", head: true }).eq("room_code", code);
      const pc = count || 0;
      if (pc < room.min_players) return NextResponse.json({ ok: false, error: `Butuh minimal ${room.min_players} pemain.` }, { status: 400 });

      const { data: players } = await supabaseAdmin.from("players").select("id").eq("room_code", code);
      const ids = (players || []).map((p) => p.id);

      const spyCount = ids.length > 12 ? 2 : 1;
      const shuffled = [...ids].sort(() => Math.random() - 0.5);
      const spies = new Set(shuffled.slice(0, spyCount));

      const location = pickRandom(LOCATIONS_NUSANTARA);
      const prompt = pickRandom(PROMPTS);

      for (const id of ids) {
        const isSpy = spies.has(id);
        await supabaseAdmin.from("players").update({
          role: isSpy ? "spy" : "crew",
          role_location: isSpy ? null : location,
          revealed: false,
          vote_to: null
        }).eq("id", id);
      }

      // reset results on start
      await updateRoom({
        phase: "countdown",
        spy_count: spyCount,
        location,
        prompt,
        phase_ends_at: new Date(Date.now() + PRESTART * 1000).toISOString(),

        result_eliminated_id: null,
        result_eliminated_name: null,
        result_is_spy: null,
        result_spy_ids: null,
        result_spy_names: null,
        result_tally: null
      });

      return NextResponse.json({ ok: true });
    }

    if (action === "advance") {
      const cur = room.phase;

      const setPhase = async (phase: string, seconds: number | null) => {
        await updateRoom({
          phase,
          phase_ends_at: seconds ? new Date(Date.now() + seconds * 1000).toISOString() : null
        });
      };

      if (cur === "countdown") { await setPhase("discussion", DISCUSSION); return NextResponse.json({ ok: true }); }
      if (cur === "discussion") { await setPhase("voting", VOTING); return NextResponse.json({ ok: true }); }

      // ✅ voting -> results (HITUNG HASIL)
      if (cur === "voting") {
        const { data: players } = await supabaseAdmin
          .from("players")
          .select("id,name,role,vote_to")
          .eq("room_code", code);

        const list = (players || []) as any[];
        const nameById = new Map<string, string>(list.map(p => [p.id, p.name]));

        // tally vote_to
        const tallyMap = new Map<string, number>();
        for (const p of list) {
          if (p.vote_to) tallyMap.set(p.vote_to, (tallyMap.get(p.vote_to) || 0) + 1);
        }

        // pilih terbanyak (tie-break random)
        let max = 0;
        let candidates: string[] = [];
        for (const [id, c] of tallyMap.entries()) {
          if (c > max) { max = c; candidates = [id]; }
          else if (c === max) candidates.push(id);
        }
        const eliminatedId = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
        const eliminatedName = eliminatedId ? (nameById.get(eliminatedId) || "Unknown") : null;

        // spy list
        const spyIds = list.filter(p => p.role === "spy").map(p => p.id);
        const spyNames = list.filter(p => p.role === "spy").map(p => p.name);

        // is eliminated spy?
        const isSpy = eliminatedId ? spyIds.includes(eliminatedId) : false;

        // prepare tally json for overlay
        const tallyArr = Array.from(tallyMap.entries())
          .map(([id, count]) => ({ id, name: nameById.get(id) || id, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 12);

        await updateRoom({
          phase: "results",
          phase_ends_at: null,

          result_eliminated_id: eliminatedId,
          result_eliminated_name: eliminatedName,
          result_is_spy: eliminatedId ? isSpy : null,
          result_spy_ids: spyIds.join(","),
          result_spy_names: spyNames.join(","),
          result_tally: tallyArr
        });

        return NextResponse.json({ ok: true });
      }

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: "Unknown action" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || "Server error" }, { status: 500 });
  }
}
