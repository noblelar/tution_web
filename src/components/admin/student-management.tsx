"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { Icon } from "@/components/dashboard";
import { ParentStudentOnboardingDialog, StudentOnboardingDialog } from "@/components/admin/onboarding-forms";
import { SummaryStat } from "@/components/ui/summary-stat";
import { formatDate as formatDisplayDate, formatStatusLabel } from "@/lib/admin-display-format";
import type { BookingContext, SessionBooking } from "@/lib/booking-types";
import type { ParentProfile, ParentProfileList, ParentStudentLinkList, ProfileAdminContext, StudentProfile, StudentProfileList } from "@/lib/profile-types";

type StudentStatusFilter = "all" | "active" | "inactive";
type StudentAccessFilter = "all" | "people-code" | "self-service" | "operational";

const PAGE_SIZE = 10;

type StudentView = "cards" | "table";

export function StudentManagement() {
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [parents, setParents] = useState<ParentProfile[]>([]);
  const [links, setLinks] = useState<ParentStudentLinkList["links"]>([]);
  const [latestBookingByStudent, setLatestBookingByStudent] = useState<Map<string, string> | null>(null);
  const [bookingsUnavailable, setBookingsUnavailable] = useState(false);
  const [canOnboardProfiles, setCanOnboardProfiles] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StudentStatusFilter>("all");
  const [access, setAccess] = useState<StudentAccessFilter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [view, setView] = useState<StudentView>("cards");
  const [studentDialogOpen, setStudentDialogOpen] = useState(false);
  const [familyDialogOpen, setFamilyDialogOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadStudents() {
      setLoading(true);
      setError("");
      try {
        const [studentsResponse, parentsResponse, linksResponse, contextResponse] = await Promise.all([
          fetch("/api/profiles/students", { cache: "no-store" }),
          fetch("/api/profiles/parents", { cache: "no-store" }),
          fetch("/api/profiles/parent-student-links", { cache: "no-store" }),
          fetch("/api/profiles/admin/context", { cache: "no-store" }),
        ]);
        const studentsResult = (await studentsResponse.json()) as StudentProfileList & { error?: string };
        const parentsResult = (await parentsResponse.json()) as ParentProfileList & { error?: string };
        const linksResult = (await linksResponse.json()) as ParentStudentLinkList & { error?: string };
        const contextResult = (await contextResponse.json()) as ProfileAdminContext & { error?: string };
        if (!studentsResponse.ok) {
          throw new Error(studentsResult.error ?? "Student profiles could not be loaded.");
        }
        if (!parentsResponse.ok) {
          throw new Error(parentsResult.error ?? "Parent profiles could not be loaded.");
        }
        if (!linksResponse.ok) {
          throw new Error(linksResult.error ?? "Family links could not be loaded.");
        }
        if (!contextResponse.ok) {
          throw new Error(contextResult.error ?? "Student onboarding availability could not be loaded.");
        }
        if (active) {
          setStudents(studentsResult.students);
          setParents(parentsResult.parents);
          setLinks(linksResult.links);
          setCanOnboardProfiles(contextResult.canOnboardProfiles);
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Student profiles could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadStudents();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    let active = true;
    fetch("/api/bookings", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as BookingContext & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Bookings could not be loaded.");
        if (active) setLatestBookingByStudent(latestBookingDates(result.bookings));
      })
      .catch(() => {
        if (active) setBookingsUnavailable(true);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const linkCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const link of links) {
      if (link.linkStatus !== "active") continue;
      counts.set(link.studentProfileId, (counts.get(link.studentProfileId) ?? 0) + 1);
    }
    return counts;
  }, [links]);

  function lastBookingLabel(studentId: string) {
    if (bookingsUnavailable) return "Unavailable";
    if (!latestBookingByStudent) return "Loading…";
    const startsAt = latestBookingByStudent.get(studentId);
    return startsAt ? formatDisplayDate(startsAt) : "No bookings yet";
  }

  const filteredStudents = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return students.filter((student) => {
      const searchable = [
        student.firstName,
        student.lastName,
        student.preferredName,
        student.peopleCode,
        student.schoolName,
        student.academicYearGroup,
        student.accountEmail,
      ].filter(Boolean).join(" ").toLowerCase();
      const matchesQuery = normalizedQuery === "" || searchable.includes(normalizedQuery);
      const matchesStatus = status === "all" || student.profileStatus === status;
      const matchesAccess =
        access === "all" ||
        (access === "people-code" && student.peopleCodeLoginEnabled) ||
        (access === "self-service" && student.selfServiceAccessEnabled) ||
        (access === "operational" && !student.selfServiceAccessEnabled);
      return matchesQuery && matchesStatus && matchesAccess;
    });
  }, [access, query, status, students]);

  const visibleStudents = filteredStudents.slice(0, visibleCount);
  const remainingCount = filteredStudents.length - visibleStudents.length;
  const hasActiveFilters = query.trim() !== "" || status !== "all" || access !== "all";

  function updateQuery(value: string) {
    setQuery(value);
    setVisibleCount(PAGE_SIZE);
  }

  function updateStatus(value: StudentStatusFilter) {
    setStatus(value);
    setVisibleCount(PAGE_SIZE);
  }

  function updateAccess(value: StudentAccessFilter) {
    setAccess(value);
    setVisibleCount(PAGE_SIZE);
  }

  function clearFilters() {
    setQuery("");
    setStatus("all");
    setAccess("all");
    setVisibleCount(PAGE_SIZE);
  }

  const activeCount = students.filter((student) => student.profileStatus === "active").length;
  const noSelfServiceCount = students.filter((student) => !student.selfServiceAccessEnabled).length;
  const peopleCodeCount = students.filter((student) => student.peopleCodeLoginEnabled).length;

  return (
    <main className="admin-main student-management" aria-labelledby="student-management-title">
      <section className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <h1 className="!text-lg font-black tracking-tight text-slate-950" id="student-management-title">Students</h1>
        {!loading && !error ? (
          <dl className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Student summary">
            <SummaryStat label="Total students" value={students.length} tooltip="Managed student profiles loaded from the profile module" />
            <SummaryStat label="Active profiles" value={activeCount} tooltip="Students available for ordinary platform use" />
            <SummaryStat label="No self-service login" value={noSelfServiceCount} tooltip="Operational student records without password access" />
            <SummaryStat label="People-code login" value={peopleCodeCount} tooltip="Students with people-code and date-of-birth access enabled" />
          </dl>
        ) : null}
        {canOnboardProfiles ? (
          <button className="student-primary-action" onClick={() => setStudentDialogOpen(true)} type="button">
            <Icon name="plus" size={16} />
            Onboard student
          </button>
        ) : null}
      </section>

      <section className="student-directory-panel" aria-label="Student directory">
        <form className="student-toolbar" onSubmit={(event: FormEvent) => event.preventDefault()}>
          <label className="student-search">
            <Icon name="search" size={16} />
            <span className="visually-hidden">Search students</span>
            <input value={query} onChange={(event) => updateQuery(event.target.value)} placeholder="Search by name, people code, school, or year group" type="search" />
          </label>
          <label>
            <span>Status</span>
            <select value={status} onChange={(event) => updateStatus(event.target.value as StudentStatusFilter)}>
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
          <label>
            <span>Access</span>
            <select value={access} onChange={(event) => updateAccess(event.target.value as StudentAccessFilter)}>
              <option value="all">All access</option>
              <option value="people-code">People code enabled</option>
              <option value="self-service">Self-service password login</option>
              <option value="operational">No self-service login</option>
            </select>
          </label>
          {hasActiveFilters ? (
            <button className="student-secondary-action" onClick={clearFilters} type="button">
              Clear filters
            </button>
          ) : null}
        </form>

        {!loading && !error && students.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3">
            <p className="text-sm text-slate-500" role="status">
              Showing {visibleStudents.length} of {filteredStudents.length} {filteredStudents.length === 1 ? "student" : "students"}
              {filteredStudents.length !== students.length ? ` (${students.length} total)` : ""}
            </p>
            <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="Directory view">
              <ViewToggleButton active={view === "cards"} onClick={() => setView("cards")}>Cards</ViewToggleButton>
              <ViewToggleButton active={view === "table"} onClick={() => setView("table")}>Table</ViewToggleButton>
            </div>
          </div>
        ) : null}

        {loading ? <p className="student-state-message">Loading student profiles…</p> : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {!loading && !error && filteredStudents.length === 0 ? (
          <div className="student-empty-state">
            <Icon name="users" size={26} />
            {students.length === 0 ? (
              <>
                <h2>No student profiles yet</h2>
                <p>{canOnboardProfiles ? "Onboard the first student to start managing their profile, people code, and access settings." : "Student profiles will appear here once they are onboarded."}</p>
                {canOnboardProfiles ? (
                  <button className="student-primary-action" onClick={() => setStudentDialogOpen(true)} type="button">
                    <Icon name="plus" size={16} />
                    Onboard student
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <h2>No students match these filters</h2>
                <p>Try a different search term or set the filters back to all.</p>
              </>
            )}
          </div>
        ) : null}

        {filteredStudents.length > 0 ? (
          <>
            {view === "cards" ? (
              <div className="student-card-grid" aria-label="Student profile cards">
                {visibleStudents.map((student) => (
                  <StudentProfileCard
                    key={student.id}
                    lastBooking={lastBookingLabel(student.id)}
                    linkedParents={linkCounts.get(student.id) ?? 0}
                    student={student}
                  />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
                  <caption className="sr-only">Student profiles</caption>
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th scope="col" className="px-4 py-3">Student</th>
                      <th scope="col" className="px-4 py-3">People code</th>
                      <th scope="col" className="px-4 py-3">School / year</th>
                      <th scope="col" className="px-4 py-3">Access</th>
                      <th scope="col" className="px-4 py-3">Status</th>
                      <th scope="col" className="px-4 py-3">Activation</th>
                      <th scope="col" className="px-4 py-3"><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleStudents.map((student) => (
                      <tr className="border-b border-slate-100 last:border-0" key={student.id}>
                        <td className="px-4 py-3 align-middle">
                          <strong className="block text-slate-900">{student.firstName} {student.lastName}</strong>
                          <span className="block text-slate-500">{student.preferredName ? `Preferred: ${student.preferredName}` : "No preferred name"}</span>
                        </td>
                        <td className="px-4 py-3 align-middle"><code>{student.peopleCode}</code></td>
                        <td className="px-4 py-3 align-middle">
                          <strong className="block text-slate-900">{student.schoolName ?? "School not recorded"}</strong>
                          <span className="block text-slate-500">{student.academicYearGroup ?? "Year group not recorded"}</span>
                        </td>
                        <td className="px-4 py-3 align-middle"><AccessPills student={student} /></td>
                        <td className="px-4 py-3 align-middle"><span className={`student-status-badge is-${student.profileStatus}`}>{formatStatusLabel(student.profileStatus)}</span></td>
                        <td className="px-4 py-3 align-middle"><ActivationDetail student={student} /></td>
                        <td className="px-4 py-3 align-middle">
                          <Link aria-label={`Open ${student.firstName} ${student.lastName}`} className="student-detail-link" href={`/app/admin/students/${student.id}`}>Open</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {remainingCount > 0 ? (
              <div className="flex justify-center border-t border-slate-100 p-4">
                <button className="student-secondary-action" onClick={() => setVisibleCount((current) => current + PAGE_SIZE)} type="button">
                  Show more ({remainingCount} remaining)
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </section>

      {canOnboardProfiles ? (
        <>
          <StudentOnboardingDialog
            onCreated={() => setReloadKey((current) => current + 1)}
            onOpenChange={setStudentDialogOpen}
            open={studentDialogOpen}
            parents={parents}
          />
          <ParentStudentOnboardingDialog
            onCreated={() => setReloadKey((current) => current + 1)}
            onOpenChange={setFamilyDialogOpen}
            open={familyDialogOpen}
          />
        </>
      ) : null}
    </main>
  );
}

function StudentProfileCard({
  student,
  linkedParents,
  lastBooking,
}: {
  student: StudentProfile;
  linkedParents: number;
  lastBooking: string;
}) {
  return (
    <article className="student-profile-card">
      <header>
        <span className="student-card-avatar">{student.firstName.charAt(0)}{student.lastName.charAt(0)}</span>
        <div className="min-w-0 flex-1">
          <h2>
            <Link className="student-card-link" href={`/app/admin/students/${student.id}`}>
              {student.firstName} {student.lastName}
            </Link>
          </h2>
          <p>{student.schoolName ?? "School not recorded"}</p>
        </div>
        <span className={`student-status-badge is-${student.profileStatus}`}>{formatStatusLabel(student.profileStatus)}</span>
      </header>
      <dl className="student-card-details">
        <div className="student-card-wide"><dt>People code</dt><dd className="student-card-code">{student.peopleCode}</dd></div>
        <div><dt>Date of birth</dt><dd>{formatDate(student.dateOfBirth)}</dd></div>
        <div><dt>Year group</dt><dd>{student.academicYearGroup ?? "Not recorded"}</dd></div>
        <div><dt>Linked parents</dt><dd>{linkedParents}</dd></div>
        <div><dt>Last booking</dt><dd>{lastBooking}</dd></div>
      </dl>
      <div className="student-card-status-row">
        <AccessPills student={student} />
        <div className="student-card-status">
          <ActivationDetail student={student} />
        </div>
      </div>
      <span className="student-card-cue">View student</span>
    </article>
  );
}

function ViewToggleButton({ active, children, onClick }: { active: boolean; children: string; onClick: () => void }) {
  return (
    <button
      aria-pressed={active}
      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${active ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function ActivationDetail({ student }: { student: StudentProfile }) {
  if (!student.selfServiceAccessEnabled) {
    return <span className="block text-slate-500">No login identity</span>;
  }
  if (student.invitation?.emailDelivery?.status === "failed") {
    return <span className="block font-semibold text-red-700">Email failed, attention needed</span>;
  }
  if (student.invitation?.status === "pending") {
    return <span className="block text-slate-500">Invite expires {formatDisplayDate(student.invitation.expiresAt)}</span>;
  }
  if (student.contactVerified) {
    return <span className="block text-emerald-700">Contact verified</span>;
  }
  return <span className="block text-slate-500">{student.invitation ? formatStatusLabel(student.invitation.status) : "Contact not verified"}</span>;
}

function latestBookingDates(bookings: SessionBooking[]) {
  const latest = new Map<string, string>();
  for (const booking of bookings) {
    if (booking.status === "cancelled") continue;
    const current = latest.get(booking.studentProfileId);
    if (!current || Date.parse(booking.startsAt) > Date.parse(current)) {
      latest.set(booking.studentProfileId, booking.startsAt);
    }
  }
  return latest;
}

export function AccessPills({ student }: { student: StudentProfile }) {
  if (!student.selfServiceAccessEnabled) {
    return <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">Operational record · no login</span>;
  }
  return (
    <div className="student-access-pills">
      <span className={student.selfServiceAccessEnabled ? "is-enabled" : "is-muted"}>Password login {student.selfServiceAccessEnabled ? "on" : "off"}</span>
      <span className={student.peopleCodeLoginEnabled ? "is-enabled" : "is-muted"}>Code login {student.peopleCodeLoginEnabled ? "on" : "off"}</span>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={`student-status-badge is-${status}`}>{status}</span>;
}

export function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(date);
}
