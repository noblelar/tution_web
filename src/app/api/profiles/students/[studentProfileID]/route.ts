import { NextRequest, NextResponse } from "next/server";

import { callProtectedBackend, verifyMutationRequest } from "@/lib/server-auth";
import { protectedJsonResponse } from "@/lib/server-bff";
import { BackendStudentProfile, BackendStudentSelfProfile, BackendTutorInvitation, mapStudentProfile, mapStudentSelfProfile, mapTutorInvitation } from "@/lib/server-profiles";

type RouteContext = {
  params: Promise<{ studentProfileID: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { studentProfileID } = await context.params;
  const call = await callProtectedBackend(
    request,
    `/v1/profiles/students/${encodeURIComponent(studentProfileID)}`,
    { method: "GET" },
  );
  return protectedJsonResponse(
    call,
    (body) => studentProfileID === "me"
      ? mapStudentSelfProfile(body as BackendStudentSelfProfile)
      : mapStudentProfile(body as BackendStudentProfile),
    studentProfileID === "me" ? "Your student profile could not be loaded." : "Student profile could not be loaded.",
  );
}

export async function POST(request: NextRequest, context: RouteContext) {
  if (!verifyMutationRequest(request)) return NextResponse.json({ error: "Request verification failed." }, { status: 403 });
  const { studentProfileID } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(studentProfileID)) return NextResponse.json({ error: "Student profile is invalid." }, { status: 400 });
  const action = request.nextUrl.searchParams.get("action");
  if (action === "reissue") {
    const activationChannel = request.nextUrl.searchParams.get("activationChannel");
    const query = activationChannel ? `?activation_channel=${encodeURIComponent(activationChannel)}` : "";
    const call = await callProtectedBackend(request, `/v1/profiles/students/${encodeURIComponent(studentProfileID)}/invitation/reissue${query}`, { method: "POST" });
    return protectedJsonResponse(call, (body) => mapTutorInvitation(body as BackendTutorInvitation));
  }
  if (action === "activate-email") {
    let input: Record<string, unknown> = {};
    try {
      input = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Email activation details are invalid." }, { status: 400 });
    }
    const email = typeof input.email === "string" ? input.email.trim() : "";
    const call = await callProtectedBackend(
      request,
      `/v1/profiles/students/${encodeURIComponent(studentProfileID)}/activation/email`,
      { method: "POST", body: JSON.stringify({ email }) },
    );
    return protectedJsonResponse(call, (body) => mapStudentProfile(body as BackendStudentProfile));
  }
  if (action === "activate-phone") {
    let input: Record<string, unknown> = {};
    try {
      input = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Phone activation details are invalid." }, { status: 400 });
    }
    const phoneNumber = typeof input.phoneNumber === "string" ? input.phoneNumber.trim() : "";
    const call = await callProtectedBackend(
      request,
      `/v1/profiles/students/${encodeURIComponent(studentProfileID)}/activation/phone`,
      { method: "POST", body: JSON.stringify({ phone_number: phoneNumber || undefined }) },
    );
    return protectedJsonResponse(call, (body) => mapStudentProfile(body as BackendStudentProfile));
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 404 });
}
