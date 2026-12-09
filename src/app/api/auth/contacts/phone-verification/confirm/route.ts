import type { NextRequest } from "next/server";

import { forwardConfirmPhoneContactVerification } from "@/lib/server-contacts";

export async function POST(request: NextRequest) {
  return forwardConfirmPhoneContactVerification(request);
}
