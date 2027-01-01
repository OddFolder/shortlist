import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

test("web sign-in, employer scan, edit and reviewed Chrome fill", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shortlist-web-"));
  const cli = path.join(tmp, "codex");
  fs.writeFileSync(
    cli,
    `#!/bin/sh
if [ "$2" = status ]; then
 test -e "${tmp}/connected" || exit 1
 echo "Logged in using ChatGPT" >&2
else
 touch "${tmp}/connected"
fi
`,
    { mode: 0o700 },
  );
  // Keep the normal web service and scan/fill handlers. Only replace Chrome's network and display for this test.
  const fixture = path.join(tmp, "fixture.mjs");
  fs.writeFileSync(
    fixture,
    `
import {chromium} from '${import.meta.resolve("playwright")}'
import fs from 'node:fs'
const launch=chromium.launch.bind(chromium)
chromium.launch=async opts=>{
const browser=await launch({...opts,headless:true})
const newPage=browser.newPage.bind(browser)
browser.newPage=async opts=>{
const page=await newPage(opts)
await page.exposeFunction('report',v=>fs.writeFileSync('${tmp}/result',v))
await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<form onsubmit="report(123);return false"><label>Full name<input required oninput="report(this.value)"></label><button>Submit</button></form>'}))
return page
}
return browser
}
`,
  );
  const server = spawn(process.execPath, ["--import", fixture, "server.js"], {
    env: { ...process.env, PORT: "4382", SHORTLIST_HOME: tmp, CODEX_BIN: cli },
  });
  t.after(() => {
    server.kill();
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  await once(server.stdout, "data");
  const b = await chromium.launch({ channel: "chrome" });
  t.after(() => b.close());
  const p = await b.newPage();
  p.setDefaultTimeout(15000);
  await p.goto("http://127.0.0.1:4382/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Sign in with ChatGPT");
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Sign in with ChatGPT" })
    .click();
  await p.getByText(/You’re signed in with ChatGPT/).waitFor();
  await click("Close connections");
  await click("Add job");
  await p.getByLabel("Company *").fill("Example");
  await p
    .getByLabel(/Posting or application URL/)
    .fill("https://example.org/job");
  await click("Open & scan");
  await p.locator(".question textarea").fill("Jamie Example");
  p.once("dialog", (dialog) => dialog.accept());
  await click("Fill reviewed answers");
  await p.getByText(/Filled 1/).waitFor();
  assert.equal(
    fs.readFileSync(path.join(tmp, "result"), "utf8"),
    "Jamie Example",
  );
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(tmp, "state.json"))).jobs[0].status,
    "Saved",
  );
});
