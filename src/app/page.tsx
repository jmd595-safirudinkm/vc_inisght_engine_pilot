const foundations = [
  "Strict, versioned domain contracts",
  "PostgreSQL-backed durable jobs",
  "Evidence and exactness by construction",
] as const;

export default function HomePage() {
  return (
    <section className="hero">
      <div className="eyebrow">Foundation ready</div>
      <h1>Turn data context into an honest recommendation plan.</h1>
      <p className="hero-copy">
        The advisor will inspect authorized metadata and profiles, preserve
        their provenance, and recommend what a Data Science team should
        investigate. It never executes the recommended analytical work.
      </p>
      <ul className="foundation-list" aria-label="Foundation capabilities">
        {foundations.map((foundation) => (
          <li key={foundation}>{foundation}</li>
        ))}
      </ul>
      <aside className="notice">
        <strong>Phase 01 boundary</strong>
        <span>
          Product workflows remain intentionally unavailable until their
          authorization and data contracts are implemented in later phases.
        </span>
      </aside>
    </section>
  );
}
