import { notFound } from "next/navigation";

import { ProjectSettingsForm } from "@/features/projects/project-forms";
import { getProjectService } from "@/features/projects/server";
import { NotFoundError } from "@/lib/domain/errors";
import { projectIdSchema } from "@/lib/domain/value-objects/identifiers";
import { createCorrelationId } from "@/lib/observability/correlation-id";
import { requireServerActor } from "@/lib/security/session";

interface ProjectSettingsPageProps {
  readonly params: Promise<{ readonly projectId: string }>;
}

export default async function ProjectSettingsPage({
  params,
}: ProjectSettingsPageProps) {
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
      <div className="eyebrow">Project settings</div>
      <h1>{project.name}</h1>
      <ProjectSettingsForm
        projectId={project.id}
        initialName={project.name}
        initialDescription={project.description}
        canEdit={project.role === "OWNER" || project.role === "EDITOR"}
        canArchive={project.role === "OWNER"}
        archived={project.status === "ARCHIVED"}
      />
    </section>
  );
}
