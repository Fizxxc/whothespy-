"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { supabaseClient } from "@/lib/supabaseClient";
import { getRoomFromUrl } from "@/lib/url";

type Room = {
  code: string;
  host_token: string;
  phase: "lobby" | "countdown" | "discussion" | "voting" | "results";
  round_id: number;
  min_players: 5 | 10;
  spy_count: number;
  prompt: string | null;
  location: string | null;
  phase_ends_at: string | null;
};

export default function ControlPage() {
  const [room, setRoom] = useState<Room | null>(null);
  const [hostToken, setHostToken] = useState<string>(""); // from create
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const tickRef = useRef<any>(null);

  useEffect(() => {
    tickRef.current = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(tickRef.current);
  }, []);

  const playUrl = useMemo(() => {
    if (!room || typeof window === "undefined") return "";
    return `${window.location.origin}/play?room=${encodeURIComponent(room.code)}`;
  }, [room]);

  const remainSec = useMemo(() => {
    if (!room?.phase_ends_at) return null;
    const ms = new Date(room.phase_ends_at).getTime() - nowMs;
    return Math.max(0, Math.ceil(ms / 1000));
  }, [room?.phase_ends_at, nowMs]);

  // ✅ store active room for overlays
  async function setActiveRoom(code: string) {
    await supabaseClient.from("settings").upsert({
      id: 1,
      active_room_code: code,
      updated_at: new Date().toISOString(),
    });
  }

  async function createRoom() {
    const r = await fetch("/api/room/create", { method: "POST" }).then((res) => res.json());
    if (!r.ok) return alert(r.error || "Gagal create room");

    setHostToken(r.host_token);

    const { data } = await supabaseClient.from("rooms").select("*").eq("code", r.code).maybeSingle();
    setRoom(data as any);

    // ✅ set active for OBS overlays
    await setActiveRoom(r.code);

    // update URL to include room param (optional)
    const u = new URL(window.location.href);
    u.searchParams.set("room", r.code);
    window.history.replaceState({}, "", u.toString());
  }

  // if open /control?room=ABCD, load it and set active
  useEffect(() => {
    const code = getRoomFromUrl("");
    if (!code) return;

    (async () => {
      const { data } = await supabaseClient.from("rooms").select("*").eq("code", code).maybeSingle();
      if (data) {
        setRoom(data as any);
        await setActiveRoom(code);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // subscribe realtime updates to room
  useEffect(() => {
    if (!room?.code) return;

    const channel = supabaseClient
      .channel(`control-room-${room.code}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `code=eq.${room.code}` }, (payload) => {
        setRoom(payload.new as any);
      })
      .subscribe();

    return () => {
      supabaseClient.removeChannel(channel);
    };
  }, [room?.code]);

  // QR update
  useEffect(() => {
    if (!playUrl) return;
    QRCode.toDataURL(playUrl, { margin: 1, width: 360 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [playUrl]);

  async function hostAction(action: string, extra: any = {}) {
    if (!room) return;
    const res = await fetch("/api/room/host", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ roomCode: room.code, hostToken, action, ...extra }),
    }).then((r) => r.json());

    if (!res.ok) alert(res.error || "Host action gagal");
  }

  // ✅ auto-advance phases when timer hits 0 (control as phase driver)
  useEffect(() => {
    if (!room?.phase || remainSec == null) return;
    if (remainSec !== 0) return;

    if (["countdown", "discussion", "voting"].includes(room.phase)) {
      hostAction("advance");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.phase, remainSec]);

  const showStartOk = room?.phase === "lobby";

  return (
    <div className="nusantara-bg">
      <div className="batik" />
      <div className="frame">
        <div className="header">
          <div className="brand">
            <div className="logo" />
            <div>
              <div className="h1">Control Room (Host)</div>
              <div className="sub">
                Room <b>{room?.code ?? "-"}</b> • Phase <b>{room?.phase ?? "-"}</b> • Timer <b>{remainSec ?? "-"}</b>s
              </div>
            </div>
          </div>

          <div className="pill">
            OBS: <b>/overlay/hud</b> • <b>/overlay/qr</b> • <b>/overlay/votes</b>
          </div>
        </div>

        <div className="grid">
          {/* LEFT CARD */}
          <div className="card">
            <div className="cardHead">
              <div className="cardTitle">Host Panel</div>
              <div className="sub">Create room → scan QR → start</div>
            </div>

            <div className="cardBody">
              {!room ? (
                <button className="btn" onClick={createRoom} style={{ width: "100%", borderRadius: 20, padding: "16px 16px" }}>
                  ➕ Create Room
                </button>
              ) : (
                <>
                  <div className="footerHint">
                    Host token (jangan share):{" "}
                    <b>{hostToken ? hostToken.slice(0, 12) + "…" : "(buat ulang room agar token muncul)"}</b>
                  </div>

                  <div className="row" style={{ marginTop: 10 }}>
                    <button className="btn" onClick={() => hostAction("setMinPlayers", { minPlayers: 5 })} style={{ opacity: room.min_players === 5 ? 1 : 0.6 }}>
                      Min 5
                    </button>
                    <button className="btn" onClick={() => hostAction("setMinPlayers", { minPlayers: 10 })} style={{ opacity: room.min_players === 10 ? 1 : 0.6 }}>
                      Min 10
                    </button>
                  </div>

                  <button
                    className="btn"
                    onClick={() => hostAction("start")}
                    disabled={!showStartOk}
                    style={{ width: "100%", borderRadius: 20, padding: "16px 16px", marginTop: 10, opacity: showStartOk ? 1 : 0.6 }}
                  >
                    🚀 START (Countdown 10..1)
                  </button>

                  <button
                    className="btn"
                    onClick={() => setActiveRoom(room.code)}
                    style={{ width: "100%", borderRadius: 16, padding: "12px 12px", marginTop: 10, opacity: 0.9 }}
                  >
                    📺 Set Active Room untuk OBS
                  </button>

                  <button
                    className="btn"
                    onClick={() => hostAction("reset")}
                    style={{ width: "100%", borderRadius: 16, padding: "12px 12px", marginTop: 10, opacity: 0.85 }}
                  >
                    ♻️ Reset to Lobby
                  </button>

                  {room.prompt ? (
                    <div className="footerHint" style={{ marginTop: 12 }}>
                      Prompt: <b>{room.prompt}</b>
                    </div>
                  ) : null}

                  <div className="footerHint" style={{ marginTop: 10 }}>
                    Join URL: <b>{playUrl}</b>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* RIGHT CARD */}
          <div className="card">
            <div className="cardHead">
              <div className="cardTitle">QR Join</div>
              <div className="sub">Untuk penonton / player</div>
            </div>

            <div className="cardBody" style={{ textAlign: "center" }}>
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt="QR"
                  style={{
                    width: "min(360px, 80vw)",
                    borderRadius: 18,
                    background: "white",
                    padding: 10,
                  }}
                />
              ) : (
                <div className="footerHint">QR muncul setelah room dibuat.</div>
              )}

              {room?.code ? (
                <div className="footerHint" style={{ marginTop: 10 }}>
                  ROOM: <b>{room.code}</b>
                </div>
              ) : null}

              <div className="footerHint" style={{ marginTop: 10 }}>
                OBS tinggal pakai URL tetap:
                <br />
                <b>/overlay/hud</b> • <b>/overlay/qr</b> • <b>/overlay/votes</b>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
