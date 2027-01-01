import { decode } from "he";
import { createHash } from "node:crypto";
export const hash = (value) => createHash("sha256").update(value).digest("hex");
const normalize = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const rules = [
  [
    "Closed",
    /not (?:be |to )?(?:moving|move|proceed|going|go|progress|advanc|continu|selected|pursu)|other candidates|other applicants|not a match|not been selected|decided to pass|decided against|position has been (?:filled|closed)|unable to (?:offer|move|proceed)|will no longer|regret to inform|unsuccessful|rejection/i,
  ],
  [
    "Offer",
    /offer letter|(?:pleased|excited|delighted) to offer you|employment offer|offer of employment|your (?:job )?offer\b/i,
  ],
  [
    "Interview",
    /interview (?:invitation|request|confirmation|availability|scheduling|with|for)|(?:invite|invitation|schedule|book|arrange|confirm).{0,60}(?:interview|call|chat|screen)|phone screen|recruiter screen|technical screen/i,
  ],
  [
    "Assessment",
    /coding (?:challenge|test|assessment)|take.home (?:exercise|assignment|challenge)|online assessment|complete.{0,30}assessment|hackerrank test/i,
  ],
  [
    "Applied",
    /application (?:has been )?(?:received|submitted|confirmation)|thank(?:s| you) for (?:your application|applying|submitting your application)|received your application|application to .{1,60} was sent/i,
  ],
  [
    "Review",
    /your interest|your application|application update|next steps|interview|recruiting|candidacy|job offer|assessment/i,
  ],
];
export function match(message, jobs) {
  const subject = decode(message.subject || "").slice(0, 250);
  const snippet = decode(message.preview || "")
    .replace(/\s+/g, " ")
    .slice(0, 900);
  const body = subject + " " + snippet;
  const rule = rules.find(([, re]) => re.test(body));
  if (
    !rule ||
    /job alert|jobs you may|recommended jobs|new jobs for/i.test(subject)
  )
    return;
  const text = " " + normalize(body) + " ";
  const sender = " " + normalize(message.from) + " ";
  const scored = jobs
    .flatMap((j) => {
      const company = normalize(j.company).replace(
        / (?:inc|llc|ltd|corp|corporation)$/,
        "",
      );
      const title = normalize(j.title);
      const inSender = sender.includes(" " + company + " ");
      const inText = text.includes(" " + company + " ");
      const id = j.url?.match(/\b(?:[\da-f]{8}-[\da-f-]{27}|\d{6,})\b/i)?.[0];
      const exactId = id && body.includes(id);
      if (!exactId && !inSender && (!inText || company.length < 3)) return [];
      const role = title.length > 5 && text.includes(" " + title + " ");
      return [
        {
          id: j.id,
          score: exactId
            ? 100
            : (role ? 20 : 0) + (inSender ? 4 : 0) + (inText ? 2 : 0),
          role: !!(exactId || role),
        },
      ];
    })
    .sort((a, b) => b.score - a.score);
  const first = scored[0];
  const selected =
    first &&
    (scored.length === 1 || (first.role && first.score > scored[1].score))
      ? first.id
      : "";
  return {
    subject,
    from: message.from,
    date: message.date,
    suggested: rule[0],
    strong: Boolean(
      selected &&
      (first.role || first.score >= 4) &&
      /application (?:has been )?(?:received|submitted|confirmation)|received your application|thank(?:s| you) for applying/i.test(
        subject,
      ),
    ),
    jobId: selected,
    candidates: scored.map((x) => x.id),
    excerpt: snippet.slice(0, 300),
    link: message.link,
  };
}
export async function request(url, options = {}) {
  const r = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(25000),
    redirect: "error",
  });
  if (!r.ok)
    throw Error(
      r.status === 429
        ? "Provider rate limit reached. Try later."
        : r.status === 401 || r.status === 400
          ? "Authorization failed. Check the app registration and reconnect."
          : r.status === 403
            ? "Access denied. Check mail permissions and provider settings."
            : "Mail provider returned " + r.status + ". Try again.",
    );
  return r.json();
}
export async function readPage(provider, token, since, cursor, get = request) {
  const headers = { Authorization: "Bearer " + token };
  if (provider === "gmail") {
    const base = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
    const query = new URLSearchParams({
      maxResults: 80,
      q:
        "after:" +
        Math.floor(since / 1000) +
        ' -in:sent -in:drafts {application applying interview recruiter recruiting assessment "next steps" "job offer" "offer letter" "phone screen" "coding challenge" "your candidacy" "your interest" "other candidates" "move forward"}',
    });
    if (cursor) query.set("pageToken", cursor);
    const list = await get(base + "?" + query, { headers });
    const messages = [];
    const ids = list.messages || [];
    for (let i = 0; i < ids.length; i += 6) {
      await Promise.all(
        ids.slice(i, i + 6).map(async ({ id }) => {
          const m = await get(
            base +
              "/" +
              encodeURIComponent(id) +
              "?format=full&fields=internalDate,snippet,payload(headers)",
            { headers },
          );
          const header = (name) =>
            m.payload?.headers?.find((h) => h.name.toLowerCase() === name)
              ?.value || "";
          messages.push({
            id,
            subject: header("subject"),
            from: header("from"),
            date: new Date(+m.internalDate).toISOString(),
            preview: m.snippet,
            link:
              "https://mail.google.com/mail/u/0/#all/" + encodeURIComponent(id),
          });
        }),
      );
    }
    return { messages, next: list.nextPageToken };
  }
  const params = new URLSearchParams({
    $filter: "receivedDateTime ge " + new Date(since).toISOString(),
    $orderby: "receivedDateTime desc",
    $top: 100,
    $select: "id,from,subject,bodyPreview,receivedDateTime,webLink,isDraft",
  });
  const url = new URL(
    cursor ||
      "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?" +
        params,
  );
  if (url.origin !== "https://graph.microsoft.com")
    throw Error("Unexpected Graph pagination URL.");
  const result = await get(url, {
    headers: { ...headers, Prefer: 'IdType="ImmutableId"' },
  });
  return {
    messages: result.value
      .filter((m) => !m.isDraft)
      .map((m) => ({
        id: m.id,
        subject: m.subject,
        from: [m.from?.emailAddress?.name, m.from?.emailAddress?.address]
          .filter(Boolean)
          .join(" "),
        date: m.receivedDateTime,
        preview: m.bodyPreview,
        link: /^https:\/\/outlook\.(?:office(?:365)?\.com|live\.com)\//i.test(
          m.webLink,
        )
          ? m.webLink
          : null,
      })),
    next: result["@odata.nextLink"],
  };
}
