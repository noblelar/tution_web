import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { callProtectedBackend, verifyMutationRequest } from "@/lib/server-auth";
import { protectedJsonResponse, protectedNoContentResponse } from "@/lib/server-bff";

type BackendIdentityContact = {
  id: string;
  type: "email" | "phone";
  value: string;
  display_value: string;
  status: "pending" | "active" | "retired";
  verified_at?: string;
  is_preferred: boolean;
};

type BackendContactVerificationRequest = {
  contact_id: string;
  channel: "email" | "phone";
  challenge_id?: string;
  expires_at?: string;
  sent: boolean;
};

function mutationFailure() {
  return NextResponse.json({ error: "Request verification failed." }, { status: 403 });
}

async function readObject(request: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function mapContact(value: unknown) {
  const contact = value as BackendIdentityContact;
  return {
    id: contact.id,
    type: contact.type,
    value: contact.value,
    displayValue: contact.display_value,
    status: contact.status,
    verifiedAt: contact.verified_at,
    isPreferred: contact.is_preferred,
  };
}

export async function forwardListIdentityContacts(request: NextRequest) {
  const call = await callProtectedBackend(request, "/v1/auth/contacts", { method: "GET" });
  return protectedJsonResponse(call, (body) => {
    const contacts = (body as { contacts: BackendIdentityContact[] }).contacts;
    return { contacts: Array.isArray(contacts) ? contacts.map(mapContact) : [] };
  }, "Your contacts could not be loaded right now.");
}

export async function forwardAddIdentityContact(request: NextRequest) {
  if (!verifyMutationRequest(request)) return mutationFailure();
  const body = await readObject(request);
  const type = typeof body?.type === "string" ? body.type.trim() : "";
  const value = typeof body?.value === "string" ? body.value.trim() : "";
  if (!(type === "email" || type === "phone") || !value || value.length > 320) {
    return NextResponse.json({ error: "Provide a valid email address or phone number." }, { status: 400 });
  }
  const call = await callProtectedBackend(request, "/v1/auth/contacts", {
    method: "POST",
    body: JSON.stringify({ type, value }),
  });
  return protectedJsonResponse(call, mapContact, "Your contact could not be added right now.");
}

export async function forwardRequestIdentityContactVerification(
  request: NextRequest,
  contactID: string,
) {
  if (!verifyMutationRequest(request)) return mutationFailure();
  const call = await callProtectedBackend(
    request,
    `/v1/auth/contacts/${encodeURIComponent(contactID)}/verification`,
    { method: "POST" },
  );
  return protectedJsonResponse(call, (body) => {
    const result = body as BackendContactVerificationRequest;
    return {
      contactId: result.contact_id,
      channel: result.channel,
      challengeId: result.challenge_id,
      expiresAt: result.expires_at,
      sent: result.sent,
    };
  }, "Contact verification could not be started right now.");
}

export async function forwardConfirmPhoneContactVerification(request: NextRequest) {
  if (!verifyMutationRequest(request)) return mutationFailure();
  const body = await readObject(request);
  const challengeID = typeof body?.challengeId === "string" ? body.challengeId.trim() : "";
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!challengeID || challengeID.length > 64 || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ error: "A verification code is required." }, { status: 400 });
  }
  const call = await callProtectedBackend(request, "/v1/auth/contacts/phone-verification/confirm", {
    method: "POST",
    body: JSON.stringify({ challenge_id: challengeID, code }),
  });
  return protectedJsonResponse(call, (response) => response, "Phone verification could not be completed right now.");
}

export async function forwardRemoveIdentityContact(request: NextRequest, contactID: string) {
  if (!verifyMutationRequest(request)) return mutationFailure();
  const call = await callProtectedBackend(
    request,
    `/v1/auth/contacts/${encodeURIComponent(contactID)}`,
    { method: "DELETE" },
  );
  return protectedNoContentResponse(call, "The contact could not be removed right now.");
}
