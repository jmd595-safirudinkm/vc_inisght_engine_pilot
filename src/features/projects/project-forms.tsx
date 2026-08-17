"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import type { ProjectRole } from "@/lib/domain/enums";
import type { ProjectMemberView } from "@/features/projects/types";

const roles: readonly ProjectRole[] = ["OWNER", "EDITOR", "VIEWER"];

async function responseError(response: Response): Promise<string> {
  const fallback = `Request failed (${response.status})`;
  try {
    const value: unknown = await response.json();
    if (typeof value !== "object" || value === null) return fallback;
    const error = Reflect.get(value, "error");
    if (typeof error !== "object" || error === null) return fallback;
    const message = Reflect.get(error, "message");
    return typeof message === "string" ? message : fallback;
  } catch {
    return fallback;
  }
}

export function CreateProjectForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        description: form.get("description") || null,
      }),
    });
    if (!response.ok) {
      setError(await responseError(response));
      setPending(false);
      return;
    }
    const payload: unknown = await response.json();
    const data =
      typeof payload === "object" && payload !== null
        ? Reflect.get(payload, "data")
        : null;
    const id =
      typeof data === "object" && data !== null
        ? Reflect.get(data, "id")
        : null;
    if (typeof id !== "string") {
      setError("The server returned an invalid project response");
      setPending(false);
      return;
    }
    router.push(`/projects/${id}`);
    router.refresh();
  }

  return (
    <form className="stacked-form" onSubmit={submit}>
      <label>
        Project name
        <input name="name" maxLength={200} required />
      </label>
      <label>
        Description
        <textarea name="description" maxLength={5000} rows={5} />
      </label>
      {error ? <p className="form-error">{error}</p> : null}
      <button disabled={pending} type="submit">
        {pending ? "Creating…" : "Create project"}
      </button>
    </form>
  );
}

interface ProjectSettingsFormProps {
  readonly projectId: string;
  readonly initialName: string;
  readonly initialDescription: string | null;
  readonly canEdit: boolean;
  readonly canArchive: boolean;
  readonly archived: boolean;
}

export function ProjectSettingsForm({
  projectId,
  initialName,
  initialDescription,
  canEdit,
  canArchive,
  archived,
}: ProjectSettingsFormProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        description: form.get("description") || null,
      }),
    });
    if (!response.ok) setError(await responseError(response));
    else router.refresh();
    setPending(false);
  }

  async function archive() {
    if (!window.confirm("Archive this project? This cannot be undone here.")) {
      return;
    }
    setPending(true);
    setError(null);
    const response = await fetch(`/api/projects/${projectId}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      setError(await responseError(response));
      setPending(false);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="settings-grid">
      <form className="stacked-form" onSubmit={save}>
        <label>
          Project name
          <input
            name="name"
            defaultValue={initialName}
            maxLength={200}
            disabled={!canEdit || archived}
            required
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            defaultValue={initialDescription ?? ""}
            maxLength={5000}
            rows={5}
            disabled={!canEdit || archived}
          />
        </label>
        {error ? <p className="form-error">{error}</p> : null}
        {canEdit && !archived ? (
          <button disabled={pending} type="submit">
            Save settings
          </button>
        ) : (
          <p className="muted-copy">Your role has read-only access.</p>
        )}
      </form>
      {canArchive && !archived ? (
        <aside className="danger-zone">
          <h2>Archive project</h2>
          <p>Only an owner can archive a workspace.</p>
          <button disabled={pending} onClick={archive} type="button">
            Archive
          </button>
        </aside>
      ) : null}
    </div>
  );
}

interface MemberManagerProps {
  readonly projectId: string;
  readonly initialMembers: readonly ProjectMemberView[];
  readonly actorId: string;
}

export function MemberManager({
  projectId,
  initialMembers,
  actorId,
}: MemberManagerProps) {
  const router = useRouter();
  const [members, setMembers] = useState(initialMembers);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function request(
    method: "POST" | "PATCH" | "DELETE",
    body: { readonly userId: string; readonly role?: ProjectRole },
  ): Promise<ProjectMemberView | null> {
    setPending(true);
    setError(null);
    const response = await fetch(`/api/projects/${projectId}/members`, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      setError(await responseError(response));
      setPending(false);
      return null;
    }
    const payload: unknown = await response.json();
    const data =
      typeof payload === "object" && payload !== null
        ? Reflect.get(payload, "data")
        : null;
    setPending(false);
    if (typeof data !== "object" || data === null) {
      setError("The server returned an invalid membership response");
      return null;
    }
    const userId = Reflect.get(data, "userId");
    const role = Reflect.get(data, "role");
    const status = Reflect.get(data, "status");
    const joinedAt = Reflect.get(data, "joinedAt");
    const createdAt = Reflect.get(data, "createdAt");
    if (
      typeof userId !== "string" ||
      !roles.includes(role as ProjectRole) ||
      !["ACTIVE", "INVITED", "REMOVED"].includes(String(status)) ||
      (joinedAt !== null && typeof joinedAt !== "string") ||
      typeof createdAt !== "string"
    ) {
      setError("The server returned an invalid membership response");
      return null;
    }
    return {
      userId,
      role: role as ProjectRole,
      status: status as ProjectMemberView["status"],
      joinedAt,
      createdAt,
    };
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const userId = form.get("userId");
    const role = form.get("role");
    if (typeof userId !== "string" || !roles.includes(role as ProjectRole)) {
      return;
    }
    const member = await request("POST", { userId, role: role as ProjectRole });
    if (member) {
      setMembers((current) => [...current, member]);
      event.currentTarget.reset();
      router.refresh();
    }
  }

  async function changeRole(userId: string, role: ProjectRole) {
    const member = await request("PATCH", { userId, role });
    if (member) {
      setMembers((current) =>
        current.map((item) => (item.userId === userId ? member : item)),
      );
    }
  }

  async function remove(userId: string) {
    const member = await request("DELETE", { userId });
    if (member) {
      setMembers((current) =>
        current.map((item) => (item.userId === userId ? member : item)),
      );
    }
  }

  return (
    <div className="settings-grid">
      <section>
        <h2>Current members</h2>
        <div className="member-list">
          {members.map((member) => (
            <article className="member-row" key={member.userId}>
              <div>
                <strong>{member.userId}</strong>
                <span>{member.status}</span>
              </div>
              {member.status === "ACTIVE" ? (
                <>
                  <select
                    aria-label={`Role for ${member.userId}`}
                    value={member.role}
                    disabled={pending || member.userId === actorId}
                    onChange={(event) =>
                      changeRole(
                        member.userId,
                        event.target.value as ProjectRole,
                      )
                    }
                  >
                    {roles.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                  <button
                    className="button-secondary"
                    disabled={pending || member.userId === actorId}
                    onClick={() => remove(member.userId)}
                    type="button"
                  >
                    Remove
                  </button>
                </>
              ) : null}
            </article>
          ))}
        </div>
      </section>
      <form className="stacked-form" onSubmit={add}>
        <h2>Add an existing user</h2>
        <label>
          Supabase user ID
          <input name="userId" type="text" required />
        </label>
        <label>
          Role
          <select name="role" defaultValue="VIEWER">
            {roles.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
        </label>
        {error ? <p className="form-error">{error}</p> : null}
        <button disabled={pending} type="submit">
          Add member
        </button>
      </form>
    </div>
  );
}
