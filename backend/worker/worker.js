const puppeteer = require("puppeteer-core");
const WebSocket = require("ws");

const SESSION_ID = process.env.SESSION_ID;
const RELAY_URL = `ws://192.168.0.104:9000?sessionId=${SESSION_ID}`;

let browser, page;

async function main() {
  browser = await puppeteer.launch({
    executablePath: "/usr/bin/chromium",
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--window-size=1280,720",
    ],
    defaultViewport: { width: 1280, height: 720 },
  });

  page = await browser.newPage();
  await page.goto("https://www.google.com");

  const ws = new WebSocket(RELAY_URL);

  ws.on("open", () => {
    console.log("Connected to relay");
    startScreencast(ws);
  });

  ws.on("message", async (msg) => {
    try {
      const event = JSON.parse(msg);
      await handleInput(event);
    } catch (e) {
      console.error("Input error:", e);
    }
  });

  ws.on("close", () => {
    browser.close();
    process.exit(0);
  });
}

async function startScreencast(ws) {
  // Send screenshots at ~10fps
  setInterval(async () => {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      const screenshot = await page.screenshot({ type: "jpeg", quality: 70 });
      const b64 = screenshot.toString("base64");
      ws.send(JSON.stringify({ type: "frame", data: b64 }));
    } catch (e) { }
  }, 100);
}

async function handleInput(event) {
  if (event.type === "click") {
    await page.mouse.click(event.x, event.y);
  } else if (event.type === "scroll") {
    await page.mouse.wheel({ deltaY: event.deltaY });
  } else if (event.type === "keydown") {
    await page.keyboard.press(event.key);
  } else if (event.type === "type") {
    await page.keyboard.type(event.text);
  } else if (event.type === "navigate") {
    await page.goto(event.url);
  }
}

main().catch(console.error);