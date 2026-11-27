"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";
import {
  MAX_CART_QUANTITY,
  sanitizeCartQuantity,
  sanitizeSingleCartItemInput,
  sanitizeStoredCartItems,
  type SanitizedCartItem,
} from "@/lib/cart-validation";

export type CartItem = SanitizedCartItem;

interface CartContextType {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  syncItemsFromCatalog: (
    updates: Record<string, { name?: string; slug?: string; price?: number }>
  ) => void;
  clearCart: () => void;
  itemCount: number;
  subtotal: number;
  vat: number;
  total: number;
  isHydrated: boolean;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = "petfeb_solar_cart_v1";
const SERVER_EMPTY_ITEMS: CartItem[] = [];

let cachedItems: CartItem[] | null = null;
const cartListeners = new Set<() => void>();

function emitCartChange() {
  for (const listener of cartListeners) {
    listener();
  }
}

function readAndCacheStorage(): CartItem[] {
  if (typeof window === "undefined") {
    return SERVER_EMPTY_ITEMS;
  }
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) {
      cachedItems = [];
      return cachedItems;
    }
    const parsed = JSON.parse(raw);
    const sanitized = sanitizeStoredCartItems(parsed);
    cachedItems = sanitized;
    // Persist cleaned representation if malformed/clamped entries were stripped
    if (JSON.stringify(sanitized) !== raw) {
      try {
        window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(sanitized));
      } catch {
        // Ignore storage quota restrictions
      }
    }
    return cachedItems;
  } catch {
    // Malformed JSON: reset safely without crashing
    cachedItems = [];
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    return cachedItems;
  }
}

function getCartClientSnapshot(): CartItem[] {
  if (cachedItems === null) {
    return readAndCacheStorage();
  }
  return cachedItems;
}

/**
 * Reads the authoritative current cart items directly from browser localStorage
 * (keeping cachedItems synchronized) so async checkout/navigation guards immediately
 * detect cross-tab mutations even before React effects flush.
 */
export function getLiveCartSnapshot(): CartItem[] {
  if (typeof window === "undefined") {
    return cachedItems ?? SERVER_EMPTY_ITEMS;
  }
  return readAndCacheStorage();
}

/**
 * Pure immutable helper applying validated in-memory addItem() rules to a cart array.
 * Rejects malformed IDs, bos-* / kit-* synthetic IDs, blank names/slugs, invalid prices,
 * and invalid quantities while clamping total per-product quantity to 1..10.
 */
export function applyAddItemToCartSnapshot(
  prev: ReadonlyArray<CartItem>,
  rawItem: Omit<CartItem, "quantity">,
  rawQuantity = 1
): CartItem[] | null {
  const validated = sanitizeSingleCartItemInput(rawItem, rawQuantity);
  if (!validated) return null;

  const existingIndex = prev.findIndex((i) => i.id === validated.id);
  if (existingIndex > -1) {
    return prev.map((existing, idx) =>
      idx === existingIndex
        ? {
            ...existing,
            name: validated.name,
            slug: validated.slug,
            price: validated.price,
            imageUrl: validated.imageUrl ?? existing.imageUrl,
            category: validated.category ?? existing.category,
            specsSummary: validated.specsSummary ?? existing.specsSummary,
            quantity: Math.min(
              MAX_CART_QUANTITY,
              existing.quantity + validated.quantity
            ),
          }
        : existing
    );
  }

  return [...prev, validated];
}

function getCartServerSnapshot(): CartItem[] {
  return SERVER_EMPTY_ITEMS;
}

function writeCartSnapshot(nextItems: CartItem[]) {
  cachedItems = nextItems;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(nextItems));
    } catch {
      // Ignore quota errors
    }
  }
  emitCartChange();
}

function subscribeToCart(listener: () => void): () => void {
  cartListeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === CART_STORAGE_KEY || event.key === null) {
      readAndCacheStorage();
      emitCartChange();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    cartListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function subscribeHydration(): () => void {
  return () => {};
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const isHydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false
  );
  const items = useSyncExternalStore(
    subscribeToCart,
    getCartClientSnapshot,
    getCartServerSnapshot
  );

  const addItem = useCallback((item: Omit<CartItem, "quantity">, quantity = 1) => {
    const prev = getCartClientSnapshot();
    const next = applyAddItemToCartSnapshot(prev, item, quantity);
    if (!next) return;
    writeCartSnapshot(next);
  }, []);

  const removeItem = useCallback((id: string) => {
    const prev = getCartClientSnapshot();
    const next = prev.filter((i) => i.id !== id);
    if (next.length !== prev.length) {
      writeCartSnapshot(next);
    }
  }, []);

  const updateQuantity = useCallback((id: string, quantity: number) => {
    if (
      typeof quantity !== "number" ||
      !Number.isFinite(quantity) ||
      !Number.isInteger(quantity)
    ) {
      return;
    }
    const prev = getCartClientSnapshot();
    if (quantity <= 0) {
      const next = prev.filter((i) => i.id !== id);
      if (next.length !== prev.length) {
        writeCartSnapshot(next);
      }
      return;
    }
    const clamped = sanitizeCartQuantity(quantity);
    if (clamped === null) return;
    let changed = false;
    const next = prev.map((i) => {
      if (i.id !== id || i.quantity === clamped) return i;
      changed = true;
      return { ...i, quantity: clamped };
    });
    if (changed) {
      writeCartSnapshot(next);
    }
  }, []);

  const syncItemsFromCatalog = useCallback(
    (updates: Record<string, { name?: string; slug?: string; price?: number }>) => {
      const prev = getCartClientSnapshot();
      let changed = false;
      const next = prev.map((item) => {
        const patch = updates[item.id];
        if (!patch) return item;
        const nextName =
          typeof patch.name === "string" && patch.name.trim()
            ? patch.name.trim().slice(0, 200)
            : item.name;
        const nextSlug =
          typeof patch.slug === "string" && patch.slug.trim()
            ? patch.slug.trim().slice(0, 200)
            : item.slug;
        const nextPrice =
          typeof patch.price === "number" &&
          Number.isFinite(patch.price) &&
          patch.price >= 0
            ? patch.price
            : item.price;
        if (
          nextName !== item.name ||
          nextSlug !== item.slug ||
          nextPrice !== item.price
        ) {
          changed = true;
          return { ...item, name: nextName, slug: nextSlug, price: nextPrice };
        }
        return item;
      });
      if (changed) {
        writeCartSnapshot(next);
      }
    },
    []
  );

  const clearCart = useCallback(() => {
    writeCartSnapshot([]);
  }, []);

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const vat = Math.round(subtotal * 0.075); // Existing VAT calculation preserved pending Pet-Feb approval
  const total = subtotal + vat;

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQuantity,
        syncItemsFromCatalog,
        clearCart,
        itemCount,
        subtotal,
        vat,
        total,
        isHydrated,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
