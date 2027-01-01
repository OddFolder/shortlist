import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
const exec = promisify(execFile);
export const chromeAvailable = () =>
  [
    "/Applications/Google Chrome.app",
    process.env.HOME + "/Applications/Google Chrome.app",
  ].some((p) => fs.existsSync(p));
export function codexAuth(app, cli = process.env.CODEX_BIN || "codex") {
  let login = null,
    failed = false;
  async function status() {
    let mode = "offline";
    try {
      const { stdout, stderr } = await exec(cli, ["login", "status"], {
        timeout: 6000,
      });
      mode = /ChatGPT/i.test(stdout + stderr) ? "chatgpt" : "other";
    } catch (e) {
      if (e.code === "ENOENT") mode = "missing";
    }
    return {
      mode,
      pending: !!login,
      failed: failed && mode === "offline",
      chrome: chromeAvailable(),
    };
  }
  app.get("/api/codex", async (req, res) => res.json(await status()));
  app.post("/api/codex/login", async (req, res) => {
    const before = await status();
    if (login || before.mode !== "offline")
      return res.json({ ...before, pending: !!login });
    failed = false;
    const child = spawn(cli, ["login"], { stdio: "ignore", timeout: 300000 });
    login = child;
    function finish(ok) {
      if (login === child) {
        login = null;
        failed = !ok;
      }
    }
    child.once("error", () => finish(false));
    child.once("close", (code) => finish(code === 0));
    res.json({ ...before, pending: true, failed: false });
  });
  return status;
}
