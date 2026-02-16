"use client";

import "../overlay.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabaseClient } from "@/lib/supabaseClient";

type Room = {
  code: string;
  phase: "lobby" | "countdown" | "discussion" | "voting" | "results";
  prompt: string | null;
  phase_ends_at: string | null;
};

export default function OverlayHud() {
  const [roomCode, setRoomCode] = useState<string>(""); // ✅ dari settings
  const [room, setRoom] = useState<Room | null>(null);

  // smooth clock for timer
  const [nowMs, setNowMs] = useState(Date.now());
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const tick = () => {
      setNowMs(Date.now());
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // ✅ subscribe settings to get active room code
  useEffect(() => {
    let cancelled = false;

    async function fetchActive() {
      const { data } = await supabaseClient
        .from("settings")
        .select("active_room_code")
        .eq("id", 1)
        .maybeSingle();

      if (!cancelled) setRoomCode((data as any)?.active_room_code || "");
    }

    fetchActive();

    const ch = supabaseClient
      .channel("settings-active-room")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "settings", filter: "id=eq.1" },
        (p) => setRoomCode((p.new as any)?.active_room_code || "")
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabaseClient.removeChannel(ch);
    };
  }, []);

  // ✅ subscribe rooms for HUD data based on roomCode
  useEffect(() => {
    if (!roomCode) {
      setRoom(null);
      return;
    }

    let cancelled = false;

    async function fetchRoom() {
      const { data } = await supabaseClient
        .from("rooms")
        .select("code,phase,prompt,phase_ends_at")
        .eq("code", roomCode)
        .maybeSingle();

      if (!cancelled) setRoom((data as any) ?? null);
    }

    fetchRoom();

    const ch = supabaseClient
      .channel(`room-hud-${roomCode}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rooms", filter: `code=eq.${roomCode}` },
        (p) => setRoom((p.new as any) ?? null)
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabaseClient.removeChannel(ch);
    };
  }, [roomCode]);

  const remainSec = useMemo(() => {
    if (!room?.phase_ends_at) return null;
    const end = new Date(room.phase_ends_at).getTime();
    const ms = end - nowMs;
    return Math.max(0, Math.ceil(ms / 1000));
  }, [room?.phase_ends_at, nowMs]);

  const headline = useMemo(() => {
    if (!room) return "LOBBY";
    switch (room.phase) {
      case "countdown":
        return "GAME MULAI";
      case "discussion":
        return "DISKUSI";
      case "voting":
        return "VOTING";
      case "results":
        return "HASIL";
      default:
        return "LOBBY";
    }
  }, [room]);

  const danger = remainSec != null && remainSec <= 10 && remainSec > 0;
  const showBigCountdown = room?.phase === "countdown" && (remainSec ?? 0) > 0;

  return (
    <div className="overlayRoot">
      <div className="overlayBatik" />

      {!roomCode ? (
        <div className="overlayCornerTR">
          <div className="overlayCard" style={{ width: 420, padding: 14 }}>
            <div className="overlayTitle" style={{ fontSize: 16 }}>Belum ada room aktif</div>
            <div className="overlayTiny" style={{ marginTop: 6 }}>
              Buka <b>/control</b> lalu klik <b>Create Room</b>
            </div>
            <div className="overlayFrame" />
          </div>
        </div>
      ) : null}

      {showBigCountdown ? (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div className={`overlayCard ${danger ? "pulseDanger" : ""}`} style={{ width: "min(520px, 86vw)", padding: 18, borderRadius: 24, textAlign: "center", background: "rgba(0,0,0,.30)" }}>
            <div className="overlayTitle" style={{ fontSize: 18 }}>Mulai dalam…</div>
            <div className="countdownBig">{remainSec}</div>
            <div className="overlayTiny" style={{ marginTop: 6 }}>Siapkan role — jangan bocorin 😄</div>
            <div className="overlayFrame" />
          </div>
        </div>
      ) : null}

      <div className="overlayCornerTR">
        <div className={`overlayCard ${danger ? "pulseDanger" : ""}`} style={{ width: 460, padding: 14 }}>
          <div className="overlayRow">
            <div className="overlayTitle" style={{ fontSize: 16 }}>{headline}</div>
            <div className="overlayBadge"><span style={{ color: "var(--o-gold)" }}>ROOM</span> {roomCode}</div>
          </div>

          <div style={{ marginTop: 8 }} className="overlayRow">
            <div className="overlayTimer">{room?.phase_ends_at ? (remainSec ?? "--") : "--"}</div>
            <div style={{ textAlign: "right" }}>
              <div className="overlayTiny">{room?.phase_ends_at ? "countdown" : "—"}</div>
              <div className="overlayTiny" style={{ marginTop: 4 }}>/play?room={roomCode}</div>
            </div>
          </div>

          {room?.prompt && (room.phase === "countdown" || room.phase === "discussion") ? (
            <div style={{ marginTop: 10, fontSize: 13, lineHeight: 1.35, color: "rgba(234,246,255,.88)" }}>
              <span style={{ fontWeight: 950, color: "var(--o-pink)" }}>Prompt:</span> {room.prompt}
            </div>
          ) : null}

          <div className="overlayFrame" />
        </div>
      </div>
    </div>
  );
}
