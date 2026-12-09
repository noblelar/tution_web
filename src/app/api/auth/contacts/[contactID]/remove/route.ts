import type { NextRequest } from "next/server";

import { forwardRemoveIdentityContact } from "@/lib/server-contacts";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ contactID: string }> },
) {
  const { contactID } = await context.params;
  return forwardRemoveIdentityContact(request, contactID);
}
