import assert from "node:assert/strict";
import { test } from "node:test";
import { phoneDeliveryGuidance, phoneDeliveryLabel } from "./phone-delivery-rules";

test("SMS acceptance is displayed separately from contact verification", () => {
  assert.equal(phoneDeliveryLabel({ status: "sent", deliveryStatus: "accepted" }), "Accepted for sending");
  assert.match(phoneDeliveryGuidance({ status: "sent", deliveryStatus: "accepted" }), /not yet confirmed/);
  assert.equal(phoneDeliveryLabel({ status: "verified", deliveryStatus: "accepted" }), "Accepted for sending");
});

test("SMS failures and retired codes provide actionable safe guidance", () => {
  assert.match(phoneDeliveryGuidance({ status: "failed", failureCategory: "provider_authentication" }), /credential and permissions/);
  assert.match(phoneDeliveryGuidance({ status: "failed", deliveryStatus: "unknown", failureCategory: "provider_timeout" }), /invalidated/);
  assert.match(phoneDeliveryGuidance({ status: "revoked", deliveryStatus: "accepted" }), /no longer usable/);
  assert.equal(phoneDeliveryLabel({ status: "failed" }), "Delivery failed");
});
