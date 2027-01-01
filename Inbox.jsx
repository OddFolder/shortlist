import React, { useEffect, useState } from "react";
import {
  X,
  RefreshCw,
  Mail,
  ExternalLink,
  Check,
  ChevronRight,
  Inbox as Tray,
} from "lucide-react";
import { ask, embedded, demo } from "./web-session";
const names = { gmail: "Gmail", outlook: "Outlook", apple: "Apple Mail" };
const stages = ["Applied", "Assessment", "Interview", "Offer", "Closed"];
function Review({ e, jobs, review }) {
  const [id, choose] = useState(e.jobId),
    [status, stage] = useState(e.status || e.suggested),
    [search, S] = useState("");
  const job = jobs.find((j) => j.id === id);
  const list = jobs
    .filter(
      (j) =>
        j.id === id ||
        [j.company, j.title, j.location]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(e.candidates.includes(b.id)) -
        Number(e.candidates.includes(a.id)),
    );
  return (
    <section className="question">
      <div className="row">
        <small>
          {names[e.provider]} · {new Date(e.date).toLocaleString()}
        </small>
        <em className={e.suggested}>{e.suggested}</em>
      </div>
      <b>{e.subject}</b>
      <small>{e.from}</small>
      <p>{e.excerpt}</p>
      {e.link && (
        <a href={e.link} rel="noreferrer" target="_blank">
          Open original ↗
        </a>
      )}
      {e.decision === "Pending" ? (
        <>
          {!e.jobId && (
            <small>
              {e.candidates.length > 1
                ? "Multiple possible jobs. Choose the right role."
                : "Check the employer and role before linking."}
            </small>
          )}
          <input
            aria-label="Filter applications"
            placeholder="Filter by company or role…"
            value={search}
            onChange={(x) => {
              S(x.target.value);
              choose("");
            }}
          />
          <select
            aria-label="Application"
            value={id}
            onChange={(x) => choose(x.target.value)}
          >
            <option value="">Select application</option>
            {list.map((j) => (
              <option key={j.id} value={j.id}>
                {j.company} · {j.title || "Role unknown"} {j.location}
              </option>
            ))}
          </select>
          <div className="row">
            <span>{job?.status || "Current"} →</span>
            <select
              aria-label="New stage"
              value={status}
              onChange={(x) => stage(x.target.value)}
            >
              <option value="Review">Select stage</option>
              {stages.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          {job?.date && e.date.slice(0, 10) < job.date && (
            <p>This message predates the recorded application.</p>
          )}
          <div className="row">
            <button onClick={() => review({ id: e.id, dismiss: true })}>
              Dismiss
            </button>
            <button
              className="primary"
              disabled={!job || !stages.includes(status)}
              onClick={() =>
                review({ id: e.id, jobId: id, status, previous: job.status })
              }
            >
              <Check />
              Update job
            </button>
          </div>
        </>
      ) : (
        <div className="row">
          <small>
            {e.decision} · {job?.company} {job?.title}
          </small>
          <button onClick={() => review({ id: e.id, reopen: true })}>
            Review again
          </button>
        </div>
      )}
    </section>
  );
}
export default function Inbox({ close, mail, setMail, api, jobs, set }) {
  const [busy, B] = useState(""),
    [provider, P] = useState(""),
    [error, E] = useState(""),
    [accounts, A] = useState([]),
    [tab, T] = useState("Pending"),
    [limit, L] = useState(12),
    [query, Q] = useState("");
  const [note, N] = useState(
    {
      "#mail-connected": "Connected. Checking for application updates…",
      "#mail-cancelled": "Sign-in cancelled.",
      "#mail-failed":
        "Sign-in failed. Check your app registration, mail permissions and Keychain access.",
    }[location.hash],
  );
  async function run(text, fn) {
    B(text);
    E("");
    N("");
    try {
      await fn();
    } catch (e) {
      E(e.message);
    } finally {
      B("");
    }
  }
  async function sync() {
    const result = await api("mail/sync", {});
    setMail(result);
    N(
      result.accounts.some((a) => a.more)
        ? "More messages available. Sync again to continue."
        : "Mailbox check finished.",
    );
  }
  useEffect(() => {
    if (location.hash === "#mail-connected") run("Checking messages…", sync);
  }, []);
  const events = mail.events
    .filter(
      (e) =>
        (tab === "Pending"
          ? e.decision === "Pending"
          : e.decision !== "Pending") &&
        [e.subject, e.from, e.excerpt]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const review = (body) =>
    run("Saving…", async () => {
      setMail(await api("mail/review", body));
      if (body.jobId) set(await api("state"));
    });
  return (
    <div className="overlay">
      <article
        aria-modal="true"
        role="dialog"
        aria-label="Inbox"
        className="inbox"
      >
        <fieldset disabled={!!busy}>
          <div className="row top">
            <h2>Application inbox</h2>
            <button aria-label="Close inbox" onClick={close}>
              <X />
            </button>
          </div>
          <p className="lede">
            {demo
              ? "Try updating a job from this fictional message. Real inbox connections are available on your Mac."
              : "Connect your email to find application updates from the past 90 days. Review changes before they reach your tracker."}
          </p>
          {!demo && (
            <>
              {" "}
              {mail.accounts.map((a) => (
                <div className="connection" key={a.provider}>
                  <div className="row">
                    <b>
                      {names[a.provider]} · {a.address}
                    </b>
                    <button
                      onClick={async () =>
                        (await ask(
                          "Remove this connection and its local email history? Your job statuses will stay unchanged.",
                        )) &&
                        run("Disconnecting…", async () =>
                          setMail(
                            await api("mail/disconnect", {
                              provider: a.provider,
                            }),
                          ),
                        )
                      }
                    >
                      Disconnect
                    </button>
                  </div>
                  <small>
                    {a.busy
                      ? "Checking…"
                      : a.more
                        ? "More mail to check"
                        : a.last
                          ? "Last checked " + new Date(a.last).toLocaleString()
                          : "Ready to sync"}
                  </small>
                  {a.error && <p className="error">{a.error}</p>}
                </div>
              ))}
              {mail.accounts.length > 0 && (
                <button
                  className="primary"
                  onClick={() => run("Checking messages…", sync)}
                >
                  <RefreshCw />
                  Sync now
                </button>
              )}
              <div className="providers">
                {Object.keys(names)
                  .filter((p) => !mail.accounts.some((a) => a.provider === p))
                  .map((p) => (
                    <button
                      key={p}
                      aria-label={names[p]}
                      aria-expanded={provider === p}
                      className={"outline " + (provider === p ? "chosen" : "")}
                      onClick={() => {
                        P(provider === p ? "" : p);
                        E("");
                        N("");
                      }}
                    >
                      <span className={"providerIcon " + p}>
                        <Mail />
                      </span>
                      <div>
                        {names[p]}
                        <small>
                          {p === "apple"
                            ? "Use a mailbox on this Mac"
                            : p === "gmail"
                              ? "Connect a Google account"
                              : "Connect a Microsoft account"}
                        </small>
                      </div>
                      <ChevronRight />
                    </button>
                  ))}
              </div>
              {!provider && !mail.accounts.length && (
                <small>
                  Apple Mail needs no OAuth setup. Shortlist checks for updates
                  every 15 minutes while open.
                </small>
              )}
              {provider && (
                <form
                  className="question"
                  key={provider}
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    const fields = Object.fromEntries(
                      new FormData(ev.currentTarget),
                    );
                    run("Connecting…", async () => {
                      const r = await api("mail/connect", {
                        provider,
                        ...fields,
                      });
                      if (r.url) {
                        if (embedded) {
                          const tab = window.open(r.url, "_blank");
                          if (!tab)
                            throw Error(
                              "Allow pop-ups to connect mail, then try again.",
                            );
                          tab.opener = null;
                          N(
                            "Finish signing in on the new tab, then return here.",
                          );
                        } else location.assign(r.url);
                        return;
                      }
                      setMail(r);
                      P("");
                      await sync();
                    });
                  }}
                >
                  <b>Connect {names[provider]}</b>
                  {provider === "apple" ? (
                    <>
                      <p>
                        Choose a Gmail or Outlook account configured in Apple
                        Mail. Allow macOS Automation access when prompted.
                        Shortlist reads the selected Inbox only.
                      </p>
                      {!accounts.length ? (
                        <button
                          className="outline"
                          type="button"
                          onClick={() =>
                            run("Looking for accounts…", async () => {
                              const a = await api("mail/apple", {});
                              A(a);
                              if (!a.length)
                                E("Add an account in Apple Mail first.");
                            })
                          }
                        >
                          List Mail accounts
                        </button>
                      ) : (
                        <select name="account" required>
                          <option value="">Select an account</option>
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} · {a.address}
                            </option>
                          ))}
                        </select>
                      )}
                    </>
                  ) : (
                    <>
                      {provider === "gmail" ? (
                        <p>
                          In{" "}
                          <a
                            href="https://console.cloud.google.com/auth/clients"
                            target="_blank"
                            rel="noreferrer"
                          >
                            Google Cloud ↗
                          </a>
                          , enable Gmail API, configure the audience and add
                          yourself as a test user if testing. Create a Desktop
                          app OAuth client with Gmail read-only access.
                        </p>
                      ) : (
                        <>
                          <p>
                            In{" "}
                            <a
                              href="https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade"
                              target="_blank"
                              rel="noreferrer"
                            >
                              Microsoft Entra ↗
                            </a>
                            , register an app for organizational and personal
                            accounts. Add delegated Mail.Read and User.Read.
                            Under Mobile and desktop applications add this
                            redirect URI.
                          </p>
                          <code>{mail.redirect}</code>
                        </>
                      )}
                      <label>
                        Application client ID
                        <input name="client" autoComplete="off" required />
                      </label>
                      {provider === "gmail" && (
                        <label>
                          Desktop client secret
                          <input
                            type="password"
                            name="secret"
                            autoComplete="off"
                            required
                          />
                        </label>
                      )}
                      <small>
                        Use app credentials, never your mailbox password.
                        Shortlist stores credentials in macOS Keychain.
                      </small>
                    </>
                  )}
                  <p>
                    Matching happens locally. Shortlist saves relevant subjects,
                    senders, dates and short excerpts on this Mac. No mail goes
                    to Codex.
                  </p>
                  {(provider !== "apple" || accounts.length > 0) && (
                    <button type="submit" className="primary">
                      Connect {names[provider]}
                      <ChevronRight />
                    </button>
                  )}
                </form>
              )}
            </>
          )}
          <div role="status" className={error ? "error" : ""}>
            {busy || error || note}
          </div>
          {mail.accounts.length > 0 && (
            <>
              <div className="tabs">
                {["Pending", "History"].map((t) => (
                  <button
                    className={t === tab ? "chosen" : ""}
                    key={t}
                    onClick={() => {
                      T(t);
                      L(12);
                    }}
                  >
                    {t === "Pending" ? "Needs review" : t}{" "}
                    {
                      mail.events.filter((e) =>
                        t === "Pending"
                          ? e.decision === "Pending"
                          : e.decision !== "Pending",
                      ).length
                    }
                  </button>
                ))}
              </div>
              <input
                placeholder="Search messages…"
                value={query}
                onChange={(e) => Q(e.target.value)}
              />
              {!events.length && (
                <center>
                  <Tray />
                  <p>No matching messages here.</p>
                </center>
              )}
              {events.slice(0, limit).map((e) => (
                <Review key={e.id} {...{ e, jobs, review }} />
              ))}
              {events.length > limit && (
                <button onClick={() => L(limit + 12)}>Show more</button>
              )}
            </>
          )}
        </fieldset>
      </article>
    </div>
  );
}
