import { chromium } from "playwright";
const BASE = "http://localhost:5199";
const uid = process.argv[2], openAfter = +process.argv[3];
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.request().method(), r.url()); });
const state = async () => (await page.locator("text=/unseen \\d+ · unread/").innerText());
await page.request.post(`${BASE}/api/switch-user`, { form: { userId: uid } });
await page.goto(`${BASE}/courses`); await page.waitForSelector("text=PROTOTYPE · real Knock"); await page.waitForTimeout(3000);
for (const k of ["question-asked", "course-rated"]) { await page.getByRole("button", { name: k, exact: true }).click(); await page.waitForTimeout(3000); }
console.log("before", await state());
await page.getByRole("button", { name: "student-enrolled", exact: true }).click();
await page.waitForTimeout(openAfter);
await page.locator('button[title="Notifications"]').click();
await page.waitForTimeout(8000);
console.log(`popover opened ${openAfter}ms after trigger; +8s:`, await state());
await page.reload(); await page.waitForSelector("text=PROTOTYPE · real Knock"); await page.waitForTimeout(3000);
console.log("after reload", await state());
await browser.close();
