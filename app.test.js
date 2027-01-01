import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { inspect, fill, postingURL } from "./portal.js";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
test("posting links", () => {
  assert.throws(() => postingURL("file:///etc/hosts"));
  assert.equal(
    postingURL("https://jobs.ashbyhq.com/org/job?ref=1"),
    "https://jobs.ashbyhq.com/org/job/application?ref=1",
  );
});
test("form review and attachment never press submit", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route("https://example.org/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<form onsubmit="document.title='sent';return false"><label>Full name<input /></label><label>About<textarea></textarea></label><label>Location<select><option>Here</option><option>There</option></select></label><label>Resume<input type=file></label><label>Evidence<input type=file></label><label>Secret<input type=password></label><label>I certify the information<input type=checkbox required></label><label>Write in your own words<textarea></textarea></label><button>Submit</button></form>`,
    }),
  );
  await page.goto("https://example.org/job");
  const session = { page, url: page.url() };
  const { questions } = await inspect(session);
  assert.equal(questions.length, 6);
  questions.forEach((q, i) => {
    q.answer = ["Sam", "Hello", "There", "", "Yes", "never send"][i];
    q.attach = true;
  });
  const result = await fill(
    { questions, url: page.url() },
    { name: "sam.txt", mimeType: "text/plain", buffer: Buffer.from("hello") },
    session,
  );
  assert.equal(result.filled, 4);
  assert.equal(await page.locator("textarea").first().inputValue(), "Hello");
  assert.equal(await page.locator("textarea").last().inputValue(), "");
  assert.equal(await page.locator("input[type=checkbox]").isChecked(), false);
  assert.equal(await page.locator("select").inputValue(), "There");
  assert.match(
    await page.locator("input[type=file]").first().inputValue(),
    /sam.txt/,
  );
  assert.equal(await page.title(), "");
});
test("profile, résumé and job tracking across reloads", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shortlist-test-"));
  const server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: "4369", SHORTLIST_HOME: dir },
  });
  t.after(() => {
    server.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await once(server.stdout, "data");
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto("http://127.0.0.1:4369");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.setViewportSize({ width: 802, height: 892 });
  await click("Inbox");
  const inbox = page.locator(".inbox");
  await inbox.waitFor();
  assert.ok(
    await inbox.evaluate(
      (el) =>
        el.getBoundingClientRect().bottom -
          el.querySelector("fieldset>small").getBoundingClientRect().bottom >=
        16,
    ),
  );
  await click("Gmail");
  await page.getByLabel("Desktop client secret").waitFor();
  await page.keyboard.press("Escape");
  await inbox.waitFor({ state: "detached" });
  await page.setViewportSize({ width: 1180, height: 810 });
  await click("Set up my profile");
  await page.locator("textarea").fill("I build things.");
  await click("Save & continue");
  await click("Work details");
  await page.getByLabel("Full name").fill("Sam Example");
  await click("Résumé");
  await page.locator("input[type=file]").setInputFiles({
    name: "test.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Sam Example"),
  });
  await page.getByText("test.txt").waitFor();
  await click("Finish setup");
  await click("Add job");
  await page.getByLabel("Company *").fill("Test Co");
  await page.getByLabel("Role", { exact: true }).fill("Engineer");
  await click("Add question");
  await page.getByPlaceholder("Application question").fill("Full name");
  if (process.env.TEST_CODEX) {
    await click("Draft with Codex");
    await page.getByText(/Draft saved/).waitFor({ timeout: 190000 });
    assert.equal(
      await page.locator(".question textarea").inputValue(),
      "Sam Example",
    );
  }
  await click("Add question");
  await page
    .getByPlaceholder("Application question")
    .last()
    .fill("I personally read the arbitration agreement");
  await click("Add question");
  await page
    .getByPlaceholder("Application question")
    .last()
    .fill("Availability");
  await page.getByRole("button", { name: "Answer later" }).last().click();
  await click("Save job");
  await page.reload();
  await page.getByText("Test Co", { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await page.locator(".alertBar").click();
  await page
    .getByText("I personally read the arbitration agreement", { exact: true })
    .last()
    .waitFor();
  for (const width of [810, 390]) {
    await page.setViewportSize({ width, height: width === 810 ? 892 : 844 });
    assert.ok(
      await page.locator(".tasks").evaluate((el) => {
        const rect = el.getBoundingClientRect();
        for (let y = rect.top + 24; y < rect.bottom - 20; y += 20) {
          if (!el.contains(document.elementFromPoint(innerWidth / 2, y)))
            return false;
        }
        return (
          document.querySelector("main").inert &&
          getComputedStyle(el.parentElement).zIndex !== "auto"
        );
      }),
    );
  }
  await click("Mark done");
  await page.getByLabel("Your answer").fill("Friday");
  await click("Save answer");
  await click("Back to applications");
  await page.reload();
  await page.getByText("Test Co", { exact: true }).waitFor();
  assert.equal(await page.locator(".alertBar small").count(), 0);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, "state.json")))
    .jobs[0];
  assert.equal(saved.questions[1].done, true);
  assert.equal(saved.questions[2].answer, "Friday");
  await click("Continue setup");
  await page.getByText("Question 2 of 20").waitFor();
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(dir, "state.json"))).resume.text,
    "Sam Example",
  );
});
import { mergeDraft, queue } from "./actions.js";
test("unknown facts are queued and personal answers cannot come from a draft", () => {
  const job = {
    description: "Use unassisted writing for these questions.",
    questions: [
      { label: "What interests you?", key: "a", type: "textarea" },
      { label: "I certify", key: "b" },
      { label: "Start date", key: "c" },
      { label: "Name", key: "d", answer: "Sam" },
    ],
  };
  job.questions = mergeDraft(job, {
    answers: [
      { key: "a", answer: "fake" },
      { key: "b", answer: "yes" },
      { key: "c", answer: "", reason: "Missing date" },
      { key: "d", answer: "Not Sam" },
    ],
  });
  assert.deepEqual(
    job.questions.map((q) => q.answer),
    ["", "", "", "Sam"],
  );
  assert.equal(queue([job]).length, 3);
  assert.equal(queue([job])[2].why, "Missing date");
});
