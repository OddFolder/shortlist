#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import path from "node:path";
import os from "node:os";

const args = process.argv.slice(2);
if (
  args.length &&
  (args.length !== 1 || !["--setup-voice", "--web"].includes(args[0]))
) {
  console.log("Usage: shortlist [--setup-voice | --web]");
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
if (args[0] === "--setup-voice") {
  execFileSync("/bin/bash", ["setup-voice.sh"], { stdio: "inherit" });
} else {
  if (args[0] === "--web") {
    process.env.SHORTLIST_WEB = "1";
    process.env.PORT = "4317";
  }
  await import("./server.js");
}
