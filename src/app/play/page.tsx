"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabaseClient } from "@/lib/supabaseClient";
import { getRoomFromUrl } from "@/lib/url";

function getOrCreatePlayerId() {
  if (typeof window === "undefined") return "00000000-0000-0000-0000-000000000000";
  const key = "whothespyy_player_id";
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem(key, id);
  return id;
}

type Room = {
  code: string;
  phase: "lobby" | "countdown" | "discussion" | "voting" | "results";
  round_id: number;
  min_players: number;
  spy_count: number;
  prompt: string | null;
  phase_ends_at: string | null;

  // results fields
  result_eliminated_id: string | null;
  result_eliminated_name: string | null;
  result_is_spy: boolean | null;
  result_spy_names: string | null;
};

type PlayerRow = { id: string; name: string; revealed: boolean; vote_to: string | null };
type ChatMsg = { id: number; name: string; text: string; created_at: string };

export default function PlayPage() {
  const [playerId, setPlayerId] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [name, setName] = useState("");
  const [joined, setJoined] = useState(false);

  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [chatText, setChatText] = useState("");

  const [notice, setNotice] = useState("");
  const [myRole, setMyRole] = useState<{ type: "spy" | "crew"; location: string | null } | null>(null);

  const [resultPopup, setResultPopup] = useState<null | {
    title: string;
    subtitle: string;
    tone: "good" | "bad";
  }>(null);

  const chatRef = useRef<HTMLDivElement | null>(null);

  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setPlayerId(getOrCreatePlayerId());
    setRoomCode(getRoomFromUrl(""));
  }, []);

  const remainSec = useMemo(() => {
    if (!room?.phase_ends_at) return null;
    const ms = new Date(room.phase_ends_at).getTime() - nowMs;
    return Math.max(0, Math.ceil(ms / 1000));
  }, [room?.phase_ends_at, nowMs]);

  const showCountdownPopup = room?.phase === "countdown" && (remainSec ?? 0) > 0;
  const canRevealRole = joined && room?.phase !== "lobby";
  const canVote = joined && room?.phase === "voting";

  const myVoteTo = useMemo(() => {
    const me = players.find((p) => p.id === playerId);
    return me?.vote_to || null;
  }, [players, playerId]);

  async function loadRoomAndLists(code: string) {
    if (!code) return;

    const { data: r } = await supabaseClient.from("rooms").select("*").eq("code", code).maybeSingle();
    setRoom((r as any) ?? null);

    const { data: ps } = await supabaseClient.from("players").select("id,name,revealed,vote_to").eq("room_code", code);
    setPlayers((ps as any) || []);

    const { data: ms } = await supabaseClient
      .from("messages")
      .select("*")
      .eq("room_code", code)
      .order("id", { ascending: true })
      .limit(50);
    setChat((ms as any) || []);
  }

  // realtime subs (room / players / chat)
  useEffect(() => {
    if (!joined || !roomCode) return;

    loadRoomAndLists(roomCode);

    const roomCh = supabaseClient
      .channel(`room-${roomCode}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `code=eq.${roomCode}` }, (p) => {
        setRoom((p.new as any) ?? null);
      })
      .subscribe();

    const playersCh = supabaseClient
      .channel(`players-${roomCode}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "players", filter: `room_code=eq.${roomCode}` }, async () => {
        const { data } = await supabaseClient.from("players").select("id,name,revealed,vote_to").eq("room_code", roomCode);
        setPlayers((data as any) || []);
      })
      .subscribe();

    const chatCh = supabaseClient
      .channel(`chat-${roomCode}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `room_code=eq.${roomCode}` }, (p) => {
        setChat((prev) => [...prev, p.new as any].slice(-50));
      })
      .subscribe();

    return () => {
      supabaseClient.removeChannel(roomCh);
      supabaseClient.removeChannel(playersCh);
      supabaseClient.removeChannel(chatCh);
    };
  }, [joined, roomCode]);

  useEffect(() => {
    if (!chatRef.current) return;
    chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [chat]);

  async function join() {
    const cleanName = name.trim().slice(0, 18);
    const code = roomCode.trim().toUpperCase().slice(0, 8);
    if (!cleanName || !code) return;

    const res = await fetch("/api/room/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ roomCode: code, playerId, name: cleanName }),
    }).then((r) => r.json());

    if (!res.ok) {
      setNotice(`❌ ${res.error || "Join ditolak"}`);
      return;
    }

    setJoined(true);
    setNotice("✅ Join berhasil. Tunggu host start game.");
    setRoomCode(code);
  }

  async function revealRole() {
    const res = await fetch("/api/room/reveal", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ roomCode, playerId }),
    }).then((r) => r.json());

    if (!res.ok) return setNotice(`❌ ${res.error || "Gagal reveal"}`);
    setMyRole(res.role);
    setNotice("✅ Role kamu dibuka. Jangan bocorin!");
  }

  async function vote(toPlayerId: string) {
    const res = await fetch("/api/room/vote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ roomCode, playerId, toPlayerId }),
    }).then((r) => r.json());

    if (!res.ok) setNotice(`❌ ${res.error || "Vote gagal"}`);
  }

  async function sendChat() {
    const text = chatText.trim();
    if (!text) return;

    const res = await fetch("/api/room/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ roomCode, name: name || "Anon", text }),
    }).then((r) => r.json());

    if (!res.ok) return setNotice(`❌ ${res.error || "Chat gagal"}`);
    setChatText("");
  }

  const roleCard = useMemo(() => {
    if (!myRole) return null;
    if (myRole.type === "spy")
      return { title: "🕵️ KAMU SPY!", desc: "Pura-pura tahu lokasi. Gali info dari jawaban orang.", extra: "Lokasi: ❓❓❓" };
    return { title: "🧭 KAMU CREW!", desc: "Cari siapa jawaban yang ngaco.", extra: `Lokasi: ${myRole.location}` };
  }, [myRole]);

  // ✅ show popup when results
  useEffect(() => {
    if (!joined || !room) return;

    if (room.phase === "results") {
      const eliminatedId = room.result_eliminated_id;
      const eliminatedName = room.result_eliminated_name || "—";
      const isSpy = room.result_is_spy;

      if (!eliminatedId || isSpy == null) {
        setResultPopup({
          title: "⏱️ HASIL",
          subtitle: "Belum ada voting yang valid.",
          tone: "bad",
        });
        return;
      }

      const iVotedEliminated = myVoteTo === eliminatedId;
      const isMeSpy = myRole?.type === "spy";

      if (isMeSpy) {
        const winForSpy = isSpy === false; // eliminated bukan spy => spy aman
        setResultPopup({
          title: winForSpy ? "😈 SPY SELAMAT!" : "💥 SPY KETAHUAN!",
          subtitle: winForSpy ? `Mereka voting: ${eliminatedName} (bukan spy).` : `Mereka menemukan spy: ${eliminatedName}.`,
          tone: winForSpy ? "good" : "bad",
        });
      } else {
        const correct = iVotedEliminated && isSpy === true;
        setResultPopup({
          title: correct ? "✅ TEBAKAN BENAR!" : "❌ TEBAKAN SALAH!",
          subtitle: correct
            ? `Kamu benar! ${eliminatedName} adalah SPY.`
            : iVotedEliminated
            ? `Salah… ${eliminatedName} ternyata bukan spy.`
            : `Hasil: ${eliminatedName} ${isSpy ? "adalah SPY" : "bukan spy"}.`,
          tone: correct ? "good" : "bad",
        });
      }
    } else {
      setResultPopup(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.phase, room?.result_eliminated_id, room?.result_is_spy, myVoteTo]);

  return (
    <div className="nusantara-bg">
      <div className="batik" />
      <div className="frame">
        {/* countdown popup */}
        {showCountdownPopup ? (
          <div
            style={{
              position: "fixed",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(0,0,0,.55)",
              zIndex: 50,
            }}
          >
            <div
              style={{
                width: "min(520px, 88vw)",
                borderRadius: 24,
                padding: 20,
                border: "1px solid rgba(255,255,255,.16)",
                background: "rgba(0,0,0,.25)",
                backdropFilter: "blur(10px)",
                textAlign: "center",
              }}
            >
              <div style={{ fontWeight: 900, fontSize: 18 }}>Game mulai dalam…</div>
              <div style={{ fontWeight: 950, fontSize: 72, marginTop: 10 }}>{remainSec}</div>
              <div style={{ color: "rgba(234,246,255,.75)" }}>Siapkan role kamu 😄</div>
            </div>
          </div>
        ) : null}

        {/* results popup */}
        {resultPopup ? (
          <div
            style={{
              position: "fixed",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(0,0,0,.60)",
              zIndex: 60,
            }}
          >
            <div
              style={{
                width: "min(560px, 90vw)",
                borderRadius: 26,
                padding: 18,
                border: "1px solid rgba(255,255,255,.18)",
                background:
                  resultPopup.tone === "good"
                    ? "radial-gradient(700px 240px at 30% 0%, rgba(255,209,102,.22), transparent 60%), rgba(0,0,0,.28)"
                    : "radial-gradient(700px 240px at 30% 0%, rgba(255,77,109,.22), transparent 60%), rgba(0,0,0,.28)",
                backdropFilter: "blur(12px)",
                textAlign: "center",
                boxShadow: "0 30px 120px rgba(0,0,0,.45)",
              }}
            >
              <div style={{ fontWeight: 1000, fontSize: 22 }}>{resultPopup.title}</div>
              <div style={{ marginTop: 8, color: "rgba(234,246,255,.78)", fontWeight: 800 }}>{resultPopup.subtitle}</div>

              {room?.result_spy_names ? (
                <div style={{ marginTop: 14, fontSize: 14, fontWeight: 950 }}>
                  Spy: <span style={{ color: "var(--o-gold)" }}>{room.result_spy_names}</span>
                </div>
              ) : null}

              <div style={{ marginTop: 14, display: "flex", gap: 10, justifyContent: "center" }}>
                <button className="btn" onClick={() => setResultPopup(null)} style={{ borderRadius: 18, padding: "12px 16px" }}>
                  OK
                </button>
              </div>
            </div>
          </div>
        ) : null}

        <div className="header">
          <div className="brand">
            <div className="logo" />
            <div>
              <div className="h1">Player</div>
              <div className="sub">
                Room <b>{roomCode}</b> • Phase <b>{room?.phase ?? "-"}</b> • Timer <b>{remainSec ?? "-"}</b>s • Spy{" "}
                <b>{room?.spy_count ?? "-"}</b>
              </div>
            </div>
          </div>
          <div className="pill">
            Prompt: <b>{room?.prompt ?? "-"}</b>
          </div>
        </div>

        <div className="grid">
          {/* left */}
          <div className="card">
            <div className="cardHead">
              <div className="cardTitle">🎮 Join • Role • Vote</div>
              <div className="sub">Role private + vote saat voting</div>
            </div>
            <div className="cardBody">
              {!joined ? (
                <>
                  <div className="row" style={{ marginBottom: 10 }}>
                    <input className="input" value={roomCode} onChange={(e) => setRoomCode(e.target.value.toUpperCase())} placeholder="ROOM CODE" />
                  </div>
                  <div className="row">
                    <input
                      className="input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama kamu…"
                      onKeyDown={(e) => (e.key === "Enter" ? join() : null)}
                    />
                    <button className="btn" onClick={join}>
                      Join
                    </button>
                  </div>
                  {notice ? <div className="footerHint" style={{ marginTop: 10 }}>{notice}</div> : null}
                </>
              ) : (
                <>
                  <button
                    className="btn"
                    onClick={revealRole}
                    disabled={!canRevealRole}
                    style={{ width: "100%", borderRadius: 20, padding: "16px 16px", opacity: canRevealRole ? 1 : 0.6 }}
                  >
                    👁️ Lihat Role Saya
                  </button>

                  {notice ? <div className="footerHint" style={{ marginTop: 10 }}>{notice}</div> : null}

                  {roleCard ? (
                    <div style={{ marginTop: 14 }}>
                      <div
                        className="lbItem"
                        style={{ padding: 14, borderRadius: 18, border: "1px solid rgba(255,255,255,.16)", background: "rgba(0,0,0,.18)" }}
                      >
                        <div style={{ width: "100%" }}>
                          <div style={{ fontWeight: 900, fontSize: 16 }}>{roleCard.title}</div>
                          <div style={{ color: "rgba(234,246,255,.75)", marginTop: 6 }}>{roleCard.desc}</div>
                          <div style={{ marginTop: 10, fontWeight: 900 }}>{roleCard.extra}</div>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  <div style={{ marginTop: 14 }}>
                    <div className="footerHint" style={{ fontWeight: 900, marginBottom: 8 }}>
                      🗳️ Voting (aktif saat phase voting)
                    </div>

                    {canVote ? (
                      players.map((p) => {
                        const isMe = p.id === playerId;
                        const picked = myVoteTo === p.id;

                        return (
                          <button
                            key={p.id}
                            className="lbItem"
                            onClick={() => vote(p.id)}
                            style={{
                              width: "100%",
                              cursor: isMe ? "not-allowed" : "pointer",
                              textAlign: "left",
                              opacity: isMe ? 0.55 : 1,
                              outline: picked ? "2px solid rgba(255,209,102,.55)" : "1px solid rgba(255,255,255,.10)",
                              background: picked ? "rgba(255,209,102,.10)" : "rgba(0,0,0,.12)",
                            }}
                            disabled={isMe}
                          >
                            <div className="rank">{picked ? "✅" : "🎯"}</div>
                            <div className="name">{p.name}{isMe ? " (kamu)" : ""}</div>
                            <div className="score">{picked ? "VOTED" : ""}</div>
                          </button>
                        );
                      })
                    ) : (
                      <div className="footerHint">
                        Voting akan muncul saat phase <b>voting</b>.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* right */}
          <div className="card">
            <div className="cardHead">
              <div className="cardTitle">💬 Chat Room</div>
              <div className="sub">Diskusi realtime</div>
            </div>
            <div className="cardBody">
              <div
                ref={chatRef}
                style={{
                  maxHeight: 260,
                  overflow: "auto",
                  borderRadius: 16,
                  border: "1px solid rgba(255,255,255,.12)",
                  background: "rgba(0,0,0,.14)",
                  padding: 12,
                }}
              >
                {chat.length === 0 ? (
                  <div className="footerHint">Belum ada chat.</div>
                ) : (
                  chat.map((m) => (
                    <div key={m.id} style={{ marginBottom: 10 }}>
                      <div style={{ fontWeight: 800, fontSize: 12 }}>
                        {m.name}{" "}
                        <span style={{ opacity: 0.55, fontWeight: 600 }}>• {new Date(m.created_at).toLocaleTimeString()}</span>
                      </div>
                      <div style={{ color: "rgba(234,246,255,.78)" }}>{m.text}</div>
                    </div>
                  ))
                )}
              </div>

              <div style={{ height: 10 }} />

              <div className="row">
                <input
                  className="input"
                  placeholder={joined ? "Ketik pesan…" : "Join dulu…"}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  onKeyDown={(e) => (e.key === "Enter" ? sendChat() : null)}
                  disabled={!joined}
                />
                <button className="btn" onClick={sendChat} disabled={!joined} style={{ padding: "12px 12px", borderRadius: 16 }}>
                  Send
                </button>
              </div>

              <div className="footerHint" style={{ marginTop: 12 }}>
                Phase: <b>{room?.phase ?? "-"}</b> • Min start: <b>{room?.min_players ?? "-"}</b>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
