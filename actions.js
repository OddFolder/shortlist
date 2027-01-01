// Shared by the scanner, draft endpoint, form filler and dashboard.
export function personalReason(q, description = "") {
  if (q.personal) return q.personal;
  const text = [q.label, q.help].filter(Boolean).join(" ");
  const noAI =
    /unassisted|without (?:the (?:use|help) of |using )?(?:generative )?(?:AI\b|ChatGPT|LLMs?)|(?:do not|don't|must not|please avoid|no) (?:use (?:of )?)?(?:generative )?(?:AI\b|ChatGPT|LLMs?)|(?:AI|LLM)[- ](?:generated|written|assisted) (?:answers|responses|content|text)|your own words|written (?:solely |entirely )?by you|personally (?:write|author)/i;
  if (
    noAI.test(text) ||
    ((q.type === "textarea" ||
      q.manual ||
      (q.type === "text" && text.length > 45)) &&
      noAI.test(q.origin || q.scanned ? "" : description))
  )
    return "Write this yourself. The employer limits AI assistance.";
  if (
    /\b(?:certify|attest|signature|sign here|arbitration|acknowledge|consent|agree to|i agree|i accept|accept the|terms and conditions|have read|personally read|declare that|under penalty|confirm that (?:I|you))\b/i.test(
      text,
    )
  )
    return "Review and complete this declaration yourself on the employer’s site.";
  if (["checkbox", "radio"].includes(q.type))
    return "Make this selection on the employer’s site.";
  if (q.type === "file" && !/r[eé]sum[eé]|\bcv\b/i.test(text))
    return "Provide this document directly on the employer’s site.";
  return "";
}
export function reason(q, job) {
  if (!q.label?.trim() || q.done) return "";
  const personal = personalReason(q, job.description);
  if (personal) return personal;
  if (q.type === "file")
    return q.required && !q.attach
      ? "Choose your résumé in the application."
      : "";
  if (q.answer?.trim()) {
    if (q.limit > 0 && q.answer.length > q.limit)
      return "Shorten this answer to fit the field.";
    if (q.options?.length && !q.options.includes(q.answer))
      return "Select one of the available options.";
    return "";
  }
  return q.reason || (q.required ? "The employer requires an answer." : "");
}
export function queue(jobs) {
  return jobs.flatMap((job) =>
    ["Closed", "Offer"].includes(job.status)
      ? []
      : (job.questions || []).flatMap((q) => {
          const why = reason(q, job);
          return why ? [{ job, q, why }] : [];
        }),
  );
}
export function mergeDraft(job, result) {
  return job.questions.map((q) => {
    if (q.type === "file" || q.done) return q;
    const item = result.answers.find((a) => a.key === q.key);
    const personal =
      personalReason(q, job.description) ||
      (item?.personal
        ? item.reason || "Complete this step personally on the employer’s site."
        : "");
    if (personal) return { ...q, personal, answer: "" };
    if (q.answer?.trim()) return q;
    return {
      ...q,
      answer: item?.answer?.trim() || "",
      reason:
        item?.reason || "Codex could not verify this answer from your profile.",
    };
  });
}
