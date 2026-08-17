import Link from "next/link";

import { getProjectService } from "@/features/projects/server";
import { createCorrelationId } from "@/lib/observability/correlation-id";
import { requireServerActor } from "@/lib/security/session";

export default async function DashboardPage() {
  const actor = await requireServerActor();
  const projects = await getProjectService().list({
    actor,
    correlationId: createCorrelationId(),
  });

  return (
    <section className="workspace-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Authorized workspaces</div>
          <h1>Projects</h1>
        </div>
        <Link className="button-link" href="/projects/new">
          New project
        </Link>
      </div>
      {projects.length === 0 ? (
        <div className="empty-state">
          <h2>No projects yet</h2>
          <p>Create a project to establish its owner and security boundary.</p>
        </div>
      ) : (
        <div className="project-grid">
          {projects.map((project) => (
            <Link
              className="project-card"
              href={`/projects/${project.id}`}
              key={project.id}
            >
              <span className="role-chip">{project.role}</span>
              <h2>{project.name}</h2>
              <p>{project.description ?? "No description"}</p>
              <span>{project.status}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
