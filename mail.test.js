import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mailbox } from "./mailbox.js";
import { match, readPage } from "./messages.js";
import { chromium } from "playwright";
const jobs = [
  {
    company: "Parallel",
    title: "Product Engineer",
    id: "one",
    status: "Applied",
  },
  {
    company: "Parallel",
    title: "Data Scientist",
    id: "two",
    status: "Applied",
  },
];
test("employer ambiguity, rejection priority, assessment and offer", () => {
  const m = {
    subject: "Thank you for applying at Parallel",
    preview: "We will not be moving forward with your application.",
  };
  assert.equal(match(m, jobs).suggested, "Closed");
  assert.equal(match(m, jobs).jobId, "");
  assert.equal(
    match({ ...m, preview: "Product Engineer online assessment" }, jobs).jobId,
    "one",
  );
  assert.equal(
    match({ ...m, preview: "Product Engineer online assessment" }, jobs)
      .suggested,
    "Assessment",
  );
  assert.equal(
    match({ subject: "Your offer letter from Parallel" }, jobs).suggested,
    "Offer",
  );
  assert.equal(
    match({ subject: "Job alert for Product Engineer" }, jobs),
    undefined,
  );
});
test("reject Graph pagination to another host", async () => {
  await assert.rejects(
    readPage("outlook", "test", 0, "https://example.org/"),
    /pagination/,
  );
});
for (const provider of ["gmail", "outlook", "apple"])
  test(
    provider +
      " connection, refresh, deduplication, status review and disconnect",
    async (t) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "test-mail-"));
      const state = { jobs: structuredClone(jobs), profile: {} };
      let password,
        saveCount = 0;
      const vault = () => ({
        setPassword: async (v) => (password = v),
        getPassword: async () => password,
        deleteCredential: async () => (password = null),
      });
      const subject = "Interview invitation for Product Engineer at Parallel";
      const get = async (url, opts) => {
        url = String(url);
        if (url.includes("/token")) {
          assert.ok(
            opts.body.get("refresh_token") || opts.body.get("code_verifier"),
          );
          return { access_token: "fake-token", refresh_token: "fake-refresh" };
        }
        assert.equal(opts.headers.Authorization, "Bearer fake-token");
        if (url.includes("/profile") || url.includes("/me?"))
          return { mail: "example@example.org" };
        if (url.includes("graph.microsoft.com"))
          return {
            value: [
              {
                id: "abc",
                subject,
                receivedDateTime: new Date().toISOString(),
                bodyPreview: "hello",
              },
            ],
          };
        if (url.includes("messages/abc"))
          return {
            payload: { headers: [{ name: "Subject", value: subject }] },
            internalDate: String(Date.now()),
            snippet: "hello",
          };
        return { messages: [{ id: "abc" }] };
      };
      const local = async (id) =>
        id
          ? {
              messages: [
                { id: "abc", date: new Date().toISOString(), subject },
              ],
            }
          : [{ id: "account", address: "example@example.org" }];
      const app = express();
      app.use(express.json(), express.static("dist"));
      app.get("/api/state", (req, res) => res.json(state));
      const server = app.listen(0, "127.0.0.1");
      await once(server, "listening");
      t.after(() => {
        server.close();
        fs.rmSync(dir, { recursive: true });
      });
      const port = server.address().port;
      mailbox(app, {
        root: dir,
        port,
        vault,
        get,
        state,
        local,
        save: () => saveCount++,
      });
      const base = "http://127.0.0.1:" + port;
      const post = async (route, body = {}) =>
        (
          await fetch(base + "/api/mail/" + route, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          })
        ).json();
      const result = await post("connect", {
        provider,
        client: "test-client",
        secret: "fake-secret",
        account: "account",
      });
      if (provider !== "apple") {
        const url = new URL(result.url);
        assert.equal(url.searchParams.get("code_challenge_method"), "S256");
        assert.doesNotMatch(url.searchParams.get("scope"), /write|send/i);
        const auth = (key) =>
          fetch(base + "/oauth/" + provider + "?code=fake-code&state=" + key, {
            redirect: "manual",
          });
        assert.equal((await auth("bogus")).status, 400);
        const key = url.searchParams.get("state");
        assert.match(
          (await auth(key)).headers.get("location"),
          /mail-connected/,
        );
        assert.equal((await auth(key)).status, 400);
      }
      await post("sync");
      const data = await post("sync");
      assert.equal(data.events.length, 1);
      assert.equal(data.events[0].jobId, "one");
      assert.equal(data.events[0].decision, "Pending");
      assert.equal(state.jobs[0].status, "Applied");
      assert.doesNotMatch(
        JSON.stringify(data) + fs.readFileSync(path.join(dir, "mail.json")),
        /fake-token|fake-refresh|fake-secret/,
      );
      if (provider === "apple") {
        const browser = await chromium.launch({ channel: "chrome" });
        t.after(() => browser.close());
        const page = await browser.newPage({
          viewport: { width: 390, height: 844 },
        });
        page.setDefaultTimeout(7000);
        await page.goto(base);
        await page.locator(".mailButton:visible").click();
        await page.getByText(subject).waitFor();
        await page.getByRole("button", { name: "Update job" }).click();
        await page.getByText("No matching messages here.").waitFor();
        await page.getByRole("button", { name: "Gmail" }).click();
        await page.getByText("Desktop client secret").waitFor();
        await page.getByRole("button", { name: "Outlook" }).click();
        await page.locator("code").waitFor();
        assert.ok(
          await page.evaluate(() => document.body.scrollWidth <= innerWidth),
        );
      } else
        await post("review", {
          id: data.events[0].id,
          jobId: "one",
          status: "Interview",
          previous: "Applied",
        });
      assert.equal(state.jobs[0].status, "Interview");
      assert.equal(state.jobs[1].status, "Applied");
      assert.equal(saveCount, 1);
      assert.equal((await post("disconnect", { provider })).events.length, 0);
      assert.ok(!password);
    },
  );
