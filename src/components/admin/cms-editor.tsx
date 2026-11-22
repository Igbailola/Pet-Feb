"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { updateSiteContent, createSiteContent, deleteSiteContent, type ActionResult } from "@/app/actions/cms";
import { PageHeader, SubmitButton, FormField, DeleteButton, EmptyState, useUnsavedChanges } from "./ui";
import { useToast } from "./toast";
import { Plus, Save, X, Search } from "lucide-react";

type Entry = { key: string; value: unknown; status: string; updated_at: string };

function EditRow({ entry }: { entry: Entry }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isDirty, setIsDirty] = useState(false);
  useUnsavedChanges(isDirty);

  const [, formAction, pending] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const result = await updateSiteContent(prev, fd);
    if (result.success) {
      showToast(`Updated "${entry.key}" successfully`, "success");
      setIsDirty(false);
      router.refresh();
    } else if (result.error) {
      showToast(result.error, "error");
    }
    return result;
  }, {});

  return (
    <div className="p-5 hover:bg-[#FAFAFA] transition">
      <form
        action={formAction}
        onChange={() => setIsDirty(true)}
        className="space-y-3"
      >
        <input type="hidden" name="key" value={entry.key} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <code className="text-xs font-semibold text-black bg-[#F3F4F6] border border-[#E5E7EB] px-2.5 py-1 rounded-md font-mono truncate">
              {entry.key}
            </code>
            <span className="text-[11px] text-[#6B7280]">
              Updated {new Date(entry.updated_at).toLocaleDateString("en-NG")}
            </span>
          </div>
          <DeleteButton
            itemName={`Content block "${entry.key}"`}
            onDelete={async () => {
              await deleteSiteContent(entry.key);
              router.refresh();
            }}
          />
        </div>
        <textarea
          name="value"
          defaultValue={JSON.stringify(entry.value, null, 2)}
          rows={3}
          className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs sm:text-sm font-mono text-[#333333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition"
        />
        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={pending}
            className="no-btn-slide inline-flex items-center gap-1.5 bg-[#47701E] text-white font-semibold rounded-lg px-3.5 py-1.5 text-xs hover:bg-[#3B5E18] disabled:opacity-50 transition cursor-pointer"
          >
            <Save size={13} /> {pending ? "Publishing…" : "Publish changes"}
          </button>
        </div>
      </form>
    </div>
  );
}

function NewEntryForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [, formAction, pending] = useActionState<ActionResult, FormData>(
    async (prev, fd) => {
      const result = await createSiteContent(prev, fd);
      if (result.success) {
        showToast("New content entry created", "success");
        router.refresh();
        onDone();
      } else if (result.error) {
        showToast(result.error, "error");
      }
      return result;
    },
    {},
  );

  return (
    <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 mb-6">
      <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#F3F4F6]">
        <h3
          className="text-sm font-bold text-black"
          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
        >
          New Content Block
        </h3>
        <button
          type="button"
          onClick={onDone}
          className="no-btn-slide p-1 rounded-md text-[#6B7280] hover:text-black hover:bg-[#F3F4F6] transition cursor-pointer"
          aria-label="Close"
        >
          <X size={16} />
        </button>
      </div>

      <form action={formAction} className="space-y-4">
        <FormField label="Identifier Key" name="key" required placeholder="e.g. home.hero.headline" />
        <div>
          <label htmlFor="value" className="block text-xs font-semibold text-[#333333] mb-1.5">
            Value (JSON format)
          </label>
          <textarea
            id="value"
            name="value"
            required
            rows={3}
            placeholder={'"Your text here" or {"heading": "Title"}'}
            className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs sm:text-sm font-mono text-[#333333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition"
          />
        </div>
        <div className="flex items-center gap-2 pt-1">
          <SubmitButton pending={pending} label="Publish new content block" />
          <button
            type="button"
            onClick={onDone}
            className="no-btn-slide px-3.5 py-2 text-xs font-medium text-[#4B5563] bg-white border border-[#E5E7EB] hover:bg-[#F9FAFB] rounded-lg transition cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

export function CmsEditor({ entries }: { entries: Entry[] }) {
  const [showNew, setShowNew] = useState(false);
  const [search, setSearch] = useState("");

  const filtered = entries.filter((e) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      e.key.toLowerCase().includes(q) ||
      JSON.stringify(e.value).toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Website Content"
        description={`${entries.length} content block${entries.length !== 1 ? "s" : ""} configured across public pages.`}
        action={
          <button
            type="button"
            onClick={() => setShowNew(true)}
            className="no-btn-slide inline-flex items-center gap-2 bg-[#47701E] text-white font-semibold rounded-lg px-4 py-2 min-h-[38px] text-xs sm:text-sm hover:bg-[#3B5E18] transition cursor-pointer"
          >
            <Plus size={16} />
            <span>New Entry</span>
          </button>
        }
      />

      {showNew && <NewEntryForm onDone={() => setShowNew(false)} />}

      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs font-medium text-[#6B7280]">
            Showing <span className="font-semibold text-black">{filtered.length}</span> of{" "}
            {entries.length} entries
          </p>
          <div className="relative sm:w-72">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none"
            />
            <input
              type="text"
              placeholder="Filter by key or content…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 h-9 rounded-lg border border-[#D1D5DB] bg-white text-xs sm:text-sm text-[#333333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            embedded
            message={
              search
                ? "No content entries match your filter."
                : "No site content entries configured yet."
            }
            action={
              !search ? (
                <button
                  type="button"
                  onClick={() => setShowNew(true)}
                  className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition cursor-pointer"
                >
                  <Plus size={14} /> Add first content block
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="divide-y divide-[#F3F4F6]">
            {filtered.map((e) => (
              <EditRow key={e.key} entry={e} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
