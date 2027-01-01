for (const btn of document.querySelectorAll("[data-copy]"))
  btn.onclick = async () => {
    const code = btn.previousElementSibling;
    try {
      await navigator.clipboard.writeText(code.textContent);
      btn.textContent = "Copied";
    } catch {
      getSelection().selectAllChildren(code);
      btn.textContent = "⌘C";
    }
    setTimeout(() => (btn.textContent = "Copy"), 2200);
  };
const button = document.querySelector("#connect");
if (button) {
  const info = document.querySelector("#feedback"),
    setup = document.querySelector(".setup");
  let frame, timer;
  button.onclick = () => {
    clearTimeout(timer);
    frame?.remove();
    frame = document.createElement("iframe");
    frame.title = "Shortlist on this Mac";
    frame.allow =
      "microphone; clipboard-write; local-network-access; loopback-network";
    frame.hidden = true;
    frame.src = "http://127.0.0.1:4317/web";
    info.textContent = "Waiting for your Mac…";
    document.body.append(frame);
    timer = setTimeout(() => {
      info.textContent =
        "No connection yet. Check Terminal for the pairing code. Allow local access in Chrome and retry, or use Open locally above.";
      button.textContent = "Try again";
    }, 6500);
  };
  window.addEventListener("message", (e) => {
    if (
      !frame ||
      e.source !== frame.contentWindow ||
      e.origin !== "http://127.0.0.1:4317" ||
      e.data !== "shortlist:ready"
    )
      return;
    clearTimeout(timer);
    setup.remove();
    frame.hidden = false;
  });
}
