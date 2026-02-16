import Link from "next/link";

export default function Home() {
  return (
    <div className="nusantara-bg">
      <div className="batik" />
      <div className="frame">
        <div className="header">
          <div className="brand">
            <div className="logo" />
            <div>
              <div className="h1">WhoTheSpyY Nusantara</div>
              <div className="sub">FizzxDevv</div>
            </div>
          </div>
          <div className="pill">NUSAGAME</div>
        </div>


          <div className="card">
            <div className="cardHead">
              <div className="cardTitle">Player</div>
              <div className="sub">Join via QR / room code</div>
            </div>
            <div className="cardBody">
              <Link className="btn" href="/play" style={{ display: "inline-block", textAlign: "center" }}>
                Buka /play
              </Link>
              <div className="footerHint" style={{ marginTop: 10 }}>
                Bisa tambahkan query: <b>?room=ABCD</b>
              </div>
            </div>
          </div>
        </div>

      </div>
  );
}
