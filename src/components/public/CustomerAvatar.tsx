"use client";

/**
 * CustomerAvatar
 * ──────────────
 * Presentational component that displays a customer's profile photo (or a
 * default user icon) in the navigation bar.
 *
 * Design decisions
 * • Uses static Tailwind classes (no dynamic w-${size} strings) so all
 *   required class names are present in the production build.
 * • No upload UI — upload/replace/remove is handled inside the account page.
 * • Renders a signed URL that is fetched once per mount via the server action.
 * • Handles expired/failed URLs by falling back to the default icon.
 * • Never exposes the storage path or service-role credentials to the DOM.
 */

import React, { useEffect, useState } from "react";
import { User } from "lucide-react";
import { getCustomerAvatarSignedUrlAction } from "@/app/actions/customer-avatar";
import type { CustomerProfile } from "@/app/actions/customer-auth";

interface CustomerAvatarProps {
  /** The signed-in customer profile from CustomerSessionContext. */
  customer: CustomerProfile;
  /**
   * Visual size variant.
   * "sm" = 40×40 px (mobile nav)
   * "md" = 44×44 px (desktop nav, default)
   */
  size?: "sm" | "md";
  className?: string;
}

export function CustomerAvatar({ customer, size = "md", className = "" }: CustomerAvatarProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  // Dimension classes — static only, no interpolation
  const sizeClasses = size === "sm" ? "w-10 h-10" : "w-11 h-11 xl:w-12 xl:h-12";
  const iconSizeClasses = size === "sm" ? "w-4 h-4" : "w-5 h-5";

  useEffect(() => {
    let active = true;
    if (!customer.avatarPath) {
      Promise.resolve().then(() => { if (active) { setSignedUrl(null); setImgError(false); } });
      return () => { active = false; };
    }
    getCustomerAvatarSignedUrlAction()
      .then((url) => {
        if (active) { setSignedUrl(url); setImgError(false); }
      })
      .catch(() => {
        if (active) setSignedUrl(null);
      });
    return () => {
      active = false;
    };
  }, [customer.avatarPath, customer.id]);

  const showImage = signedUrl && !imgError;

  return (
    <div
      className={`${sizeClasses} rounded-full overflow-hidden flex items-center justify-center bg-[#F2F7EC] border border-[#D6E7C4] shrink-0 ${className}`}
      aria-label={`${customer.fullName || "Customer"} profile photo`}
    >
      {showImage ? (
        <img
          src={signedUrl}
          alt={customer.fullName || "Customer avatar"}
          className="w-full h-full object-cover"
          onError={() => setImgError(true)}
        />
      ) : (
        <User className={`${iconSizeClasses} text-[#3F6B1A]`} aria-hidden="true" />
      )}
    </div>
  );
}
