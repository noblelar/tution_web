const acronyms = new Set(["mfa", "smtp"]);

export function formatAddress(address: { city?: string; postalCode?: string; country?: string }) {
  return [address.city, address.postalCode, address.country].filter(Boolean).join(", ") || "Address not recorded";
}

export function formatStatusLabel(status: string) {
  return status
    .split("_")
    .map((part) => (acronyms.has(part) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(" ");
}

export function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
