import Link from "next/link";

export default function NotFoundPage() {
  return (
    <section className="status-page">
      <div className="eyebrow">404</div>
      <h1>That page does not exist.</h1>
      <p>
        The requested resource may have moved or may not be available to this
        project.
      </p>
      <Link className="button-link" href="/">
        Return home
      </Link>
    </section>
  );
}
