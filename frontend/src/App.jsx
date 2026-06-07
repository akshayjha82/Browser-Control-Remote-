import { useState, useEffect, useRef } from "react";
import axios from "axios";

const BACKEND = "http://localhost:3001";

export default function App() {
  const [sessionId, setSessionId] = useState(null);
  const [status, setStatus] = useState("idle"); // idle | loading | running
  const [url, setUrl] = useState("https://www.google.com");
  const wsRef = useRef(null);
  const canvasRef = useRef(null);
  const imgRef = useRef(new Image());

  const startBrowser = async () => {
    setStatus("loading");
    const res = await axios.post(`${BACKEND}/api/start`);
    const sid = res.data.sessionId;
    setSessionId(sid);

    // Give worker 3s to boot up
    setTimeout(() => {
      connectWs(sid);
      setStatus("running");
    }, 3000);
  };

  const stopBrowser = async () => {
    if (sessionId) {
      wsRef.current?.close();
      await axios.post(`${BACKEND}/api/stop/${sessionId}`);
    }
    setSessionId(null);
    setStatus("idle");
  };

  const connectWs = (sid) => {
    const ws = new WebSocket(`ws://localhost:3001?sessionId=${sid}`);
    wsRef.current = ws;

    ws.onmessage = (e) => {
      // Handle both Blob and string data
      if (e.data instanceof Blob) {
        e.data.text().then((text) => {
          try {
            const msg = JSON.parse(text);
            if (msg.type === "frame") {
              const img = imgRef.current;
              img.onload = () => {
                const canvas = canvasRef.current;
                if (!canvas) return;
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              };
              img.src = `data:image/jpeg;base64,${msg.data}`;
            }
          } catch (err) {
            console.error("Parse error:", err);
          }
        });
      } else {
        try {
          const msg = JSON.parse(e.data);
          if (msg.type === "frame") {
            const img = imgRef.current;
            img.onload = () => {
              const canvas = canvasRef.current;
              if (!canvas) return;
              const ctx = canvas.getContext("2d");
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            };
            img.src = `data:image/jpeg;base64,${msg.data}`;
          }
        } catch (err) {
          console.error("Parse error:", err);
        }
      }
    };
  };

  const sendInput = (event) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(event));
    }
  };

  const handleCanvasClick = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    sendInput({
      type: "click",
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    });
  };

  const handleScroll = (e) => {
    sendInput({ type: "scroll", deltaY: e.deltaY });
  };

  const handleKeyDown = (e) => {
    e.preventDefault();
    sendInput({ type: "keydown", key: e.key });
  };

  const handleNavigate = () => {
    sendInput({ type: "navigate", url });
  };

  return (
    <div style={{ fontFamily: "sans-serif", padding: 20, background: "#111", minHeight: "100vh", color: "#fff" }}>
      <h2>🖥️ Remote Browser Control</h2>

      <div style={{ marginBottom: 12, display: "flex", gap: 10 }}>
        {status === "idle" && (
          <button onClick={startBrowser} style={btnStyle("#4CAF50")}>▶ Start Browser</button>
        )}
        {status === "loading" && <button disabled style={btnStyle("#888")}>⏳ Starting...</button>}
        {status === "running" && (
          <button onClick={stopBrowser} style={btnStyle("#f44336")}>⏹ Stop Browser</button>
        )}
      </div>

      {status === "running" && (
        <>
          <div style={{ marginBottom: 10, display: "flex", gap: 8 }}>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleNavigate()}
              style={{ flex: 1, padding: "6px 12px", borderRadius: 6, border: "1px solid #555", background: "#222", color: "#fff" }}
            />
            <button onClick={handleNavigate} style={btnStyle("#2196F3")}>Go</button>
          </div>

          <canvas
            ref={canvasRef}
            width={1280}
            height={720}
            onClick={handleCanvasClick}
            onWheel={handleScroll}
            onKeyDown={handleKeyDown}
            tabIndex={0}
            style={{
              width: "100%",
              maxWidth: 1280,
              border: "2px solid #444",
              borderRadius: 8,
              cursor: "pointer",
              outline: "none",
              display: "block",
            }}
          />
          <p style={{ color: "#888", fontSize: 12 }}>Click on the canvas to focus, then type. Scroll works too.</p>
        </>
      )}
    </div>
  );
}

const btnStyle = (bg) => ({
  padding: "8px 20px",
  background: bg,
  color: "#fff",
  border: "none",
  borderRadius: 6,
  cursor: "pointer",
  fontWeight: "bold",
});