import { chromium } from "playwright";
const BASE = "http://localhost:5199";
const OUT = new URL(".", import.meta.url).pathname;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
const wsUrls = [];
page.on("websocket", (ws) => wsUrls.push(ws.url().replace(/api_key=[^&]+/, "api_key=…")));

const state = async (p = page) => {
  const t = await p.locator("text=/unseen \\d+ · unread/").innerText();
  const [, unseen, unread, total, loaded] = t.match(/unseen (\d+) · unread (\d+) · total (\d+) · loaded (\d+)/);
  const badge = await p.locator('button[title="Notifications"] span').count() ? await p.locator('button[title="Notifications"] span').innerText() : "none";
  return { unseen: +unseen, unread: +unread, total: +total, loaded: +loaded, badge };
};
const log = (...a) => console.log(...a);

await page.request.post(`${BASE}/api/switch-user`, { form: { userId: "6" } });
await page.goto(`${BASE}/dashboard`);
await page.waitForSelector("text=PROTOTYPE · real Knock");
await page.waitForTimeout(2500);
log("initial", await state(), "ws:", wsUrls);

// 1. Real-time arrival
const before = await state();
const t0 = Date.now();
await page.getByRole("button", { name: "question-asked", exact: true }).click();
await page.waitForFunction((n) => /unseen (\d+)/.exec(document.body.innerText)?.[1] > n, before.unseen, { timeout: 15000 });
log(`realtime: badge went up ${Date.now() - t0}ms after click`, await state());
const bounced = await page.locator('button[title="Notifications"].animate-bounce').count();
log("bell animating:", bounced > 0);

// 2. Fill so pagination is exercised; all kinds.
for (const k of ["refund-request-raised", "refund-request-approved", "refund-request-declined", "question-answered", "course-rated", "student-enrolled"]) {
  await page.getByRole("button", { name: k, exact: true }).click();
  await page.waitForTimeout(700);
}
await page.waitForTimeout(3000);
log("after 7 triggers", await state());

// 3. Open popover → marks all seen.
await page.locator('button[title="Notifications"]').click();
await page.waitForTimeout(2000);
log("popover open", await state());
await page.screenshot({ path: OUT + "popover.png" });

// 4. Scroll for next page
const list = page.locator("[data-radix-popper-content-wrapper] ul");
await list.evaluate((el) => (el.scrollTop = el.scrollHeight));
await page.waitForTimeout(2000);
log("after scroll", await state());

// 5. Click first row → read + navigate
await page.locator("[data-radix-popper-content-wrapper] ul li button").first().click();
await page.waitForTimeout(1500);
log("after row click url:", page.url().replace(BASE, ""), await state());

// 6. Reload → persisted server-side
await page.goto(`${BASE}/dashboard`);
await page.waitForSelector("text=PROTOTYPE · real Knock");
await page.waitForTimeout(2500);
log("after reload", await state());

// 7. Second tab, same user: does a trigger reach it in real time?
const page2 = await ctx.newPage();
await page2.goto(`${BASE}/courses`);
await page2.waitForSelector("text=PROTOTYPE · real Knock");
await page2.waitForTimeout(2500);
const b2 = await state(page2);
await page.getByRole("button", { name: "student-enrolled", exact: true }).click();
await page2.waitForFunction((n) => /unseen (\d+)/.exec(document.body.innerText)?.[1] > n, b2.unseen, { timeout: 15000 }).then(() => log("tab 2 got it in real time", "ok")).catch(() => log("tab 2 did NOT update"));
// Opening the popover in tab 1: does tab 2's badge clear?
await page.locator('button[title="Notifications"]').click();
await page.waitForTimeout(4000);
log("tab1 opened popover; tab1", await state(), "tab2", await state(page2));
await page.keyboard.press("Escape");

// 8. Mark all as read
await page.locator('button[title="Notifications"]').click();
await page.getByRole("button", { name: "Mark all as read" }).click();
await page.waitForTimeout(2000);
log("after mark all read", await state());
await page.keyboard.press("Escape");

// 9. DevUI user switch (via the same endpoint DevUI posts to) — does the feed follow?
await page.request.post(`${BASE}/api/switch-user`, { form: { userId: "3" } });
await page.goto(`${BASE}/dashboard`);
await page.waitForSelector("text=PROTOTYPE · real Knock");
await page.waitForTimeout(2500);
log("switched to user 2:", await page.locator("text=/knock user/").innerText(), await state());

// 10. Trigger to a recipient who has never been identified (fresh id) — inline identify should create them.
log("errors:", errors.slice(0, 8));
await browser.close();
