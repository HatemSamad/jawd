// Fixed night-sky backdrop: gradients, twinkling stars, drifting glow blobs and the hills from the logo.
export default function Sky() {
  return (
    <div className="sky" aria-hidden>
      <div className="stars" /><div className="stars2" />
      <div className="blob" style={{ width: 380, height: 380, background: "#ff4fa0", top: "8%", left: "-8%" }} />
      <div className="blob" style={{ width: 420, height: 420, background: "#7c3aed", top: "35%", right: "-10%", animationDelay: "-6s" }} />
      <div className="blob" style={{ width: 260, height: 260, background: "#ffc83d", bottom: "12%", left: "30%", opacity: 0.18, animationDelay: "-11s" }} />
      <svg className="hills" viewBox="0 0 1440 300" preserveAspectRatio="none">
        <path d="M0 170 C 260 60, 520 60, 760 170 S 1200 260, 1440 120 L1440 300 L0 300Z" fill="#3b129e" opacity=".55" />
        <path d="M0 230 C 300 150, 560 160, 820 230 S 1240 290, 1440 210 L1440 300 L0 300Z" fill="#4c1bc0" opacity=".6" />
        <path d="M0 270 C 360 230, 720 240, 1080 270 S 1380 290, 1440 280 L1440 300 L0 300Z" fill="#6a2ee0" opacity=".55" />
      </svg>
    </div>
  );
}
