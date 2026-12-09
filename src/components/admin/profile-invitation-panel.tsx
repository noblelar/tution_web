"use client";

import { useState } from "react";

import type { TutorInvitationStatus } from "@/lib/profile-types";
import { canReissueProfileInvitation } from "@/lib/profile-onboarding-rules";
import type { PhoneVerificationDelivery } from "@/lib/account-types";
import { phoneDeliveryGuidance, phoneDeliveryLabel } from "@/lib/phone-delivery-rules";

type ProfileInvitationPanelProps = {
  kind: "parent" | "student";
  profileId: string;
  accountStatus?: string;
  accountEmail?: string;
  selfServiceAccessEnabled?: boolean;
  contactVerified: boolean;
  invitation?: TutorInvitationStatus;
  canManage: boolean;
  onReissued: () => void;
};

export function ProfileInvitationPanel({ kind, profileId, accountStatus, accountEmail, selfServiceAccessEnabled = false, contactVerified, invitation, canManage, onReissued }: ProfileInvitationPanelProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [activationChannel, setActivationChannel] = useState<"email" | "phone">("email");
  const [resendChannel, setResendChannel] = useState<"email" | "phone" | "">("");
  const noLogin = !accountStatus;
  const canExplicitlyActivateStudent = kind === "student" && canManage && !selfServiceAccessEnabled;

  async function reissue() {
    setPending(true);
    setError("");
    setMessage("");
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Request verification failed.");
      const { csrfToken } = (await csrfResponse.json()) as { csrfToken?: string };
      if (!csrfToken) throw new Error("Request verification failed.");
      const path = kind === "parent" ? "parents" : "students";
      const requestedChannel = resendChannel || invitation?.activationChannel || "email";
      const response = await fetch(`/api/profiles/${path}/${encodeURIComponent(profileId)}?action=reissue&activationChannel=${requestedChannel}`, {
        method: "POST",
        headers: { "x-csrf-token": csrfToken },
      });
      const result = (await response.json()) as {
        error?: string;
        activationChannel?: "email" | "phone";
        emailDelivery?: { status: string };
        phoneDelivery?: PhoneVerificationDelivery;
      };
      if (!response.ok) throw new Error(result.error ?? "Invitation could not be reissued.");
      const deliveryChannel = result.activationChannel ?? invitation?.activationChannel ?? "email";
      setMessage(deliveryChannel === "phone"
        ? result.phoneDelivery
          ? phoneDeliveryGuidance(result.phoneDelivery) + " The previous activation code no longer works."
          : "Phone activation was created, but text submission could not be confirmed."
        : result.emailDelivery?.status === "failed"
          ? "A fresh invitation was created, but email delivery failed. Review SMTP configuration before retrying."
          : "A fresh invitation was submitted for email delivery. The previous link no longer works.");
      onReissued();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Invitation could not be reissued.");
    } finally {
      setPending(false);
    }
  }

  async function activateStudentContact() {
    if (activationChannel === "email" && !email.trim()) {
      setMessage("");
      setError("Enter the student's email address to start email activation.");
      return;
    }
    setPending(true);
    setError("");
    setMessage("");
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Request verification failed.");
      const { csrfToken } = (await csrfResponse.json()) as { csrfToken?: string };
      if (!csrfToken) throw new Error("Request verification failed.");
      const response = await fetch(`/api/profiles/students/${encodeURIComponent(profileId)}?action=activate-${activationChannel}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify(activationChannel === "email"
          ? { email: email.trim() }
          : { phoneNumber: phoneNumber.trim() }),
      });
      const result = (await response.json()) as {
        error?: string;
        invitation?: {
          emailDelivery?: { status?: string };
          phoneDelivery?: PhoneVerificationDelivery;
        };
      };
      if (!response.ok) throw new Error(result.error ?? "Student activation could not be started.");
      setMessage(activationChannel === "phone"
        ? result.invitation?.phoneDelivery
          ? phoneDeliveryGuidance(result.invitation.phoneDelivery)
          : "Student activation was created, but text submission could not be confirmed."
        : result.invitation?.emailDelivery?.status === "smtp_accepted"
          ? "Email was submitted. The student must verify the contact and create a password."
          : "Student activation was created, but email delivery is pending or unavailable. Review the activation status before proceeding.");
      onReissued();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Student activation could not be started.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-label={`${kind} activation status`}>
      <h2 className="text-lg font-semibold text-slate-900">Account activation</h2>
      {noLogin ? (
        <>
          <p className="mt-2 text-sm text-slate-600">This student has an operational profile without a self-service account. A manager can explicitly start email or phone activation below.</p>
        </>
      ) : (
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-slate-500">Email</dt><dd className="font-medium text-slate-900">{accountEmail ?? "Not available"}</dd></div>
          <div><dt className="text-slate-500">Account</dt><dd className="font-medium text-slate-900">{accountStatus?.replaceAll("_", " ")}</dd></div>
          <div><dt className="text-slate-500">Contact verified</dt><dd className="font-medium text-slate-900">{contactVerified ? "Yes" : "No"}</dd></div>
          <div><dt className="text-slate-500">Invitation</dt><dd className="font-medium text-slate-900">{invitation?.status ?? "None"}</dd></div>
          {invitation?.activationChannel ? <div><dt className="text-slate-500">Activation channel</dt><dd className="font-medium text-slate-900">{invitation.activationChannel}</dd></div> : null}
          {invitation ? <div><dt className="text-slate-500">Expires</dt><dd className="font-medium text-slate-900">{new Date(invitation.expiresAt).toLocaleString()}</dd></div> : null}
          {invitation?.emailDelivery ? <div><dt className="text-slate-500">Email delivery</dt><dd className="font-medium text-slate-900">{invitation.emailDelivery.status.replaceAll("_", " ")}</dd></div> : null}
          {invitation?.phoneDelivery ? <>
            <div><dt className="text-slate-500">Phone delivery</dt><dd className="font-medium text-slate-900">{phoneDeliveryLabel(invitation.phoneDelivery)}</dd></div>
            <div><dt className="text-slate-500">Code status</dt><dd className="font-medium text-slate-900">{invitation.phoneDelivery.status.replaceAll("_", " ")}</dd></div>
          </> : null}
        </dl>
      )}
      {invitation?.phoneDelivery && !contactVerified ? <p className="mt-3 text-sm text-slate-600">{phoneDeliveryGuidance(invitation.phoneDelivery)}</p> : null}
      {canExplicitlyActivateStudent ? (
        <div className="mt-4 space-y-3 rounded-xl border border-slate-200 p-4">
          <p className="text-sm text-slate-600">Optional contacts stay reserved until a manager explicitly starts verification. A phone number can be left blank to use the number reserved on the profile.</p>
          <label className="block text-sm font-medium text-slate-700">
            Activation contact
            <select
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              onChange={(event) => setActivationChannel(event.target.value as "email" | "phone")}
              value={activationChannel}
            >
              <option value="email">Email</option>
              <option value="phone">Phone text message</option>
            </select>
          </label>
          {activationChannel === "email" ? (
            <label className="block text-sm font-medium text-slate-700">
              Student email
              <input
                autoComplete="email"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
              <span className="mt-1 block font-normal text-slate-500">If an email was reserved during onboarding, enter that same address.</span>
            </label>
          ) : (
            <label className="block text-sm font-medium text-slate-700">
              Student phone number
              <input
                autoComplete="tel"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                inputMode="tel"
                onChange={(event) => setPhoneNumber(event.target.value)}
                placeholder="Use reserved number or enter +447700900000"
                type="tel"
                value={phoneNumber}
              />
            </label>
          )}
          <button className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={pending} onClick={() => void activateStudentContact()} type="button">
            {pending ? "Starting…" : `Activate ${activationChannel} access`}
          </button>
        </div>
      ) : null}
      {canReissueProfileInvitation(accountStatus, canManage) ? (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {accountStatus === "pending_activation" ? (
            <label className="text-sm font-medium text-slate-700">
              Resend through
              <select
                className="mt-1 block rounded-lg border border-slate-300 px-3 py-2"
                onChange={(event) => setResendChannel(event.target.value as "email" | "phone")}
                value={resendChannel || invitation?.activationChannel || "email"}
              >
                <option value="email">Email</option>
                <option value="phone">Phone text message</option>
              </select>
            </label>
          ) : null}
          <button className="self-end rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={pending} onClick={reissue} type="button">
            {pending ? "Reissuing…" : (resendChannel || invitation?.activationChannel) === "phone" ? "Resend activation text" : "Reissue activation email"}
          </button>
        </div>
      ) : null}
      {message ? <p className="mt-3 text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="mt-3 text-sm text-red-700" role="alert">{error}</p> : null}
    </section>
  );
}
