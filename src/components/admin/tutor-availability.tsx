"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

import { Icon } from "@/components/dashboard";
import { FormDialog } from "@/components/ui/form-dialog";
import type { Centre } from "@/lib/account-types";
import type { TutorAvailability, TutorAvailabilityList } from "@/lib/tutor-availability-types";
import { StatusBadge } from "./student-management";

type AvailabilityDraft = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
};

type AvailabilityStatusFilter = "all" | "active" | "inactive";
type ApiError = { error?: string };

const days = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 7, label: "Sunday" },
];

const emptyDraft: AvailabilityDraft = { dayOfWeek: 1, startTime: "09:00", endTime: "17:00" };

const cardClass = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const primaryButtonClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10";
const neutralActionClass = "inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-8";
const destructiveActionClass = "inline-flex min-h-11 items-center justify-center rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-8";
const cellClass = "px-3 py-3 align-middle text-sm text-slate-800 max-sm:flex max-sm:items-center max-sm:justify-between max-sm:gap-3 max-sm:px-0 max-sm:py-2 max-sm:before:text-xs max-sm:before:font-semibold max-sm:before:text-slate-500 max-sm:before:content-[attr(data-label)]";

export function TutorAvailabilityManagement({ tutorProfileId, preferredCentreId }: { tutorProfileId: string; preferredCentreId?: string }) {
  const [centres, setCentres] = useState<Centre[]>([]);
  const [centreId, setCentreId] = useState("");
  const [availability, setAvailability] = useState<TutorAvailability[]>([]);
  const [draft, setDraft] = useState<AvailabilityDraft>(emptyDraft);
  const [editingId, setEditingId] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deactivationTarget, setDeactivationTarget] = useState<TutorAvailability | null>(null);
  const [deactivationReason, setDeactivationReason] = useState("");
  const [statusFilter, setStatusFilter] = useState<AvailabilityStatusFilter>("all");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function initialize() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/users/context", { cache: "no-store" });
        const result = (await response.json()) as { centres?: Centre[] } & ApiError;
        if (!response.ok) throw new Error(result.error ?? "Tutor availability management is unavailable.");
        const authorizedCentres = result.centres ?? [];
        const tutorCentre = authorizedCentres.find((centre) => centre.id === preferredCentreId);
        const scopedCentres = tutorCentre ? [tutorCentre] : authorizedCentres.slice(0, 1);
        const initialCentreId = scopedCentres[0]?.id ?? "";
        if (!initialCentreId) throw new Error("You do not have access to this tutor's centre.");
        const records = await fetchTutorAvailability(tutorProfileId, initialCentreId);
        if (!active) return;
        setCentres(scopedCentres);
        setCentreId(initialCentreId);
        setAvailability(records);
      } catch (caught) {
        if (active) setError(errorMessage(caught, "Tutor availability management is unavailable."));
      } finally {
        if (active) setLoading(false);
      }
    }
    void initialize();
    return () => {
      active = false;
    };
  }, [preferredCentreId, tutorProfileId]);

  const visibleAvailability = useMemo(
    () => availability.filter((slot) => statusFilter === "all" || slot.status === statusFilter),
    [availability, statusFilter],
  );
  const activeCount = availability.filter((slot) => slot.status === "active").length;
  const centre = centres[0];

  async function reload() {
    setAvailability(await fetchTutorAvailability(tutorProfileId, centreId));
  }

  function openCreate() {
    setEditingId("");
    setDraft(emptyDraft);
    setError("");
    setNotice("");
    setDialogOpen(true);
  }

  function openEdit(slot: TutorAvailability) {
    setEditingId(slot.id);
    setDraft({ dayOfWeek: slot.dayOfWeek, startTime: slot.startTime, endTime: slot.endTime });
    setError("");
    setNotice("");
    setDialogOpen(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.startTime >= draft.endTime) {
      setError("End time must be later than start time.");
      return;
    }
    const action = editingId ? "update" : "create";
    setPending(action);
    setError("");
    setNotice("");
    try {
      const params = new URLSearchParams({ availabilityAction: action });
      if (editingId) params.set("availabilityId", editingId);
      else params.set("tutorProfileId", tutorProfileId);
      await mutateAvailability(params, { centreId, ...draft });
      setDialogOpen(false);
      setEditingId("");
      setDraft(emptyDraft);
      setNotice(action === "create" ? "Weekly availability added." : "Weekly availability updated.");
      await reload();
    } catch (caught) {
      setError(errorMessage(caught, "Tutor availability could not be saved."));
    } finally {
      setPending("");
    }
  }

  function openDeactivation(slot: TutorAvailability) {
    setDeactivationTarget(slot);
    setDeactivationReason("");
    setError("");
    setNotice("");
  }

  async function deactivate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deactivationTarget) return;
    const reason = deactivationReason.trim();
    if (!reason) {
      setError("A deactivation reason is required.");
      return;
    }
    await changeStatus(deactivationTarget, "deactivate", reason);
  }

  async function changeStatus(slot: TutorAvailability, action: "deactivate" | "reactivate", reason = "") {
    setPending(`${action}:${slot.id}`);
    setError("");
    setNotice("");
    try {
      const params = new URLSearchParams({ availabilityAction: action, availabilityId: slot.id });
      await mutateAvailability(params, { centreId, reason });
      setNotice(action === "deactivate" ? "Availability deactivated and retained in history." : "Availability reactivated.");
      await reload();
      if (action === "deactivate") {
        setDeactivationTarget(null);
        setDeactivationReason("");
      }
    } catch (caught) {
      setError(errorMessage(caught, "Tutor availability status could not be changed."));
    } finally {
      setPending("");
    }
  }

  return (
    <article className={cardClass}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-950">Weekly availability</h3>
          <p className="mt-1 text-sm text-slate-600">
            {activeCount} active recurring {activeCount === 1 ? "window" : "windows"}. Times are in the local time of {centre ? centre.name : "the tutor's centre"}.
          </p>
        </div>
        <button className={primaryButtonClass} disabled={!centreId || pending !== ""} onClick={openCreate} type="button">
          <Icon name="plus" size={16} /> Add availability
        </button>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <p className="grid gap-1.5 text-xs font-semibold text-slate-600">
          Centre
          <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900">
            {centre ? `${centre.name} (${centre.code})` : "Not assigned"}
          </span>
        </p>
        <label className="grid gap-1.5 text-xs font-semibold text-slate-600">
          Show
          <select
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 disabled:opacity-60"
            disabled={loading || pending !== ""}
            onChange={(event) => setStatusFilter(event.target.value as AvailabilityStatusFilter)}
            value={statusFilter}
          >
            <option value="all">All availability</option>
            <option value="active">Active only</option>
            <option value="inactive">Inactive only</option>
          </select>
        </label>
      </div>

      {loading ? <p className="mt-4 text-sm text-slate-600">Loading tutor availability…</p> : null}
      {error && !dialogOpen && !deactivationTarget ? <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p> : null}
      {notice ? <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700" role="status">{notice}</p> : null}
      {!loading && !availability.length ? <p className="empty-state">No recurring availability has been recorded for this tutor.</p> : null}
      {!loading && availability.length > 0 && !visibleAvailability.length ? <p className="empty-state">No availability matches the selected filter.</p> : null}

      {visibleAvailability.length ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left max-sm:block">
            <thead className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500 max-sm:sr-only">
              <tr>
                <th className="px-3 py-2" scope="col">Day</th>
                <th className="px-3 py-2" scope="col">From</th>
                <th className="px-3 py-2" scope="col">Until</th>
                <th className="px-3 py-2" scope="col">Status</th>
                <th className="px-3 py-2" scope="col">Actions</th>
              </tr>
            </thead>
            <tbody className="max-sm:block">
              {visibleAvailability.map((slot) => (
                <tr className="border-b border-slate-100 last:border-0 max-sm:mb-3 max-sm:block max-sm:rounded-xl max-sm:border max-sm:border-slate-200 max-sm:p-3" key={slot.id}>
                  <td className={`${cellClass} font-semibold text-slate-900`} data-label="Day">{dayLabel(slot.dayOfWeek)}</td>
                  <td className={cellClass} data-label="From">{slot.startTime}</td>
                  <td className={cellClass} data-label="Until">{slot.endTime}</td>
                  <td className={cellClass} data-label="Status"><StatusBadge status={slot.status} /></td>
                  <td className={cellClass} data-label="Actions">
                    <div className="flex flex-wrap gap-2">
                      <button className={neutralActionClass} disabled={pending !== "" || slot.status !== "active"} onClick={() => openEdit(slot)} type="button">Edit</button>
                      {slot.status === "active" ? (
                        <button className={destructiveActionClass} disabled={pending !== ""} onClick={() => openDeactivation(slot)} type="button">Deactivate</button>
                      ) : (
                        <button className={neutralActionClass} disabled={pending !== ""} onClick={() => void changeStatus(slot, "reactivate")} type="button">Reactivate</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <FormDialog
        open={dialogOpen}
        title={editingId ? "Edit weekly availability" : "Add weekly availability"}
        description="Record a recurring weekly window when this tutor can be scheduled at their centre."
        onOpenChange={(open) => {
          if (!open && pending === "") {
            setDialogOpen(false);
            setEditingId("");
            setError("");
          }
        }}
      >
        <form className="account-form" onSubmit={submit}>
          <label>
            Day of week
            <select onChange={(event) => setDraft({ ...draft, dayOfWeek: Number(event.target.value) })} value={draft.dayOfWeek}>
              {days.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}
            </select>
          </label>
          <label>
            Available from
            <input onChange={(event) => setDraft({ ...draft, startTime: event.target.value })} required type="time" value={draft.startTime} />
          </label>
          <label>
            Available until
            <input onChange={(event) => setDraft({ ...draft, endTime: event.target.value })} required type="time" value={draft.endTime} />
          </label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="dialog-actions">
            <button disabled={pending !== ""} onClick={() => setDialogOpen(false)} type="button">Cancel</button>
            <button className="primary-button" disabled={pending !== "" || !draft.startTime || !draft.endTime} type="submit">
              {pending ? "Saving…" : editingId ? "Save availability" : "Add availability"}
            </button>
          </div>
        </form>
      </FormDialog>

      <FormDialog
        open={Boolean(deactivationTarget)}
        title="Deactivate weekly availability"
        description={deactivationTarget ? `Retire the ${dayLabel(deactivationTarget.dayOfWeek)} ${deactivationTarget.startTime}–${deactivationTarget.endTime} window while retaining its history.` : "Retire this availability window while retaining its history."}
        onOpenChange={(open) => {
          if (!open && pending === "") {
            setDeactivationTarget(null);
            setDeactivationReason("");
            setError("");
          }
        }}
      >
        <form className="account-form" onSubmit={deactivate}>
          <label>
            Reason for deactivation
            <textarea autoFocus maxLength={500} onChange={(event) => setDeactivationReason(event.target.value)} required rows={4} value={deactivationReason} />
          </label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="dialog-actions">
            <button disabled={pending !== ""} onClick={() => {
              setDeactivationTarget(null);
              setDeactivationReason("");
              setError("");
            }} type="button">Cancel</button>
            <button className="primary-button" disabled={pending !== "" || !deactivationReason.trim()} type="submit">
              {pending.startsWith("deactivate:") ? "Deactivating…" : "Deactivate availability"}
            </button>
          </div>
        </form>
      </FormDialog>
    </article>
  );
}

async function fetchTutorAvailability(tutorProfileId: string, centreId: string) {
  const params = new URLSearchParams({ availabilityFor: tutorProfileId, centreId });
  const response = await fetch(`/api/profiles/onboarding/tutors?${params.toString()}`, { cache: "no-store" });
  const result = (await response.json()) as TutorAvailabilityList & ApiError;
  if (!response.ok) throw new Error(result.error ?? "Tutor availability could not be loaded.");
  return result.availability ?? [];
}

async function mutateAvailability(params: URLSearchParams, body: Record<string, unknown>) {
  const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
  if (!csrfResponse.ok) throw new Error("Request verification is unavailable.");
  const { csrfToken } = (await csrfResponse.json()) as { csrfToken: string };
  const response = await fetch(`/api/profiles/onboarding/tutors?${params.toString()}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
    body: JSON.stringify(body),
  });
  const result = (await response.json()) as ApiError;
  if (!response.ok) throw new Error(result.error ?? "Tutor availability management failed.");
}

function dayLabel(dayOfWeek: number) {
  return days.find((day) => day.value === dayOfWeek)?.label ?? "Unknown day";
}

function errorMessage(caught: unknown, fallback: string) {
  return caught instanceof Error ? caught.message : fallback;
}
