"use client";

import { useState } from "react";

const phoneRegions = [
  { code: "+44", label: "United Kingdom (+44)" },
  { code: "+353", label: "Ireland (+353)" },
  { code: "+1", label: "United States / Canada (+1)" },
  { code: "+234", label: "Nigeria (+234)" },
  { code: "+233", label: "Ghana (+233)" },
] as const;

export function InternationalPhoneField({
  name,
  optional = false,
  className,
  inputClassName = "min-w-0 flex-1",
  selectClassName = "max-w-44",
}: {
  name: string;
  optional?: boolean;
  className?: string;
  inputClassName?: string;
  selectClassName?: string;
}) {
  const [dialCode, setDialCode] = useState("+44");
  const [localNumber, setLocalNumber] = useState("");
  const compact = localNumber.replace(/[\s()-]/g, "");
  const normalized = compact.startsWith("+")
    ? compact
    : compact
      ? `${dialCode}${compact.replace(/^0+/, "")}`
      : "";

  return (
    <label className={className}>
      Phone number {optional ? <span className="font-normal text-slate-500">(optional)</span> : null}
      <span className="flex gap-2">
        <select
          aria-label="Phone country or region"
          className={selectClassName}
          onChange={(event) => setDialCode(event.target.value)}
          value={dialCode}
        >
          {phoneRegions.map((region) => (
            <option key={region.code} value={region.code}>{region.label}</option>
          ))}
        </select>
        <input
          aria-label="Phone number"
          className={inputClassName}
          inputMode="tel"
          onChange={(event) => setLocalNumber(event.target.value)}
          placeholder="07700 900000"
          type="tel"
          value={localNumber}
        />
      </span>
      <input name={name} type="hidden" value={normalized} />
    </label>
  );
}
