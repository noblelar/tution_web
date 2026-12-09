export type Centre = {
  id: string;
  code: string;
  name: string;
};

export type RoleGrant = {
  roleKey: string;
  assignmentScope: string;
  centreId?: string;
};

export type Invitation = {
  id: string;
  purpose?: string;
  activationChannel?: "email" | "phone";
  status: string;
  expiresAt: string;
  emailDelivery?: InvitationEmailDelivery;
  phoneDelivery?: PhoneVerificationDelivery;
};

export type PhoneVerificationDelivery = {
  deliveryStatus?: "untracked" | "pending" | "accepted" | "delivered" | "failed" | "unknown";
  status: "pending" | "sent" | "verified" | "consumed" | "expired" | "failed" | "revoked";
  challengeId?: string;
  expiresAt?: string;
  failureCategory?: string;
};

export type ManagedContact = {
  id: string;
  type: "email" | "phone";
  value: string;
  status: "reserved" | "pending" | "active" | "retired";
  verifiedAt?: string;
  preferred: boolean;
};

export type InvitationEmailDelivery = {
  status: "pending" | "smtp_accepted" | "failed" | "unavailable";
  attemptCount: number;
  lastAttemptedAt?: string;
  smtpAcceptedAt?: string;
  failedAt?: string;
  failureCategory?: string;
};

export type ManagedAccount = {
  id: string;
  organizationId: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string;
  contacts?: ManagedContact[];
  accountStatus: string;
  roles: RoleGrant[];
  centres: Centre[];
  invitation?: Invitation;
  emailVerified: boolean;
  mfaEnabled: boolean;
  pendingDeletionEligible: boolean;
  pendingDeletionReason?: string;
};

export type InvitationDelivery = {
  invitationId: string;
  activationChannel?: "email" | "phone";
  activationUrl: string;
  expiresAt: string;
};

export type AccountManagementContext = {
  centres: Centre[];
  assignableRoles: string[];
  roleCompositionRoles: string[];
  capabilities: {
    canCreateManagers: boolean;
    canDeletePendingManagers: boolean;
    canManageRoles: boolean;
    canAssignOwner: boolean;
    canAssignManager: boolean;
    canAssignTutor: boolean;
    canRemoveOwner: boolean;
    canRemoveManager: boolean;
    canRemoveTutor: boolean;
  };
  canResetMFA: boolean;
  actorUserId: string;
};

export type ProvisionAccountResult = {
  account: ManagedAccount;
  invitation: InvitationDelivery;
  emailDelivery?: InvitationEmailDelivery;
};

export type AccountLifecycleResult = {
  account: ManagedAccount;
  invitation?: InvitationDelivery;
  emailDelivery?: InvitationEmailDelivery;
};
