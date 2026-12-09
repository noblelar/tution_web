import Link from "next/link";

import { ActivationForm } from "./activation-form";
import { AuthShell } from "@/components/auth/auth-shell";

type ActivationPageProps = {
  searchParams: Promise<{ token?: string | string[]; challenge?: string | string[] }>;
};

export default async function ActivationPage({ searchParams }: ActivationPageProps) {
  const values = await searchParams;
  const token = typeof values.token === "string" ? values.token : "";
  const challenge = typeof values.challenge === "string" ? values.challenge : "";
  return (
    <AuthShell
      eyebrow="Invited access"
      title="Activate your Tution account"
      description="Accept your invitation and choose a private password before entering the Tution portal."
    >
      {token || challenge ? (
        <>
          <p className="auth-supporting-copy">
            {challenge
              ? "Enter the code from your text message and choose a private password."
              : "Choose a private password to accept your one-time invitation."}
          </p>
          <ActivationForm challengeId={challenge || undefined} token={token || undefined} />
        </>
      ) : (
        <div className="activation-complete">
          <p>This activation link is incomplete. Ask your Tution manager for a new invitation or text message.</p>
          <Link className="primary-link" href="/login">Go to sign in</Link>
        </div>
      )}
    </AuthShell>
  );
}
