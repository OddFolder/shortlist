import { AsyncEntry } from "@napi-rs/keyring";
import { randomBytes, createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { request, readPage, match, hash } from "./messages.js";
const exec = promisify(execFile);
async function apple(...args) {
  try {
    const r = await exec(
      "/usr/bin/osascript",
      ["-l", "JavaScript", "apple-mail.jxa", ...args.map(String)],
      { timeout: 120000, maxBuffer: 4e6 },
    );
    return JSON.parse(r.stdout);
  } catch {
    throw Error(
      "Could not read Apple Mail. Check Automation permissions, account sync and the Inbox folder, or connect directly.",
    );
  }
}
const providers = {
  gmail: {
    auth: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    scope: "https://www.googleapis.com/auth/gmail.readonly",
  },
  outlook: {
    auth: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    token: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    scope:
      "offline_access https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/User.Read",
  },
};
const nonce = () => randomBytes(32).toString("base64url");
export function mailbox(
  app,
  {
    root,
    state,
    save,
    port,
    vault = (p) => new AsyncEntry("Shortlist." + hash(root).slice(0, 16), p),
    get = request,
    local = apple,
  },
) {
  const file = path.join(root, "mail.json");
  const data = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file))
    : { accounts: {}, events: [], seen: {} };
  const pending = new Map(),
    busy = new Set();
  const persist = () => {
    fs.writeFileSync(file + ".tmp", JSON.stringify(data), { mode: 0o600 });
    fs.renameSync(file + ".tmp", file);
  };
  const redirect = (p) =>
    "http://" +
    (p === "gmail" ? "127.0.0.1" : "localhost") +
    ":" +
    port +
    "/oauth/" +
    p;
  const snapshot = () => ({
    accounts: Object.entries(data.accounts).map(([provider, a]) => ({
      provider,
      address: a.address,
      last: a.last,
      more: !!a.cursor,
      error: a.error,
      busy: busy.has(provider),
    })),
    events: data.events,
    redirect: redirect("outlook"),
  });
  const exchange = async (p, config, params) => {
    const body = new URLSearchParams({ client_id: config.client, ...params });
    if (config.secret) body.set("client_secret", config.secret);
    return get(providers[p].token, { method: "POST", body });
  };
  app.get("/api/mail", (req, res) => res.json(snapshot()));
  app.post("/api/mail/apple", async (req, res) => res.json(await local()));
  app.post("/api/mail/connect", async (req, res) => {
    const { provider: p, client, secret, account } = req.body;
    if (!["gmail", "outlook", "apple"].includes(p) || data.accounts[p])
      throw Error("Disconnect the existing account first.");
    if (p === "apple") {
      const a = (await local()).find((x) => x.id === account);
      if (!a) throw Error("Choose a Mail account.");
      data.accounts.apple = { address: a.address || a.name, id: a.id };
      persist();
      return res.json(snapshot());
    }
    if (!client?.trim() || (p === "gmail" && !secret?.trim()))
      throw Error("Enter your OAuth app details.");
    const verifier = nonce(),
      key = nonce();
    const config = {
      client: client.trim(),
      secret: p === "gmail" ? secret.trim() : undefined,
    };
    pending.set(p, { key, verifier, config, expires: Date.now() + 600000 });
    setTimeout(() => {
      if (pending.get(p)?.key === key) pending.delete(p);
    }, 600000).unref();
    const query = new URLSearchParams({
      client_id: config.client,
      state: key,
      response_type: "code",
      scope: providers[p].scope,
      redirect_uri: redirect(p),
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      ...(p === "gmail"
        ? { access_type: "offline", prompt: "consent select_account" }
        : { prompt: "select_account" }),
    });
    res.json({ url: providers[p].auth + "?" + query });
  });
  app.get("/oauth/:provider", async (req, res) => {
    res.set("Referrer-Policy", "no-referrer");
    const p = req.params.provider,
      flow = pending.get(p);
    if (!flow || flow.expires < Date.now() || flow.key !== req.query.state)
      return res
        .status(400)
        .send("Expired or invalid sign-in. Return to Shortlist and try again.");
    pending.delete(p);
    const end = (reason) =>
      res.redirect("http://127.0.0.1:" + port + "/#mail-" + reason);
    if (!req.query.code) return end("cancelled");
    try {
      const tokens = await exchange(p, flow.config, {
        grant_type: "authorization_code",
        code: req.query.code,
        redirect_uri: redirect(p),
        code_verifier: flow.verifier,
      });
      if (!tokens.refresh_token) throw Error();
      const profile = await get(
        p === "gmail"
          ? "https://gmail.googleapis.com/gmail/v1/users/me/profile"
          : "https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName",
        { headers: { Authorization: "Bearer " + tokens.access_token } },
      );
      const address =
        profile.emailAddress || profile.mail || profile.userPrincipalName;
      if (!address) throw Error();
      await vault(p).setPassword(
        JSON.stringify({ ...flow.config, refresh: tokens.refresh_token }),
      );
      data.accounts[p] = { address };
      persist();
      return end("connected");
    } catch {
      return end("failed");
    }
  });
  async function sync(p) {
    const a = data.accounts[p];
    if (!a || busy.has(p)) return;
    busy.add(p);
    try {
      const start = a.start || Date.now();
      const since = a.last
        ? Date.parse(a.last) - 3600000
        : start - 90 * 86400000;
      let token;
      if (p !== "apple") {
        const entry = vault(p);
        const config = JSON.parse(await entry.getPassword());
        if (!config)
          throw Error("Missing Keychain entry. Disconnect and reconnect.");
        const result = await exchange(p, config, {
          grant_type: "refresh_token",
          refresh_token: config.refresh,
        });
        if (result.refresh_token)
          await entry.setPassword(
            JSON.stringify({ ...config, refresh: result.refresh_token }),
          );
        token = result.access_token;
      }
      let count = 0;
      do {
        const page =
          p === "apple"
            ? await local(a.id, since, a.cursor || 0)
            : await readPage(p, token, since, a.cursor, get);
        for (const m of page.messages) {
          const id = hash(p + "|" + a.address + "|" + m.id);
          if (data.seen[id]) continue;
          const event = match(m, state.jobs);
          if (!event) continue;
          data.seen[id] = true;
          const same =
            event.strong &&
            event.suggested === "Applied" &&
            event.jobId &&
            state.jobs.find((j) => j.id === event.jobId)?.status ===
              event.suggested;
          if (p === "gmail")
            event.link = event.link.replace(
              "/u/0/",
              "/?authuser=" + encodeURIComponent(a.address),
            );
          data.events.push({
            ...event,
            id,
            provider: p,
            decision: same ? "Confirmed" : "Pending",
          });
        }
        a.cursor = page.next;
        a.start = a.cursor ? start : null;
        if (!a.cursor) a.last = new Date(start).toISOString();
        a.error = null;
        persist();
      } while (a.cursor && ++count < 10);
    } catch (e) {
      a.error = e.message.slice(0, 160);
      persist();
    } finally {
      busy.delete(p);
    }
  }
  app.post("/api/mail/sync", async (req, res) => {
    await Promise.all(Object.keys(data.accounts).map(sync));
    res.json(snapshot());
  });
  app.post("/api/mail/disconnect", async (req, res) => {
    const p = req.body.provider;
    if (!Object.hasOwn(data.accounts, p) || busy.has(p))
      throw Error("Wait for the mailbox check to finish.");
    busy.add(p);
    try {
      if (p !== "apple") await vault(p).deleteCredential();
    } finally {
      busy.delete(p);
    }
    delete data.accounts[p];
    for (const e of data.events) if (e.provider === p) delete data.seen[e.id];
    data.events = data.events.filter((e) => e.provider !== p);
    persist();
    res.json(snapshot());
  });
  app.post("/api/mail/review", (req, res) => {
    const { id, jobId, status, dismiss } = req.body;
    const event = data.events.find((e) => e.id === id);
    if (!event) throw Error("Message no longer available.");
    if (req.body.reopen) event.decision = "Pending";
    else if (dismiss) event.decision = "Dismissed";
    else {
      const j = state.jobs.find((j) => j.id === jobId);
      if (
        !j ||
        !["Applied", "Assessment", "Interview", "Offer", "Closed"].includes(
          status,
        )
      )
        throw Error("Choose a job and a stage.");
      if (j.status !== req.body.previous)
        throw Error("Job status changed. Reload before updating.");
      j.status = status;
      if (status === "Applied" && !j.date) j.date = event.date.slice(0, 10);
      save();
      Object.assign(event, { decision: "Reviewed", jobId, status });
    }
    persist();
    res.json(snapshot());
  });
  const timer = setInterval(() => {
    for (const p of Object.keys(data.accounts)) sync(p);
  }, 900000);
  timer.unref();
  return { sync, snapshot };
}
