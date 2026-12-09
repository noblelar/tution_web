export type IdentityContact = {
  id: string;
  type: "email" | "phone";
  value: string;
  displayValue: string;
  status: "pending" | "active" | "retired";
  verifiedAt?: string;
  isPreferred: boolean;
};

export type ContactVerificationRequest = {
  contactId: string;
  channel: "email" | "phone";
  challengeId?: string;
  expiresAt?: string;
  sent: boolean;
};
