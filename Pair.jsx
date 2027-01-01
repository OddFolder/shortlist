import React, { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { announce, unlock } from "./web-session";
export default function Pair({ children }) {
  const [ready, set] = useState(false),
    [error, report] = useState("");
  useEffect(() => announce("ready"), []);
  if (ready) return children;
  return (
    <form
      className="pair"
      onSubmit={async (e) => {
        e.preventDefault();
        const code = e.currentTarget.elements.code.value.trim();
        try {
          await unlock(code);
          set(true);
        } catch (err) {
          report(err.message);
        }
      }}
    >
      <LockKeyhole size={30} />
      <h2>Connect this Mac</h2>
      <p>
        Paste the pairing code printed in Terminal. It stays on this Mac and
        expires when you stop Shortlist.
      </p>
      <input
        name="code"
        aria-label="Pairing code"
        type="password"
        autoComplete="off"
        required
        placeholder="Pairing code"
      />
      <button className="primary">Open my workspace</button>
      <div role="alert">{error}</div>
    </form>
  );
}
