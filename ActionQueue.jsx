import React, { useState } from "react";
import { X, Check, ExternalLink, ArrowRight } from "lucide-react";
import { personalReason, reason } from "./actions";
export default function Actions({
  items,
  close,
  open,
  run,
  saveJob,
  api,
  set,
  db,
  busy,
  error,
}) {
  const [selected, S] = useState(""),
    [values, V] = useState({}),
    [history, H] = useState(false);
  const reminders = (db.reminders || [])
    .filter((r) => !!r.done === history)
    .map((r) => ({ job: r, q: r, why: r.reason, reminder: true }));
  const list = history ? reminders : [...items, ...reminders];
  const current = list.find((x) => x.q.key === selected) || list[0];
  const { job, q, why, reminder } = current || {};
  const value = q ? (values[q.key] ?? q.answer ?? "") : "";
  const personal = q && (reminder || personalReason(q, job.description));
  function resolve(done) {
    run("Saving…", async () => {
      if (reminder) {
        const reminders = await api("reminder", { id: q.id, done });
        set({ ...db, reminders });
      } else {
        const next = done ? { ...q, done: true } : { ...q, answer: value };
        if (!done && reason(next, job)) throw Error(reason(next, job));
        await saveJob(
          {
            ...job,
            questions: job.questions.map((x) => (x.key === q.key ? next : x)),
          },
          true,
        );
      }
      S("");
    });
  }
  return (
    <div className="overlay">
      <article
        aria-modal="true"
        role="dialog"
        aria-label="Action required"
        className="tasks"
      >
        <fieldset disabled={!!busy}>
          <div className="row top">
            <h2>Action required</h2>
            <button autoFocus aria-label="Close actions" onClick={close}>
              <X />
            </button>
          </div>
          <div className="tabs">
            <button
              className={!history ? "chosen" : ""}
              onClick={() => H(false)}
            >
              To do
            </button>
            {db.reminders?.length > 0 && (
              <button
                className={history ? "chosen" : ""}
                onClick={() => H(true)}
              >
                Completed reminders
              </button>
            )}
          </div>
          {!current ? (
            <center>
              <Check />
              <h3>
                {history ? "No completed reminders" : "Nothing waiting on you"}
              </h3>
              <p>
                Missing answers and personal steps appear here when you scan or
                draft applications.
              </p>
              <button className="primary" onClick={close}>
                Back to applications
              </button>
            </center>
          ) : (
            <>
              <div className="taskList">
                {list.map(({ job: j, q: x }, i) => (
                  <button
                    key={x.key}
                    className={x === q ? "chosen" : ""}
                    onClick={() => S(x.key)}
                  >
                    {i + 1}. {j.company}
                    <small>{x.label}</small>
                  </button>
                ))}
              </div>
              <small>
                {job.company} · {job.title || "Application"}
              </small>
              <h3>{q.label}</h3>
              {q.help && <p>{q.help}</p>}
              <p className="warning">{why}</p>
              {reminder && (
                <small>
                  From your chat · Check the latest status before acting.
                </small>
              )}
              {personal ? (
                <>
                  {job.url && (
                    <a
                      className="portalLink"
                      href={job.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {job.linkText || "Open employer site"}{" "}
                      <ExternalLink size={15} />
                    </a>
                  )}
                  <p>
                    Marking this done only updates Shortlist. It won’t sign,
                    accept, send or submit anything.
                  </p>
                </>
              ) : q.type === "file" ? null : (
                <>
                  {q.options?.length ? (
                    <select
                      aria-label="Your answer"
                      value={value}
                      onChange={(e) =>
                        V({ ...values, [q.key]: e.target.value })
                      }
                    >
                      <option value="">Select your answer</option>
                      {q.options.map((o, i) => (
                        <option key={i}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <textarea
                      aria-label="Your answer"
                      rows={5}
                      value={value}
                      placeholder="Enter your answer…"
                      onChange={(e) =>
                        V({ ...values, [q.key]: e.target.value })
                      }
                    />
                  )}
                  <small>
                    {value.length}
                    {q.limit > 0 ? " / " + q.limit : ""} characters · Saved to
                    this application only
                  </small>
                </>
              )}
              <div className="row actions">
                {reminder ? (
                  <span />
                ) : (
                  <button
                    onClick={() => {
                      close();
                      open(job);
                    }}
                  >
                    Open job <ArrowRight />
                  </button>
                )}
                {personal ? (
                  <button className="primary" onClick={() => resolve(!history)}>
                    <Check />
                    {history ? "Reopen" : "Mark done"}
                  </button>
                ) : (
                  q.type !== "file" && (
                    <button
                      className="primary"
                      disabled={!value.trim()}
                      onClick={() => resolve(false)}
                    >
                      Save answer <ArrowRight />
                    </button>
                  )
                )}
              </div>
            </>
          )}
          {(busy || error) && (
            <div role="status" className="notice">
              {busy || error}
            </div>
          )}
        </fieldset>
      </article>
    </div>
  );
}
