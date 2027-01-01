import Pair from "./Pair";
import { demo, ask, localFetch } from "./web-session";
import { Connection } from "./Connection";
import Voice from "./Voice.jsx";
import Actions from "./ActionQueue.jsx";
import { queue, personalReason, reason } from "./actions.js";
import { CircleAlert } from "lucide-react";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  BriefcaseBusiness,
  UserRound,
  Search,
  Plus,
  ArrowRight,
  ArrowLeft,
  X,
  Check,
  ChevronRight,
  FileText,
  Upload,
  Globe,
  Sparkles,
  Trash2,
  ExternalLink,
  Copy,
  MessageCircle,
  ClipboardList,
} from "lucide-react";
import "@fontsource-variable/inter";
import "@fontsource/dm-serif-display";
import "./style.css";
import "./glass.css";
import {
  AudioLines,
  Bookmark,
  PencilLine,
  Send,
  ClipboardCheck,
  MessagesSquare,
  Trophy,
  Archive,
  SlidersHorizontal,
} from "lucide-react";
const stageIcons = [
  Bookmark,
  PencilLine,
  Send,
  ClipboardCheck,
  MessagesSquare,
  Trophy,
  Archive,
];
import Inbox from "./Inbox";
import { Mail } from "lucide-react";
import Landscape from "./Landscape";
import { interview } from "./interview";
const stages = [
  "Saved",
  "Drafting",
  "Applied",
  "Assessment",
  "Interview",
  "Offer",
  "Closed",
];
const details = [
  "Full name",
  "Email",
  "Phone",
  "Current location",
  "Target roles",
  "Preferred locations",
  "Remote / relocation",
  "Work authorization by country",
  "Visa and sponsorship needs",
  "Start date",
  "Salary expectations",
  "LinkedIn",
  "Portfolio",
  "GitHub",
  "Education and graduation",
  "Additional instructions",
];
async function api(route, data) {
  if (demo) return (await import("./sample.js")).sample(route, data);
  const file = data instanceof FormData;
  const r = await localFetch(
    "/api/" + route,
    data
      ? {
          method: "POST",
          headers: file ? {} : { "Content-Type": "application/json" },
          body: file ? data : JSON.stringify(data),
        }
      : {},
  );
  const result = await r.json();
  if (!r.ok) throw Error(result.error);
  return result;
}
function Results({ children, reset, viewport }) {
  useEffect(() => {
    const list = viewport.current;
    const preview = document.createElement("div");
    preview.className = "cellPreview";
    // The cell already exposes its entire text to screen readers.
    preview.setAttribute("aria-hidden", "true");
    let timer;
    function hide() {
      clearTimeout(timer);
      preview.remove();
    }
    function hover(event) {
      hide();
      if (event.pointerType !== "mouse") return;
      const cell = event.target.closest(
        ".company b, .company small, .jobLocation",
      );
      if (!cell || cell.scrollWidth <= cell.clientWidth) return;
      timer = setTimeout(() => {
        if (!cell.matches(":hover") || cell.closest("[inert]")) return;
        preview.textContent = cell.textContent.trim();
        document.body.append(preview);
        const rect = cell.getBoundingClientRect();
        const left = Math.max(
          12,
          Math.min(rect.left - 10, innerWidth - preview.offsetWidth - 12),
        );
        const top =
          rect.bottom + preview.offsetHeight + 18 <= innerHeight
            ? rect.bottom + 6
            : rect.top - preview.offsetHeight - 6;
        preview.style.left = left + "px";
        preview.style.top = Math.max(12, top) + "px";
      }, 550);
    }
    list.addEventListener("pointerover", hover);
    const dismiss = [
      [list, "pointerout"],
      [list, "scroll"],
      [window, "pointerdown"],
      [window, "keydown"],
      [window, "resize"],
      [window, "blur"],
    ];
    for (const [target, type] of dismiss) target.addEventListener(type, hide);
    return () => {
      hide();
      list.removeEventListener("pointerover", hover);
      for (const [target, type] of dismiss)
        target.removeEventListener(type, hide);
    };
  }, [viewport, reset]);

  React.useLayoutEffect(() => {
    const el = viewport.current;
    const fit = () => {
      const available = el.clientHeight;
      const rows = Math.max(1, Math.floor(available / 58));
      el.style.setProperty(
        "--row-height",
        Math.min(72, Math.max(58, available / rows)) + "px",
      );
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  React.useLayoutEffect(() => {
    viewport.current.scrollTop = 0;
  }, [reset]);
  return (
    <div
      className="results"
      ref={viewport}
      role="region"
      aria-label="Application results"
      tabIndex={0}
    >
      {children}
    </div>
  );
}
const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const JobRow = React.memo(function JobRow({ j, open, needsAction, hasMail }) {
  return (
    <button className="grid tr" onClick={() => open(j)}>
      <div className="company">
        <strong
          style={{
            "--h": (j.company.charCodeAt(0) * 19 + j.company.length * 27) % 360,
          }}
        >
          {j.company[0].toUpperCase()}
        </strong>
        <div>
          <b>
            {needsAction && <CircleAlert size={14} color="#b76510" />}{" "}
            {j.company}
            {hasMail && <Mail size={13} style={{ marginLeft: 6 }} />}
          </b>
          <small>{j.title || "Role not recorded"}</small>
        </div>
      </div>
      <span className="jobLocation">{j.location || "—"}</span>
      <span>
        <em className={j.status}>
          <i />
          {j.status}
        </em>
      </span>
      <span>
        {j.date ? dateFormat.format(new Date(j.date + "T12:00:00")) : "—"}
      </span>
      <ChevronRight />
    </button>
  );
});
function App() {
  const viewport = React.useRef(null);
  const [connection, showConnection] = useState(
    location.hash === "#connection",
  );
  const [tasks, showTasks] = useState(location.hash === "#actions");
  const [inbox, showInbox] = useState(location.hash.startsWith("#mail"));
  const [mail, setMail] = useState({ accounts: [], events: [] });
  useEffect(() => {
    const refresh = () =>
      api("mail")
        .then(setMail)
        .catch(() => {});
    refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const pending = mail.events.filter((e) => e.decision === "Pending").length;
  const mailButton = (
    <button className="mailButton" onClick={() => showInbox(true)}>
      <Mail />
      Inbox{pending > 0 && <span>{pending}</span>}
    </button>
  );
  const [finding, D] = useState(false),
    [query, Q] = useState(""),
    [results, R] = useState(null);
  const [db, set] = useState(),
    [profile, P] = useState(),
    [job, J] = useState(),
    [filter, F] = useState("All"),
    [search, S] = useState(""),
    [busy, B] = useState(""),
    [error, E] = useState(""),
    [note, N] = useState("");
  useEffect(() => {
    api("state")
      .then((data) => {
        set(data);
        if (location.hash === "#voice") {
          P({ ...data.profile });
          history.replaceState(null, "", location.pathname);
        }
      })
      .catch((e) => E(e.message));
  }, []);
  async function run(label, fn) {
    B(label);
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
  useEffect(() => {
    if (!db) return;
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  useEffect(() => {
    const modal = document.querySelector(".overlay");
    if (!modal) return;
    const dismiss = (e) => {
      if (
        !e.target.closest(".top button") ||
        modal.dataset.closing ||
        matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      const button = e.target.closest("button");
      e.stopPropagation();
      modal.dataset.closing = "true";
      modal
        .querySelector("article")
        .animate(
          [
            { transform: "scale(1)" },
            { transform: "translateY(6px) scale(.985)" },
          ],
          { duration: 135, easing: "ease-out", fill: "forwards" },
        );
      modal
        .animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 135,
          fill: "forwards",
        })
        .finished.then(() => button.click());
    };
    modal.addEventListener("click", dismiss, true);
    return () => modal.removeEventListener("click", dismiss, true);
  });
  const open = React.useCallback((j) => {
    D(false);
    J({ ...j });
    E("");
    N("");
  }, []);
  if (!db) return <p>{error || "Opening Shortlist…"}</p>;
  const { jobs, resume, connected } = db;
  const otherModal = Boolean(tasks || inbox || profile || job || finding);
  const modalOpen = connection || otherModal;
  const items = queue(jobs);
  const actionIds = new Set(items.map((i) => i.job.id));
  const mailIds = new Set(
    mail.events.filter((e) => e.decision !== "Dismissed").map((e) => e.jobId),
  );
  const count =
    items.length + (db.reminders || []).filter((r) => !r.done).length;
  function taskOpen() {
    E("");
    N("");
    showTasks(true);
  }
  const answered = interview.filter(([q]) => db.profile[q]?.trim()).length;
  const complete = answered === 20 && resume && db.profile["Full name"];
  const filtered = jobs.filter(
    (j) =>
      (filter === "All" || j.status === filter) &&
      [j.title, j.company, j.location, j.notes]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  function setup() {
    P({ ...db.profile });
    E("");
    N("");
  }
  async function saveProfile(next) {
    await api("profile", next);
    set({ ...db, profile: next });
    P(next);
  }
  async function saveJob(next, close = false) {
    await api("job", next);
    set({
      ...db,
      jobs: [
        ...(next.remove ? [] : [next]),
        ...jobs.filter((j) => j.id !== next.id),
      ],
    });
    if (close) {
      J(null);
      viewport.current?.scrollTo(0, 0);
      S("");
      F("All");
    } else J(next);
  }
  function shortcut(e) {
    const keys = {
      1: () => {
        F("All");
        S("");
        viewport.current?.scrollTo(0, 0);
      },
      2: () => showInbox(true),
      3: taskOpen,
      4: setup,
      f: () => document.querySelector(".search input")?.focus(),
      n: () =>
        open({ id: crypto.randomUUID(), status: "Saved", questions: [] }),
    };
    if (e.key === "Escape" && modalOpen && !busy) {
      document.querySelector(".overlay .top button")?.click();
      return;
    }
    if (!modalOpen && e.metaKey && keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    }
  }
  return (
    <>
      <header inert={modalOpen}>
        <div className="brand">
          <b>
            <Layers size={22} />
          </b>
          Shortlist
        </div>
        <nav aria-label="Workspace">
          <button
            className={filter === "All" ? "active" : ""}
            onClick={() => {
              F("All");
              S("");
              viewport.current?.scrollTo(0, 0);
            }}
          >
            <BriefcaseBusiness />
            Applications
          </button>
          {mailButton}
          <button className="alertBar" onClick={taskOpen}>
            <CircleAlert />
            <span>Action required</span>
            {count > 0 && <small>{count}</small>}
          </button>
          <button onClick={setup}>
            <UserRound />
            My profile
          </button>
        </nav>
        <div className="stages">
          <small>Stages</small>
          {stages.map((s, i) => {
            const Icon = stageIcons[i];
            return (
              <button
                key={s}
                className={filter === s ? "active" : ""}
                onClick={() => {
                  F(s);
                  viewport.current?.scrollTo(0, 0);
                }}
              >
                <Icon />
                {s}
                <small>{jobs.filter((j) => j.status === s).length}</small>
              </button>
            );
          })}
        </div>
        {!db.auth && (
          <div className="account">
            <small>
              <i className={connected ? "online" : ""} />
              {connected ? "Codex connected" : "Codex offline"}
            </small>
          </div>
        )}
      </header>
      <Connection
        initial={db.auth}
        api={api}
        show={connection}
        toggle={showConnection}
        blocked={otherModal}
      />
      <main className="wrap" inert={modalOpen}>
        <div className="row heading">
          <h2>
            {filter === "All" ? "Applications" : filter}{" "}
            <span>{filtered.length}</span>
          </h2>
          <label className="search">
            <Search />
            <input
              type="search"
              aria-label="Search jobs"
              placeholder="Search jobs"
              value={search}
              onChange={(e) => {
                S(e.target.value);
              }}
            />
          </label>
          <div className="buttons jobbuttons">
            <button
              className="outline"
              onClick={() => {
                D(true);
                E("");
                N("");
                if (!query)
                  Q(
                    [
                      db.profile["Target roles"],
                      db.profile["Preferred locations"],
                    ]
                      .filter(Boolean)
                      .join(" in "),
                  );
              }}
            >
              <Sparkles />
              Find jobs
            </button>
            <button
              className="primary"
              onClick={() =>
                open({
                  id: crypto.randomUUID(),
                  status: "Saved",
                  questions: [],
                })
              }
            >
              <Plus />
              Add job
            </button>
          </div>
        </div>
        <div className="compactStage">
          <SlidersHorizontal size={15} />
          <select
            aria-label="Filter by stage"
            value={filter}
            onChange={(e) => {
              F(e.target.value);
              viewport.current?.scrollTo(0, 0);
            }}
          >
            {["All", ...stages].map((s) => (
              <option value={s} key={s}>
                {s === "All" ? "All stages" : s} ·{" "}
                {s === "All"
                  ? jobs.length
                  : jobs.filter((j) => j.status === s).length}
              </option>
            ))}
          </select>
        </div>
        {!complete && !search && filter === "All" && (
          <section className="banner">
            <Landscape />
            <div className="intro">
              <div className="eyebrow">
                <AudioLines size={15} /> Voice interview <span>·</span>{" "}
                {answered} of 20
              </div>
              <h1>Make every answer sound like you.</h1>
              <button className="primary" onClick={setup}>
                {answered ? "Continue setup" : "Set up my profile"}
                <ArrowRight />
              </button>
            </div>
          </section>
        )}
        <section className="table" key={filter}>
          <div className="grid th">
            <span>Company & role</span>
            <span>Location</span>
            <span>Status</span>
            <span>Applied on</span>
            <span />
          </div>
          <Results reset={search} viewport={viewport}>
            {filtered.map((j) => (
              <JobRow
                key={j.id}
                j={j}
                open={open}
                needsAction={actionIds.has(j.id)}
                hasMail={mailIds.has(j.id)}
              />
            ))}
            {!filtered.length && (
              <center>
                <BriefcaseBusiness />
                <h3>
                  {jobs.length ? "No matching jobs" : "Add your first job"}
                </h3>
                {jobs.length
                  ? "Try another search or status."
                  : "Save a posting to start tracking your application."}
              </center>
            )}
          </Results>
        </section>
      </main>
      {tasks && (
        <Actions
          {...{ items, db, api, set, open, run, saveJob, busy, error }}
          close={() => {
            showTasks(false);
            history.replaceState(null, "", location.pathname);
            E("");
          }}
        />
      )}
      {inbox && (
        <Inbox
          {...{ mail, setMail, api, jobs, set }}
          close={() => {
            showInbox(false);
            history.replaceState(null, "", location.pathname);
          }}
        />
      )}
      {(profile || job || finding) && (
        <div className="overlay">
          <article role="dialog" aria-modal="true">
            <fieldset disabled={!!busy}>
              <div className="row top">
                <h2>
                  {finding
                    ? "Find jobs"
                    : profile
                      ? "My profile"
                      : job.company || "Add job"}
                </h2>
                <button
                  aria-label="Close"
                  onClick={() => {
                    D(false);
                    P(null);
                    J(null);
                  }}
                >
                  <X />
                </button>
              </div>
              {finding ? (
                <>
                  <label>
                    What are you looking for?
                    <textarea
                      rows={3}
                      placeholder="Early-career software engineering jobs in San Francisco…"
                      value={query}
                      onChange={(e) => Q(e.target.value)}
                    />
                  </label>
                  <p>
                    {demo
                      ? "Preview a sample result. This demo doesn’t send your search to Codex."
                      : "Codex uses this search text to find public postings. Check the details before applying."}
                  </p>
                  <button
                    className="primary"
                    disabled={!query.trim()}
                    onClick={() =>
                      run("Searching employer sites with Codex…", async () => {
                        R(null);
                        R(await api("discover", { query }));
                      })
                    }
                  >
                    <Search />
                    {demo ? "Show sample result" : "Search with Codex"}
                  </button>
                  {results?.length === 0 && (
                    <p>No verified roles found. Try broader search terms.</p>
                  )}
                  {results?.map((r, i) => (
                    <section className="question" key={i}>
                      <b>
                        {r.title} · {r.company}
                      </b>
                      <p>
                        {r.location} — {r.summary}
                      </p>
                      <div className="row">
                        {r.url && (
                          <a href={r.url} target="_blank" rel="noreferrer">
                            {new URL(r.url).hostname} ↗
                          </a>
                        )}
                        {jobs.some((j) =>
                          r.url
                            ? j.url?.split("?")[0] === r.url.split("?")[0]
                            : j.company === r.company && j.title === r.title,
                        ) ? (
                          <small>Already tracked</small>
                        ) : (
                          <button
                            className="outline"
                            onClick={() =>
                              open({
                                ...r,
                                id: crypto.randomUUID(),
                                status: "Saved",
                                questions: [],
                                description: r.summary,
                              })
                            }
                          >
                            Review job
                            <ChevronRight />
                          </button>
                        )}
                      </div>
                    </section>
                  ))}
                </>
              ) : profile ? (
                <Profile
                  {...{ profile, P, saveProfile, run, resume, set, db, N }}
                />
              ) : (
                <Job {...{ mail, job, J, saveJob, run, resume, N, db }} />
              )}
              {(error || busy || note) && (
                <div
                  role="status"
                  className={"notice " + (error ? "error" : "")}
                >
                  {error || busy || note}
                </div>
              )}
            </fieldset>
          </article>
        </div>
      )}
    </>
  );
}
function Profile({ profile: p, P, saveProfile, run, resume, set, db, N }) {
  const [step, T] = useState(0),
    [idx, I] = useState(
      Math.max(
        0,
        interview.findIndex(([q]) => !p[q]),
      ),
    );
  const [q, hint] = interview[idx];
  const [auto, mode] = useState(false),
    [locked, lock] = useState(false);
  function move(step, index = idx) {
    run("Saving…", async () => {
      await saveProfile(p);
      if (step !== 0 || index <= idx) mode(false);
      I(index);
      T(step);
      if (step === 3) P(null);
    });
  }
  return (
    <>
      <div className="tabs steps">
        {["Voice interview", "Work details", "Résumé"].map((t, i) => (
          <button
            disabled={locked}
            className={step === i ? "chosen" : ""}
            key={t}
            onClick={() => move(i)}
          >
            {[<MessageCircle />, <ClipboardList />, <FileText />][i]}
            {t}
          </button>
        ))}
      </div>
      {step === 0 ? (
        <Voice
          key={idx}
          {...{ idx, q, hint, auto, mode, lock }}
          value={p[q] || ""}
          update={(text) => P({ ...p, [q]: text })}
        />
      ) : step === 1 ? (
        <>
          <p>
            Include country-specific visa requirements. Leave anything you’d
            like to answer manually blank.
          </p>
          <div className="form">
            {details.map((k) => (
              <label key={k}>
                {k}
                <input
                  value={p[k] || ""}
                  onChange={(e) => P({ ...p, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </>
      ) : (
        <>
          <h3>Add your résumé</h3>
          <p>
            Your original file and extracted text stay in local storage on this
            Mac. Drafting sends your profile, résumé text and job details to
            Codex.
          </p>
          <label className="upload">
            <Upload />
            {resume ? "Replace résumé" : "Choose résumé"}
            <small>PDF, DOCX or TXT · 8 MB max</small>
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={(e) => {
                const file = e.target.files[0];
                if (file)
                  run("Reading résumé…", async () => {
                    const f = new FormData();
                    f.append("file", file);
                    set({ ...db, resume: await api("resume", f) });
                  });
              }}
            />
          </label>
          {resume && (
            <>
              <div className="row">
                {resume.name}
                <button
                  onClick={() =>
                    run("Removing…", async () =>
                      set({
                        ...db,
                        resume: await api("resume", new FormData()),
                      }),
                    )
                  }
                >
                  <Trash2 />
                  Remove
                </button>
              </div>
              <details>
                <summary>Review extracted text</summary>
                <pre>{resume.text}</pre>
              </details>
            </>
          )}
        </>
      )}
      <div className="row actions interviewActions">
        <button
          disabled={locked}
          onClick={() =>
            step === 0 && idx === 0
              ? move(3)
              : step === 0
                ? move(0, idx - 1)
                : move(step - 1)
          }
        >
          <ArrowLeft />
          {!step && !idx ? "Save & exit" : "Back"}
        </button>
        {!step && idx > 0 && (
          <button disabled={locked} onClick={() => move(3)}>
            Save & exit
          </button>
        )}
        <button
          disabled={locked}
          className="primary"
          onClick={() =>
            !step && idx < 19 ? move(0, idx + 1) : move(step + 1)
          }
        >
          {step === 2
            ? "Finish setup"
            : !step && !p[q]
              ? "Skip question"
              : auto && idx < 19
                ? "Save & hear next"
                : "Save & continue"}
          <ArrowRight />
        </button>
      </div>
    </>
  );
}
function Job({ mail, job: j, J, saveJob, run, resume, N, db }) {
  const patch = (obj) => J({ ...j, ...obj });
  const questions = j.questions || [];
  const change = (key, obj) =>
    patch({
      questions: questions.map((q) => (q.key === key ? { ...q, ...obj } : q)),
    });
  const exists = db.jobs.some((x) => x.id === j.id);
  const input = (k, name, type = "text") => (
    <label>
      {name}
      <input
        type={type}
        value={j[k] || ""}
        onChange={(e) => patch({ [k]: e.target.value })}
      />
    </label>
  );
  function scan(fresh) {
    run("Opening Chrome and reading fields…", async () => {
      if (!j.company?.trim()) throw Error("Enter the company first.");
      if (
        questions.some((q) => q.origin && q.answer) &&
        !(await ask(
          "Rescanning replaces detected fields. Only answers with matching positions and labels will carry over. Continue?",
        ))
      )
        return;
      const data = await api("scan", { job: j, fresh });
      const previous = questions.filter((q) => !q.manual);
      const found = data.questions.map((q, i) => ({
        ...q,
        ...(previous[i]?.label === q.label && previous[i]?.origin === q.origin
          ? {
              reason: previous[i].reason,
              personal: q.personal || previous[i].personal,
            }
          : {}),
        answer:
          !q.personal &&
          previous[i]?.label === q.label &&
          previous[i]?.origin === q.origin
            ? previous[i].answer
            : "",
      }));
      await saveJob({
        ...j,
        description: j.description || data.description,
        questions: [...found, ...questions.filter((q) => q.manual)],
      });
      N(
        found.length
          ? "Review the fields below. Rescan after changing steps in Chrome."
          : "No supported fields yet. Navigate to the form in Chrome and rescan.",
      );
    });
  }
  return (
    <>
      {queue([j]).length > 0 && (
        <div className="warning">
          Action required · {queue([j]).length} pending. Review the highlighted
          questions below.
        </div>
      )}
      <div className="form">
        {input("company", "Company *")}
        {input("title", "Role")}
        {input("location", "Location")}
        <label>
          Status
          <select
            value={j.status}
            onChange={(e) =>
              patch({
                status: e.target.value,
                ...(e.target.value === "Applied" && !j.date
                  ? { date: new Date().toLocaleDateString("sv-SE") }
                  : {}),
              })
            }
          >
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {input("date", "Applied on", "date")}
        {input("follow", "Follow up", "date")}
      </div>
      {input("url", "Posting or application URL", "url")}
      {mail?.events
        .filter((e) => e.jobId === j.id && e.decision !== "Dismissed")
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((e) => (
          <div className="question" key={e.id}>
            <small>
              {e.provider} · {new Date(e.date).toLocaleDateString()} ·{" "}
              {e.decision}
            </small>
            {e.subject}
          </div>
        ))}
      <label>
        Notes
        <textarea
          value={j.notes || ""}
          onChange={(e) => patch({ notes: e.target.value })}
          rows={2}
        />
      </label>
      <details open={!exists || !!questions.length}>
        <summary>Prepare application</summary>
        <p>
          Open a posting in Chrome. If needed, go to the application in that
          window and rescan. Scanning saves the job.
        </p>
        <div className="buttons">
          <button
            className="outline"
            disabled={!j.url}
            onClick={() => scan(true)}
          >
            <Globe />
            Open & scan
          </button>
          <button onClick={() => scan(false)} disabled={!j.url}>
            Rescan
          </button>
        </div>
        <label>
          Job description
          <textarea
            rows={3}
            value={j.description || ""}
            onChange={(e) => patch({ description: e.target.value })}
          />
        </label>
        {questions.map((q) => (
          <section
            className={"question " + (reason(q, j) ? "flagged" : "")}
            key={q.key}
          >
            {q.manual ? (
              <div className="row">
                <input
                  placeholder="Application question"
                  value={q.label}
                  onChange={(e) =>
                    change(q.key, {
                      label: e.target.value,
                      done: false,
                      personal: "",
                      reason: "",
                    })
                  }
                />
                <button
                  aria-label="Remove question"
                  onClick={() =>
                    patch({ questions: questions.filter((x) => x !== q) })
                  }
                >
                  <X />
                </button>
              </div>
            ) : (
              <b>{q.label}</b>
            )}
            <small>{q.origin || "Manual · copy into the application"}</small>
            {reason(q, j) && <p className="warning">{reason(q, j)}</p>}
            {personalReason(q, j.description) ? (
              <button
                className="outline"
                onClick={() => change(q.key, { done: !q.done })}
              >
                {q.done
                  ? "Reopen personal step"
                  : "I completed this on the employer’s site"}
              </button>
            ) : q.type === "file" ? (
              <label className="buttons">
                <input
                  type="checkbox"
                  checked={!!q.attach}
                  disabled={!resume}
                  onChange={(e) => change(q.key, { attach: e.target.checked })}
                />
                {resume
                  ? "Attach " + resume.name
                  : "Upload your résumé in My profile"}
              </label>
            ) : (
              <>
                {q.options?.length ? (
                  <select
                    value={q.answer}
                    onChange={(e) => change(q.key, { answer: e.target.value })}
                  >
                    <option value="">Leave blank</option>
                    {q.options.map((o, i) => (
                      <option key={i}>{o}</option>
                    ))}
                  </select>
                ) : (
                  <textarea
                    rows={q.manual || q.type === "textarea" ? 4 : 2}
                    value={q.answer}
                    onChange={(e) => change(q.key, { answer: e.target.value })}
                  />
                )}
                <div className="row">
                  <small>
                    {q.answer.length}
                    {q.limit > 0 ? " / " + q.limit : ""} characters
                  </small>
                  {!q.required && !q.answer && (
                    <button
                      onClick={() =>
                        change(q.key, {
                          reason: q.reason
                            ? ""
                            : "You chose to answer this later.",
                        })
                      }
                    >
                      {q.reason ? "Skip optional question" : "Answer later"}
                    </button>
                  )}
                  <button
                    onClick={() =>
                      run("Copying…", async () => {
                        await navigator.clipboard.writeText(q.answer);
                        N("Copied");
                      })
                    }
                  >
                    <Copy />
                    Copy
                  </button>
                </div>
              </>
            )}
          </section>
        ))}
        <button
          onClick={() =>
            patch({
              questions: [
                ...questions,
                {
                  manual: true,
                  key: crypto.randomUUID(),
                  label: "",
                  answer: "",
                },
              ],
            })
          }
        >
          <Plus />
          Add question
        </button>
        {!!questions.length && (
          <>
            <p>
              Drafting sends your profile, résumé text, job description and
              questions to Codex. Existing answers are preserved.
            </p>
            <button
              className="outline"
              onClick={() =>
                run("Codex is drafting answers…", async () => {
                  if (!j.company || questions.some((q) => !q.label.trim()))
                    throw Error(
                      "Complete the company and question labels first.",
                    );
                  const result = await api("draft", j);
                  await saveJob({
                    ...j,
                    status: j.status === "Saved" ? "Drafting" : j.status,
                    review: result.review,
                    questions: result.questions,
                  });
                  N(
                    queue([{ ...j, questions: result.questions }]).length
                      ? "Draft saved. Action required on highlighted questions."
                      : "Draft saved. Check the answers before using them.",
                  );
                })
              }
            >
              <Sparkles />
              Draft with Codex
            </button>
            {j.review && <p>{j.review}</p>}
            {questions.some((q) => !q.manual) && (
              <>
                <p>
                  Filling shares these answers and selected attachments with the
                  listed sites, which may autosave. Review and submit in Chrome,
                  then update the status here.
                </p>
                <button
                  className="primary"
                  onClick={() =>
                    run("Filling form…", async () => {
                      if (
                        !(await ask(
                          "Send the reviewed answers and selected files to the open form?",
                        ))
                      )
                        return;
                      await saveJob(j);
                      const r = await api("fill", j);
                      N(
                        "Filled " +
                          r.filled +
                          ". Check all fields in Chrome before submitting." +
                          (r.skipped.length
                            ? " Skipped: " + r.skipped.join(", ")
                            : ""),
                      );
                    })
                  }
                >
                  <ExternalLink />
                  Fill reviewed answers
                </button>
              </>
            )}
          </>
        )}
      </details>
      <div className="row actions">
        {exists ? (
          <button
            onClick={async () =>
              (await ask("Remove this job from your tracker?")) &&
              run("Removing…", () => saveJob({ ...j, remove: true }, true))
            }
          >
            <Trash2 />
            Remove
          </button>
        ) : (
          <span />
        )}
        <button
          className="primary"
          onClick={() => run("Saving…", () => saveJob(j, true))}
        >
          <Check />
          Save job
        </button>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")).render(
  location.pathname === "/web" && !demo ? (
    <Pair>
      <App />
    </Pair>
  ) : (
    <App />
  ),
);
