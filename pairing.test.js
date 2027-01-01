import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

test("Web mode pairs only with Shortlist and isolates two local workspaces", async (t) => {
  const b = await chromium.launch({ channel: "chrome" });
  t.after(() => b.close());
  const site = "https://shortlist.oddfolder.com";
  let previous;
  for (const port of [4386, 4387]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shortlist-pair-"));
    const child = spawn(process.execPath, ["server.js"], {
      env: {
        ...process.env,
        SHORTLIST_WEB: "1",
        SHORTLIST_HOME: dir,
        PORT: String(port),
        CODEX_BIN: "/nonexistent",
      },
    });
    t.after(() => {
      child.kill();
      fs.rmSync(dir, { recursive: true, force: true });
    });
    let log = "";
    for await (const chunk of child.stdout) {
      log += chunk;
      if (log.includes("Private pairing code:")) break;
    }
    const code = log.match(/Private pairing code: (\S+)/)[1];
    const local = "http://127.0.0.1:" + port;
    const headers = {
      "X-Shortlist-Key": code,
      origin: local,
      "Content-Type": "application/json",
    };
    assert.equal((await fetch(local + "/api/state")).status, 401);
    assert.equal(
      (
        await fetch(local + "/api/state", {
          headers: { "X-Shortlist-Key": previous || "wrong" },
        })
      ).status,
      401,
    );
    const cross = await fetch(local + "/api/job", {
      method: "POST",
      headers: { ...headers, origin: site },
      body: "{}",
    });
    assert.equal(cross.status, 403);
    assert.equal(cross.headers.get("access-control-allow-origin"), null);
    assert.match(
      (await fetch(local + "/web")).headers.get("content-security-policy"),
      /frame-ancestors https:\/\/shortlist\.oddfolder\.com;/,
    );
    const p = await b.newPage();
    p.setDefaultTimeout(6000);
    await p
      .context()
      .grantPermissions(["local-network-access"], { origin: site });
    await p.route(site + "/**", async (r) => {
      const file = new URL(r.request().url()).pathname.slice(1);
      if (!["app", "site.js", "site.css"].includes(file)) return r.abort();
      const name = file === "app" ? "app.html" : file;
      const data = process.env.TEST_LIVE
        ? await (await r.fetch()).text()
        : fs.readFileSync("site/static/" + name, "utf8");
      return r.fulfill({
        contentType:
          file === "app"
            ? "text/html"
            : file === "site.js"
              ? "text/javascript"
              : "text/css",
        body: data.replaceAll("127.0.0.1:4317", "127.0.0.1:" + port),
      });
    });
    await p.goto(site + "/app");
    await p.locator("#connect").click();
    const frame = p.frameLocator("iframe");
    await frame.getByLabel("Pairing code").fill("invalid");
    await frame.getByText("Open my workspace").click();
    await frame
      .getByRole("alert")
      .getByText(/Check the code/)
      .waitFor();
    await frame.getByLabel("Pairing code").fill(code);
    await frame.getByText("Open my workspace").click();
    await frame.getByText("Add your first job").waitFor();
    assert.equal(
      await p.evaluate(() => document.querySelector("iframe").contentDocument),
      null,
    );
    await frame.getByRole("button", { name: "Add job" }).click();
    await frame.getByLabel("Company *").fill("Example " + port);
    await frame.getByRole("button", { name: "Save job" }).click();
    await frame
      .locator(".results")
      .getByText("Example " + port, { exact: true })
      .waitFor();
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(dir, "state.json"))).jobs.length,
      1,
    );
    await p.close();
    previous = code;
  }
});
