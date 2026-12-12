"use client";

import { StudentAcademicPlacement } from "./student-academic-placement";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

import { Icon } from "@/components/dashboard";
import { FormDialog } from "@/components/ui/form-dialog";
import { RelationshipFields } from "./onboarding-forms";
import { ProfileInvitationPanel } from "./profile-invitation-panel";
import type { BookingContext, SessionBooking } from "@/lib/booking-types";
import type { ParentProfile, ParentProfileList, ParentStudentLink, ParentStudentLinkList, ProfileAdminContext, StudentProfile } from "@/lib/profile-types";
import { formatStatusLabel } from "@/lib/admin-display-format";
import { AccessPills, formatDate, StatusBadge } from "./student-management";

const permissionFields = [
  { field: "canViewBookings", label: "View bookings" },
  { field: "canBookLessons", label: "Book lessons" },
  { field: "canReceiveReports", label: "Receive reports" },
  { field: "canManageCredits", label: "Manage credits" },
] as const;

export function StudentDetail({ studentProfileId }: { studentProfileId: string }) {
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [canOnboard, setCanOnboard] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [guardians, setGuardians] = useState<ParentProfile[]>([]);
  const [links, setLinks] = useState<ParentStudentLink[]>([]);
  const [addGuardianOpen, setAddGuardianOpen] = useState(false);
  const [guardianEmail, setGuardianEmail] = useState("");
  const [lookupGuardian, setLookupGuardian] = useState<ParentProfile | null>(null);
  const [guardianError, setGuardianError] = useState("");
  const [guardianSearch, setGuardianSearch] = useState("");
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [bookings, setBookings] = useState<SessionBooking[]>([]);
  const [bookingsError, setBookingsError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function loadStudent() {
      setLoading(true);
      setError("");
      try {
        const [response, contextResponse, parentsResponse, linksResponse] = await Promise.all([
          fetch(`/api/profiles/students/${studentProfileId}`, { cache: "no-store" }),
          fetch("/api/profiles/admin/context", { cache: "no-store" }),
          fetch("/api/profiles/parents", { cache: "no-store" }),
          fetch(`/api/profiles/parent-student-links?studentProfileId=${encodeURIComponent(studentProfileId)}`, { cache: "no-store" }),
        ]);
        const result = (await response.json()) as StudentProfile & { error?: string };
        const contextResult = (await contextResponse.json()) as ProfileAdminContext & { error?: string };
        const parentsResult = (await parentsResponse.json()) as ParentProfileList & { error?: string };
        const linksResult = (await linksResponse.json()) as ParentStudentLinkList & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Student profile could not be loaded.");
        if (!contextResponse.ok) throw new Error(contextResult.error ?? "Onboarding capabilities could not be loaded.");
        if (!parentsResponse.ok) throw new Error(parentsResult.error ?? "Guardians could not be loaded.");
        if (!linksResponse.ok) throw new Error(linksResult.error ?? "Guardian links could not be loaded.");
        if (active) {
          setStudent(result);
          setCanOnboard(contextResult.canOnboardProfiles);
          setGuardians(parentsResult.parents);
          setLinks(linksResult.links);
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Student profile could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadStudent();
    return () => {
      active = false;
    };
  }, [studentProfileId, reloadKey]);

  useEffect(() => {
    let active = true;
    fetch("/api/bookings", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as BookingContext & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Bookings could not be loaded.");
        if (active) {
          setBookingsError("");
          setBookings(
            result.bookings
              .filter((booking) => booking.studentProfileId === studentProfileId)
              .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime()),
          );
        }
      })
      .catch(() => {
        if (active) setBookingsError("Bookings could not be loaded.");
      });
    return () => {
      active = false;
    };
  }, [studentProfileId, reloadKey]);

  async function addGuardian(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("guardian");
    setGuardianError("");
    const form = new FormData(event.currentTarget);
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Request verification failed.");
      const { csrfToken } = (await csrfResponse.json()) as { csrfToken?: string };
      if (!csrfToken) throw new Error("Request verification failed.");
      const response = await fetch("/api/profiles/parent-student-links", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({
          parentProfileId: String(form.get("parentProfileId") ?? ""),
          studentProfileId,
          relationshipType: String(form.get("relationshipType") ?? "guardian"),
          relationshipDescription: String(form.get("relationshipDescription") ?? "").trim() || undefined,
          canViewBookings: true,
          canBookLessons: true,
          canReceiveReports: true,
          canManageCredits: true,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Guardian could not be linked.");
      setAddGuardianOpen(false);
      setGuardianEmail("");
      setGuardianSearch("");
      setLookupGuardian(null);
      setReloadKey((value) => value + 1);
    } catch (cause) {
      setGuardianError(cause instanceof Error ? cause.message : "Guardian could not be linked.");
    } finally {
      setPending("");
    }
  }

  async function findGuardian() {
    setGuardianError("");
    setLookupGuardian(null);
    if (!guardianEmail.trim() || !student?.primaryCentreId) {
      setGuardianError("Enter the guardian's exact email address.");
      return;
    }
    try {
      const response = await fetch(`/api/profiles/parents?email=${encodeURIComponent(guardianEmail.trim())}`, { cache: "no-store" });
      const result = (await response.json()) as ParentProfileList & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Guardian lookup failed.");
      const match = result.parents[0];
      if (!match) throw new Error("No guardian with that email is visible in your permitted centres.");
      setLookupGuardian(match);
    } catch (cause) {
      setGuardianError(cause instanceof Error ? cause.message : "Guardian lookup failed.");
    }
  }

  async function updateAccess(peopleCodeLoginEnabled: boolean) {
    await mutateStudent(
      "access",
      `/api/profiles/students/${studentProfileId}/access`,
      { peopleCodeLoginEnabled },
      peopleCodeLoginEnabled ? "People-code login enabled." : "People-code login disabled.",
    );
  }

  async function deactivate() {
    setDeactivateOpen(false);
    await mutateStudent(
      "deactivate",
      `/api/profiles/students/${studentProfileId}/deactivate`,
      { reason: "" },
      "Student profile deactivated.",
    );
  }

  async function reactivate() {
    await mutateStudent("reactivate", `/api/profiles/students/${studentProfileId}/reactivate`, {}, "Student profile reactivated.");
  }

  async function mutateStudent(action: string, path: string, body: Record<string, unknown>, successMessage: string) {
    setPending(action);
    setError("");
    setNotice("");
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Request verification failed.");
      const { csrfToken } = (await csrfResponse.json()) as { csrfToken: string };
      const response = await fetch(path, {
        method: action === "access" ? "PUT" : "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as StudentProfile & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Student profile update failed.");
      setStudent(result);
      setNotice(successMessage);
    } catch (mutationError) {
      setError(mutationError instanceof Error ? mutationError.message : "Student profile update failed.");
    } finally {
      setPending("");
    }
  }

  if (loading) {
    return <main className="admin-main"><p className="student-state-message">Loading student profile…</p></main>;
  }

  if (error && !student) {
    return (
      <main className="admin-main">
        <Link className="student-back-link" href="/app/admin/students">← Back to students</Link>
        <p className="form-error" role="alert">{error}</p>
      </main>
    );
  }

  if (!student) return null;

  const search = guardianSearch.trim().toLowerCase();
  const selectableGuardians = [...guardians, ...(lookupGuardian && !guardians.some((guardian) => guardian.id === lookupGuardian.id) ? [lookupGuardian] : [])]
    .filter((guardian) => !links.some((link) => link.parentProfileId === guardian.id && link.linkStatus === "active"))
    .filter((guardian) => !search || [guardian.preferredName, guardian.accountEmail, guardian.peopleCode].some((value) => value?.toLowerCase().includes(search)));

  return (
    <main className="admin-main student-detail" aria-labelledby="student-detail-title">
      <Link className="student-back-link" href="/app/admin/students">← Back to students</Link>
      <header className="student-detail-hero">
        <span>{student.firstName.charAt(0)}{student.lastName.charAt(0)}</span>
        <div>
          <h1 id="student-detail-title">{student.firstName} {student.lastName}</h1>
          <div className="student-detail-badges">
            <StatusBadge status={student.profileStatus} />
            <AccessPills student={student} />
          </div>
        </div>
      </header>

      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {notice ? <p className="student-notice" role="status">{notice}</p> : null}

      <ProfileInvitationPanel
        accountEmail={student.accountEmail}
        accountStatus={student.accountStatus}
        canManage={canOnboard}
        selfServiceAccessEnabled={student.selfServiceAccessEnabled}
        contactVerified={student.contactVerified}
        invitation={student.invitation}
        kind="student"
        onReissued={() => setReloadKey((value) => value + 1)}
        profileId={student.id}
      />

      <section className="student-detail-grid">
        <article className="student-detail-card">
          <h2>Profile summary</h2>
          <div className="student-detail-section">
            <h3>Personal</h3>
            <dl>
              <Detail label="Date of birth" value={formatDate(student.dateOfBirth)} />
              <Detail label="Preferred name" value={student.preferredName ?? "Not recorded"} />
              <Detail label="Gender" value={student.gender ?? "Not recorded"} />
            </dl>
          </div>
          <div className="student-detail-section">
            <h3>School</h3>
            <dl>
              <Detail label="People code" value={student.peopleCode} code />
              <Detail label="School" value={student.schoolName ?? "Not recorded"} />
              <Detail label="Year group" value={student.academicYearGroup ?? "Not recorded"} />
            </dl>
          </div>
          <div className="student-detail-section">
            <h3>Account</h3>
            <dl>
              <Detail label="Login email" value={student.accountEmail ?? "Not recorded"} />
              <Detail label="Account status" value={student.accountStatus ? formatStatusLabel(student.accountStatus) : "Not recorded"} />
            </dl>
          </div>
        </article>

        <article className="student-detail-card">
          <h2>Access settings</h2>
          <p>{student.selfServiceAccessEnabled ? `Password access starts once the contact is verified. People-code login is currently ${student.peopleCodeLoginEnabled ? "on" : "off"}.` : "Self-service access is off. This student is recorded for attendance and administration only."}</p>
          <div className="student-action-stack">
            {student.selfServiceAccessEnabled ? <button disabled={pending !== ""} onClick={() => updateAccess(!student.peopleCodeLoginEnabled)} type="button">
              <Icon name="settings" size={16} />
              {pending === "access" ? "Saving…" : student.peopleCodeLoginEnabled ? "Disable people-code login" : "Enable people-code login"}
            </button> : null}
            {student.profileStatus === "active" ? (
              <button className="is-danger" disabled={pending !== ""} onClick={() => setDeactivateOpen(true)} type="button">
                <Icon name="close" size={16} />
                {pending === "deactivate" ? "Deactivating…" : "Deactivate profile"}
              </button>
            ) : (
              <button disabled={pending !== ""} onClick={reactivate} type="button">
                <Icon name="check" size={16} />
              {pending === "reactivate" ? "Reactivating…" : "Reactivate profile"}
              </button>
            )}
          </div>
        </article>

        <article className="student-detail-card">
          <h2>Parents and guardians</h2>
          <p>{links.length === 0 ? "No guardians are linked yet." : `${links.length} guardian relationship${links.length === 1 ? "" : "s"} recorded.`}</p>
          <ul className="student-guardian-list">
            {links.map((link) => (
              <GuardianCard guardian={guardians.find((item) => item.id === link.parentProfileId)} key={link.id} link={link} />
            ))}
          </ul>
          {canOnboard ? <button className="student-primary-action" onClick={() => setAddGuardianOpen(true)} type="button">Link another guardian</button> : null}
        </article>
        <StudentAcademicPlacement preferredCentreId={student.primaryCentreId} studentProfileId={student.id} />
        <article className="student-detail-card is-wide">
          <h2>Recent bookings</h2>
          {bookingsError ? <p role="alert">{bookingsError}</p> : null}
          {!bookingsError && bookings.length === 0 ? <p>No bookings recorded for this student yet.</p> : null}
          {bookings.length > 0 ? (
            <>
              <p>Latest bookings across all centres.</p>
              <ul className="student-booking-list">
                {bookings.slice(0, 5).map((booking) => (
                  <li className="student-booking-row" key={booking.id}>
                    <div>
                      <strong>{booking.subjectName}</strong>
                      <span>{booking.centreName}</span>
                    </div>
                    <div>
                      <time dateTime={booking.startsAt}>{formatBookingDate(booking)}</time>
                      <StatusBadge status={booking.status} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </article>
      </section>
      <FormDialog
        description="Connect an existing guardian profile to this student."
        onOpenChange={(open) => {
          setAddGuardianOpen(open);
          if (!open) setGuardianError("");
        }}
        open={addGuardianOpen}
        title="Link guardian"
      >
        <form className="space-y-4 p-5" onSubmit={addGuardian}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1 font-medium">Find by exact email
              <input className="mt-1 w-full rounded-lg border border-slate-300 p-2" onChange={(event) => { setGuardianEmail(event.target.value); setLookupGuardian(null); }} type="email" value={guardianEmail} />
            </label>
            <button className="rounded-lg border border-slate-300 px-4 py-2 font-medium" onClick={findGuardian} type="button">Find</button>
          </div>
          <label className="block font-medium">Search guardians
            <input className="mt-1 w-full rounded-lg border border-slate-300 p-2" onChange={(event) => setGuardianSearch(event.target.value)} placeholder="Name, email, or people code" type="search" value={guardianSearch} />
          </label>
          <label className="block font-medium">Existing guardian
            <select className="mt-1 w-full rounded-lg border border-slate-300 p-2" name="parentProfileId" required>
              <option value="">Select guardian</option>
              {selectableGuardians.map((guardian) => (
                <option key={guardian.id} value={guardian.id}>{guardian.preferredName ?? guardian.accountEmail ?? guardian.peopleCode} · {guardian.peopleCode}</option>
              ))}
            </select>
          </label>
          {selectableGuardians.length === 0 ? <p className="text-sm text-slate-600">No guardians match this search.</p> : null}
          <RelationshipFields />
          {guardianError ? <p className="text-sm text-red-700" role="alert">{guardianError}</p> : null}
          <button className="rounded-lg bg-orange-600 px-4 py-2 font-semibold text-white disabled:opacity-50" disabled={pending !== ""} type="submit">{pending ? "Linking…" : "Link guardian"}</button>
        </form>
      </FormDialog>
      <FormDialog
        description="The profile will be deactivated. You can reactivate it from this page at any time."
        onOpenChange={setDeactivateOpen}
        open={deactivateOpen}
        title="Deactivate student profile?"
      >
        <div className="flex justify-end gap-2 p-5">
          <button className="rounded-lg border border-slate-300 px-4 py-2 font-medium" onClick={() => setDeactivateOpen(false)} type="button">Cancel</button>
          <button className="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white disabled:opacity-50" disabled={pending !== ""} onClick={deactivate} type="button">Deactivate profile</button>
        </div>
      </FormDialog>
    </main>
  );
}

function GuardianCard({ link, guardian }: { link: ParentStudentLink; guardian?: ParentProfile }) {
  const granted = permissionFields.filter(({ field }) => link[field]).map(({ label }) => label);
  return (
    <li className="student-guardian-row">
      <div className="student-guardian-head">
        <div>
          <strong>{guardian?.preferredName ?? guardian?.accountEmail ?? "Guardian"}</strong>
          {guardian?.preferredName && guardian.accountEmail ? <span>{guardian.accountEmail}</span> : null}
        </div>
        <StatusBadge status={link.linkStatus} />
      </div>
      <p>{link.relationshipType.replaceAll("_", " ")}{link.relationshipDescription ? ` · ${link.relationshipDescription}` : ""}</p>
      <p>Permissions: {granted.length ? granted.join(" · ") : "None granted"}</p>
      {guardian ? <Link aria-label={`Open ${guardian.preferredName ?? "guardian"}`} className="student-detail-link" href={`/app/admin/parents/${guardian.id}`}>Open guardian profile</Link> : null}
    </li>
  );
}

function formatBookingDate(booking: SessionBooking) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: booking.centreTimeZone }).format(new Date(booking.startsAt));
}

function Detail({ label, value, code = false }: { label: string; value: string; code?: boolean }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{code ? <code>{value}</code> : value}</dd>
    </div>
  );
}
