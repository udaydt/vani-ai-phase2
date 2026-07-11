import { Link } from "react-router-dom";
import { Logo } from "@/components/shared/Logo";

const cols = [
  {
    title: "Product",
    links: ["AI Agents", "Outreach", "Playground", "Conversations", "Pricing"],
  },
  {
    title: "Solutions",
    links: [
      "Sales outreach",
      "Payment reminders",
      "Appointment confirmations",
      "Customer win-back",
      "Feedback & surveys",
    ],
  },
  {
    title: "Company",
    links: ["About", "Careers", "Blog", "Contact", "Trust & Security"],
  },
];

export function Footer() {
  return (
    <footer className="relative border-t border-night/10 bg-white px-6 py-14">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-xs text-sm text-night/50">
            AI voice agents that call your leads, collect your payments and
            confirm your appointments — so your team can focus on closing.
          </p>
          <div className="flex gap-2">
            {["𝕏", "in", "GH", "▶"].map((s) => (
              <span
                key={s}
                className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg border border-night/10 bg-white text-xs text-night/55 transition hover:border-brand-400 hover:text-night"
              >
                {s}
              </span>
            ))}
          </div>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="mb-4 text-sm font-bold text-night">{c.title}</p>
            <ul className="space-y-2.5">
              {c.links.map((l) => (
                <li key={l}>
                  <a
                    href="#"
                    className="text-sm text-night/45 transition-colors hover:text-night"
                  >
                    {l}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto mt-12 flex max-w-6xl flex-col items-center justify-between gap-3 border-t border-night/10 pt-6 text-xs text-night/40 sm:flex-row">
        <p>© {new Date().getFullYear()} Phino AI. All rights reserved.</p>
        <div className="flex gap-5">
          <Link to="/admin" className="transition hover:text-night/70">Admin</Link>
          <a href="#" className="transition hover:text-night/70">Privacy</a>
          <a href="#" className="transition hover:text-night/70">Terms</a>
        </div>
      </div>
    </footer>
  );
}
