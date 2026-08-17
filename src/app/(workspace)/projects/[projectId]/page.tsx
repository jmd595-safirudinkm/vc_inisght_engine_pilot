import Link from "next/link";
import { notFound } from "next/navigation";

import { getProjectService } from "@/features/projects/server";
import { NotFoundError } from "@/lib/domain/errors";
import { projectIdSchema } from "@/lib/domain/value-objects/identifiers";
import { createCorrelationId } from "@/lib/observability/correlation-id";
import { requireServerActor } from "@/lib/security/session";

interface ProjectPageProps {
  readonly params: Promise<{ readonly projectId: string }>;
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const parsed = projectIdSchema.safeParse((await params).projectId);
  if (!parsed.success) notFound();
  const actor = await requireServerActor();
  let project;
  try {
    project = await getProjectService().get(
      { actor, correlationId: createCorrelationId() },
      parsed.data,
    );
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <section className="workspace-page">
      <div className="eyebrow">{project.role} access</div>
      <h1>{project.name}</h1>
      <p className="muted-copy">{project.description ?? "No description"}</p>
      <dl className="project-facts">
        <div>
          <dt>Status</dt>
          <dd>{project.status}</dd>
        </div>
        <div>
          <dt>Project ID</dt>
          <dd>{project.id}</dd>
        </div>
      </dl>
      <div className="action-row">
        <Link className="button-link" href={`/projects/${project.id}/settings`}>
          Settings
        </Link>
        {project.role === "OWNER" ? (
          <Link
            className="button-link"
            href={`/projects/${project.id}/members`}
          >
            Members
          </Link>
        ) : null}
      </div>
    </section>
  );
}
