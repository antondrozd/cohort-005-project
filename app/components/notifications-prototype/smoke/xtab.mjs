import { chromium } from "playwright";
const BASE = "http://localhost:5199";
const [uid, q] = [process.argv[2], process.argv[3] ?? ""];
const browser = await chromium.launch();
const ctx = await browser.newContext();
const st = async (p) => (await p.locator("text=/unseen \\d+ · unread/").innerText());
await ctx.request.post(`${BASE}/api/switch-user`, { form: { userId: uid } });
const [a, b] = [await ctx.newPage(), await ctx.newPage()];
for (const p of [a, b]) {
  p.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.request().method(), r.url().replace(/api_key=[^&]+/, "")); });
  await p.goto(`${BASE}/courses${q}`); await p.waitForSelector("text=PROTOTYPE · real Knock");
}
await a.waitForTimeout(2500);
await a.getByRole("button", { name: "course-rated", exact: true }).click();
await a.waitForTimeout(4000);
console.log(q || "(default)", "after trigger: A", await st(a), "| B", await st(b));
await a.locator('button[title="Notifications"]').click();
await a.waitForTimeout(4000);
console.log("A opened popover: A", await st(a), "| B", await st(b));
await a.locator("[data-radix-popper-content-wrapper] ul li button").first().click();
await a.waitForTimeout(4000);
console.log("A clicked row: A", await st(a), "| B", await st(b));
await a.waitForTimeout(6000); console.log("A +6s", await st(a), "| B", await st(b)); await b.reload(); await b.waitForSelector("text=PROTOTYPE · real Knock"); await b.waitForTimeout(3000); console.log("server truth (B reloaded):", await st(b));
await browser.close();
