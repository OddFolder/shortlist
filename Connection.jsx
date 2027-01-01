import React, { useState, useEffect } from "react";
import { ChevronRight, X, RefreshCw, LogIn } from "lucide-react";

export function Connection({ initial, api, show, toggle, blocked }) {
  const [info, set] = useState(initial),
    [busy, working] = useState(false),
    [error, report] = useState("");
  async function refresh(login = false) {
    working(true);
    report("");
    try {
      set(await (login ? api("codex/login", {}) : api("codex")));
    } catch {
      report("Can’t reach Shortlist. Reopen the web launcher on this Mac.");
    } finally {
      working(false);
    }
  }
  useEffect(() => {
    if (!info) return;
    const focus = () => refresh();
    window.addEventListener("focus", focus);
    const timer = info.pending ? setInterval(focus, 2000) : null;
    return () => {
      window.removeEventListener("focus", focus);
      clearInterval(timer);
    };
  }, [info?.pending, !!info]);
  const online = info?.mode === "chatgpt" || info?.mode === "other";
  function close() {
    toggle(false);
    if (location.hash === "#connection")
      history.replaceState(null, "", location.pathname);
  }
  if (!info) return null;
  const label =
    info.mode === "chatgpt"
      ? "ChatGPT connected"
      : online
        ? "Codex connected"
        : info.pending
          ? "Signing in…"
          : "Sign in with ChatGPT";
  return (
    <>
      <button
        inert={blocked || show}
        className="connectionButton"
        onClick={() => toggle(true)}
        aria-label={label}
      >
        <i className={online ? "online" : ""} />
        {label}
        <ChevronRight size={14} />
      </button>
      {show && (
        <div className="overlay">
          <article
            role="dialog"
            aria-modal="true"
            aria-label="Connections"
            className="connections"
          >
            <fieldset>
              <div className="row top">
                <h2>Connections</h2>
                <button
                  onClick={close}
                  aria-label="Close connections"
                  autoFocus
                >
                  <X />
                </button>
              </div>
              <h3>ChatGPT for Codex</h3>
              <p>
                {info.mode === "chatgpt"
                  ? "You’re signed in with ChatGPT through Codex on this Mac. Job searches and application drafts use this session."
                  : online
                    ? "Codex is using your existing credentials on this Mac."
                    : info.mode === "missing"
                      ? "Install the Codex CLI on this Mac and restart Shortlist."
                      : info.pending
                        ? "Complete sign-in in the browser window opened by Codex. This page will update automatically."
                        : "Sign in through Codex to find jobs and draft answers. The tracker remains available without signing in."}
              </p>
              {info.mode === "offline" && !info.pending && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => refresh(true)}
                >
                  <LogIn />
                  Sign in with ChatGPT
                </button>
              )}
              {(info.failed || error) && (
                <p className="error" role="alert">
                  {error ||
                    "The sign-in window closed or timed out. Try again."}
                </p>
              )}
              <div className="question">
                <div className="row">
                  <b>Codex</b>
                  <small>
                    <i className={online ? "online" : ""} />
                    {label}
                  </small>
                </div>
                <div className="row">
                  <b>Google Chrome</b>
                  <small>
                    <i className={info.chrome ? "online" : ""} />
                    {info.chrome ? "Installed" : "Not found"}
                  </small>
                </div>
              </div>
              <h3>Applying in Chrome</h3>
              <p>
                Open a job and choose Prepare application → Open & scan.
                Shortlist opens a separate Chrome window on this Mac. Complete
                sign-ins there, then rescan. Review your answers before filling
                and submit in Chrome.
              </p>
              <small>
                Keep the local Shortlist service running. ChatGPT sign-in
                authorizes Codex and does not lock access to the local tracker.
              </small>
              <div className="buttons">
                <button
                  className="outline"
                  onClick={() => refresh()}
                  disabled={busy}
                >
                  <RefreshCw />
                  Check again
                </button>
                <a
                  href="https://learn.chatgpt.com/docs/auth"
                  target="_blank"
                  rel="noreferrer"
                >
                  Sign-in help ↗
                </a>
              </div>
            </fieldset>
          </article>
        </div>
      )}
    </>
  );
}
