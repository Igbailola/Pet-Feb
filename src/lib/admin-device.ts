import { userAgent } from "next/server";

export const ADMIN_MOBILE_MIN_WIDTH_PX = 768;

export const ADMIN_MOBILE_RESTRICTED_MESSAGE =
  "Pet-Feb Admin Portal is designed for desktop and tablet devices. Please access the portal using a computer or tablet for the complete management experience.";

/**
 * Evaluates incoming HTTP headers to identify smartphone user-agents while
 * permitting desktop browsers and tablet devices (iPad, Android tablets, >=768px).
 *
 * Note: Device/UA detection is a UX device-experience policy only; authentication
 * and server-side RBAC remain enforced independently on every admin route/action.
 */
export function isMobileAdminDeviceFromHeaders(headersList: Headers): boolean {
  const uaString = headersList.get("user-agent") ?? "";
  const chMobile = headersList.get("sec-ch-ua-mobile");

  // Explicit tablet signatures always take precedence over generic mobile hints
  if (/ipad|tablet|playbook|silk/i.test(uaString)) {
    return false;
  }
  if (/android/i.test(uaString) && !/mobile/i.test(uaString)) {
    return false;
  }

  if (chMobile === "?1") {
    return true;
  }

  if (!uaString) {
    return false;
  }

  const parsed = userAgent({ headers: headersList });
  if (parsed.device.type === "tablet") {
    return false;
  }
  if (parsed.device.type === "mobile") {
    return true;
  }

  return /iphone|ipod|windows phone|iemobile|blackberry|opera mini|mobile safari/i.test(
    uaString
  );
}
