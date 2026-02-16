"use client";

import "../overlay.css";
import { useEffect, useMemo, useState } from "react";
import { supabaseClient } from "@/lib/supabaseClient";

type RoomPhase = "lobby" | "countdown" | "discussion" | "voting" | "results";

type Room = {
  phase: RoomPhase;
  result_eliminated_name: string | null;
  result_is_spy: boolean | null;
  result_spy_names: string | null;
  result_tally: { id: string; name: string; count: number }[] | null;
};

export default function OverlayVotes() {
  const [roomCode, setRoomCode] = useState<string>("");
  const [room, setRoom] = useState<Room | null>(null);

  // active room from settings
  useEffect(() => {
    let cancelled = false;

    async function fetchActive() {
      const { data } = await supabaseClient.from("settings").select("active_room_code").eq("id", 1).maybeSingle();
      if (!cancelled) setRoomCode((data as any)?.active_room_code || "");
    }
    fetchActive();

    const ch = supabaseClient
      .channel("settings-active-room-votes")
      .on("postgres_changes", { event: "*", schema: "public", table: "settings", filter: "id=eq.1" }, (p) => {
        setRoomCode((p.new as any)?.active_room_code || "");
      })
      .subscribe();

    return () => {
      cancelled = true;
      supabaseClient.removeChannel(ch);
    };
  }, []);

  useEffect(() => {
    if (!roomCode) {
      setRoom(null);
      return;
    }

    let cancelled = false;

    async function bootstrap() {
      const { data } = await supabaseClient
        .from("rooms")
        .select("phase,result_eliminated_name,result_is_spy,result_spy_names,result_tally")
        .eq("code", roomCode)
        .maybeSingle();

      if (!cancelled) setRoom((data as any) ?? null);
    }

    bootstrap();

    const roomCh = supabaseClient
      .channel(`overlay-votes-room-${roomCode}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `code=eq.${roomCode}` }, (p) => {
        setRoom((p.new as any) ?? null);
      })
      .subscribe();

    return () => {
      cancelled = true;
      supabaseClient.removeChannel(roomCh);
    };
  }, [roomCode]);

  const top = useMemo(() => {
    const arr = room?.result_tally || [];
    return [...arr].sort((a, b) => b.count - a.count).slice(0, 6);
  }, [room?.result_tally]);

  // only show at results
  if (room?.phase !== "results") return <div className="overlayRoot" />;

  const eliminated = room.result_eliminated_name || "—";
  const isSpy = room.result_is_spy;

  return (
    <div className="overlayRoot">
      <div className="overlayBatik" />

      <div className="overlayCornerTL">
        <div className={`overlayCard ${isSpy ? "" : ""}`} style={{ width: 420, padding: 14 }}>
          <div className="overlayRow">
            <div className="overlayTitle" style={{ fontSize: 16 }}>🎬 HASIL VOTING</div>
            <div className="overlayBadge"><span style={{ color: "var(--o-gold)" }}>ROOM</span> {roomCode || "—"}</div>
          </div>

          <div style={{ marginTop: 12, fontSize: 22, fontWeight: 1000 }}>
            Terpilih: <span style={{ color: "rgba(234,246,255,.95)" }}>{eliminated}</span>
          </div>

          <div style={{ marginTop: 8, fontSize: 18, fontWeight: 1000 }}>
            {isSpy === true ? (
              <span style={{ color: "var(--o-gold)" }}>✅ BENAR! Itu SPY</span>
            ) : isSpy === false ? (
              <span style={{ color: "var(--o-pink)" }}>❌ SALAH! Bukan SPY</span>
            ) : (
              <span style={{ color: "rgba(234,246,255,.75)" }}>—</span>
            )}
          </div>

          {room.result_spy_names ? (
            <div className="overlayTiny" style={{ marginTop: 8 }}>
              Spy: <b style={{ color: "var(--o-gold)" }}>{room.result_spy_names}</b>
            </div>
          ) : null}

          <div style={{ marginTop: 12 }}>
            <div className="overlayTiny" style={{ fontWeight: 900 }}>Top Votes</div>
            {top.length === 0 ? (
              <div className="overlayTiny" style={{ marginTop: 6 }}>Belum ada vote.</div>
            ) : (
              <div style={{ marginTop: 8 }}>
                {top.map((x, i) => (
                  <div className="overlayListItem" key={i}>
                    <div className="overlayName">{i + 1}. {x.name}</div>
                    <div className="overlayCount">{x.count}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="overlayFrame" />
        </div>
      </div>
    </div>
  );
}
