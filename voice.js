import express from "express";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { interview } from "./interview.js";
const run = promisify(execFile);
const cli = path.resolve(
  process.env.SHORTLIST_VOICE_DIR || ".data/voice",
  "whisper-cli",
);
const model = path.resolve(
  process.env.SHORTLIST_VOICE_DIR || ".data/voice",
  "base.en.bin",
);
const prompts = new Map();
async function generate(index) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "shortlist-prompt-"));
  try {
    const wav = path.join(temp, "prompt.wav");
    const aiff = path.join(temp, "prompt.aiff");
    await run(
      "/usr/bin/say",
      ["-v", "Samantha", "-r", "165", "-o", aiff, interview[index][0]],
      { timeout: 10000 },
    );
    await run(
      "/usr/bin/afconvert",
      [aiff, wav, "-f", "WAVE", "-d", "LEI16@22050"],
      { timeout: 10000 },
    );
    return await fs.readFile(wav);
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
}
export async function transcribe(wav) {
  if (
    !Buffer.isBuffer(wav) ||
    wav.length < 16044 ||
    wav.toString("ascii", 0, 4) !== "RIFF" ||
    wav.toString("ascii", 8, 12) !== "WAVE" ||
    wav.readUInt32LE(24) !== 16000
  )
    throw Error("Please record at least a second of speech.");
  let text;
  try {
    const result = run(
      cli,
      ["-m", model, "-l", "en", "-nt", "-np", "-otxt", "-t", "4", "-f", "-"],
      { timeout: 100000 },
    );
    result.child.stdin.on("error", () => {});
    result.child.stdin.end(wav);
    text = (await result).stdout.trim().replace(/\s+/g, " ");
  } catch {
    throw Error(
      "Local transcription failed. Run npx @oddfolder/shortlist --setup-voice for the npm version or npm run setup-voice from source.",
    );
  }
  if (!text || /^\[.*\]$/.test(text))
    throw Error("No speech detected. Check your microphone and try again.");
  return text;
}
export function voice(app) {
  app.get("/api/voice/:id", async (req, res) => {
    const index = Number(req.params.id);
    if (!Number.isInteger(index) || !interview[index])
      return res.sendStatus(404);
    if (!prompts.has(index))
      prompts.set(
        index,
        generate(index).catch((e) => {
          prompts.delete(index);
          throw e;
        }),
      );
    res.type("audio/wav").send(await prompts.get(index));
  });
  let running = false;
  app.post(
    "/api/transcribe",
    express.raw({ type: "audio/wav", limit: "6mb" }),
    async (req, res) => {
      if (running)
        throw Error("Please wait for the current transcription to finish.");
      running = true;
      try {
        res.json({ text: await transcribe(req.body) });
      } finally {
        running = false;
      }
    },
  );
}
