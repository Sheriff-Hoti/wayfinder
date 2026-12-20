export const stats = [
  { label: "Revenue this month", value: 12480, format: "currency" },
  { label: "Active users", value: 1893, format: "number" },
  { label: "Open tickets", value: 27, format: "number" },
] as const

export const activity = [
  { id: "a1", text: "Ada Lovelace upgraded to the Team plan", when: "2 hours ago" },
  { id: "a2", text: "Grace Hopper opened ticket #482", when: "5 hours ago" },
  { id: "a3", text: "Alan Turing invited 3 teammates", when: "Yesterday" },
  { id: "a4", text: "Katherine Johnson exported a revenue report", when: "2 days ago" },
]

export const faqs = [
  { id: "billing", question: "When am I billed?", answer: "On the first day of each month, for the seats you used the month before." },
  { id: "export", question: "Can I export my data?", answer: "Yes. Every report has an Export button that downloads a CSV file." },
  { id: "reset", question: "What does resetting statistics do?", answer: "It sets every number on the Overview tab back to zero. It can't be undone." },
]
