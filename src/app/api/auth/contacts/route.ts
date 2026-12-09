import type { NextRequest } from "next/server";

import {
  forwardAddIdentityContact,
  forwardListIdentityContacts,
} from "@/lib/server-contacts";

export async function GET(request: NextRequest) {
  return forwardListIdentityContacts(request);
}

export async function POST(request: NextRequest) {
  return forwardAddIdentityContact(request);
}
