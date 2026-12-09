"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

import { csrfMutation } from "@/lib/client-auth";
import type {
  AccountRecoveryError,
  AccountRecoveryMessage,
} from "@/types/account-recovery";

type AccountActionRequestFormProps = {
  action: "password-reset" | "email-verification";
};

const content = {
  "password-reset": {
    endpoint: "/api/auth/password-reset/request",
    button: "Continue with email or phone",
    pending: "Requesting…",
    fallback: "Password recovery is temporarily unavailable.",
  },
  "email-verification": {
    endpoint: "/api/auth/email-verification/request",
    button: "Email me a verification link",
    pending: "Requesting…",
    fallback: "Email verification is temporarily unavailable.",
  },
} as const;

export function AccountActionRequestForm({ action }: AccountActionRequestFormProps) {
  const copy = content[action];
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [recoveryChannel, setRecoveryChannel] = useState<"email" | "phone" | null>(null);
  const [resetComplete, setResetComplete] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const enteredValue = String(
      form.get(action === "password-reset" ? "identifier" : "email") ?? "",
    ).trim();

    try {
      const response = await csrfMutation(copy.endpoint, {
        [action === "password-reset" ? "identifier" : "email"]: enteredValue,
      });
      const result = (await response.json().catch(() => ({}))) as Partial<
        AccountRecoveryMessage & AccountRecoveryError
      >;
      if (!response.ok) {
        setError(result.error ?? copy.fallback);
        return;
      }
      setMessage(
        result.message ?? "If an eligible account exists, recovery instructions will be sent.",
      );
      if (action === "password-reset") {
        setRecoveryChannel(enteredValue.includes("@") ? "email" : "phone");
      }
    } catch {
      setError(copy.fallback);
    } finally {
      setPending(false);
    }
  }

  async function submitPhoneReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("newPassword") ?? "");
    if (newPassword !== String(form.get("confirmation") ?? "")) {
      setError("The passwords do not match.");
      setPending(false);
      return;
    }
    try {
      const response = await csrfMutation("/api/auth/password-reset/confirm-phone", {
        code: String(form.get("code") ?? "").trim(),
        newPassword,
      });
      const result = (await response.json().catch(() => ({}))) as Partial<
        AccountRecoveryMessage & AccountRecoveryError
      >;
      if (!response.ok) {
        setError(result.error ?? "Password reset is temporarily unavailable.");
        return;
      }
      setResetComplete(true);
    } catch {
      setError("Password reset is temporarily unavailable.");
    } finally {
      setPending(false);
    }
  }

  if (resetComplete) {
    return (
      <div className="activation-complete" role="status">
        <h2>Password updated</h2>
        <p>All existing sessions have been signed out. Sign in with your new password.</p>
        <Link className="primary-link" href="/login">Continue to sign in</Link>
      </div>
    );
  }

  if (message) {
    if (action === "password-reset" && recoveryChannel === "phone") {
      return (
        <form className="login-form auth-form" onSubmit={submitPhoneReset}>
          <div className="activation-complete" role="status">
            <h2>Check your verified contact</h2>
            <p>{message}</p>
            <p className="field-hint">
              If an eligible account exists and text delivery is available, a six-digit code will arrive. The same form is shown either way.
            </p>
          </div>
          <label htmlFor="phone-reset-code">Text message code</label>
          <input
            id="phone-reset-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            minLength={6}
            maxLength={6}
            pattern="[0-9]{6}"
            required
          />
          <label htmlFor="phone-reset-password">New password</label>
          <input
            id="phone-reset-password"
            name="newPassword"
            type="password"
            minLength={15}
            maxLength={128}
            autoComplete="new-password"
            required
          />
          <label htmlFor="phone-reset-confirmation">Confirm new password</label>
          <input
            id="phone-reset-confirmation"
            name="confirmation"
            type="password"
            minLength={15}
            maxLength={128}
            autoComplete="new-password"
            required
          />
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <button className="primary-button" disabled={pending} type="submit">
            {pending ? "Updating…" : "Set new password"}
          </button>
          <Link className="secondary-link" href="/login">
            Back to sign in
          </Link>
        </form>
      );
    }
    return (
      <div className="activation-complete" role="status">
        <h2>Check your email</h2>
        <p>{message}</p>
        <p className="field-hint">
          Delivery can take a few minutes. Only the newest link will work.
        </p>
        <Link className="primary-link" href="/login">Return to sign in</Link>
      </div>
    );
  }

  return (
    <form className="login-form auth-form" onSubmit={submit}>
      <label htmlFor={`${action}-email`}>
        {action === "password-reset" ? "Email address or phone number" : "Email address"}
      </label>
      <input
        id={`${action}-email`}
        name={action === "password-reset" ? "identifier" : "email"}
        type={action === "password-reset" ? "text" : "email"}
        autoComplete={action === "password-reset" ? "username" : "email"}
        maxLength={320}
        required
      />
      <p className="field-hint">
        For privacy, the response is the same whether or not an eligible account exists.
      </p>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <button className="primary-button" disabled={pending} type="submit">
        {pending ? copy.pending : copy.button}
      </button>
      <Link className="secondary-link" href="/login">Back to sign in</Link>
    </form>
  );
}
