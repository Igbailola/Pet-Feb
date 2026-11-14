"use client";

import { useState } from "react";
import { FileText, ChevronDown } from "lucide-react";

interface TechnicalSpecsAccordionProps {
  productName: string;
  category: string;
  specs?: Record<string, string>;
}

const INTERNAL_SPEC_KEYS = new Set([
  "compatibilityBundleAccessoryId",
  "compatibility_bundle_accessory_id",
  "systemClassification",
]);

function formatSpecLabel(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function TechnicalSpecsAccordion({
  productName,
  category,
  specs = {},
}: TechnicalSpecsAccordionProps) {
  // Collapsed by default per specification
  const [isOpen, setIsOpen] = useState(false);

  const visibleSpecs = Object.entries(specs).filter(
    ([key, val]) => !INTERNAL_SPEC_KEYS.has(key) && val !== undefined && val !== null && String(val).trim() !== ""
  );

  return (
    <div className="bg-white rounded-[24px] border border-gray-200 p-4 sm:p-8 shadow-sm">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="technical-specifications-panel"
        className="no-btn-slide w-full flex items-center justify-between gap-4 text-left cursor-pointer py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7BB042] rounded-xl group"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#F2F7EC] border border-[#D6E7C4] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-[#3F6B1A]" />
          </div>
          <div>
            <h2 className="font-heading font-bold text-[19px] sm:text-[24px] text-gray-950 leading-tight">
              Technical Specifications
            </h2>
            <p className="text-xs sm:text-[13px] text-gray-500 font-sans mt-0.5">
              {isOpen
                ? "Click to collapse detailed product specifications"
                : `Click to view ${visibleSpecs.length + 3} verified specifications for ${productName}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-block text-xs font-heading font-semibold text-[#3F6B1A] bg-[#E8F3DA] px-3 py-1 rounded-full">
            {isOpen ? "Hide Specs" : "View Specs"}
          </span>
          <span
            className={`w-9 h-9 rounded-full bg-[#F4F5F7] group-hover:bg-[#E8F3DA] flex items-center justify-center text-[#1B1C1C] group-hover:text-[#3F6B1A] transition-transform duration-300 ${
              isOpen ? "rotate-180 bg-[#E8F3DA] text-[#3F6B1A]" : "rotate-0"
            }`}
            aria-hidden="true"
          >
            <ChevronDown className="w-5 h-5" />
          </span>
        </div>
      </button>

      <div
        id="technical-specifications-panel"
        role="region"
        aria-label={`Technical Specifications for ${productName}`}
        className={`grid transition-all duration-300 ease-in-out ${
          isOpen ? "grid-rows-[1fr] opacity-100 mt-6" : "grid-rows-[0fr] opacity-0 mt-0"
        }`}
      >
        <div className="overflow-hidden space-y-5">
          <div className="overflow-hidden rounded-[14px] border border-gray-200">
            <table className="w-full text-left text-xs sm:text-sm">
              <tbody className="divide-y divide-gray-200 font-sans">
                <tr className="bg-gray-50/70">
                  <th scope="row" className="p-3.5 sm:p-4 font-semibold text-gray-700 w-1/3">
                    Equipment Model
                  </th>
                  <td className="p-3.5 sm:p-4 text-gray-950 font-medium">
                    {productName}
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="p-3.5 sm:p-4 font-semibold text-gray-700">
                    Product Category
                  </th>
                  <td className="p-3.5 sm:p-4 text-gray-950 font-medium">
                    {category}
                  </td>
                </tr>
                {visibleSpecs.map(([key, val], idx) => (
                  <tr key={key} className={idx % 2 === 0 ? "bg-gray-50/40" : ""}>
                    <th scope="row" className="p-3.5 sm:p-4 font-semibold text-gray-700">
                      {formatSpecLabel(key)}
                    </th>
                    <td className="p-3.5 sm:p-4 text-gray-950 font-medium">
                      {String(val)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-gray-50/70">
                  <th scope="row" className="p-3.5 sm:p-4 font-semibold text-gray-700">
                    Standard Warranty
                  </th>
                  <td className="p-3.5 sm:p-4 text-[#3F6B1A] font-semibold">
                    Verified Equipment Warranty (Manufacturer Covered)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p className="text-xs text-gray-500 font-sans">
            * Note: For custom site requirements or hybrid grid-tie configurations, schedule a technical consultation with our engineering division.
          </p>
        </div>
      </div>
    </div>
  );
}

