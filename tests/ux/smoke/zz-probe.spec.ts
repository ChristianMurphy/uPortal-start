import { test } from "@playwright/test";
import { config } from "../../general-config";
import { loginViaUrl } from "../utils/ux-general-utils";
import { ownUser } from "../utils/own-users";

test.use({ viewport: { width: 1280, height: 1600 }, trace: "off" });
for (const wait of [0, 1500]) {
  test(`probe wait ${wait}`, async ({ page, browserName }) => {
    await loginViaUrl(page, ownUser("customize"));
    await page.goto(`${config.url}f/welcome/normal/render.uP`);
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => {
      const w = window as unknown as { log: string[] };
      w.log = [];
      const t0 = performance.now();
      const say = (s: string) => w.log.push(`${Math.round(performance.now() - t0)} ${s}`);
      const list = document.querySelector("#addContentPortletList");
      if (list) {
        new MutationObserver((m) =>
          say(`redraw x${m.length} -> ${list.children.length} items, height ${list.clientHeight}`),
        ).observe(list, { childList: true });
      }
      for (const type of ["input", "mousedown", "dragstart", "dragenter", "drop", "dragend", "mouseup"])
        document.addEventListener(type, (e) => {
          const el = e.target as Element;
          say(`${type} on ${el.tagName}.${el.className} connected ${el.isConnected}`);
        }, true);
    });
    await page.locator("#customizeButton").click();
    await page.waitForTimeout(3000);
    await page.locator(".add-content .portlet-search-input").fill("cartoon");
    await page.waitForFunction(() => document.querySelectorAll("#addContentPortletList .portlet").length === 1);
    await page.waitForTimeout(wait);
    const box = await page.locator("#addContentPortletList .portlet-thumb-gripper").boundingBox();
    let shown = "no box";
    if (box) {
      await page.mouse.move(box.x + 5, box.y + 5);
      await page.mouse.down();
      await page.mouse.move(box.x + 25, box.y + 25, { steps: 5 });
      await page.waitForTimeout(500);
      shown = `drop targets ${await page.locator(".layout-draggable-drop-target").count()}`;
      await page.mouse.move(700, 100, { steps: 5 });
      await page.mouse.up();
    }
    const log = await page.evaluate(() => (window as unknown as { log: string[] }).log);
    console.log(`PROBE ${browserName} wait ${wait}: ${shown}\n   ${log.join("\n   ")}`);
  });
}
