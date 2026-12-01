// Renders public/og.png, the image a shared link unfurls with.
//
// It is a screenshot of the markup below, set in the app's own fonts and
// colour tokens, so it follows the theme instead of drifting from it. Run it
// when the brand, the tokens or the headline change: npm run generate:share-image.
// It needs Playwright's Chromium (npx playwright install chromium).
//
// The PNG is committed and is not part of the build: font rasterisation
// differs between machines, so unlike the head block it cannot be asserted
// byte for byte. scripts/head-lib.ts points every route's og:image at it and
// routes.test.ts holds the file to the size the tags declare.
//
// No counts in here. The description beside it quotes them from the registry;
// a number painted into a picture is the one that goes stale.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { TRACKS } from "../src/content/concepts";
import { SHARE_IMAGE } from "../src/router/routes";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// inlined: a page set from a string has no origin a file:// font may load into
const font = (pkg: string, file: string) =>
  "data:font/woff2;base64," +
  readFileSync(join(root, "node_modules", pkg, "files", file)).toString("base64");

const tokens = readFileSync(join(root, "src/styles/tokens.css"), "utf8");

const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      @font-face {
        font-family: "Bricolage Grotesque";
        src: url("${font("@fontsource-variable/bricolage-grotesque", "bricolage-grotesque-latin-wght-normal.woff2")}");
        font-weight: 200 800;
      }
      @font-face {
        font-family: "Instrument Sans";
        src: url("${font("@fontsource-variable/instrument-sans", "instrument-sans-latin-wght-normal.woff2")}");
        font-weight: 400 700;
      }
      @font-face {
        font-family: "JetBrains Mono";
        src: url("${font("@fontsource/jetbrains-mono", "jetbrains-mono-latin-400-normal.woff2")}");
        font-weight: 400;
      }
      @font-face {
        font-family: "JetBrains Mono";
        src: url("${font("@fontsource/jetbrains-mono", "jetbrains-mono-latin-600-normal.woff2")}");
        font-weight: 600;
      }
      ${tokens}
      * { box-sizing: border-box; }
      body {
        margin: 0;
        width: ${SHARE_IMAGE.width}px;
        height: ${SHARE_IMAGE.height}px;
        display: grid;
        grid-template-columns: 1fr 440px;
        gap: 52px;
        align-items: center;
        padding: 0 68px;
        background: var(--bg);
        color: var(--ink);
        font-family: "Instrument Sans", sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      .brand { display: flex; align-items: center; gap: 14px; margin-bottom: 38px; }
      .mark {
        width: 44px; height: 44px; border: 2.5px solid var(--ac); border-radius: 11px;
        display: grid; place-items: center;
        font: 600 18px "JetBrains Mono", monospace; color: var(--ac-ink);
      }
      .name { font-size: 25px; font-weight: 650; letter-spacing: -0.4px; }
      h1 {
        margin: 0; font: 700 58px/1.07 "Bricolage Grotesque", sans-serif; letter-spacing: -1.5px;
        text-wrap: balance;
      }
      h1 em { font-style: normal; color: var(--ac-ink); }
      .sub { margin: 26px 0 0; font-size: 25px; line-height: 1.4; color: var(--body); text-wrap: pretty; }
      .tracks { display: flex; gap: 10px; margin-top: 38px; }
      .track {
        font: 400 16px "JetBrains Mono", monospace; color: var(--muted);
        border: 1.5px solid var(--line-strong); border-radius: 999px; padding: 6px 15px;
      }

      .card {
        background: var(--surface); border: 1.5px solid var(--line); border-radius: 18px;
        box-shadow: 0 18px 44px rgba(16, 24, 40, 0.1); overflow: hidden;
      }
      .file { padding: 16px 22px 0; font: 400 14px "JetBrains Mono", monospace; color: var(--muted); }
      pre {
        margin: 0; padding: 12px 22px 20px;
        font: 400 16.5px/1.62 "JetBrains Mono", monospace; color: var(--ed-ink);
      }
      .k { color: oklch(0.45 0.16 260); }
      .f { color: var(--ac-ink); }
      .n { color: var(--pass); }
      .band {
        display: flex; align-items: baseline; gap: 12px; padding: 15px 22px;
        background: var(--chrome); color: var(--chrome-ink); border-left: 5px solid oklch(0.72 0.15 155);
      }
      .count { font: 600 27px "JetBrains Mono", monospace; letter-spacing: -0.5px; color: oklch(0.8 0.15 155); }
      .state { font-size: 17px; }
      .schedule { padding: 20px 22px 22px; }
      .label {
        font: 400 12.5px "JetBrains Mono", monospace; letter-spacing: 1.4px;
        text-transform: uppercase; color: var(--muted);
      }
      .line { position: relative; height: 16px; margin: 16px 6px 12px; }
      .line::before {
        content: ""; position: absolute; left: 0; right: 0; top: 7px; height: 2px; background: var(--line);
      }
      .dot {
        position: absolute; top: 0; width: 16px; height: 16px; margin-left: -8px; border-radius: 50%;
        background: var(--surface); border: 2.5px solid var(--ac);
      }
      .dot.done { background: var(--ac); }
      .note { font-size: 15.5px; color: var(--body); }
    </style>
  </head>
  <body>
    <div>
      <div class="brand"><div class="mark">cr</div><div class="name">CodeRetain</div></div>
      <h1>Stop relearning the same <em>frontend concepts.</em></h1>
      <p class="sub">A short refresher, real code graded in your browser, and a review timed for when you'd forget.</p>
      <div class="tracks">${TRACKS.map((t) => `<span class="track">${t.label}</span>`).join("")}</div>
    </div>
    <div class="card">
      <div class="file">counter.js</div>
<pre><span class="k">function</span> <span class="f">makeCounter</span>() {
  <span class="k">let</span> count = <span class="n">0</span>;
  <span class="k">return</span> {
    inc() { <span class="k">return</span> ++count; },
    get() { <span class="k">return</span> count; },
  };
}</pre>
      <div class="band"><span class="count">5/5</span><span class="state">tests passing</span></div>
      <div class="schedule">
        <div class="label">comes back before you forget it</div>
        <div class="line">
          <span class="dot done" style="left:0%"></span>
          <span class="dot" style="left:14%"></span>
          <span class="dot" style="left:38%"></span>
          <span class="dot" style="left:100%"></span>
        </div>
        <div class="note">A different variant each time, further apart as it sticks.</div>
      </div>
    </div>
  </body>
</html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: SHARE_IMAGE.width, height: SHARE_IMAGE.height },
    deviceScaleFactor: 1,
  });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const missing = await page.evaluate(() =>
    [
      "700 58px 'Bricolage Grotesque'",
      "400 25px 'Instrument Sans'",
      "400 16.5px 'JetBrains Mono'",
    ].filter((f) => !document.fonts.check(f)),
  );
  if (missing.length > 0) throw new Error(`fonts did not load: ${missing.join(", ")}`);
  const out = join(root, "public", SHARE_IMAGE.path);
  writeFileSync(out, await page.screenshot({ type: "png" }));
  console.log(
    `share image: ${SHARE_IMAGE.width}x${SHARE_IMAGE.height} → public${SHARE_IMAGE.path}`,
  );
} finally {
  await browser.close();
}
