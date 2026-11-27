"use client";

/**
 * CustomerSessionContext
 * ─────────────────────
 * Provides the signed-in customer profile to any component in the public
 * layout tree — including Header — without prop-drilling or a competing
 * authentication mechanism.
 *
 * Session source: the existing `getCustomerProfileAction` server action,
 * which reads the httpOnly session cookie set by the existing customer auth
 * system. No new auth mechanism is introduced.
 *
 * The context is refreshed:
 *   • On initial mount
 *   • After login / registration / logout (call `refreshCustomer()`)
 *   • After avatar upload / removal (call `refreshCustomer()`)
 *
 * Pattern follows cart-context.tsx: a React context with a Provider component
 * and a `useCustomerSession` consumer hook.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { getCustomerProfileAction, type CustomerProfile } from "@/app/actions/customer-auth";

interface CustomerSessionContextType {
  /** The verified, email-confirmed customer profile. Null when not signed in or loading. */
  customer: CustomerProfile | null;
  /** True during the initial session load on mount. */
  loading: boolean;
  /**
   * Re-fetch the customer profile from the server.
   * Call this after login, logout, registration, or profile updates (e.g. avatar change)
   * so the header and other consumers update instantly without a full page reload.
   */
  refreshCustomer: () => Promise<void>;
}

const CustomerSessionContext = createContext<CustomerSessionContextType | undefined>(undefined);

export function CustomerSessionProvider({ children }: { children: React.ReactNode }) {
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCustomer = useCallback(async () => {
    try {
      const profile = await getCustomerProfileAction();
      setCustomer(profile && profile.emailVerified ? profile : null);
    } catch {
      setCustomer(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getCustomerProfileAction()
      .then((profile) => {
        if (!active) return;
        setCustomer(profile && profile.emailVerified ? profile : null);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setCustomer(null);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <CustomerSessionContext.Provider value={{ customer, loading, refreshCustomer }}>
      {children}
    </CustomerSessionContext.Provider>
  );
}

/**
 * Access the customer session from any component inside the public layout.
 * Throws if used outside CustomerSessionProvider.
 */
export function useCustomerSession(): CustomerSessionContextType {
  const ctx = useContext(CustomerSessionContext);
  if (!ctx) {
    throw new Error("useCustomerSession must be used inside <CustomerSessionProvider>.");
  }
  return ctx;
}
