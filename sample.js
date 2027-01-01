// This module is imported only in the separate public demo build.
import { interview } from "./interview";
const date = (i) =>
  new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
const profile = Object.fromEntries(
  interview.map(([q]) => [
    q,
    "I like building useful tools alongside a small team.",
  ]),
);
profile["Full name"] = "Sam Lee";
const jobs = [
  ["Orbit", "Product Engineer", "San Francisco", "Interview"],
  ["Sparrow", "Frontend Engineer", "Remote", "Drafting"],
  ["Fieldwork", "Design Engineer", "New York", "Applied"],
  ["Paper Kite", "iOS Engineer", "Seattle", "Assessment"],
  ["Cove", "Product Designer", "San Francisco", "Saved"],
  ["Daylight", "Software Engineer", "Remote", "Applied"],
  ["Tandem", "UX Engineer", "Oakland", "Interview"],
  ["Ribbon", "Full Stack Engineer", "Remote", "Offer"],
  ["Northstar", "Product Engineer", "Seattle", "Applied"],
  ["Figment", "Design Engineer", "Portland", "Closed"],
  ["Canopy", "Platform Engineer", "Remote", "Applied"],
  ["Mosaic", "Mobile Engineer", "San Jose", "Saved"],
].map(([company, title, location, status], i) => ({
  company,
  title,
  location,
  status,
  id: String(i + 1),
  date: ["Saved", "Drafting"].includes(status) ? "" : date(i + 1),
  questions: [],
  notes: "",
}));
jobs[0].notes =
  "Meet the product team on Thursday. Ask how they test early prototypes.";
jobs[1].questions = [
  {
    key: "availability",
    label: "When could you start?",
    required: true,
    type: "text",
    manual: true,
    answer: "",
  },
];
const db = {
  profile,
  jobs,
  resume: {
    name: "Sample résumé.pdf",
    text: "Sam Lee • Product engineering and interaction design.",
  },
};
const mail = {
  accounts: [{ provider: "gmail" }],
  events: [
    {
      id: "m",
      jobId: "3",
      provider: "gmail",
      date: date(0),
      from: "Hiring team at Fieldwork",
      subject: "Interview invitation · Design Engineer",
      excerpt:
        "We’d love to schedule an interview to talk about your portfolio.",
      suggested: "Interview",
      decision: "Pending",
      candidates: ["3"],
    },
  ],
};
export function sample(route, data) {
  if (route === "state") return structuredClone(db);
  if (route === "profile") db.profile = data;
  else if (route === "job") {
    if (!data.company?.trim()) throw Error("Enter an employer.");
    db.jobs = db.jobs.filter((j) => j.id !== data.id);
    if (!data.remove) db.jobs.unshift(data);
  } else if (route === "mail/review") {
    const e = mail.events[0];
    e.decision = data.dismiss
      ? "Dismissed"
      : data.reopen
        ? "Pending"
        : "Updated";
    if (data.jobId) {
      e.jobId = data.jobId;
      db.jobs.find((j) => j.id === data.jobId).status = data.status;
    }
    return structuredClone(mail);
  } else if (route === "mail") return structuredClone(mail);
  else if (route === "discover")
    return [
      {
        title: "Frontend Engineer",
        company: "Bluebird",
        location: "Remote",
        summary: "Sample role · Build accessible design tools with React.",
      },
    ];
  else
    throw Error(
      "This feature uses the local app. Open Shortlist on your Mac to continue.",
    );
  return data;
}
