"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { Icon } from "@/components/dashboard";
import { ParentOnboardingDialog, ParentStudentOnboardingDialog } from "@/components/admin/onboarding-forms";
import { SummaryStat } from "@/components/ui/summary-stat";
import { formatDate, formatStatusLabel } from "@/lib/admin-display-format";
import type { ParentProfile, ParentProfileList, ParentStudentLinkList, ProfileAdminContext } from "@/lib/profile-types";

type ParentStatusFilter = "all" | "active" | "inactive";

const PAGE_SIZE = 10;

export function ParentManagement() {
  const [parents, setParents] = useState<ParentProfile[]>([]);
  const [links, setLinks] = useState<ParentStudentLinkList["links"]>([]);
  const [canOnboardProfiles, setCanOnboardProfiles] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ParentStatusFilter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [parentDialogOpen, setParentDialogOpen] = useState(false);
  const [familyDialogOpen, setFamilyDialogOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadParents() {
      setLoading(true);
      setError("");
      try {
        const [parentsResponse, linksResponse, contextResponse] = await Promise.all([
          fetch("/api/profiles/parents", { cache: "no-store" }),
          fetch("/api/profiles/parent-student-links", { cache: "no-store" }),
          fetch("/api/profiles/admin/context", { cache: "no-store" }),
        ]);
        const parentsResult = (await parentsResponse.json()) as ParentProfileList & { error?: string };
        const linksResult = (await linksResponse.json()) as ParentStudentLinkList & { error?: string };
        const contextResult = (await contextResponse.json()) as ProfileAdminContext & { error?: string };
        if (!parentsResponse.ok) throw new Error(parentsResult.error ?? "Parent profiles could not be loaded.");
        if (!linksResponse.ok) throw new Error(linksResult.error ?? "Family links could not be loaded.");
        if (!contextResponse.ok) throw new Error(contextResult.error ?? "Parent onboarding availability could not be loaded.");
        if (active) {
          setParents(parentsResult.parents);
          setLinks(linksResult.links);
          setCanOnboardProfiles(contextResult.canOnboardProfiles);
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Parent profiles could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadParents();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const linkCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const link of links) {
      if (link.linkStatus !== "active") continue;
      counts.set(link.parentProfileId, (counts.get(link.parentProfileId) ?? 0) + 1);
    }
    return counts;
  }, [links]);

  const filteredParents = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return parents.filter((parent) => {
      const searchable = [
        parent.preferredName,
        parent.peopleCode,
        parent.phoneNumber,
        parent.accountEmail,
        parent.city,
        parent.postalCode,
      ].filter(Boolean).join(" ").toLowerCase();
      const matchesQuery = normalizedQuery === "" || searchable.includes(normalizedQuery);
      const matchesStatus = status === "all" || parent.profileStatus === status;
      return matchesQuery && matchesStatus;
    });
  }, [parents, query, status]);

  const visibleParents = filteredParents.slice(0, visibleCount);
  const remainingCount = filteredParents.length - visibleParents.length;
  const hasActiveFilters = query.trim() !== "" || status !== "all";

  function updateQuery(value: string) {
    setQuery(value);
    setVisibleCount(PAGE_SIZE);
  }

  function updateStatus(value: ParentStatusFilter) {
    setStatus(value);
    setVisibleCount(PAGE_SIZE);
  }

  function clearFilters() {
    setQuery("");
    setStatus("all");
    setVisibleCount(PAGE_SIZE);
  }

  const activeCount = parents.filter((parent) => parent.profileStatus === "active").length;
  const withLinkedStudents = parents.filter((parent) => (linkCounts.get(parent.id) ?? 0) > 0).length;
  const consentCount = parents.filter((parent) => parent.contactConsent).length;

  return (
    <main className="admin-main parent-management" aria-labelledby="parent-management-title">
      <section className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <h1 className="!text-lg font-black tracking-tight text-slate-950" id="parent-management-title">Parents & guardians</h1>
        {!loading && !error ? (
          <dl className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Parent summary">
            <SummaryStat label="Total parents" value={parents.length} tooltip="All parent and guardian profiles" />
            <SummaryStat label="Active profiles" value={activeCount} tooltip="Parents available for ordinary platform use" />
            <SummaryStat label="With linked students" value={withLinkedStudents} tooltip="Parents with at least one active child link" />
            <SummaryStat label="Contact consent" value={consentCount} tooltip="Profiles with contact consent enabled" />
          </dl>
        ) : null}
        {canOnboardProfiles ? (
          <div className="flex flex-wrap gap-2">
            <button className="student-primary-action" onClick={() => setParentDialogOpen(true)} type="button">
              <Icon name="plus" size={16} />
              Onboard parent
            </button>
            <button className="student-secondary-action" onClick={() => setFamilyDialogOpen(true)} type="button">
              Parent + student
            </button>
          </div>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Parent directory">
        <form className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 p-4 sm:px-5" onSubmit={(event: FormEvent) => event.preventDefault()}>
          <label className="student-search">
            <Icon name="search" size={16} />
            <span className="visually-hidden">Search parents</span>
            <input value={query} onChange={(event) => updateQuery(event.target.value)} placeholder="Search name, code, phone, or city" type="search" />
          </label>
          <label>
            <span>Status</span>
            <select value={status} onChange={(event) => updateStatus(event.target.value as ParentStatusFilter)}>
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
          {hasActiveFilters ? (
            <button className="student-secondary-action" onClick={clearFilters} type="button">
              Clear filters
            </button>
          ) : null}
        </form>

        {!loading && !error && parents.length > 0 ? (
          <p className="px-4 pt-3 text-sm text-slate-500" role="status">
            Showing {visibleParents.length} of {filteredParents.length} {filteredParents.length === 1 ? "parent" : "parents"}
            {filteredParents.length !== parents.length ? ` (${parents.length} total)` : ""}
          </p>
        ) : null}

        {loading ? <p className="student-state-message">Loading parent profiles…</p> : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {!loading && !error && filteredParents.length === 0 ? (
          <div className="student-empty-state">
            <Icon name="users" size={26} />
            {parents.length === 0 ? (
              <>
                <h2>No parent profiles yet</h2>
                <p>{canOnboardProfiles ? "Onboard the first parent or guardian to start managing family contacts and links." : "Parent and guardian profiles will appear here once they are onboarded."}</p>
                {canOnboardProfiles ? (
                  <button className="student-primary-action" onClick={() => setParentDialogOpen(true)} type="button">
                    <Icon name="plus" size={16} />
                    Onboard parent
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <h2>No parents match these filters</h2>
                <p>Try a different search term or set the status filter to all statuses.</p>
              </>
            )}
          </div>
        ) : null}

        {filteredParents.length > 0 ? (
          <>
            <ul className="grid gap-3 p-4 md:hidden" aria-label="Parent profiles">
              {visibleParents.map((parent) => (
                <li key={parent.id}>
                  <ParentMobileCard linkedStudents={linkCounts.get(parent.id) ?? 0} parent={parent} />
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
                <caption className="sr-only">Parent and guardian profiles</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th scope="col" className="px-4 py-3">Parent</th>
                    <th scope="col" className="px-4 py-3">People code</th>
                    <th scope="col" className="px-4 py-3">Contact</th>
                    <th scope="col" className="px-4 py-3">Linked students</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">Activation</th>
                    <th scope="col" className="px-4 py-3"><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleParents.map((parent) => (
                    <tr className="border-b border-slate-100 last:border-0" key={parent.id}>
                      <td className="px-4 py-3 align-middle">
                        <strong className="block text-slate-900">{parent.preferredName ?? "Parent / guardian"}</strong>
                        <span className="block text-slate-500">{formatAddress(parent)}</span>
                      </td>
                      <td className="px-4 py-3 align-middle"><code>{parent.peopleCode}</code></td>
                      <td className="px-4 py-3 align-middle">
                        <strong className="block text-slate-900">{parent.phoneNumber ?? "Phone not recorded"}</strong>
                        <ConsentBadge consent={parent.contactConsent} />
                      </td>
                      <td className="px-4 py-3 align-middle"><strong className="text-slate-900">{linkCounts.get(parent.id) ?? 0}</strong></td>
                      <td className="px-4 py-3 align-middle"><span className={`student-status-badge is-${parent.profileStatus}`}>{formatStatusLabel(parent.profileStatus)}</span></td>
                      <td className="px-4 py-3 align-middle">
                        <strong className="block text-slate-900">{accountStatusLabel(parent)}</strong>
                        <ActivationDetail parent={parent} />
                      </td>
                      <td className="px-4 py-3 align-middle">
                        <Link aria-label={`Open ${parent.preferredName ?? "parent"}`} className="student-detail-link" href={`/app/admin/parents/${parent.id}`}>Open</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
          <ParentOnboardingDialog
            onCreated={() => setReloadKey((current) => current + 1)}
            onOpenChange={setParentDialogOpen}
            open={parentDialogOpen}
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

function ParentMobileCard({ parent, linkedStudents }: { parent: ParentProfile; linkedStudents: number }) {
  return (
    <article className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900">{parent.preferredName ?? "Parent / guardian"}</h2>
          <p className="text-sm text-slate-500">{formatAddress(parent)}</p>
        </div>
        <span className={`student-status-badge is-${parent.profileStatus}`}>{formatStatusLabel(parent.profileStatus)}</span>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs font-semibold text-slate-500">People code</dt>
          <dd><code>{parent.peopleCode}</code></dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-slate-500">Linked students</dt>
          <dd className="font-semibold text-slate-900">{linkedStudents}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-slate-500">Phone</dt>
          <dd>
            <span className="block text-slate-900">{parent.phoneNumber ?? "Phone not recorded"}</span>
            <ConsentBadge consent={parent.contactConsent} />
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-slate-500">Activation</dt>
          <dd>
            <span className="block text-slate-900">{accountStatusLabel(parent)}</span>
            <ActivationDetail parent={parent} />
          </dd>
        </div>
      </dl>
      <Link aria-label={`Open ${parent.preferredName ?? "parent"}`} className="student-detail-link justify-self-start" href={`/app/admin/parents/${parent.id}`}>Open</Link>
    </article>
  );
}

function accountStatusLabel(parent: ParentProfile) {
  return parent.accountStatus ? formatStatusLabel(parent.accountStatus) : "Unknown";
}

function ActivationDetail({ parent }: { parent: ParentProfile }) {
  if (parent.invitation?.emailDelivery?.status === "failed") {
    return <span className="block font-semibold text-red-700">Email failed, attention needed</span>;
  }
  if (parent.invitation?.status === "pending") {
    return <span className="block text-slate-500">Invite expires {formatDate(parent.invitation.expiresAt)}</span>;
  }
  if (parent.contactVerified) {
    return <span className="block text-emerald-700">Contact verified</span>;
  }
  return <span className="block text-slate-500">{parent.invitation ? formatStatusLabel(parent.invitation.status) : "Contact not verified"}</span>;
}

function ConsentBadge({ consent }: { consent: boolean }) {
  return (
    <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${consent ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
      {consent ? "Consent on" : "Consent off"}
    </span>
  );
}

export function formatAddress(parent: ParentProfile) {
  return [parent.city, parent.postalCode, parent.country].filter(Boolean).join(", ") || "Address not recorded";
}
