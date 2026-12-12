import { card, cardTitle } from "@/app/organizer/_components/styles";

const code = "font-mono text-ops-ink";

/** The validation rules, shown beside the forms so organizers know them before they hit an error. */
export function RulesCard() {
  return (
    <section className={card} aria-labelledby="h-rules">
      <h2 id="h-rules" className={`${cardTitle} mb-3`}>
        Validation rules
      </h2>
      <ul className="m-0 list-disc space-y-1 pl-4 text-xs text-ops-muted">
        <li>
          Start and end are required, and <code className={code}>end &gt; start</code>.
        </li>
        <li>
          <code className={code}>0 ≤ minStaff ≤ maxStaff</code>, whole numbers only.
        </li>
        <li>
          Cancel sets <code className={code}>cancelled = true</code>; the shift is kept and can be
          restored.
        </li>
      </ul>
    </section>
  );
}
