/** Browser acceptance for the actual library detail/preview, without live accounts. */
import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
const directory = join(process.cwd(), `.saibi-library-test-${process.pid}`);
mkdirSync(directory);
writeFileSync(
  join(directory, "index.html"),
  `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="./entry.tsx"></script></body></html>`,
);
writeFileSync(
  join(directory, "entry.tsx"),
  `
import {createRoot} from 'react-dom/client';
import {LibraryDetail} from '../src/components/custom/SpaceLibrary';
import {Modal} from '../src/components/ui/primitives';
import {templateManifest} from '../src/lib/custom-templates';
import '../src/styles/tokens.css';
import '../src/styles/global.css';
import '../src/components/custom/custom-space.css';
const version={id:'browser-test',app_id:'sample-app',version:1,title:'Community demo board',description:'Give members a place to share ideas for the next community gathering.',manifest:templateManifest('feedback'),configuration_schema:[{key:'project_url',label:'Project URL',type:'url',required:true}],content_hash:'sample-package-hash',status:'approved',submitted_by:'test-developer',submitted_at:'2026-09-19T10:00:00Z',reviewed_at:'2026-09-19T10:00:00Z'};
createRoot(document.getElementById('root')!).render(<Modal title="Custom Space Library" width={980} onClose={()=>{}}><LibraryDetail version={version} reviewing={false} canInstall team serverName="Orbit" back={()=>{}} complete={()=>{}} install={async(name,audience)=>{document.body.dataset.installed=name+':'+audience;}}/></Modal>);
`,
);
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, open: false },
});
let browser;
try {
  await server.listen();
  const address = server.httpServer.address();
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const failures = [];
  const writes = [];
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.error("Browser:", m.text());
  });
  await page.route("**/rest/v1/**", async (route) => {
    if (route.request().method() !== "GET") writes.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "[]",
    });
  });
  await page.goto(
    `http://127.0.0.1:${address.port}/${directory.split("/").at(-1)}/index.html`,
  );
  await page
    .getByRole("button", { name: "Preview with empty sample data" })
    .click();
  const app = page.frameLocator("iframe");
  await app.getByLabel("Your idea").fill("A monthly demo night");
  await app
    .getByLabel("Why would it help?")
    .fill("Meet people building interesting things.");
  await app.getByRole("button", { name: "Share idea" }).click();
  await app
    .locator("article")
    .filter({ hasText: "A monthly demo night" })
    .waitFor({ timeout: 10000 })
    .catch(async (e) => {
      console.error(
        "Preview status:",
        await app.locator("body").innerText(),
        failures,
      );
      throw e;
    });
  if (writes.length) throw new Error("Preview attempted a backend write");
  await page.screenshot({
    path: "/tmp/saibi-library-desktop.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Close preview" }).click();
  await page
    .getByRole("button", { name: "Preview with empty sample data" })
    .click();
  await app.getByLabel("Your idea").waitFor();
  if (await app.locator("article").count())
    throw new Error("Preview records persisted after closing");
  await page.getByRole("button", { name: "Close preview" }).click();
  await page.getByLabel("Audience").selectOption("team");
  await page.getByRole("button", { name: "Add to Orbit" }).click();
  if (
    (await page.locator("body").getAttribute("data-installed")) !==
    "community-demo-board:team"
  )
    throw new Error("Installation chose wrong name/audience");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "/tmp/saibi-library-mobile.png",
    fullPage: true,
  });
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth ||
      [...document.querySelectorAll(".modal,.modal__body")].some(
        (el) => el.scrollWidth > el.clientWidth + 1,
      ),
  );
  if (overflow) throw new Error("Library overflows mobile viewport");
  if (failures.length) throw new Error(failures.join("\n"));
  console.log(
    "Library desktop/mobile: preview writes are temporary, reset on close, install preserves selected audience, no overflow or page errors.",
  );
} finally {
  if (browser) await browser.close();
  await server.close();
  rmSync(directory, { recursive: true, force: true });
}
