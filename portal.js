import { personalReason } from "./actions.js";
import { chromium } from "playwright";
let browser;
const sessions = new Map();
export function postingURL(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Use a public HTTPS posting link.");
  if (
    url.hostname === "jobs.ashbyhq.com" &&
    url.pathname.split("/").filter(Boolean).length === 2
  )
    url.pathname = url.pathname.replace(/\/$/, "") + "/application";
  return url.href;
}
export async function scan(job, fresh) {
  let session = sessions.get(job.id);
  if (fresh || !session || session.page.isClosed() || session.url !== job.url) {
    const url = postingURL(job.url);
    if (!browser?.isConnected())
      browser = await chromium.launch({
        channel: "chrome",
        headless: false,
        handleSIGTERM: false,
      });
    const page = await browser.newPage({ viewport: null });
    session = { page, url: job.url };
    sessions.set(job.id, session);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35000 });
  }
  const { page } = session;
  await page.bringToFront();
  await page
    .waitForSelector("input:visible,textarea:visible,select:visible", {
      timeout: 5500,
    })
    .catch(() => {});
  await page.waitForTimeout(700);
  return inspect(session);
}
export async function inspect(session) {
  const { page } = session;
  session.fields = new Map();
  const questions = [];
  const description = [];
  session.origin = new URL(page.url()).origin;
  for (const frame of page.frames()) {
    if (!frame.url().startsWith("https://") && frame !== page.mainFrame())
      continue;
    const data = await frame
      .evaluate(() => {
        const controls = [
          ...document.querySelectorAll("input,textarea,select"),
        ];
        const fields = controls.flatMap((el, i) => {
          const type = el.type;
          if (
            el.disabled ||
            el.readOnly ||
            ![
              "text",
              "textarea",
              "tel",
              "number",
              "email",
              "url",
              "select-one",
              "checkbox",
              "radio",
              "file",
            ].includes(type)
          )
            return [];
          if (
            type !== "file" &&
            (!el.getClientRects().length ||
              getComputedStyle(el).visibility === "hidden")
          )
            return [];
          let label = (
            el.labels?.[0]?.innerText ||
            el.getAttribute("aria-label") ||
            document.getElementById(el.getAttribute("aria-labelledby"))
              ?.innerText ||
            el.closest("fieldset")?.querySelector("legend")?.innerText ||
            el.parentElement.closest("div:has(> label)")?.querySelector("label")
              ?.innerText ||
            el.placeholder ||
            el.name ||
            el.id ||
            ""
          )
            .trim()
            .slice(0, 1600);
          if (
            !label ||
            /password|captcha|one.time.code|verification code/i.test(label)
          )
            return [];
          const required =
            el.required ||
            el.getAttribute("aria-required") === "true" ||
            label.endsWith("*");
          const help = (el.getAttribute("aria-describedby") || "")
            .split(" ")
            .map((id) => document.getElementById(id)?.innerText || "")
            .join(" ")
            .slice(0, 800);
          if (type === "radio") {
            const legend = el
              .closest("fieldset")
              ?.querySelector("legend")?.innerText;
            if (
              el.name &&
              controls
                .slice(0, i)
                .some((x) => x.type === "radio" && x.name === el.name)
            )
              return [];
            label = legend || [el.name, label].filter(Boolean).join(" · ");
          }
          if (
            type === "checkbox" &&
            !required &&
            !/agree|read|consent|certify|accept|attest|acknowledge|arbitration|signature/i.test(
              label,
            )
          )
            return [];
          if (
            type === "file" &&
            !required &&
            !/r[eé]sum[eé]|\bcv\b/i.test(label + " " + el.name + " " + el.id)
          )
            return [];
          return [
            {
              i,
              required,
              help,
              label,
              type,
              options: el.options
                ? [...el.options].map((o) => o.label).slice(0, 300)
                : [],
              limit: el.maxLength,
            },
          ];
        });
        return { fields, text: document.body?.innerText.slice(0, 15000) };
      })
      .catch(() => null);
    if (!data) continue;
    description.push(data.text);
    const instructions = data.fields.reduce(
      (text, field) => text.replace(field.label, ""),
      data.text,
    );
    for (const field of data.fields) {
      field.personal = personalReason(field, instructions);
      field.scanned = true;
      const key = crypto.randomUUID();
      const handle = await frame
        .locator("input,textarea,select")
        .nth(field.i)
        .elementHandle({ timeout: 1500 });
      session.fields.set(key, { handle, frame, url: frame.url(), field });
      questions.push({
        ...field,
        key,
        origin: new URL(frame.url()).origin,
        answer: "",
      });
    }
  }
  return { questions, description: description.join("\n").slice(0, 22000) };
}
export async function fill(job, file, session = sessions.get(job.id)) {
  if (
    !session ||
    session.page.isClosed() ||
    session.url !== job.url ||
    session.origin !== new URL(session.page.url()).origin
  )
    throw Error("Reopen and scan this application first.");
  let filled = 0;
  const skipped = [];
  for (const q of job.questions) {
    const target = session.fields.get(q.key);
    if (
      !target ||
      target.frame.url() !== target.url ||
      target.field.label !== q.label
    ) {
      skipped.push(q.label);
      continue;
    }
    const { handle, field } = target;
    if (
      personalReason(field, job.description) ||
      personalReason(q, job.description) ||
      q.done
    ) {
      skipped.push(q.label);
      continue;
    }
    try {
      const opts = { timeout: 2000 };
      if (field.type === "file" && q.attach && file)
        await handle.setInputFiles(file, opts);
      else if (!q.answer || field.type === "file") {
        skipped.push(q.label);
        continue;
      } else if (field.type === "select-one")
        await handle.selectOption({ label: q.answer }, opts);
      else await handle.fill(q.answer, opts);
      filled++;
    } catch {
      skipped.push(q.label);
    }
  }
  await session.page.bringToFront();
  return { filled, skipped };
}
