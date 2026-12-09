import { NextRequest, NextResponse } from "next/server";

import {
  BackendUser,
  backendErrorMessage,
  callBackend,
  mapUser,
  verifyMutationRequest,
} from "@/lib/server-auth";

export async function POST(request: NextRequest) {
  if (!verifyMutationRequest(request)) {
    return NextResponse.json({ error: "Request verification failed." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Challenge, code, and password are required." }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  if (
    !input
    || typeof input.challengeId !== "string"
    || typeof input.code !== "string"
    || typeof input.password !== "string"
  ) {
    return NextResponse.json({ error: "Challenge, code, and password are required." }, { status: 400 });
  }
  const backendResponse = await callBackend(
    "/v1/auth/phone-activation/confirm",
    {
      method: "POST",
      body: JSON.stringify({
        challenge_id: input.challengeId,
        code: input.code,
        password: input.password,
      }),
    },
    request,
  );
  if (!backendResponse.ok) {
    const status = [400, 401, 429].includes(backendResponse.status) ? backendResponse.status : 503;
    return NextResponse.json(
      { error: await backendErrorMessage(backendResponse, "Phone activation is temporarily unavailable.") },
      { status },
    );
  }
  const user = (await backendResponse.json()) as BackendUser;
  const response = NextResponse.json({ user: mapUser(user) });
  response.headers.set("cache-control", "no-store");
  return response;
}
