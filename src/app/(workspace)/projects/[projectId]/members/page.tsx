import { notFound } from "next/navigation";

import { MemberManager } from "@/features/projects/project-forms";
import { getProjectService } from "@/features/projects/server";
import { NotFoundError } from "@/lib/domain/errors";
import { projectIdSchema } from "@/lib/domain/value-objects/identifiers";
import { createCorrelationId } from "@/lib/observability/correlation-id";
import { requireServerActor } from "@/lib/security/session";

interface ProjectMembersPageProps {
  readonly params: Promise<{ readonly projectId: string }>;
}

export default async function ProjectMembersPage({
  params,
}: ProjectMembersPageProps) {
  const parsed = projectIdSchema.safeParse((await params).projectId);
  if (!parsed.success) notFound();
  const actor = await requireServerActor();
  const context = { actor, correlationId: createCorrelationId() };
  let project;
  try {
    project = await getProjectService().get(context, parsed.data);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  if (project.role !== "OWNER") {
    return (
      <section className="status-page">
        <h1>Owner access required.</h1>
        <p>Project membership is visible and mutable only to project owners.</p>
      </section>
    );
  }
  const members = await getProjectService().members(context, project.id);
  return (
    <section className="workspace-page">
      <div className="eyebrow">Owner only</div>
      <h1>Project members</h1>
      <p className="muted-copy">{project.name}</p>
      <MemberManager
        projectId={project.id}
        actorId={actor.userId}
        initialMembers={members.map((member) => ({
          userId: member.userId,
          role: member.role,
          status: member.status,
          joinedAt: member.joinedAt?.toISOString() ?? null,
          createdAt: member.createdAt.toISOString(),
        }))}
      />
    </section>
  );
}
