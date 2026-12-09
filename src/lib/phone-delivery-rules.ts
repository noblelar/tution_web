import type { PhoneVerificationDelivery } from "./account-types";

type Delivery = Pick<PhoneVerificationDelivery, "status" | "deliveryStatus" | "failureCategory">;

export function phoneDeliveryLabel(delivery: Delivery): string {
  switch (delivery.deliveryStatus) {
    case "accepted": return "Accepted for sending";
    case "delivered": return "Delivered";
    case "failed": return "Delivery failed";
    case "unknown": return "Delivery outcome unknown";
    case "pending": return "Waiting for submission";
    default: return delivery.status === "failed" ? "Delivery failed" : "Delivery not confirmed";
  }
}

export function phoneDeliveryGuidance(delivery: Delivery): string {
  switch (delivery.failureCategory) {
    case "provider_not_configured": return "Text messaging is not configured. Ask an administrator to check delivery settings.";
    case "provider_authentication": return "The SMS provider rejected authentication. An administrator must check the SMS credential and permissions.";
    case "provider_insufficient_balance": return "The SMS provider account needs sufficient balance before another attempt.";
    case "rate_limited": case "provider_rate_limited": return "Wait before requesting another text.";
    case "provider_invalid_request": return "Check the phone number, sender approval and destination settings before retrying.";
    case "provider_timeout": return "The send timed out. A text may still arrive, but its code has been invalidated. Request a fresh text after the resend delay.";
    default:
      if (delivery.status === "revoked" || delivery.status === "expired") return "This code is no longer usable. Request a fresh activation text.";
      if (delivery.deliveryStatus === "accepted") return "The SMS provider accepted the text. Delivery to the phone is not yet confirmed; the contact still needs verification.";
      if (delivery.deliveryStatus === "delivered") return "The text was delivered. The recipient must enter the code to verify the contact.";
      return "Delivery could not be confirmed. Check the delivery settings before requesting a fresh text.";
  }
}
