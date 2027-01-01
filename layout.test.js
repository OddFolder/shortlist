import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { chromium } from "playwright";
test("the job list uses the remaining window space without paging or moving controls", async (t) => {
  const jobs = Array.from({ length: 418 }, (_, i) => ({
    id: String(i),
    company: "Employer " + i,
    title: "Engineer",
    status: "Applied",
  }));
  jobs[0].location = "San Francisco, CA";
  jobs[1].title =
    "Senior Software Engineer, Infrastructure and Developer Experience for Global Payments";
  const app = express();
  app.use(express.static("dist"));
  app.get("/api/state", (req, res) => res.json({ profile: {}, jobs }));
  app.get("/api/mail", (req, res) => res.json({ accounts: [], events: [] }));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const p = await browser.newPage({ reducedMotion: "reduce" });
  await p.goto("http://127.0.0.1:" + server.address().port);
  await p.waitForSelector(".tr");
  assert.equal(await p.locator(".tr[title],.tr [title]").count(), 0);
  await p.locator(".jobLocation").first().hover();
  await p.waitForTimeout(650);
  assert.equal(await p.locator(".cellPreview").count(), 0);
  await p.locator(".company small").nth(1).hover();
  await p.waitForSelector(".cellPreview", { timeout: 3000 });
  assert.equal(await p.locator(".cellPreview").textContent(), jobs[1].title);
  await p.mouse.wheel(0, 150);
  await p.waitForSelector(".cellPreview", { state: "detached", timeout: 2000 });
  for (const [width, height] of [
    [1180, 810],
    [820, 540],
    [720, 520],
    [802, 892],
    [390, 844],
    [1536, 1500],
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(
      (mac) => document.documentElement.classList.toggle("mac", mac),
      width >= 720,
    );
    await p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    const stats = await p.evaluate(() => {
      const box = document.querySelector(".results");
      const heading = document.querySelector(".th");
      const top = heading.getBoundingClientRect().top;
      box.scrollTop = box.scrollHeight;
      const row = box.querySelector(".tr");
      return [
        box.clientHeight,
        row.offsetHeight,
        box.scrollTop,
        document.documentElement.scrollHeight,
        document.querySelector("#root").scrollHeight,
        box.lastElementChild.getBoundingClientRect().bottom,
        heading.getBoundingClientRect().top - top,
        box.getBoundingClientRect().bottom,
      ];
    });
    const [space, row, offset, doc, root, bottom, shift, end] = stats;
    assert.ok(
      space >= row * 2 &&
        offset > 0 &&
        doc <= height &&
        root <= height &&
        bottom <= height &&
        Math.abs(bottom - end) < 1.1 &&
        shift === 0,
      JSON.stringify({ width, height, stats }),
    );
  }
  await p.getByLabel("Search jobs").fill("Employer 417");
  assert.equal(await p.locator(".tr").count(), 1);
  assert.equal(
    await p
      .locator(".results")
      .evaluate((e) => e.scrollHeight - e.clientHeight),
    0,
  );
  await p.getByLabel("Search jobs").fill("");
  assert.equal(await p.locator(".results").evaluate((e) => e.scrollTop), 0);
});
