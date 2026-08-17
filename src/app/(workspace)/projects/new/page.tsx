import { CreateProjectForm } from "@/features/projects/project-forms";
import { requireServerActor } from "@/lib/security/session";

export default async function NewProjectPage() {
  await requireServerActor();
  return (
    <section className="workspace-page narrow-page">
      <div className="eyebrow">Owner workspace</div>
      <h1>Create project</h1>
      <p className="muted-copy">
        You become the project owner transactionally when it is created.
      </p>
      <CreateProjectForm />
    </section>
  );
}
