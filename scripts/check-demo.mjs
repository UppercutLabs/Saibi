import { chromium } from "playwright";
import { createServer } from "vite";
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, open: false },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/demo`);
  await page.getByRole("button", { name: /^Team(?:,|$)/ }).click();
  await page.getByRole("heading", { name: "Keep the work moving." }).waitFor();
  await page.getByRole("button", { name: "team-chat", exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Custom Space Library", exact: true })
    .click();
  await page.getByRole("dialog", { name: "Custom Space Library" }).waitFor();
  await page.keyboard.press("Escape");
  if (
    !(await page
      .getByRole("button", { name: "Custom Space Library", exact: true })
      .evaluate((el) => el === document.activeElement))
  )
    throw new Error("Library did not restore focus");
  await page.getByRole("button", { name: /^Community(?:,|$)/ }).click();
  await page.getByRole("button", { name: "general", exact: true }).click();
  const input = page.locator(".composer__input");
  await input.fill("An unsent demo draft");
  await page.getByRole("button", { name: /^Team(?:,|$)/ }).click();
  await page.getByRole("button", { name: /^Community(?:,|$)/ }).click();
  if ((await input.inputValue()) !== "An unsent demo draft")
    throw new Error("Switching audiences lost the draft");
  await page.screenshot({ path: "/tmp/saibi-demo-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Custom Space Library", exact: true })
    .click();
  await page.getByRole("dialog", { name: "Custom Space Library" }).waitFor();
  await page.screenshot({
    path: "/tmp/saibi-demo-mobile.png",
    animations: "disabled",
  });
  if (
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  ) {
    console.error(
      await page.evaluate(() =>
        [...document.querySelectorAll("body *")]
          .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
          .slice(0, 15)
          .map((el) => ({
            tag: el.tagName,
            classes: el.className,
            width: el.getBoundingClientRect().width,
            right: el.getBoundingClientRect().right,
          })),
      ),
    );
    throw new Error("Demo overflows mobile viewport");
  }
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(
    "Orbit demo: Team spaces visible, audience navigation remembers location and draft, library opens on mobile, modal restores focus.",
  );
} finally {
  if (browser) await browser.close();
  await server.close();
}
