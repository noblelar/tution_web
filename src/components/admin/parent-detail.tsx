"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { Icon } from "@/components/dashboard";
import { FormDialog } from "@/components/ui/form-dialog";
import { formatAddress, formatStatusLabel } from "@/lib/admin-display-format";
import type { ParentProfile, ParentStudentLink, ParentStudentLinkList, ProfileAdminContext, StudentProfile, StudentProfileList } from "@/lib/profile-types";
import { RelationshipFields } from "./onboarding-forms";
import { ProfileInvitationPanel } from "./profile-invitation-panel";

const defaultRelationshipType = "guardian";
const cardClass = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const outlineButtonClass = "rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";

type PermissionField = "canViewBookings" | "canBookLessons" | "canReceiveReports" | "canManageCredits";

const permissionFields: { field: PermissionField; label: string }[] = [
  { field: "canViewBookings", label: "View bookings" },
  { field: "canBookLessons", label: "Book lessons" },
  { field: "canReceiveReports", label: "Receive reports" },
  { field: "canManageCredits", label: "Manage credits" },
];

export function ParentDetail({ parentProfileId }: { parentProfileId: string }) {
  const [parent, setParent] = useState<ParentProfile | null>(null);
  const [links, setLinks] = useState<ParentStudentLink[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [saving, setSaving] = useState("");
  const [permissionErrors, setPermissionErrors] = useState<Record<string, string>>({});
  const [canOnboard, setCanOnboard] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkDialogError, setLinkDialogError] = useState("");
  const [deactivatingLink, setDeactivatingLink] = useState<ParentStudentLink | null>(null);
  const [deactivationReason, setDeactivationReason] = useState("");
  const [deactivationError, setDeactivationError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadParent() {
      setLoading(true);
      setLoadError("");
      try {
        const [parentResponse, linksResponse, studentsResponse, contextResponse] = await Promise.all([
          fetch(`/api/profiles/parents/${parentProfileId}`, { cache: "no-store" }),
          fetch(`/api/profiles/parent-student-links?parentProfileId=${encodeURIComponent(parentProfileId)}`, { cache: "no-store" }),
          fetch("/api/profiles/students", { cache: "no-store" }),
          fetch("/api/profiles/admin/context", { cache: "no-store" }),
        ]);
        const parentResult = (await parentResponse.json()) as ParentProfile & { error?: string };
        const linksResult = (await linksResponse.json()) as ParentStudentLinkList & { error?: string };
        const studentsResult = (await studentsResponse.json()) as StudentProfileList & { error?: string };
        const contextResult = (await contextResponse.json()) as ProfileAdminContext & { error?: string };
        if (!parentResponse.ok) throw new Error(parentResult.error ?? "Parent profile could not be loaded.");
        if (!linksResponse.ok) throw new Error(linksResult.error ?? "Family relationships could not be loaded.");
        if (!studentsResponse.ok) throw new Error(studentsResult.error ?? "Students could not be loaded.");
        if (!contextResponse.ok) throw new Error(contextResult.error ?? "Onboarding capabilities could not be loaded.");
        if (active) {
          setParent(parentResult);
          setLinks(linksResult.links);
          setStudents(studentsResult.students);
          setCanOnboard(contextResult.canOnboardProfiles);
        }
      } catch (error) {
        if (active) setLoadError(errorMessage(error, "Parent profile could not be loaded."));
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadParent();
    return () => {
      active = false;
    };
  }, [parentProfileId, reloadKey]);

  const studentMap = useMemo(() => new Map(students.map((student) => [student.id, student])), [students]);
  const linkedStudentIDs = new Set(links.map((link) => link.studentProfileId));
  const availableStudents = students.filter((student) => !linkedStudentIDs.has(student.id) && student.profileStatus === "active");
  const activeLinkCount = links.filter((link) => link.linkStatus === "active").length;

  async function createLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const studentProfileId = String(form.get("studentProfileId") ?? "");
    if (!studentProfileId) return;
    setSaving("create");
    setLinkDialogError("");
    try {
      await mutateRelationship("/api/profiles/parent-student-links", "POST", {
        parentProfileId,
        studentProfileId,
        relationshipType: String(form.get("relationshipType") ?? defaultRelationshipType),
        relationshipDescription: String(form.get("relationshipDescription") ?? "").trim() || undefined,
        canViewBookings: true,
        canBookLessons: true,
        canReceiveReports: true,
        canManageCredits: true,
      });
      formElement.reset();
      setLinkDialogOpen(false);
    } catch (error) {
      setLinkDialogError(errorMessage(error, "Family relationship update failed."));
    } finally {
      setSaving("");
    }
  }

  async function updatePermission(link: ParentStudentLink, field: PermissionField, checked: boolean) {
    setSaving(`perm:${link.id}:${field}`);
    setPermissionErrors((current) => ({ ...current, [link.id]: "" }));
    try {
      await mutateRelationship(`/api/profiles/parent-student-links/${link.id}`, "PUT", {
        relationshipType: link.relationshipType,
        canViewBookings: link.canViewBookings,
        canBookLessons: link.canBookLessons,
        canReceiveReports: link.canReceiveReports,
        canManageCredits: link.canManageCredits,
        [field]: checked,
      });
    } catch (error) {
      setPermissionErrors((current) => ({ ...current, [link.id]: errorMessage(error, "Permission could not be saved.") }));
    } finally {
      setSaving("");
    }
  }

  async function reactivateLink(link: ParentStudentLink) {
    setSaving(`status:${link.id}`);
    setActionError("");
    try {
      await mutateRelationship(`/api/profiles/parent-student-links/${link.id}/reactivate`, "POST", {});
    } catch (error) {
      setActionError(errorMessage(error, "Family relationship update failed."));
    } finally {
      setSaving("");
    }
  }

  async function deactivateLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deactivatingLink) return;
    const reason = deactivationReason.trim();
    if (!reason) return;
    setSaving(`status:${deactivatingLink.id}`);
    setDeactivationError("");
    try {
      await mutateRelationship(`/api/profiles/parent-student-links/${deactivatingLink.id}/deactivate`, "POST", { reason });
      setDeactivatingLink(null);
      setDeactivationReason("");
    } catch (error) {
      setDeactivationError(errorMessage(error, "Family relationship update failed."));
    } finally {
      setSaving("");
    }
  }

  async function mutateRelationship(path: string, method: "POST" | "PUT", body: Record<string, unknown>) {
    const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
    if (!csrfResponse.ok) throw new Error("Request verification failed.");
    const { csrfToken } = (await csrfResponse.json()) as { csrfToken: string };
    const response = await fetch(path, {
      method,
      headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
      body: JSON.stringify(body),
    });
    const result = (await response.json()) as ParentStudentLink & { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Family relationship update failed.");
    setLinks((current) => {
      const exists = current.some((link) => link.id === result.id);
      return exists ? current.map((link) => (link.id === result.id ? result : link)) : [result, ...current];
    });
    return result;
  }

  if (loading) {
    return (
      <main className="admin-main flex flex-col gap-6" aria-busy="true">
        <p className="student-state-message" role="status">Loading parent profile…</p>
        <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
      </main>
    );
  }

  if (loadError || !parent) {
    return (
      <main className="admin-main">
        <Link className="student-back-link" href="/app/admin/parents">← Back to parents</Link>
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{loadError || "Parent profile could not be loaded."}</p>
      </main>
    );
  }

  const initials = (parent.preferredName ?? "PG").split(" ").slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
  const deactivatingName = deactivatingLink ? studentName(studentMap.get(deactivatingLink.studentProfileId)) : "";

  return (
    <main className="admin-main flex flex-col gap-6" aria-labelledby="parent-detail-title">
      <Link className="student-back-link" href="/app/admin/parents">← Back to parents</Link>

      <section className={`${cardClass} p-4`} aria-labelledby="parent-detail-title">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">{initials}</span>
          <h1 id="parent-detail-title" className="!text-xl font-semibold tracking-tight text-slate-950">{parent.preferredName ?? "Parent / guardian"}</h1>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass(parent.profileStatus === "active")}`}>{formatStatusLabel(parent.profileStatus)}</span>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass(parent.contactConsent)}`}>{parent.contactConsent ? "Consent on" : "Consent off"}</span>
        </div>
        <dl className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
          <Detail label="Email" value={parent.accountEmail ?? "Not recorded"} />
          <Detail label="Contact verification" value={parent.contactVerified ? "Verified" : "Not verified"} />
          <Detail label="Active student links" value={String(activeLinkCount)} />
        </dl>
      </section>

      {actionError ? <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{actionError}</p> : null}

      <section className="grid gap-4" aria-labelledby="overview-title">
        <SectionHeading id="overview-title" title="Overview" />
        <article className={cardClass}>
          <h3 className="text-base font-semibold text-slate-950">Profile</h3>
          <dl className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <Detail label="Preferred name" value={parent.preferredName ?? "Not recorded"} />
            <Detail label="People code" value={parent.peopleCode} />
            <Detail label="Phone" value={parent.phoneNumber ?? "Not recorded"} />
            <Detail label="Address" value={formatAddress(parent)} />
            <Detail label="Marketing opt-in" value={parent.marketingOptIn ? "On" : "Off"} />
            <Detail label="Profile status" value={formatStatusLabel(parent.profileStatus)} />
          </dl>
        </article>
      </section>

      <section className="grid gap-4" aria-labelledby="access-title">
        <SectionHeading id="access-title" title="Access" description="Account activation and the latest invitation for this guardian." />
        <ProfileInvitationPanel
          accountEmail={parent.accountEmail}
          accountStatus={parent.accountStatus}
          canManage={canOnboard}
          contactVerified={parent.contactVerified}
          invitation={parent.invitation}
          kind="parent"
          onReissued={() => setReloadKey((value) => value + 1)}
          profileId={parent.id}
        />
      </section>

      <section className="grid gap-4" aria-labelledby="students-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading id="students-title" title="Linked students" description="Each relationship sets what this guardian can see and do for that student." />
          {canOnboard ? (
            <div className="flex flex-col items-start gap-1 sm:items-end">
              <button
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={availableStudents.length === 0 || saving !== ""}
                onClick={() => setLinkDialogOpen(true)}
                type="button"
              >
                <Icon name="plus" size={16} /> Link student
              </button>
              {availableStudents.length === 0 ? <p className="text-xs text-slate-500">No active students are available to link.</p> : null}
            </div>
          ) : null}
        </div>

        {links.length === 0 ? <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">No students are linked to this parent yet.</p> : null}

        {links.map((link) => {
          const student = studentMap.get(link.studentProfileId);
          const isActive = link.linkStatus === "active";
          const statusSaving = saving === `status:${link.id}`;
          const details = [student?.peopleCode, formatStatusLabel(link.relationshipType)].filter(Boolean).join(" · ");
          return (
            <article aria-busy={statusSaving} className={cardClass} key={link.id}>
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h3 className="text-base font-semibold text-slate-950">{studentName(student)}</h3>
                  <p className="mt-1 text-sm text-slate-600">{details}</p>
                  {link.relationshipDescription ? <p className="mt-1 text-sm text-slate-500">{link.relationshipDescription}</p> : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass(isActive)}`}>{isActive ? "Active" : formatStatusLabel(link.linkStatus)}</span>
                  {isActive ? (
                    <button className={outlineButtonClass} disabled={saving !== ""} onClick={() => { setDeactivationReason(""); setDeactivationError(""); setDeactivatingLink(link); }} type="button">Deactivate</button>
                  ) : (
                    <button className={outlineButtonClass} disabled={saving !== ""} onClick={() => void reactivateLink(link)} type="button">{statusSaving ? "Reactivating…" : "Reactivate"}</button>
                  )}
                </div>
              </div>

              {!isActive ? <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">Permissions are locked while this relationship is inactive. Reactivate it to change them.</p> : null}

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {permissionFields.map(({ field, label }) => {
                  const key = `perm:${link.id}:${field}`;
                  return (
                    <PermissionToggle
                      checked={link[field]}
                      disabled={!isActive || saving !== ""}
                      key={field}
                      label={label}
                      onChange={(checked) => void updatePermission(link, field, checked)}
                      saving={saving === key}
                    />
                  );
                })}
              </div>
              {permissionErrors[link.id] ? <p className="mt-3 text-sm text-red-700" role="alert">{permissionErrors[link.id]}</p> : null}
            </article>
          );
        })}
      </section>

      <FormDialog
        description="Connect this guardian to an existing student. Standard guardian permissions are applied automatically."
        onOpenChange={(open) => {
          if (!open && saving === "") {
            setLinkDialogOpen(false);
            setLinkDialogError("");
          }
        }}
        open={linkDialogOpen}
        title="Link student"
      >
        <form className="space-y-4 p-5" onSubmit={createLink}>
          <label className="block font-medium">Student
            <select className="mt-1 w-full rounded-lg border border-slate-300 p-2" name="studentProfileId" required defaultValue="">
              <option value="" disabled>Select student</option>
              {availableStudents.map((student) => <option key={student.id} value={student.id}>{student.firstName} {student.lastName} · {student.peopleCode}</option>)}
            </select>
          </label>
          <RelationshipFields />
          {linkDialogError ? <p className="text-sm text-red-700" role="alert">{linkDialogError}</p> : null}
          <div className="flex justify-end gap-2">
            <button className={outlineButtonClass} disabled={saving !== ""} onClick={() => { setLinkDialogOpen(false); setLinkDialogError(""); }} type="button">Cancel</button>
            <button className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving !== ""} type="submit">{saving === "create" ? "Linking…" : "Link student"}</button>
          </div>
        </form>
      </FormDialog>

      <FormDialog
        description={`${deactivatingName} will be unlinked from this parent until the relationship is reactivated.`}
        onOpenChange={(open) => {
          if (!open && saving === "") {
            setDeactivatingLink(null);
            setDeactivationReason("");
            setDeactivationError("");
          }
        }}
        open={deactivatingLink !== null}
        title="Deactivate family relationship?"
      >
        <form className="space-y-4 p-5" onSubmit={deactivateLink}>
          <label className="block font-medium">Reason
            <textarea className="mt-1 w-full rounded-lg border border-slate-300 p-2" maxLength={500} onChange={(event) => setDeactivationReason(event.target.value)} required rows={3} value={deactivationReason} />
          </label>
          {deactivationError ? <p className="text-sm text-red-700" role="alert">{deactivationError}</p> : null}
          <div className="flex justify-end gap-2">
            <button className={outlineButtonClass} disabled={saving !== ""} onClick={() => setDeactivatingLink(null)} type="button">Cancel</button>
            <button className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving !== "" || deactivationReason.trim() === ""} type="submit">{saving.startsWith("status:") ? "Deactivating…" : "Deactivate"}</button>
          </div>
        </form>
      </FormDialog>
    </main>
  );
}

function SectionHeading({ id, title, description }: { id: string; title: string; description?: string }) {
  return (
    <div>
      <h2 id={id} className="text-lg font-semibold text-slate-950">{title}</h2>
      {description ? <p className="mt-1 text-sm text-slate-600">{description}</p> : null}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-slate-900">{value}</dd>
    </div>
  );
}

function PermissionToggle({ label, checked, disabled, saving, onChange }: { label: string; checked: boolean; disabled: boolean; saving: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={`flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5 text-sm font-medium ${disabled ? "text-slate-400" : "text-slate-800"}`}>
      <span className="flex items-center gap-2">
        <input
          checked={checked}
          className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500 disabled:cursor-not-allowed"
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          type="checkbox"
        />
        {label}
      </span>
      {saving ? <span className="text-xs font-semibold text-slate-500">Saving…</span> : null}
    </label>
  );
}

function statusBadgeClass(active: boolean) {
  return active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600";
}

function studentName(student: StudentProfile | undefined) {
  return student ? `${student.firstName} ${student.lastName}` : "Student record unavailable";
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
