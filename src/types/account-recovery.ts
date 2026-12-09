export type AccountRecoveryRequestInput =
  | { identifier: string }
  | { email: string };

export type PasswordResetConfirmationInput = {
  token: string;
  newPassword: string;
};

export type PhonePasswordResetConfirmationInput = {
  code: string;
  newPassword: string;
};

export type EmailVerificationConfirmationInput = {
  token: string;
};

export type AccountRecoveryMessage = {
  message: string;
};

export type AccountRecoveryError = {
  error: string;
};
