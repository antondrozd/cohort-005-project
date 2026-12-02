import { chromium } from "playwright";
const BASE = "http://localhost:5199";
const uid = process.argv[2];
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.request().method(), r.url()); });
page.on("websocket", (ws) => ws.on("framereceived", (f) => { const s = String(f.payload); if (!s.includes("phx_reply") && !s.includes("heartbeat")) console.log("WS<", s.slice(0, 160)); }));
const state = async () => (await page.locator("text=/unseen \\d+ · unread/").innerText());
await page.request.post(`${BASE}/api/switch-user`, { form: { userId: uid } });
await page.goto(`${BASE}/dashboard`);
await page.waitForSelector("text=PROTOTYPE · real Knock");
await page.waitForTimeout(3000);
const kinds = ["question-asked","refund-request-raised","refund-request-approved","refund-request-declined","question-answered","course-rated","student-enrolled"];
for (const [i, k] of kinds.entries()) {
  await page.getByRole("button", { name: k, exact: true }).click();
  await page.waitForTimeout(i === 0 ? 3000 : 700);
  console.log(k, "→", await state());
}
await page.waitForTimeout(4000);
console.log("settled", await state());
await browser.close();
