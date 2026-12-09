"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { csrfMutation } from "@/lib/client-auth";
import type { ContactVerificationRequest, IdentityContact } from "@/types/identity-contact";

type ContactsResponse = { contacts?: IdentityContact[]; error?: string };

const phoneRegions = [
  { code: "+44", label: "United Kingdom (+44)" },
  { code: "+353", label: "Ireland (+353)" },
  { code: "+1", label: "United States / Canada (+1)" },
  { code: "+234", label: "Nigeria (+234)" },
  { code: "+233", label: "Ghana (+233)" },
] as const;

export function ContactSettings() {
  const [contacts, setContacts] = useState<IdentityContact[]>([]);
  const [contactType, setContactType] = useState<"email" | "phone">("email");
  const [contactValue, setContactValue] = useState("");
  const [phoneDialCode, setPhoneDialCode] = useState("+44");
  const [phoneChallenge, setPhoneChallenge] = useState<ContactVerificationRequest | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadContacts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/contacts", { cache: "no-store" });
      const result = (await response.json().catch(() => ({}))) as ContactsResponse;
      if (!response.ok) throw new Error(result.error ?? "Your contacts could not be loaded.");
      setContacts(result.contacts ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Your contacts could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void loadContacts(), 0);
    return () => window.clearTimeout(timeout);
  }, [loadContacts]);

  async function requestVerification(contact: IdentityContact) {
    setBusy(true);
    setError("");
    setMessage("");
    setPhoneChallenge(null);
    setVerificationCode("");
    try {
      const response = await csrfMutation(`/api/auth/contacts/${encodeURIComponent(contact.id)}/verification`, {});
      const result = (await response.json().catch(() => ({}))) as ContactVerificationRequest & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Contact verification could not be started.");
      if (result.channel === "phone" && result.challengeId) {
        setPhoneChallenge(result);
        setMessage(`A verification text for ${contact.displayValue} was accepted for sending. Enter the six-digit code when it arrives.`);
      } else {
        setMessage(`A verification link was sent to ${contact.displayValue}. Your existing verified contacts remain active until you confirm it.`);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Contact verification could not be started.");
    } finally {
      setBusy(false);
    }
  }

  async function addContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    setPhoneChallenge(null);
    try {
      const compactPhone = contactValue.replace(/[\s()-]/g, "");
      const phoneValue = compactPhone.startsWith("+")
        ? compactPhone
        : compactPhone.startsWith("00")
          ? `+${compactPhone.slice(2)}`
          : compactPhone
            ? `${phoneDialCode}${compactPhone.replace(/^0+/, "")}`
            : "";
      const value = contactType === "phone" ? phoneValue : contactValue.trim();
      const response = await csrfMutation("/api/auth/contacts", { type: contactType, value });
      const result = (await response.json().catch(() => ({}))) as IdentityContact & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Contact could not be added.");
      setContactValue("");
      await loadContacts();
      await requestVerification(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Contact could not be added.");
      setBusy(false);
    }
  }

  async function confirmPhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!phoneChallenge?.challengeId) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await csrfMutation("/api/auth/contacts/phone-verification/confirm", {
        challengeId: phoneChallenge.challengeId,
        code: verificationCode.trim(),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Phone verification could not be completed.");
      setPhoneChallenge(null);
      setVerificationCode("");
      setMessage("Phone number verified. It can now be used to sign in.");
      await loadContacts();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Phone verification could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function removeContact(contact: IdentityContact) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await csrfMutation(`/api/auth/contacts/${encodeURIComponent(contact.id)}/remove`, {});
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Contact could not be removed.");
      if (phoneChallenge?.contactId === contact.id) setPhoneChallenge(null);
      setMessage(`${contact.type === "email" ? "Email address" : "Phone number"} removed.`);
      await loadContacts();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Contact could not be removed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="contact-settings-title">
      <div className="max-w-3xl">
        <h2 className="text-lg font-bold text-slate-950" id="contact-settings-title">Sign-in contacts</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Verified email addresses and phone numbers can each be used with your password. Email is preferred when verified; a new contact stays pending until you confirm it.
        </p>
      </div>

      {error ? <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p> : null}
      {message ? <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{message}</p> : null}

      {loading ? <p className="mt-5 text-sm text-slate-500" aria-live="polite">Loading contacts…</p> : (
        <ul className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {contacts.length === 0 ? <li className="p-4 text-sm text-slate-500">No sign-in contacts are recorded yet.</li> : contacts.map((contact) => (
            <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" key={contact.id}>
              <div className="min-w-0">
                <p className="break-all font-semibold text-slate-900">{contact.displayValue}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {contact.type === "email" ? "Email" : "Phone"} · {contact.status === "active" ? "Verified" : "Awaiting verification"}
                  {contact.isPreferred ? " · Preferred contact" : ""}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {contact.status === "pending" ? (
                  <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50" disabled={busy} onClick={() => void requestVerification(contact)} type="button">Request verification</button>
                ) : null}
                <button className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50" disabled={busy} onClick={() => void removeContact(contact)} type="button">Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form className="mt-6 grid gap-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto] sm:items-end" onSubmit={(event) => void addContact(event)}>
        <label className="block text-sm font-semibold text-slate-700">
          Contact type
          <select className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900" onChange={(event) => setContactType(event.target.value as "email" | "phone")} value={contactType}>
            <option value="email">Email</option>
            <option value="phone">Phone</option>
          </select>
        </label>
        {contactType === "email" ? (
          <label className="block min-w-0 text-sm font-semibold text-slate-700">
            Email address
            <input
              autoComplete="email"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              onChange={(event) => setContactValue(event.target.value)}
              placeholder="name@example.com"
              required
              type="email"
              value={contactValue}
            />
          </label>
        ) : (
          <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
            <label className="block min-w-0 text-sm font-semibold text-slate-700">
              Country or region
              <select className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900" onChange={(event) => setPhoneDialCode(event.target.value)} value={phoneDialCode}>
                {phoneRegions.map((region) => <option key={region.code} value={region.code}>{region.label}</option>)}
              </select>
            </label>
            <label className="block min-w-0 text-sm font-semibold text-slate-700">
              Phone number
              <input
                autoComplete="tel-national"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                onChange={(event) => setContactValue(event.target.value)}
                placeholder="07700 900000"
                required
                type="tel"
                value={contactValue}
              />
            </label>
          </div>
        )}
        <button className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={busy} type="submit">{busy ? "Working…" : "Add contact"}</button>
      </form>

      {phoneChallenge ? (
        <form className="mt-5 rounded-xl border border-orange-200 bg-orange-50 p-4" onSubmit={(event) => void confirmPhone(event)}>
          <label className="block text-sm font-semibold text-slate-800" htmlFor="contact-phone-verification-code">Enter the text message code</label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              autoComplete="one-time-code"
              className="w-48 rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono tracking-widest text-slate-950"
              id="contact-phone-verification-code"
              inputMode="numeric"
              maxLength={6}
              onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, ""))}
              pattern="[0-9]{6}"
              required
              type="text"
              value={verificationCode}
            />
            <button className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60" disabled={busy} type="submit">{busy ? "Verifying…" : "Verify phone"}</button>
          </div>
          {phoneChallenge.expiresAt ? <p className="mt-2 text-xs text-slate-600">This code expires {new Date(phoneChallenge.expiresAt).toLocaleString()}.</p> : null}
        </form>
      ) : null}
    </section>
  );
}
