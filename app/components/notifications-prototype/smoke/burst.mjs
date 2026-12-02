import { chromium } from "playwright";
const BASE = "http://localhost:5199";
const uid = process.argv[2];
const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.request().method(), r.url().replace(/\?.*/, "")); });
const state = async () => (await page.locator("text=/unseen \\d+ · unread/").innerText());
await page.request.post(`${BASE}/api/switch-user`, { form: { userId: uid } });
await page.goto(`${BASE}/dashboard`);
await page.waitForSelector("text=PROTOTYPE · real Knock");
await page.waitForTimeout(3000);
console.log("start", await state());
const kinds = ["refund-request-raised","refund-request-approved","refund-request-declined","question-asked","question-answered","course-rated","student-enrolled"];
// Server-side burst: fire 7 triggers in parallel straight at the action.
await Promise.all(kinds.map((k) => page.request.post(`${BASE}/api/notifications-prototype`, { form: { kind: k, delayMs: "0", recipientId: "" } })));
for (const s of [2, 5, 10]) { await page.waitForTimeout(s === 2 ? 2000 : (s === 5 ? 3000 : 5000)); console.log(`+${s}s`, await state()); }
await page.reload(); await page.waitForSelector("text=PROTOTYPE · real Knock"); await page.waitForTimeout(3000);
console.log("after reload", await state());
await browser.close();
