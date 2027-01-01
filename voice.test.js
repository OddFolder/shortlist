import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

test(
  "voice interview reads aloud, transcribes a simulated mic locally, saves edits and continues",
  { skip: !fs.existsSync(".data/voice/whisper-cli") },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voice-test-"));
    const server = spawn(process.execPath, ["server.js"], {
      env: { ...process.env, SHORTLIST_HOME: dir, PORT: "4378" },
    });
    t.after(() => {
      server.kill();
      fs.rmSync(dir, { recursive: true, force: true });
    });
    await once(server.stdout, "data");
    const wav = path.join(dir, "answer.wav");
    execFileSync("say", [
      "-v",
      "Samantha",
      "-o",
      wav + ".aiff",
      "I enjoy working on small teams and building tools that make people’s lives easier.",
    ]);
    execFileSync("afconvert", [
      wav + ".aiff",
      wav,
      "-f",
      "WAVE",
      "-d",
      "LEI16@44100",
    ]);
    const b = await chromium.launch({
      channel: "chrome",
      args: [
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        "--use-file-for-fake-audio-capture=" + wav,
        "--mute-audio",
      ],
    });
    t.after(() => b.close());
    const p = await b.newPage();
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => console.error(e.message));
    p.on("response", (r) => {
      if (!r.ok() && r.status() !== 304) console.log(r.url(), r.status());
    });
    await p.goto("http://127.0.0.1:4378/#voice");
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    await click("Start voice interview");
    await p.getByText("Asking your question…").waitFor();
    await p.getByText(/Listening · 0:04/).waitFor();
    await click("Finish answer");
    await p
      .getByText(
        /Review your answer|No clear speech|No speech detected|transcription failed/,
      )
      .waitFor();
    const transcript = p.locator(".voice textarea");
    assert.match(
      await transcript.inputValue(),
      /small teams|building tools|lives easier/i,
    );
    await transcript.fill("I like small teams.");
    await click("Save & hear next");
    await p.getByText("Asking your question…").waitFor();
    await click("Cancel");
    await click("Save & exit");
    await p.locator(".voice").waitFor({ state: "detached" });
    assert.equal(
      Object.values(
        JSON.parse(fs.readFileSync(path.join(dir, "state.json"))).profile,
      )[0],
      "I like small teams.",
    );
    await p.reload();
    await click("Continue setup");
    await p.getByText("Question 2 of 20").waitFor();
  },
);
