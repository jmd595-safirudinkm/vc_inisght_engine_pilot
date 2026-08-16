"use client";

import { useEffect } from "react";

interface ErrorPageProps {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    // The presentation boundary does not persist raw error details.
    console.error("A page failed to render", { digest: error.digest });
  }, [error.digest]);

  return (
    <section className="status-page" role="alert">
      <div className="eyebrow">Request could not be completed</div>
      <h1>Something went wrong.</h1>
      <p>
        The error was contained. Retry the request, or contact support with the
        request ID.
      </p>
      <button type="button" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
