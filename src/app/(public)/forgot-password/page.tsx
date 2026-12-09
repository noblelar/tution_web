import type { Metadata } from "next";

import { AccountActionRequestForm } from "@/components/auth/account-action-request-form";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = {
  title: "Reset password | Tution",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Reset your password"
      description="Reset your password by email link or verified phone code."
    >
      <p className="auth-supporting-copy">
        Enter the email address or phone number already verified on your active Tution account.
      </p>
      <AccountActionRequestForm action="password-reset" />
    </AuthShell>
  );
}
