const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const Docker = require("dockerode");
const { v4: uuidv4 } = require("uuid");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const docker = new Docker();

app.use(express.json());
app.use(require("cors")());

// Store active sessions
const sessions = {};

// REST: Start a browser session
app.post("/api/start", async (req, res) => {
  const sessionId = uuidv4();
  try {
    const container = await docker.createContainer({
      Image: "remote-browser-worker",
      Env: [`SESSION_ID=${sessionId}`],
      HostConfig: {
        NetworkMode: "host",
        AutoRemove: true,
      },
    });
    await container.start();
    sessions[sessionId] = { container, ws: null };
    res.json({ sessionId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// REST: Stop a session
app.post("/api/stop/:sessionId", async (req, res) => {
  const { sessionId } = req.params;
  const session = sessions[sessionId];
  if (session?.container) {
    await session.container.stop().catch(() => { });
    delete sessions[sessionId];
  }
  res.json({ ok: true });
});

// WebSocket: handle screen stream + input
wss.on("connection", (ws, req) => {
  const sessionId = new URL(req.url, "http://localhost").searchParams.get("sessionId");
  if (!sessionId || !sessions[sessionId]) {
    ws.close();
    return;
  }
  sessions[sessionId].ws = ws;
  console.log(`WS connected for session ${sessionId}`);

  ws.on("message", (msg) => {
    // Forward input events to the worker WS
    const workerWs = sessions[sessionId].workerWs;
    if (workerWs && workerWs.readyState === WebSocket.OPEN) {
      workerWs.send(msg);
    }
  });

  ws.on("close", () => {
    console.log(`WS closed for session ${sessionId}`);
  });
});

// Worker connects back to relay screen frames
const workerWss = new WebSocket.Server({ port: 9000, host: '0.0.0.0' });
workerWss.on("connection", (ws, req) => {
  const sessionId = new URL(req.url, "http://localhost").searchParams.get("sessionId");
  if (!sessionId || !sessions[sessionId]) { ws.close(); return; }
  sessions[sessionId].workerWs = ws;
  console.log(`Worker connected for session ${sessionId}`);

  ws.on("message", (data) => {
    // Forward screenshot frames to the browser client
    const clientWs = sessions[sessionId].ws;
    if (clientWs && clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(data);
    }
  });
});

server.listen(3001, () => console.log("Backend running on http://localhost:3001"));