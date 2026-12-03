"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { MoreHorizontal } from "lucide-react";

export type RowActionItem =
  | {
      type: "link";
      label: string;
      href: string;
      icon?: ReactNode;
      tone?: "default" | "primary" | "danger";
    }
  | {
      type: "button";
      label: string;
      onClick: () => void;
      icon?: ReactNode;
      tone?: "default" | "primary" | "danger";
      disabled?: boolean;
    };

export function RowActionsMenu({
  label,
  items,
  openUpward = false,
}: {
  label: string;
  items: RowActionItem[];
  openUpward?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (items.length === 0) return null;

  const getToneClass = (tone?: "default" | "primary" | "danger") => {
    if (tone === "danger") {
      return "text-[#B3261E] hover:bg-[#FEF2F2]";
    }
    if (tone === "primary") {
      return "text-[#374151] hover:bg-[#F4F9EC] hover:text-[#1F3A0B]";
    }
    return "text-[#374151] hover:bg-[#F9FAFB] hover:text-black";
  };

  return (
    <div
      ref={containerRef}
      className="relative inline-flex justify-end"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="no-btn-slide w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#6B7280] hover:text-black hover:bg-[#F3F4F6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E]/30 transition cursor-pointer"
      >
        <MoreHorizontal size={16} />
      </button>

      {open && (
        <div
          role="menu"
          onClick={(e) => e.stopPropagation()}
          className={`absolute right-0 z-40 min-w-[164px] rounded-xl border border-[#E5E7EB] bg-white shadow-lg py-1.5 text-left ${
            openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"
          }`}
        >
          {items.map((item) => {
            const cls = `no-btn-slide w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium whitespace-nowrap transition ${getToneClass(
              item.tone
            )}`;
            if (item.type === "link") {
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={cls}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </Link>
              );
            }
            return (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
                className={`${cls} cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
