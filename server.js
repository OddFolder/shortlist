import { voice } from "./voice.js";
import { personalReason, mergeDraft } from "./actions.js";
import { mailbox } from "./mailbox.js";
import express from "express";
import multer from "multer";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { codexAuth } from "./codex-auth.js";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";
import { draft, discover } from "./draft.js";
import { scan, fill } from "./portal.js";
const root =
  process.env.SHORTLIST_HOME || path.join(os.homedir(), ".shortlist");
const port = Number(process.env.PORT || 4317);
fs.mkdirSync(root, { recursive: true, mode: 0o700 });
const db = path.join(root, "state.json");
const state = fs.existsSync(db)
  ? JSON.parse(fs.readFileSync(db))
  : { profile: {}, jobs: [] };
function save() {
  fs.writeFileSync(db + ".tmp", JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(db + ".tmp", db);
}
const app = express();
const pairing = process.env.SHORTLIST_WEB === "1" ? crypto.randomUUID() : null;
const site = "https://shortlist.oddfolder.com";
app.use((req, res, next) => {
  if (
    (req.headers.host !== "127.0.0.1:" + port &&
      !(
        req.path === "/oauth/outlook" &&
        req.headers.host === "localhost:" + port
      )) ||
    (req.method !== "GET" && req.headers.origin !== "http://127.0.0.1:" + port)
  )
    return res.sendStatus(403);
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'",
  );
  res.set("Cache-Control", "no-store");
  if (pairing && req.path === "/web" && req.method === "GET") {
    res.set(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; frame-ancestors " +
        site +
        "; object-src 'none'; base-uri 'none'",
    );
    return res.sendFile(path.resolve("dist/index.html"));
  }
  if (
    pairing &&
    req.path !== "/api/health" &&
    /^\/api(?:\/|$)/i.test(req.path) &&
    req.get("X-Shortlist-Key") !== pairing
  )
    return res.status(401).json({ error: "Pair with this Mac first." });
  next();
});
if (pairing) {
  app.post("/api/pair", (req, res) => res.sendStatus(204));
  app.get("/", (req, res) => res.redirect("/web"));
}
app.get("/api/health", (req, res) => res.send("Shortlist"));
app.use(express.static("dist"), express.json({ limit: "4mb" }));
voice(app);
mailbox(app, { root, state, save, port });
const authStatus = codexAuth(app);
app.get("/api/state", async (req, res) => {
  const auth = await authStatus();
  res.json({
    ...state,
    auth,
    connected: ["chatgpt", "other"].includes(auth.mode),
  });
});
app.post("/api/reminder", (req, res) => {
  const reminder = state.reminders?.find((x) => x.id === req.body.id);
  if (!reminder) throw Error("Reminder unavailable.");
  reminder.done = !!req.body.done;
  save();
  res.json(state.reminders);
});
app.post("/api/profile", (req, res) => {
  state.profile = req.body;
  save();
  res.json(state.profile);
});
app.post("/api/job", (req, res) => {
  const job = req.body;
  if (!job.company?.trim() || !job.id) throw Error("Enter an employer.");
  if (job.url && !/^https:\/\//i.test(job.url))
    throw Error("Use an HTTPS link.");
  const canonical = (url) => {
    if (!url) return "";
    const link = new URL(url);
    link.hash = "";
    for (const key of [...link.searchParams.keys()])
      if (/^(utm_|source$|ref$|gh_src$)/i.test(key))
        link.searchParams.delete(key);
    link.pathname = link.pathname.replace(/(\/application)?\/?$/, "");
    return link.href;
  };
  if (
    job.url &&
    state.jobs.some(
      (j) => j.id !== job.id && canonical(j.url) === canonical(job.url),
    )
  )
    throw Error("That posting is already in your tracker.");
  state.jobs = state.jobs.filter((j) => j.id !== job.id);
  if (!job.remove) state.jobs.unshift(job);
  save();
  res.json(job);
});
app.post(
  "/api/resume",
  multer({ limits: { fileSize: 8 * 1024 * 1024 } }).single("file"),
  async (req, res) => {
    const old = state.resume;
    if (req.file) {
      const { buffer, originalname: name } = req.file;
      const ext = path.extname(name).toLowerCase();
      let text;
      if (ext === ".pdf") {
        const reader = new PDFParse({ data: new Uint8Array(buffer) });
        try {
          text = (await reader.getText()).text;
        } finally {
          await reader.destroy();
        }
      } else if (ext === ".docx")
        text = (await mammoth.extractRawText({ buffer })).value;
      else if (ext === ".txt") text = buffer.toString();
      else throw Error("Use PDF, DOCX or TXT.");
      if (!text?.trim()) throw Error("No text found. Try a text-based résumé.");
      const id = crypto.randomUUID() + ext;
      fs.writeFileSync(path.join(root, id), buffer, { mode: 0o600 });
      state.resume = { name, id, text: text.slice(0, 40000) };
    } else state.resume = null;
    save();
    if (old) fs.rmSync(path.join(root, old.id), { force: true });
    res.json(state.resume);
  },
);
app.post("/api/discover", async (req, res) => {
  const result = await discover(req.body.query);
  res.json(
    result.roles.filter(
      (r) => URL.canParse(r.url) && new URL(r.url).protocol === "https:",
    ),
  );
});
app.post("/api/scan", async (req, res) =>
  res.json(await scan(req.body.job, req.body.fresh)),
);
app.post("/api/draft", async (req, res) => {
  const { company, title, description, location, questions } = req.body;
  const eligible = questions.filter(
    (q) =>
      q.type !== "file" &&
      !q.done &&
      !q.answer?.trim() &&
      !personalReason(q, description),
  );
  const result = eligible.length
    ? await draft(
        { ...state.profile, resume: state.resume?.text },
        {
          company,
          title,
          location,
          description,
          questions: eligible.map(({ key, label, options, limit, help }) => ({
            help,
            key,
            label,
            options,
            limit,
          })),
        },
      )
    : { answers: [], review: "" };
  res.json({ review: result.review, questions: mergeDraft(req.body, result) });
});
app.post("/api/fill", async (req, res) => {
  const r = state.resume;
  res.json(
    await fill(
      req.body,
      r
        ? {
            name: r.name,
            mimeType: r.id.endsWith("pdf")
              ? "application/pdf"
              : r.id.endsWith("txt")
                ? "text/plain"
                : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            buffer: fs.readFileSync(path.join(root, r.id)),
          }
        : null,
    ),
  );
});
app.use((err, req, res, next) =>
  res.status(400).json({ error: err.message.split("\n")[0] }),
);
app
  .listen(port, "127.0.0.1", () => {
    console.log("Shortlist at http://127.0.0.1:" + port);
    if (pairing)
      console.log(
        "Open " +
          site +
          "/app in Chrome on this Mac. Keep this window open.\nPrivate pairing code: " +
          pairing +
          "\nPress Control-C to disconnect.",
      );
  })
  .on("error", (err) => {
    if (err.code !== "EADDRINUSE") throw err;
    console.error(
      "Port " +
        port +
        " is busy. Quit the running Shortlist app or stop its server before restarting.",
    );
    process.exit(1);
  });
