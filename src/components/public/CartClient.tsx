"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BannerPicture } from "@/components/public/BannerPicture";
import { PublicStockBadge } from "@/components/public/PublicStockBadge";
import { ResponsiveMediaImage } from "@/components/shared/ResponsiveMediaImage";
import type { ResolvedPublicBanner } from "@/services/banners/types";
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Lock,
  HardHat,
  CreditCard,
  ChevronDown,
  Check,
  AlertCircle,
  RefreshCw,
  MessageCircle,
  Info,
} from "lucide-react";
import { getLiveCartSnapshot, useCart } from "@/lib/cart-context";
import { formatNaira } from "@/lib/public-types";
import { trackEvent } from "@/lib/analytics";
import { revalidatePublicCartAction } from "@/app/actions/cart";
import {
  BULK_ORDER_WHATSAPP_URL,
  MAX_CART_QUANTITY,
  MIN_CART_QUANTITY,
  computeCartFingerprint,
  confirmDisplayedPriceChanges,
  evaluateCartRevalidation,
  getUnconfirmedPriceChanges,
  hasCartSnapshotChanged,
  mergePendingPriceChanges,
  sanitizeCartQuantity,
  type CartPriceChange,
  type RevalidatedCartProduct,
  type UnavailableCartItem,
} from "@/lib/cart-validation";

const DELIVERY_OPTIONS = [
  {
    id: "lagos",
    label: "Lagos Hub (Free pickup or ₦25,000 Express Doorstep Delivery)",
    fee: 25000,
    name: "Lagos Hub Express",
  },
  {
    id: "abuja",
    label: "Abuja Hub (Free pickup or ₦35,000 Express Doorstep Delivery)",
    fee: 35000,
    name: "Abuja Hub Express",
  },
  {
    id: "ph",
    label: "Port Harcourt Central (₦45,000 Freight Dispatch)",
    fee: 45000,
    name: "Port Harcourt Freight",
  },
  {
    id: "pickup",
    label: "Central Engineering Warehouse (Free Self-Pickup)",
    fee: 0,
    name: "Warehouse Depot Pickup",
  },
];

