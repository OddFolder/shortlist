// Only the loopback document handles the pairing secret. The parent gets no data.
export const embedded = window.parent !== window;
export const demo = import.meta.env.MODE === "demo";
const host = "https://shortlist.oddfolder.com";
let key;
export function announce(status) {
  if (embedded && !demo) parent.postMessage("shortlist:" + status, host);
}
export function localFetch(path, options = {}) {
  if (demo || !path.startsWith("/api/"))
    throw Error("Open Shortlist on your Mac to use this feature.");
  return fetch(path, {
    ...options,
    mode: "same-origin",
    redirect: "error",
    headers: { ...options.headers, ...(key ? { "X-Shortlist-Key": key } : {}) },
  }).then((res) => {
    if (key && res.status === 401) location.reload();
    return res;
  });
}
export async function unlock(value) {
  const res = await fetch("/api/pair", {
    method: "POST",
    mode: "same-origin",
    redirect: "error",
    headers: { "X-Shortlist-Key": value },
  });
  if (!res.ok) throw Error("Check the code in your current Terminal window.");
  key = value;
}
export function ask(message) {
  if (!embedded) return Promise.resolve(confirm(message));
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "approval";
    const text = document.createElement("p");
    text.textContent = message;
    dialog.append(text);
    for (const action of ["Cancel", "Continue"]) {
      const button = document.createElement("button");
      button.textContent = action;
      button.onclick = () => dialog.close(action);
      dialog.append(button);
    }
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue === "Continue");
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
