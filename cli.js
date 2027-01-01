#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import path from "node:path";
import os from "node:os";

const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== "--setup-voice")) {
  console.log("Usage: shortlist [--setup-voice]");
  process.exit(args.length === 1 && args[0] === "--help" ? 0 : 1);
}
process.env.SHORTLIST_HOME = path.resolve(
  process.env.SHORTLIST_HOME || path.join(os.homedir(), ".shortlist"),
);
process.env.SHORTLIST_VOICE_DIR = path.join(
  process.env.SHORTLIST_HOME,
  "voice",
);
process.chdir(import.meta.dirname);
if (args.length) {
  execFileSync("/bin/bash", ["setup-voice.sh"], { stdio: "inherit" });
} else {
  await import("./server.js");
}