export function CartClient({ heroBanner }: { heroBanner: ResolvedPublicBanner }) {
  const router = useRouter();
  const {
    items,
    removeItem,
    updateQuantity,
    syncItemsFromCatalog,
    itemCount,
    subtotal,
    vat,
    isHydrated,
  } = useCart();

  const [selectedDelivery, setSelectedDelivery] = useState(DELIVERY_OPTIONS[0]);
  const [includeInstallation, setIncludeInstallation] = useState(true);

  // Live revalidation & version-bound price confirmation state
  const [validatedIdsKey, setValidatedIdsKey] = useState<string | null>(null);
  const [isManualValidating, setIsManualValidating] = useState(false);
  const [isProceedingToCheckout, setIsProceedingToCheckout] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [itemStatuses, setItemStatuses] = useState<
    Record<string, RevalidatedCartProduct>
  >({});
  const [unavailableItems, setUnavailableItems] = useState<UnavailableCartItem[]>([]);
  const [pendingPriceChanges, setPendingPriceChanges] = useState<CartPriceChange[]>([]);
  const [acknowledgedPriceKoboById, setAcknowledgedPriceKoboById] = useState<
    Record<string, number>
  >({});
  const [checkoutGateMessage, setCheckoutGateMessage] = useState<string | null>(null);

  const itemsRef = useRef(items);
  const pendingPriceChangesRef = useRef(pendingPriceChanges);
  const acknowledgedKoboRef = useRef(acknowledgedPriceKoboById);
  const validationInFlightRef = useRef(false);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    pendingPriceChangesRef.current = pendingPriceChanges;
  }, [pendingPriceChanges]);

  useEffect(() => {
    acknowledgedKoboRef.current = acknowledgedPriceKoboById;
  }, [acknowledgedPriceKoboById]);

  const currentIdsKey = useMemo(
    () =>
      items
        .map((i) => i.id)
        .slice()
        .sort()
        .join(","),
    [items]
  );

  const unconfirmedPriceChanges = useMemo(
    () =>
      getUnconfirmedPriceChanges(
        pendingPriceChanges,
        acknowledgedPriceKoboById,
        items
      ),
    [pendingPriceChanges, acknowledgedPriceKoboById, items]
  );
  const hasUnconfirmedPriceChanges = unconfirmedPriceChanges.length > 0;

  const isInitialValidating =
    isHydrated && items.length > 0 && validatedIdsKey !== currentIdsKey;
  const isValidating =
    isInitialValidating || isManualValidating || isProceedingToCheckout;

  const INSTALLATION_FEE = 120000;
  const installationTotal = includeInstallation ? INSTALLATION_FEE : 0;
  const finalPayable = subtotal + vat + selectedDelivery.fee + installationTotal;
  const weeklyInstallment = Math.round((subtotal * 0.7) / 52);

  // Sync choices to localStorage for Checkout page pickup
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          "petfeb_cart_preferences",
          JSON.stringify({
            deliveryLocation: selectedDelivery.id,
            deliveryFee: selectedDelivery.fee,
            deliveryName: selectedDelivery.name,
            includeInstallation,
            installationFee: installationTotal,
          })
        );
      } catch {
        // Ignore storage quotas or restrictions
      }
    }
  }, [selectedDelivery, includeInstallation, installationTotal]);

  const handleConfirmUpdatedPrices = useCallback(() => {
    const displayed = getUnconfirmedPriceChanges(
      pendingPriceChangesRef.current,
      acknowledgedKoboRef.current,
      itemsRef.current
    );
    if (displayed.length === 0) return;

    const { nextPending, nextAcknowledgedKoboById } =
      confirmDisplayedPriceChanges(
        pendingPriceChangesRef.current,
        acknowledgedKoboRef.current,
        displayed
      );
    pendingPriceChangesRef.current = nextPending;
    acknowledgedKoboRef.current = nextAcknowledgedKoboById;
    setPendingPriceChanges(nextPending);
    setAcknowledgedPriceKoboById(nextAcknowledgedKoboById);
    setCheckoutGateMessage(null);
  }, []);

  // Live cart revalidation whenever the set of cart product IDs loads or changes
  useEffect(() => {
    if (!isHydrated || !currentIdsKey) {
      return;
    }

    let cancelled = false;
    (async () => {
      const snapshot = getLiveCartSnapshot();
      const startIdsKey = snapshot
        .map((i) => i.id)
        .slice()
        .sort()
        .join(",");
      if (!startIdsKey) return;

      const res = await revalidatePublicCartAction(snapshot.map((item) => item.id));
      if (cancelled) return;

      const liveAfter = getLiveCartSnapshot();
      const afterIdsKey = liveAfter
        .map((i) => i.id)
        .slice()
        .sort()
        .join(",");
      if (afterIdsKey !== startIdsKey) {
        // Cart item set changed mid-flight; newer effect invocation will handle it
        return;
      }

      const summary = evaluateCartRevalidation(snapshot, res);
      if (Object.keys(summary.catalogSyncUpdates).length > 0) {
        syncItemsFromCatalog(summary.catalogSyncUpdates);
      }

      const nextPending = mergePendingPriceChanges(
        pendingPriceChangesRef.current,
        summary.priceChanges,
        liveAfter
      );
      pendingPriceChangesRef.current = nextPending;
      setPendingPriceChanges(nextPending);

      setValidationError(summary.validationError);
      setItemStatuses(summary.itemStatuses);
      setUnavailableItems(summary.unavailableItems);
      setCheckoutGateMessage(null);
      setValidatedIdsKey(startIdsKey);
    })();

    return () => {
      cancelled = true;
    };
  }, [isHydrated, currentIdsKey, syncItemsFromCatalog]);

  const handleRetryValidation = useCallback(async () => {
    if (validationInFlightRef.current) return;
    const snapshot = getLiveCartSnapshot();
    if (snapshot.length === 0) return;

    const startFingerprint = computeCartFingerprint(snapshot);
    const keyAtStart = snapshot
      .map((i) => i.id)
      .slice()
      .sort()
      .join(",");

    validationInFlightRef.current = true;
    setIsManualValidating(true);
    setCheckoutGateMessage(null);

    try {
      const res = await revalidatePublicCartAction(snapshot.map((i) => i.id));
      const liveAfter = getLiveCartSnapshot();
      if (hasCartSnapshotChanged(startFingerprint, liveAfter)) {
        setCheckoutGateMessage(
          "Your cart contents changed during verification. Please review your updated cart and retry."
        );
        setValidatedIdsKey(null);
        return;
      }

      const summary = evaluateCartRevalidation(snapshot, res);

      if (Object.keys(summary.catalogSyncUpdates).length > 0) {
        syncItemsFromCatalog(summary.catalogSyncUpdates);
      }

      const nextPending = mergePendingPriceChanges(
        pendingPriceChangesRef.current,
        summary.priceChanges,
        liveAfter
      );
      pendingPriceChangesRef.current = nextPending;
      setPendingPriceChanges(nextPending);

      setValidationError(summary.validationError);
      setItemStatuses(summary.itemStatuses);
      setUnavailableItems(summary.unavailableItems);
      setValidatedIdsKey(keyAtStart);
    } finally {
      validationInFlightRef.current = false;
      setIsManualValidating(false);
    }
  }, [syncItemsFromCatalog]);

  const handleProceedToCheckout = async () => {
    if (validationInFlightRef.current || isValidating) {
      return;
    }

    const snapshot = getLiveCartSnapshot();
    if (snapshot.length === 0) return;

    const preUnconfirmed = getUnconfirmedPriceChanges(
      pendingPriceChangesRef.current,
      acknowledgedKoboRef.current,
      snapshot
    );
    if (preUnconfirmed.length > 0) {
      setCheckoutGateMessage(
        "Please review the updated catalogue prices and click 'Confirm Updated Prices' before proceeding to checkout."
      );
      return;
    }

    const startFingerprint = computeCartFingerprint(snapshot);
    const keyAtStart = snapshot
      .map((i) => i.id)
      .slice()
      .sort()
      .join(",");

    validationInFlightRef.current = true;
    setIsProceedingToCheckout(true);
    setCheckoutGateMessage(null);

    try {
      const res = await revalidatePublicCartAction(snapshot.map((i) => i.id));
      const liveAfter = getLiveCartSnapshot();
      if (hasCartSnapshotChanged(startFingerprint, liveAfter)) {
        setCheckoutGateMessage(
          "Your cart was updated in another tab or window while verifying availability. Please review your cart and click Proceed to Checkout again."
        );
        setValidatedIdsKey(null);
        return;
      }

      const summary = evaluateCartRevalidation(snapshot, res);

      if (Object.keys(summary.catalogSyncUpdates).length > 0) {
        syncItemsFromCatalog(summary.catalogSyncUpdates);
      }

      const nextPending = mergePendingPriceChanges(
        pendingPriceChangesRef.current,
        summary.priceChanges,
        liveAfter
      );
      pendingPriceChangesRef.current = nextPending;
      setPendingPriceChanges(nextPending);

      setValidationError(summary.validationError);
      setItemStatuses(summary.itemStatuses);
      setUnavailableItems(summary.unavailableItems);
      setValidatedIdsKey(keyAtStart);

      if (!summary.ok) {
        setCheckoutGateMessage(
          summary.validationError ||
            "We could not verify your cart right now. Please retry before proceeding to checkout."
        );
        return;
      }

      if (summary.unavailableItems.length > 0) {
        setCheckoutGateMessage(
          "Please remove unavailable items from your cart before proceeding to checkout."
        );
        return;
      }

      const postUnconfirmed = getUnconfirmedPriceChanges(
        nextPending,
        acknowledgedKoboRef.current,
        liveAfter
      );
      if (postUnconfirmed.length > 0) {
        setCheckoutGateMessage(
          "One or more product prices were updated to match current catalogue pricing. Please review your updated cart total and click 'Confirm Updated Prices' to continue."
        );
        return;
      }

      const verifiedSubtotal = snapshot.reduce((sum, item) => {
        const live = summary.itemStatuses[item.id];
        const unitPrice =
          typeof live?.price === "number" && Number.isFinite(live.price)
            ? live.price
            : item.price;
        return sum + unitPrice * item.quantity;
      }, 0);
      const verifiedVat = Math.round(verifiedSubtotal * 0.075);
      const verifiedPayable =
        verifiedSubtotal + verifiedVat + selectedDelivery.fee + installationTotal;

      trackEvent({
        event: "begin_checkout",
        value: verifiedPayable,
        currency: "NGN",
        items_count: snapshot.reduce((s, i) => s + i.quantity, 0),
      });
      router.push("/checkout");
    } finally {
      validationInFlightRef.current = false;
      setIsProceedingToCheckout(false);
    }
  };

  if (!isHydrated) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center py-24 max-w-[1440px] mx-auto px-4 sm:px-8 text-center text-gray-500 font-sans">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-[#7BB042] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">Loading your equipment cart...</p>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="bg-[#FBF9F8] min-h-[70vh] py-16 sm:py-24 px-4 sm:px-8 font-sans">
        <div className="max-w-[1440px] mx-auto space-y-12">
          {/* Breadcrumb Navigation */}
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-[8px] text-[14px] text-[#5C5C5C]"
          >
            <Link href="/" className="hover:text-black transition">
              Home
            </Link>
            <span>/</span>
            <Link href="/shop" className="hover:text-black transition">
              Shop
            </Link>
            <span>/</span>
            <span className="font-semibold text-black">Cart</span>
          </nav>

          <div className="bg-white border border-[#D9D9D9] rounded-[24px] p-8 sm:p-14 max-w-2xl mx-auto text-center space-y-6 shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-[#F2F7EC] text-[#3F6B1A] flex items-center justify-center mx-auto border border-[#D6E7C4]">
              <ShoppingCart className="w-8 h-8 text-[#7BB042]" />
            </div>

            <div className="space-y-2">
              <h1 className="font-heading font-bold text-2xl sm:text-3xl text-[#1B1C1C]">
                Your Shopping Cart is Empty
              </h1>
              <p className="text-sm text-[#5C5C5C] max-w-md mx-auto leading-relaxed">
                You haven&apos;t added any solar power kits, inverters, or battery packages yet. Explore our verified systems to configure your setup.
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/shop"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[48px] rounded-[10px] text-sm font-heading font-bold bg-[#7BB042] text-white hover:bg-[#70A03C] transition shadow-xs"
              >
                Browse Solar Kits
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/track-order"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-[10px] text-sm font-heading font-semibold bg-white text-[#1B1C1C] border border-[#8A8A8A] hover:bg-gray-50 transition"
              >
                Track Placed Order
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const hasBlockingIssues =
    isValidating ||
    Boolean(validationError) ||
    unavailableItems.length > 0 ||
    hasUnconfirmedPriceChanges;

  return (
    <div className="bg-[#FBF9F8] pb-24 overflow-x-clip font-sans">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-[32px] pt-6 sm:pt-8 space-y-[24px]">
        {/* ── Breadcrumb Navigation matching Figma node 6164:1825 ──── */}
        <div className="space-y-[26px]">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-[8px] text-[14px] text-[#5C5C5C]"
          >
            <Link href="/" className="hover:text-black transition">
              Home
            </Link>
            <span>/</span>
            <Link href="/shop" className="hover:text-black transition">
              Shop
            </Link>
            <span>/</span>
            <span className="font-semibold text-black">Cart</span>
          </nav>

          {/* ── Page Header & Continue Shopping matching Figma node 6164:1814 ── */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-[16px]">
              <div className="w-5 h-5 sm:w-[30px] sm:h-[30px] rounded-full bg-[#F5B82E] shrink-0" />
              <h1 className="font-heading font-bold text-[22px] sm:text-[38px] lg:text-[48px] uppercase tracking-[1px] sm:tracking-[3px] text-black drop-shadow-xs">
                Your Cart ({itemCount} {itemCount === 1 ? "item" : "items"})
              </h1>
            </div>

            <Link
              href="/shop"
              className="inline-flex items-center gap-[6px] text-[#3F6B1A] font-sans font-medium text-sm sm:text-[16px] tracking-[0.28px] hover:underline shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-[#3F6B1A]" />
              <span>Continue shopping</span>
            </Link>
          </div>
        </div>

        {/* ── Hero Banner Image matching Figma node 6164:743 ──────── */}
        <div className="relative rounded-[20px] sm:rounded-[32px] overflow-hidden h-[180px] sm:h-[460px] lg:h-[680px] w-full shadow-sm">
          <BannerPicture
            banner={heroBanner}
            className="w-full h-full object-cover rounded-[20px] sm:rounded-[32px]"
          />
          <div
            className="absolute inset-0 rounded-[20px] sm:rounded-[32px] pointer-events-none"
            style={{
              backgroundImage:
                "linear-gradient(0.18deg, rgba(0, 0, 0, 0.2) 5.38%, rgba(217, 217, 217, 0) 99.68%)",
            }}
          />
        </div>

        {/* ── Live Cart Validation & Hygiene Banners ────────────────── */}
        {isInitialValidating && (
          <div
            role="status"
            className="bg-white border border-[#D6E7C4] rounded-[16px] px-4 py-3.5 text-xs sm:text-sm text-[#1F3A0B] flex items-center gap-3 shadow-2xs"
          >
            <RefreshCw className="w-4 h-4 text-[#7BB042] animate-spin shrink-0" />
            <span className="font-medium">
              Verifying live stock availability and current catalogue pricing...
            </span>
          </div>
        )}

        {validationError && !isInitialValidating && (
          <div
            role="alert"
            className="bg-[#FCE8E6] border border-[#F8B4B4] rounded-[16px] p-4 text-xs sm:text-sm text-[#B3261E] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-[#B3261E] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-heading font-bold">
                  Cart Verification Required Before Checkout
                </p>
                <p className="text-[#333333]">{validationError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRetryValidation}
              disabled={isValidating}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#B3261E] hover:bg-[#921f18] text-white font-heading font-bold text-xs transition shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isManualValidating ? "animate-spin" : ""}`}
              />
              <span>Retry Verification</span>
            </button>
          </div>
        )}

        {hasUnconfirmedPriceChanges && (
          <div
            role="alert"
            className="bg-[#FDF0CC] border border-[#F5B82E] rounded-[16px] p-4 sm:p-5 text-xs sm:text-sm text-[#8A5A00] space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="font-heading font-bold text-[#1B1C1C] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#8A5A00] shrink-0" />
                  <span>
                    Catalogue Prices Updated — Confirmation Required
                  </span>
                </p>
                <p className="text-xs text-[#42493A]">
                  Your subtotal, VAT, and total have been recalculated using current catalogue prices. Please review the changes below and confirm to unlock checkout.
                </p>
              </div>
              <button
                type="button"
                onClick={handleConfirmUpdatedPrices}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-black hover:bg-neutral-800 text-white font-heading font-bold text-xs transition shrink-0 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 text-[#7BB042]" />
                <span>Confirm Updated Prices</span>
              </button>
            </div>
            <ul className="space-y-1.5 text-[#333333] border-t border-[#F5B82E]/50 pt-2.5">
              {unconfirmedPriceChanges.map((change) => (
                <li key={change.id} className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-[#1B1C1C]">{change.name}:</span>
                  <span className="line-through text-gray-500">
                    {formatNaira(change.oldPrice)}
                  </span>
                  <span aria-hidden="true">→</span>
                  <span className="font-heading font-bold text-[#1B1C1C]">
                    {formatNaira(change.newPrice)}
                  </span>
                  <span className="text-xs text-[#5C5C5C]">
                    per unit (Qty: {change.quantity})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {unavailableItems.length > 0 && !isInitialValidating && (
          <div
            role="alert"
            className="bg-[#FCE8E6] border border-[#F8B4B4] rounded-[16px] p-4 sm:p-5 text-xs sm:text-sm text-[#B3261E] space-y-2.5"
          >
            <p className="font-heading font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#B3261E] shrink-0" />
              <span>
                Some items in your cart are unavailable for online checkout
              </span>
            </p>
            <ul className="space-y-2 text-[#333333]">
              {unavailableItems.map((u) => (
                <li
                  key={u.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/85 border border-[#F8B4B4] rounded-[10px] px-3 py-2"
                >
                  <div>
                    <span className="font-semibold text-[#1B1C1C]">{u.name}: </span>
                    <span>{u.message}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {u.status === "project_enquiry_only" && (
                      <Link
                        href="/installation"
                        className="px-3 py-1 rounded-md bg-black text-white font-heading font-bold text-xs hover:bg-neutral-800 transition"
                      >
                        Request Quote
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => removeItem(u.id)}
                      className="px-3 py-1 rounded-md bg-[#B3261E] text-white font-heading font-bold text-xs hover:bg-[#921f18] transition cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ── TWO-COLUMN CART WORKSPACE (7 cols / 5 cols) matching Figma node 6164:1351 ── */}
        <div className="bg-black rounded-[24px] sm:rounded-[32px] p-4 sm:p-10 lg:p-[40px] lg:py-[80px]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-[32px] items-start">
            {/* ── LEFT COLUMN (7 COLS): LINE ITEMS & FINANCING QUALIFICATION ── */}
            <div className="lg:col-span-7 flex flex-col gap-4 sm:gap-[24px]">
              {/* Non-reservation stock policy notice */}
              <div className="bg-[#1B1C1C] border border-white/15 rounded-[12px] px-4 py-3 text-xs text-[#E8E8E8] flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[#F5B82E] shrink-0 mt-0.5" />
                <span>
                  Items in your cart are not reserved. Live stock availability and catalogue prices are confirmed during the purchase process.
                </span>
              </div>

              {/* Line Items Card Container (Figma node 6164:1353) */}
              <div className="bg-white border border-[#D9D9D9] rounded-[16px] p-4 sm:p-[25px] shadow-[0px_2px_8px_-2px_rgba(31,58,11,0.06),0px_1px_3px_-1px_rgba(31,58,11,0.04)]">
                {items.map((item, index) => {
                  const fallbackImg =
                    item.category?.toLowerCase().includes("panel") ||
                    item.name.toLowerCase().includes("panel")
                      ? "https://framerusercontent.com/images/cZDf2guX31QP3GfZxLvShnzGxwk.jpg?width=3580&height=2014"
                      : item.category?.toLowerCase().includes("battery") ||
                        item.name.toLowerCase().includes("battery")
                      ? "https://framerusercontent.com/images/9U0RV4PI8oglCnV4u5NLQd7ybU.png?width=4096&height=2304"
                      : "https://framerusercontent.com/images/ocdKtoAy5td6vuIpwSctRNAePKU.jpg?width=765&height=1020";
                  const displayImg = item.imageUrl || fallbackImg;
                  const liveStatus = itemStatuses[item.id];
                  const isUnavailable =
                    Boolean(liveStatus) && liveStatus.status !== "valid";
                  const atMaxQuantity = item.quantity >= MAX_CART_QUANTITY;
                  const itemWhatsappUrl = `https://wa.me/2348135854054?text=${encodeURIComponent(
                    `Hello Pet-Feb Solar, I would like to check availability for ${item.name}.`
                  )}`;

                  return (
                    <article
                      key={item.id}
                      className={`${
                        index > 0
                          ? "border-t border-[#D9D9D9] pt-4 sm:pt-[25px] mt-4 sm:mt-[25px]"
                          : "pb-[4px]"
                      } ${
                        isUnavailable
                          ? "bg-[#FCE8E6]/40 rounded-[12px] p-3 border border-[#F8B4B4]"
                          : ""
                      } flex flex-row gap-3 sm:gap-[20px] items-start`}
                    >
                      {/* Product Thumbnail */}
                      <div className="bg-[#F0EDED] border border-[#D9D9D9] rounded-[10px] p-2 sm:p-[9px] size-[85px] sm:size-[128px] shrink-0 flex items-center justify-center overflow-hidden">
                        <ResponsiveMediaImage
                          src={displayImg}
                          alt={item.name}
                          variantRole="thumbnail"
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>

                      {/* Item Details */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between w-full">
                        <div className="space-y-[4px]">
                          {/* Title and Price */}
                          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5 sm:gap-1">
                            <h2 className="font-heading font-semibold text-base sm:text-[20px] text-[#1B1C1C] leading-snug sm:leading-[28px] line-clamp-2">
                              {liveStatus?.status === "valid" && liveStatus.slug ? (
                                <Link
                                  href={`/shop/${liveStatus.slug}`}
                                  className="hover:text-[#3F6B1A] transition"
                                >
                                  {item.name}
                                </Link>
                              ) : (
                                item.name
                              )}
                            </h2>
                            <p className="font-heading font-bold text-base sm:text-[20px] text-[#1B1C1C] leading-snug sm:leading-[28px] shrink-0">
                              {formatNaira(item.price)}
                            </p>
                          </div>

                          {/* Technical Hardware Specs */}
                          {item.specsSummary && (
                            <p className="font-mono text-xs sm:text-[14px] text-[#5C5C5C] tracking-[-0.35px] leading-tight sm:leading-[20px] line-clamp-1">
                              {item.specsSummary}
                            </p>
                          )}

                          {/* Validated Status Badges */}
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-[8px] pt-1 sm:pt-[6px]">
                            <span className="hidden sm:inline-flex bg-[#E8F3DA] border border-[rgba(123,176,66,0.3)] text-[#3F6B1A] px-[11px] py-[3px] rounded-full text-[12px] font-heading font-semibold items-center gap-[4px]">
                              <ShieldCheck className="w-3.5 h-3.5 text-[#7BB042]" />
                              NEMSA Certified Tier-1
                            </span>

                            {isInitialValidating && !liveStatus ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-heading font-semibold bg-gray-100 text-gray-600 border border-gray-200">
                                <RefreshCw className="w-3 h-3 animate-spin" />
                                Checking stock...
                              </span>
                            ) : liveStatus?.status === "valid" ? (
                              <PublicStockBadge
                                inStock={liveStatus.inStock}
                                stockStatus={liveStatus.stockStatus}
                                size="sm"
                              />
                            ) : liveStatus?.status === "out_of_stock" ? (
                              <PublicStockBadge
                                inStock={false}
                                stockStatus="out_of_stock"
                                size="sm"
                              />
                            ) : liveStatus ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-heading font-bold bg-[#FCE8E6] text-[#B3261E] border border-[#F8B4B4]">
                                <AlertCircle className="w-3 h-3" />
                                <span>
                                  {liveStatus.status === "unpublished"
                                    ? "Unpublished"
                                    : liveStatus.status === "project_enquiry_only"
                                    ? "Custom Quote Required"
                                    : "Unavailable"}
                                </span>
                              </span>
                            ) : null}
                          </div>

                          {/* Unavailable reason & enquiry callout */}
                          {isUnavailable && liveStatus && (
                            <div className="mt-2 rounded-lg bg-white border border-[#F8B4B4] px-3 py-2 text-xs text-[#B3261E] space-y-1.5">
                              <p className="font-medium">{liveStatus.message}</p>
                              {liveStatus.status === "out_of_stock" && (
                                <a
                                  href={itemWhatsappUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 font-heading font-bold text-[#1F3A0B] underline"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
                                  <span>Enquire on WhatsApp</span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Controls: Stepper, Subtotal, and Remove */}
                        <div className="border-t border-dashed border-[#D9D9D9] pt-[17px] mt-[14px] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            {/* Stepper with 1..10 Cap */}
                            <div className="inline-flex items-center gap-[6px]">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = sanitizeCartQuantity(
                                    item.quantity - 1
                                  );
                                  if (next !== null) {
                                    updateQuantity(item.id, next);
                                  }
                                }}
                                disabled={
                                  isUnavailable || item.quantity <= MIN_CART_QUANTITY
                                }
                                className={`w-[36px] h-[32px] bg-white rounded-[7px] shadow-[0px_0.58px_6.4px_0px_rgba(45,45,45,0.1)] flex items-center justify-center p-[4px] border border-gray-100 transition ${
                                  isUnavailable || item.quantity <= MIN_CART_QUANTITY
                                    ? "opacity-50 cursor-not-allowed"
                                    : "hover:bg-gray-50 cursor-pointer"
                                }`}
                                aria-label="Decrease quantity"
                              >
                                <div className="w-full h-full bg-[#EBEBEB] rounded-[5px] flex items-center justify-center">
                                  <Minus className="w-3.5 h-3.5 text-[#333333]" />
                                </div>
                              </button>

                              <span className="font-sans font-bold text-[14px] text-[#333333] min-w-[28px] text-center">
                                {item.quantity}
                              </span>

                              <button
                                type="button"
                                onClick={() => {
                                  if (item.quantity >= MAX_CART_QUANTITY) return;
                                  const next = sanitizeCartQuantity(
                                    item.quantity + 1
                                  );
                                  if (next !== null) {
                                    updateQuantity(item.id, next);
                                  }
                                }}
                                disabled={isUnavailable || atMaxQuantity}
                                className={`w-[36px] h-[32px] bg-white rounded-[7px] shadow-[0px_0.58px_6.4px_0px_rgba(45,45,45,0.1)] flex items-center justify-center p-[4px] border border-gray-100 transition ${
                                  isUnavailable || atMaxQuantity
                                    ? "opacity-50 cursor-not-allowed"
                                    : "hover:bg-gray-50 cursor-pointer"
                                }`}
                                aria-label="Increase quantity"
                              >
                                <div className="w-full h-full bg-[#EBEBEB] rounded-[5px] flex items-center justify-center">
                                  <Plus className="w-3.5 h-3.5 text-[#333333]" />
                                </div>
                              </button>
                            </div>

                            {/* Subtotal & Remove Button */}
                            <div className="flex items-center gap-[16px]">
                              <p className="text-[12px] text-[#5C5C5C] font-sans">
                                Subtotal:{" "}
                                <strong className="font-sans font-bold text-[#1B1C1C] text-[14px]">
                                  {formatNaira(item.price * item.quantity)}
                                </strong>
                              </p>

                              <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                className="inline-flex items-center gap-[4px] px-2.5 py-1 rounded-md text-[14px] text-[#5C5C5C] hover:text-red-600 transition cursor-pointer font-sans"
                                aria-label={`Remove ${item.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>

                          {/* 10-Unit Bulk Order Cap Notice */}
                          {!isUnavailable && atMaxQuantity && (
                            <div className="rounded-lg border border-[#F5B82E] bg-[#FDF0CC] px-3 py-2 text-xs text-[#8A5A00] flex flex-wrap items-center justify-between gap-2">
                              <span>
                                Online purchases are capped at {MAX_CART_QUANTITY} units per product. Need more than {MAX_CART_QUANTITY} units?
                              </span>
                              <a
                                href={BULK_ORDER_WHATSAPP_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-heading font-bold text-black underline"
                              >
                                Contact Sales Team
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* ── BUY SMALL QUALIFICATION BANNER (Figma node 6164:1479) ── */}
              <section className="bg-[#F4F9EC] border border-[rgba(123,176,66,0.4)] rounded-[16px] p-5 sm:p-[25px] overflow-hidden relative shadow-[0px_2px_8px_-2px_rgba(31,58,11,0.06),0px_1px_3px_-1px_rgba(31,58,11,0.04)]">
                <div
                  aria-hidden
                  className="absolute -top-8 -right-8 w-32 h-32 rounded-full border-[18px] border-[rgba(123,176,66,0.18)] pointer-events-none opacity-40"
                />

                <div className="space-y-[8px] relative z-10">
                  <div className="flex items-center gap-[8px]">
                    <div className="w-[28px] h-[28px] rounded-full bg-[#7BB042] flex items-center justify-center shrink-0">
                      <span className="font-sans font-bold text-[12px] text-white">%</span>
                    </div>
                    <span className="font-heading font-bold text-[14px] text-[#3F6B1A] tracking-[0.7px] uppercase">
                      ASSET FINANCING SCHEME
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="font-heading font-bold text-[18px] sm:text-[20px] text-[#1B1C1C] leading-[28px]">
                      Buy Small Financing Estimate: from {formatNaira(weeklyInstallment)} / week
                    </h3>
                    <span className="font-heading font-medium text-[12px] text-[#5C5C5C]">
                      (SHS packages · Estimated commitment)
                    </span>
                  </div>

                  <p className="font-sans text-[14px] text-[#42493A] leading-[20px] max-w-[576px]">
                    Pay 30% initial deposit ({formatNaira(Math.round(subtotal * 0.3))}) and spread the balance over 12 months with zero collateral on eligible Solar Home Systems. Includes full warranty and NEMSA-certified installation option.
                  </p>

                  <div className="space-y-[6px] py-[8px]">
                    <div className="flex items-center justify-between text-[12px] font-heading font-semibold text-[#3F6B1A]">
                      <span>30% Deposit Tier</span>
                      <span>70% Financed over 52 Weeks</span>
                    </div>

                    <div className="h-[12px] bg-[#E4E2E1] border border-[#D9D9D9] rounded-[6px] p-[3px] flex gap-[4px] items-center">
                      {[...Array(10)].map((_, i) => (
                        <div
                          key={i}
                          className={`flex-1 h-full rounded-[2px] transition-colors ${
                            i < 3 ? "bg-[#7BB042]" : "bg-[#D9D9D9]"
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-[rgba(123,176,66,0.2)] pt-[13px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <Link
                      href="/buy-small"
                      className="inline-flex items-center gap-[6px] font-heading font-bold text-[14px] text-[#3F6B1A] tracking-[0.28px] hover:underline"
                    >
                      <span>Learn more about Buy Small scheme</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#3F6B1A]" />
                    </Link>

                    <span className="font-mono text-[12px] text-[#5C5C5C]">
                      Identity Verification Required
                    </span>
                  </div>
                </div>
              </section>
            </div>

            {/* ── RIGHT COLUMN (5 COLS): ORDER SUMMARY & CHECKOUT ACTIONS ── */}
            <aside className="lg:col-span-5">
              <div className="bg-white border border-[#D9D9D9] rounded-[16px] p-5 sm:p-[24px] shadow-[0px_2px_8px_-2px_rgba(31,58,11,0.06),0px_1px_3px_-1px_rgba(31,58,11,0.04)] space-y-[16px]">
                {/* Heading */}
                <div className="border-b border-[#D9D9D9] pb-[17px]">
                  <h2 className="font-heading font-bold text-[20px] text-[#1B1C1C] leading-[28px]">
                    Order Summary
                  </h2>
                </div>

                {/* Subtotal */}
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[14px] text-[#5C5C5C]">
                    Subtotal ({itemCount} {itemCount === 1 ? "item" : "items"})
                  </span>
                  <span className="font-heading font-semibold text-[14px] text-[#1B1C1C] tracking-[0.48px]">
                    {formatNaira(subtotal)}
                  </span>
                </div>

                {/* Delivery Location Selector */}
                <div className="space-y-[8px]">
                  <label className="font-heading font-semibold text-[12px] text-[#1B1C1C] block">
                    Delivery Location (Nigeria)
                  </label>
                  <div className="relative">
                    <select
                      value={selectedDelivery.id}
                      onChange={(e) => {
                        const opt =
                          DELIVERY_OPTIONS.find((o) => o.id === e.target.value) ||
                          DELIVERY_OPTIONS[0];
                        setSelectedDelivery(opt);
                      }}
                      className="w-full appearance-none h-[46px] px-[13px] pr-[38px] rounded-[10px] border border-[#8A8A8A] bg-white text-[14px] text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#7BB042] cursor-pointer"
                    >
                      {DELIVERY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-5 h-5 text-[#8A8A8A] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-sans text-[#3F6B1A]">Logistics estimate:</span>
                    <span className="font-sans font-bold text-[#3F6B1A]">
                      {selectedDelivery.fee === 0
                        ? "Free (Depot Pickup)"
                        : `${formatNaira(selectedDelivery.fee)} (${selectedDelivery.name})`}
                    </span>
                  </div>
                </div>

                {/* Certified Pet-Feb Turnkey Installation Toggle Box */}
                <div className="bg-[#F2F7EC] border border-[#D9D9D9] rounded-[10px] p-[15px]">
                  <label className="flex items-start gap-[12px] cursor-pointer select-none">
                    <div className="pt-0.5 shrink-0">
                      <input
                        type="checkbox"
                        checked={includeInstallation}
                        onChange={(e) => setIncludeInstallation(e.target.checked)}
                        className="sr-only"
                      />
                      <div
                        className={`w-[18px] h-[18px] rounded-[4px] flex items-center justify-center transition ${
                          includeInstallation
                            ? "bg-[#3D6A00] text-white"
                            : "bg-white border border-[#8A8A8A]"
                        }`}
                      >
                        {includeInstallation && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>

                    <div className="space-y-[3px] text-left">
                      <p className="font-heading font-bold text-[14px] text-[#1B1C1C] tracking-[0.28px]">
                        Certified Pet-Feb Turnkey Installation
                      </p>
                      <p className="font-sans text-[12px] text-[#5C5C5C] leading-[19.5px]">
                        Includes certified earthing rods, DC isolator switches, surge suppression &amp; formal NEMSA safety certification signoff.
                      </p>
                      <p className="font-mono font-bold text-[12px] text-[#3F6B1A]">
                        +₦120,000 (standard residential estimate)
                      </p>
                    </div>
                  </label>
                </div>

                {/* Grand Total */}
                <div className="border-t border-[#D9D9D9] pt-[17px] flex items-center justify-between">
                  <div>
                    <h3 className="font-heading font-bold text-[20px] text-[#1B1C1C] leading-[28px]">
                      Total
                    </h3>
                    <p className="font-sans text-[12px] text-[#5C5C5C] leading-[16px]">
                      Includes 7.5% Nigerian VAT
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-heading font-bold text-[26px] sm:text-[30px] text-black tracking-[-0.75px] leading-[36px] block">
                      {formatNaira(finalPayable)}
                    </span>
                  </div>
                </div>

                {/* Engineering Note on promo codes (Figma node 6164:1570) */}
                <div className="bg-[#EBEBEB] border border-[#D9D9D9] rounded-[10px] p-[13px] text-[12px] text-[#1B1C1C] leading-[16px]">
                  <span className="font-semibold">Engineering Note:</span>{" "}
                  <span className="text-[#5C5C5C]">
                    Promo or discount codes are not applicable for Tier-1 regulated solar hardware.
                  </span>
                </div>

                {/* Inline price confirmation gate inside Order Summary */}
                {hasUnconfirmedPriceChanges && (
                  <div className="rounded-[10px] border border-[#F5B82E] bg-[#FDF0CC] p-3 text-xs text-[#8A5A00] space-y-2">
                    <p className="font-medium text-[#1B1C1C]">
                      Catalogue prices changed. Confirm the updated total above to proceed to checkout.
                    </p>
                    <button
                      type="button"
                      onClick={handleConfirmUpdatedPrices}
                      className="w-full py-2 px-3 rounded-[8px] bg-black hover:bg-neutral-800 text-white font-heading font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5 text-[#7BB042]" />
                      <span>Confirm Updated Prices</span>
                    </button>
                  </div>
                )}

                {checkoutGateMessage && (
                  <div
                    role="alert"
                    className="rounded-[10px] border border-[#F5B82E] bg-[#FDF0CC] p-3 text-xs text-[#8A5A00] font-medium"
                  >
                    {checkoutGateMessage}
                  </div>
                )}

                {/* Action CTAs (Figma node 6164:1572) */}
                <div className="space-y-[12px] pt-[4px]">
                  <button
                    type="button"
                    onClick={handleProceedToCheckout}
                    disabled={hasBlockingIssues}
                    className="bg-[#7BB042] hover:bg-[#70A03C] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-[10px] h-[48px] px-4 flex items-center justify-center gap-[8px] font-heading font-bold text-[14px] tracking-[0.28px] shadow-[0px_1px_1px_rgba(0,0,0,0.05)] transition w-full cursor-pointer"
                  >
                    {isProceedingToCheckout || isInitialValidating ? (
                      <>
                        <RefreshCw className="w-4 h-4 text-white animate-spin" />
                        <span>Verifying Cart...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 text-white" />
                        <span>Proceed to Checkout</span>
                        <ArrowRight className="w-3.5 h-3.5 text-white" />
                      </>
                    )}
                  </button>

                  <Link
                    href="/buy-small"
                    className="border-2 border-[#7BB042] bg-transparent hover:bg-[#F2F7EC] text-[#3F6B1A] rounded-[10px] h-[44px] px-3 flex items-center justify-center gap-[8px] font-heading font-bold text-[13px] sm:text-[14px] tracking-[0.28px] transition w-full text-center"
                  >
                    <CreditCard className="w-4 h-4 text-[#7BB042] shrink-0" />
                    <span className="truncate">
                      Pay in installments with Buy Small (From {formatNaira(weeklyInstallment)}/wk)
                    </span>
                  </Link>
                </div>

                {/* Trust Badges Under Summary (Figma node 6164:1585) */}
                <div className="border-t border-[#D9D9D9] pt-[21px] flex flex-col gap-[14px] text-[12px] text-[#42493A] font-sans">
                  <div className="flex items-center gap-[8px]">
                    <ShieldCheck className="w-4 h-4 text-[#7BB042] shrink-0" />
                    <span>5-Year Pet-Feb Complete Replacement Warranty</span>
                  </div>
                  <div className="flex items-center gap-[8px]">
                    <HardHat className="w-4 h-4 text-[#7BB042] shrink-0" />
                    <span>NEMSA Certified Engineers Deployment</span>
                  </div>
                  <div className="flex items-center gap-[8px]">
                    <Lock className="w-4 h-4 text-[#7BB042] shrink-0" />
                    <span>Paystack 256-Bit SSL Encrypted Escrow</span>
                  </div>
                </div>

                {/* Procurement Support Hotline Callout (Figma node 6164:1601) */}
                <div className="bg-[#F2F7EC] rounded-[10px] p-[12px] flex items-center justify-between">
                  <span className="font-sans text-[12px] text-[#5C5C5C]">
                    Need procurement support?
                  </span>
                  <a
                    href="tel:+2348135854054"
                    className="font-sans font-bold text-[16px] text-[#70A03C] hover:underline"
                  >
                    + 234 813-585-4054
                  </a>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
