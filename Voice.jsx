import React, { useEffect, useRef, useState } from "react";
import { Mic, Volume2, Square, RotateCcw, ShieldCheck } from "lucide-react";

import { localFetch, demo } from "./web-session";
function asWave(blocks, rate) {
  const samples = new Float32Array(blocks.length * 2048);
  blocks.forEach((b, i) => samples.set(b, i * 2048));
  const n = Math.floor((samples.length * 16000) / rate);
  const bytes = new ArrayBuffer(44 + n * 2);
  const v = new DataView(bytes);
  function tag(i, s) {
    for (const c of s) v.setUint8(i++, c.charCodeAt(0));
  }
  tag(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  tag(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true);
  v.setUint32(28, 32000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  tag(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const start = Math.floor((i * rate) / 16000),
      end = Math.max(start + 1, Math.floor(((i + 1) * rate) / 16000));
    let sum = 0;
    for (let j = start; j < end; j++) sum += samples[j];
    v.setInt16(
      44 + 2 * i,
      Math.max(-1, Math.min(1, sum / (end - start))) * 32767,
      true,
    );
  }
  return bytes;
}

export default function Voice({
  idx,
  q,
  hint,
  value,
  update,
  auto,
  mode,
  lock,
}) {
  const ref = useRef(null);
  const [phase, set] = useState(value ? "review" : "idle"),
    [error, E] = useState(""),
    [level, L] = useState(0),
    [seconds, T] = useState(0);
  const active = ["asking", "permission", "recording", "transcribing"].includes(
    phase,
  );
  function dispose(s) {
    if (!s) return;
    clearTimeout(s.timer);
    s.player?.pause();
    if (s.url) URL.revokeObjectURL(s.url);
    s.stream?.getTracks().forEach((t) => t.stop());
    s.ctx?.close().catch(() => {});
    s.node?.disconnect();
  }
  function cancel() {
    const s = ref.current;
    ref.current = null;
    dispose(s);
    s?.abort.abort();
  }
  function stop() {
    cancel();
    lock(false);
    set(value ? "review" : "idle");
    mode(false);
  }
  function fail(s, msg) {
    if (s !== ref.current) return;
    stop();
    E(msg);
  }
  async function begin(ask) {
    if (demo)
      return E(
        "Use typed sample answers here. Voice interviews run on your Mac.",
      );
    cancel();
    const s = { blocks: [], abort: new AbortController() };
    ref.current = s;
    lock(true);
    mode(true);
    E("");
    T(0);
    L(0);
    if (!ask) return listen(s);
    set("asking");
    let source = "/api/voice/" + idx;
    if (location.pathname === "/web") {
      try {
        const res = await localFetch(source, { signal: s.abort.signal });
        if (!res.ok) throw Error();
        const blob = await res.blob();
        if (s !== ref.current) return;
        source = s.url = URL.createObjectURL(blob);
      } catch {
        return fail(s, "Unable to play the question. Check the local service.");
      }
    }
    const player = (s.player = new Audio(source));
    player.onended = () => {
      if (s === ref.current) s.timer = setTimeout(() => listen(s), 350);
    };
    player
      .play()
      .catch(() =>
        fail(s, "Audio playback was blocked. Use Record answer or try again."),
      );
  }
  async function listen(s) {
    if (s !== ref.current) return;
    set("permission");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (s !== ref.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      s.stream = stream;
      const ctx = (s.ctx = new AudioContext());
      await ctx.resume();
      await ctx.audioWorklet.addModule("/mic.js");
      if (s !== ref.current) return;
      const node = (s.node = new AudioWorkletNode(ctx, "mic"));
      const source = ctx.createMediaStreamSource(stream);
      source.connect(node);
      node.connect(ctx.destination);
      set("recording");
      s.timer = setTimeout(() => finish(s), 180000);
      stream.getAudioTracks()[0].onended = () => {
        if (s === ref.current && !s.finished) finish(s);
      };
      node.port.onmessage = ({ data }) => {
        if (s !== ref.current || s.finished) return;
        s.blocks.push(data);
        const elapsed = (s.blocks.length * data.length) / ctx.sampleRate;
        const rms = Math.sqrt(
          data.reduce((sum, x) => sum + x * x, 0) / data.length,
        );
        L(Math.min(1, rms * 10));
        T(Math.floor(elapsed));
        if (rms > 0.012) s.spoken = (s.spoken || 0) + 1;
      };
    } catch (e) {
      fail(
        s,
        e.name === "NotAllowedError"
          ? "Allow microphone access in your browser and macOS Privacy & Security, then try again."
          : "Could not start the microphone. Check your input device or type below.",
      );
    }
  }
  async function finish(s) {
    if (s !== ref.current || s.finished) return;
    s.finished = true;
    dispose(s);
    set("transcribing");
    if (!(s.spoken >= 3))
      return fail(
        s,
        "No clear speech detected. Move closer to the microphone and try again.",
      );
    try {
      const response = await localFetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "audio/wav" },
        body: asWave(s.blocks, s.ctx.sampleRate),
        signal: s.abort.signal,
      });
      s.blocks = [];
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      if (ref.current !== s) return;
      update(data.text);
      ref.current = null;
      lock(false);
      set("review");
    } catch (e) {
      fail(s, e.message);
    }
  }
  useEffect(() => {
    if (auto) begin(true);
    const hide = () => {
      if (document.hidden && ref.current && !ref.current.finished) stop();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      cancel();
    };
  }, []);
  const label = {
    idle: "Ready when you are",
    asking: "Asking your question…",
    permission: "Waiting for microphone…",
    recording: "Listening",
    transcribing: "Transcribing on this Mac…",
    review: "Review your answer",
  }[phase];
  return (
    <div className="voice">
      <div className="row">
        <small>Question {idx + 1} of 20</small>
        <progress max={20} value={idx + 1} />
      </div>
      <h3>{q}</h3>
      <p>{hint}</p>
      <section className={"studio " + phase}>
        <div className="meter" aria-hidden="true">
          {Array.from({ length: 29 }, (_, i) => (
            <i
              key={i}
              style={{
                height:
                  5 +
                  (phase === "recording"
                    ? level
                    : phase === "asking"
                      ? 0.7
                      : 0.18) *
                    Math.abs(Math.sin(i * 2.2)) *
                    Math.sin(((i + 1) * Math.PI) / 30) *
                    48,
                animationDelay: -i * 0.14 + "s",
              }}
            />
          ))}
        </div>
        <b role="status">
          {label}
          {phase === "recording" &&
            " · " +
              Math.floor(seconds / 60) +
              ":" +
              String(seconds % 60).padStart(2, "0") +
              " / 3:00"}
        </b>
        <div className="buttons">
          {!active ? (
            <>
              <button className="primary" onClick={() => begin(true)}>
                <Volume2 />
                {phase === "review"
                  ? "Repeat question"
                  : "Start voice interview"}
              </button>
              <button onClick={() => begin(false)}>
                {value ? <RotateCcw /> : <Mic />}
                {value ? "Re-record" : "Record answer"}
              </button>
            </>
          ) : (
            <>
              {phase === "recording" && (
                <button className="primary" onClick={() => finish(ref.current)}>
                  <Square />
                  Finish answer
                </button>
              )}
              {phase === "asking" && (
                <button className="primary" onClick={() => begin(false)}>
                  <Mic />
                  Answer now
                </button>
              )}
              <button onClick={stop}>Cancel</button>
            </>
          )}
        </div>
        <small>
          {phase === "review"
            ? "Re-recording replaces this answer after transcription."
            : "After the question, your mic turns on. Tap Finish answer when done."}
        </small>
      </section>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <label>
        Transcript
        <textarea
          aria-label={q}
          rows={value ? 5 : 2}
          readOnly={active}
          placeholder="Your words will appear here. You can also type."
          value={value}
          onChange={(e) => update(e.target.value)}
        />
      </label>
      <small>
        <ShieldCheck size={16} />
        Audio stays on this Mac. Only the text is saved when you continue.
      </small>
    </div>
  );
}
