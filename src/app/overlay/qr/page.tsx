"use client";

import "../overlay.css";
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { supabaseClient } from "@/lib/supabaseClient";

export default function OverlayQr() {
  const [roomCode, setRoomCode] = useState<string>("");
  const [qr, setQr] = useState<string>("");

  // ✅ subscribe settings: active room code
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
      .channel("settings-active-room-qr")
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

  const playUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    if (!roomCode) return "";
    return `${window.location.origin}/play?room=${encodeURIComponent(roomCode)}`;
  }, [roomCode]);

  // ✅ generate QR when playUrl changes
  useEffect(() => {
    if (!playUrl) return;
    QRCode.toDataURL(playUrl, { margin: 1, width: 320 })
      .then(setQr)
      .catch(() => setQr(""));
  }, [playUrl]);

  return (
    <div className="overlayRoot">
      <div className="overlayBatik" />

      <div className="overlayCornerBL">
        <div className="overlayCard" style={{ padding: 12, display: "flex", gap: 12, alignItems: "center" }}>
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qr}
              alt="QR"
              style={{
                width: 160,
                height: 160,
                borderRadius: 16,
                background: "white",
                padding: 10,
                boxShadow: "0 18px 60px rgba(0,0,0,.35)",
              }}
            />
          ) : (
            <div style={{ width: 160, height: 160, borderRadius: 16, background: "rgba(255,255,255,.08)" }} />
          )}

          <div style={{ width: 260 }}>
            <div className="overlayTitle" style={{ fontSize: 18 }}>
              Scan untuk Join
            </div>
            <div className="overlayTiny" style={{ marginTop: 4 }}>
              Buka: /play
            </div>

            <div style={{ marginTop: 10, fontSize: 24, fontWeight: 1000 }}>
              ROOM:{" "}
              <span style={{ color: "var(--o-gold)" }}>
                {roomCode || "—"}
              </span>
            </div>

            <div className="overlayTiny" style={{ marginTop: 6 }}>
              {roomCode ? `/play?room=${roomCode}` : "Buka /control → Create Room"}
            </div>
          </div>

          <div className="overlayFrame" />
        </div>
      </div>
    </div>
  );
}
