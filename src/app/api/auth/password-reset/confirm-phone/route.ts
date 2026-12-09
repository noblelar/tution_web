import type { NextRequest } from "next/server";

import { forwardPhonePasswordResetConfirmation } from "@/lib/server-account-recovery";

export async function POST(request: NextRequest) {
  return forwardPhonePasswordResetConfirmation(request);
}
