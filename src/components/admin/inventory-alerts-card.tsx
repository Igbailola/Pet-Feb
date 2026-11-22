"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, Package } from "lucide-react";
import { DataTable, StatusBadge, type DataTableColumn } from "./ui";

export interface OutOfStockProductAlert {
  id: string;
  name: string;
  category: string;
  updatedAt: string | null;
}

interface InventoryAlertsCardProps {
  outOfStockProducts: OutOfStockProductAlert[];
  totalPublishedProducts: number;
}

function formatDateLabel(ts: string | null): string {
  if (!ts) return "—";
  try {
    return new Date(ts).toLocaleDateString("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Africa/Lagos",
    });
  } catch {
    return "—";
  }
}

export function InventoryAlertsCard({
  outOfStockProducts,
  totalPublishedProducts,
}: InventoryAlertsCardProps) {
  const columns: DataTableColumn<OutOfStockProductAlert>[] = [
    {
      key: "name",
      header: "Product",
      cell: (item) => (
        <div className="min-w-0">
          <p className="font-semibold text-black truncate max-w-[240px] xl:max-w-[200px]">
            {item.name}
          </p>
          <p className="text-[11px] text-[#6B7280] truncate">{item.category}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Availability",
      cell: () => <StatusBadge status="out_of_stock" />,
    },
    {
      key: "updated",
      header: "Updated",
      className: "whitespace-nowrap text-[#6B7280]",
      cell: (item) => formatDateLabel(item.updatedAt),
    },
    {
      key: "action",
      header: "",
      className: "text-right whitespace-nowrap",
      cell: (item) => (
        <Link
          href={`/admin/products/${item.id}`}
          className="no-btn-slide inline-flex items-center gap-1 text-xs font-bold text-[#1F3A0B] bg-[#E8F3DA] hover:bg-[#D5EAC0] border border-[#C3E49E] px-2.5 py-1 rounded-lg transition"
        >
          Manage <ArrowRight size={12} />
        </Link>
      ),
    },
  ];

  return (
    <section className="bg-white rounded-xl border border-[#E5E7EB] shadow-xs overflow-hidden flex flex-col justify-between">
      <div>
        <div className="p-5 sm:p-6 border-b border-[#F3F4F6] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                outOfStockProducts.length > 0
                  ? "bg-[#FCE8E6] text-[#B3261E]"
                  : "bg-[#E8F3DA] text-[#1F3A0B]"
              }`}
            >
              {outOfStockProducts.length > 0 ? (
                <AlertTriangle size={16} />
              ) : (
                <Package size={16} />
              )}
            </div>
            <div>
              <h2
                className="text-base font-bold text-black tracking-tight"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                Inventory Alerts
              </h2>
              <p className="text-xs text-[#6B7280]">
                Published catalogue items flagged out of stock
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                outOfStockProducts.length > 0
                  ? "bg-[#FCE8E6] text-[#B3261E] border-[#F8B4B4]"
                  : "bg-[#E8F3DA] text-[#1F3A0B] border-[#C3E49E]"
              }`}
            >
              {outOfStockProducts.length}{" "}
              {outOfStockProducts.length === 1 ? "alert" : "alerts"}
            </span>
            <Link
              href="/admin/products"
              className="no-btn-slide text-xs font-semibold text-[#1F3A0B] hover:underline"
            >
              View catalogue
            </Link>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={outOfStockProducts.slice(0, 5)}
          rowKey={(item) => item.id}
          emptyTitle={
            totalPublishedProducts === 0
              ? "No published products yet"
              : "All published products in stock"
          }
          emptyMessage={
            totalPublishedProducts === 0
              ? "No published products exist in the catalogue yet."
              : `All ${totalPublishedProducts} published catalogue ${
                  totalPublishedProducts === 1 ? "item is" : "items are"
                } currently marked available.`
          }
          emptyIcon={<CheckCircle2 size={20} className="text-[#1F3A0B]" />}
          renderMobileCard={(item) => (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold text-black truncate">{item.name}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="out_of_stock" />
                  <span className="text-[11px] text-[#6B7280]">{item.category}</span>
                </div>
              </div>
              <Link
                href={`/admin/products/${item.id}`}
                className="no-btn-slide inline-flex items-center gap-1 text-xs font-bold text-[#1F3A0B] bg-[#E8F3DA] hover:bg-[#D5EAC0] border border-[#C3E49E] px-3 py-1.5 min-h-[36px] rounded-lg shrink-0 transition"
              >
                Manage <ArrowRight size={12} />
              </Link>
            </div>
          )}
        />
      </div>

      <div className="px-5 py-3 bg-[#F8F9FA] border-t border-[#F3F4F6] text-[11px] text-[#6B7280]">
        Tracks live availability status (<code>in_stock</code>). Unit-level low-stock thresholds
        will appear once the Inventory module is added.
      </div>
    </section>
  );
}
