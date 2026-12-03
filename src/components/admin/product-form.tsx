"use client";

import { useActionState, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  createProduct,
  updateProduct,
  deleteProductImage,
  setMainImage,
  attachAccessory,
  detachAccessory,
  createAccessory,
  type ActionResult,
} from "@/app/actions/products";
import { PageHeader, FormField, useUnsavedChanges } from "./ui";
import { useToast } from "./toast";
import { AdminImageDropzone } from "./admin-image-dropzone";
import { ResponsiveMediaImage } from "@/components/shared/ResponsiveMediaImage";
import { Select } from "@/components/ui/select";
import { DEFAULT_ACCESSORIES, isShsCategory } from "@/lib/products-store";
import {
  ADMIN_IMAGE_ACCEPT_ATTR,
  deriveProcessedImageVariants,
  formatCategoryUploadHint,
  validateClientImageSelection,
} from "@/services/media/formats";
import {
  formatBytesCompact,
  getExtensionLabel,
  uploadAdminMediaFile,
} from "@/lib/admin-media-upload";
import { Upload, Star, X, LinkIcon, Unlink, ArrowLeft, Plus, CheckCircle2, ImageIcon, Loader2, AlertTriangle, PackagePlus, FileImage, AlertCircle } from "lucide-react";

type ProductImage = {
  id: string;
  url: string;
  thumbnail_url?: string | null;
  mobile_url?: string | null;
  alt_text: string;
  sort_order: number;
  is_main: boolean;
};
type Accessory = {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  image_url?: string | null;
  status: string;
};
type Product = {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  category: string;
  status: string;
  in_stock?: boolean;
  compatibility_bundle_accessory_id?: string | null;
  specs: Record<string, unknown>;
  product_images: ProductImage[];
};

export function ProductForm({
  product,
  allAccessories,
  attachedIds,
  stockIsVerified = false,
  canViewInventory = false,
  canUpdateStock = true,
}: {
  product?: Product;
  allAccessories: Accessory[];
  attachedIds: string[];
  stockIsVerified?: boolean;
  canViewInventory?: boolean;
  canUpdateStock?: boolean;
}) {
  const isEdit = !!product;
  const router = useRouter();
  const { showToast } = useToast();

  const [isDirty, setIsDirty] = useState(false);
  useUnsavedChanges(isDirty);

  type StagedProductFile = {
    file: File;
    previewUrl: string;
    name: string;
    size: number;
    ext: string;
    previewFailed?: boolean;
  };

  // Image upload previews & staged files (declared before useActionState callbacks)
  const fileRef = useRef<HTMLInputElement>(null);
  const [stagedImages, setStagedImages] = useState<StagedProductFile[]>([]);
  const [makeMain, setMakeMain] = useState(false);
  const [isDragOverGallery, setIsDragOverGallery] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);

  const clearAllStaged = () => {
    setStagedImages((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
    if (fileRef.current) fileRef.current.value = "";
  };

  const uploadStagedSequentially = async (
    targetProductId: string,
    startingSortOrder: number
  ): Promise<{ uploaded: number; failedErrors: string[] }> => {
    let uploaded = 0;
    const failedErrors: string[] = [];

    setUploadingImages(true);
    setUploadError(null);

    for (let i = 0; i < stagedImages.length; i++) {
      const item = stagedImages[i];
      setUploadStatusText(
        `Uploading photo ${i + 1} of ${stagedImages.length} (${item.name})…`
      );
      const res = await uploadAdminMediaFile({
        category: "product",
        entityId: targetProductId,
        file: item.file,
        sortOrder: startingSortOrder + i,
        isMain: makeMain && i === 0,
        onProgress: (pct) => {
          setUploadStatusText(
            `Uploading photo ${i + 1} of ${stagedImages.length} (${pct}%)…`
          );
        },
      });
      if (res.ok) {
        uploaded += 1;
      } else {
        failedErrors.push(`${item.name}: ${res.error}`);
      }
    }

    setUploadingImages(false);
    setUploadStatusText(null);
    return { uploaded, failedErrors };
  };

  const action = isEdit ? updateProduct : createProduct;
  const [, formAction, pending] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const result = await action(prev, fd);
    if (result.success) {
      showToast(isEdit ? "Product updated successfully" : "Product created successfully", "success");
      setIsDirty(false);
      if (!isEdit) {
        if (result.id && stagedImages.length > 0) {
          const { uploaded, failedErrors } = await uploadStagedSequentially(result.id, 0);
          if (failedErrors.length > 0) {
            const msg = failedErrors.join(" | ");
            setUploadError(msg);
            showToast(
              uploaded > 0
                ? `Product created; ${uploaded} uploaded, ${failedErrors.length} failed: ${msg}`
                : `Product created, but image upload failed: ${msg}`,
              "error"
            );
          } else {
            showToast(
              `${uploaded} product image${uploaded > 1 ? "s" : ""} optimised & uploaded`,
              "success"
            );
          }
          clearAllStaged();
        }
        router.push("/admin/products");
      } else {
        router.refresh();
      }
    } else if (result.error) {
      showToast(result.error, "error");
    }
    return result;
  }, {});

  const handleUploadStagedToExistingProduct = async () => {
    if (!product || stagedImages.length === 0 || uploadingImages) return;
    const { uploaded, failedErrors } = await uploadStagedSequentially(
      product.id,
      product.product_images.length
    );

    if (failedErrors.length > 0) {
      const msg = failedErrors.join(" | ");
      setUploadError(msg);
      showToast(
        uploaded > 0
          ? `${uploaded} uploaded; ${failedErrors.length} failed: ${msg}`
          : msg,
        "error"
      );
      if (uploaded > 0) router.refresh();
      return;
    }

    showToast(
      `${uploaded} product photo${uploaded > 1 ? "s" : ""} converted, optimised & saved`,
      "success"
    );
    clearAllStaged();
    router.refresh();
  };
  const [attached, setAttached] = useState<string[]>(attachedIds);

  // Merge DB accessories with DEFAULT_ACCESSORIES so admin always has full catalogue options
  const mergedInitialAccessories: Accessory[] = (() => {
    const map = new Map<string, Accessory>();
    for (const acc of allAccessories) {
      map.set(acc.id, acc);
    }
    for (const defAcc of DEFAULT_ACCESSORIES) {
      if (!map.has(defAcc.id)) {
        map.set(defAcc.id, defAcc);
      }
    }
    return Array.from(map.values());
  })();

  const [accessoriesList, setAccessoriesList] = useState<Accessory[]>(mergedInitialAccessories);
  const [statusVal, setStatusVal] = useState<"draft" | "published">(product?.status === "published" ? "published" : "draft");
  const [categoryVal, setCategoryVal] = useState<string>(product?.category ?? "Solar Home System (SHS)");
  const isShs = isShsCategory(categoryVal);

  const initialBundleId =
    product?.compatibility_bundle_accessory_id ||
    (typeof product?.specs?.compatibilityBundleAccessoryId === "string"
      ? product.specs.compatibilityBundleAccessoryId
      : "") ||
    (attachedIds.length > 0 ? attachedIds[0] : "");
  const [bundleAccessoryId, setBundleAccessoryId] = useState<string>(initialBundleId);

  // Accessory creation modal state
  const [showAddAccModal, setShowAddAccModal] = useState(false);
  const [accName, setAccName] = useState("");
  const [accPrice, setAccPrice] = useState("");
  const [accDesc, setAccDesc] = useState("");
  const [accStatus, setAccStatus] = useState<"published" | "draft">("published");
  const [accImageUrl, setAccImageUrl] = useState("");
  const [isUploadingAccImg, setIsUploadingAccImg] = useState(false);
  const [isSavingAcc, setIsSavingAcc] = useState(false);

  const stageSelectedFiles = (rawList: FileList | File[]) => {
    setUploadError(null);
    const incoming = Array.from(rawList);
    if (incoming.length === 0) return;

    const accepted: StagedProductFile[] = [];
    const rejected: string[] = [];

    for (const f of incoming) {
      const check = validateClientImageSelection(f, "product");
      if (check.valid) {
        accepted.push({
          file: f,
          previewUrl: URL.createObjectURL(f),
          name: f.name,
          size: f.size,
          ext: getExtensionLabel(f.name),
        });
      } else {
        rejected.push(`${f.name}: ${check.error}`);
      }
    }

    if (rejected.length > 0) {
      const msg = rejected.join(" · ");
      setUploadError(msg);
      showToast(rejected[0], "error");
    }

    if (accepted.length > 0) {
      setStagedImages((prev) => [...prev, ...accepted]);
    }
  };

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      stageSelectedFiles(e.target.files);
      e.target.value = "";
    }
  };

  const imageControls = (
    <>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploadingImages) setIsDragOverGallery(true);
        }}
        onDragLeave={() => setIsDragOverGallery(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOverGallery(false);
          if (uploadingImages) return;
          if (e.dataTransfer.files?.length) {
            stageSelectedFiles(e.dataTransfer.files);
          }
        }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition cursor-pointer ${
          isDragOverGallery
            ? "border-[#47701E] bg-[#E8F3DA]/60"
            : "border-[#D1D5DB] bg-white hover:border-[#7BB042]"
        } ${uploadingImages ? "opacity-60 pointer-events-none" : ""}`}
      >
        <Upload size={18} className="text-[#47701E] mb-1.5" />
        <p className="text-xs font-semibold text-[#111827]">
          Click to select or drag &amp; drop product photos
        </p>
        <p className="text-[11px] text-[#6B7280] mt-1">
          {formatCategoryUploadHint("product")}
        </p>
        <input
          ref={fileRef}
          type="file"
          name="files"
          disabled={uploadingImages}
          accept={ADMIN_IMAGE_ACCEPT_ATTR}
          multiple
          onChange={handleFilesChange}
          className="sr-only"
        />
      </label>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs font-medium text-[#333] cursor-pointer whitespace-nowrap">
          <input
            type="checkbox"
            checked={makeMain}
            onChange={(e) => setMakeMain(e.target.checked)}
            className="rounded text-[#7BB042] focus:ring-[#7BB042]"
          />
          Make first uploaded photo the primary thumbnail
        </label>
        <button
          type={isEdit ? "button" : "submit"}
          form={isEdit ? undefined : "product-form"}
          onClick={isEdit ? handleUploadStagedToExistingProduct : undefined}
          disabled={isEdit ? uploadingImages || stagedImages.length === 0 : pending || uploadingImages || stagedImages.length === 0}
          className="inline-flex items-center gap-1.5 bg-[#333] hover:bg-black text-white font-semibold rounded-xl px-5 py-2.5 text-xs disabled:opacity-50 transition shadow-sm whitespace-nowrap cursor-pointer"
        >
          {uploadingImages ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}{" "}
          {isEdit
            ? uploadingImages
              ? uploadStatusText || "Uploading…"
              : `Upload ${stagedImages.length > 1 ? `${stagedImages.length} photos` : "photo"}`
            : pending || uploadingImages
              ? uploadStatusText || "Saving…"
              : stagedImages.length > 1
                ? `Create & upload ${stagedImages.length} photos`
                : "Create & upload photo"}
        </button>
      </div>

      {uploadStatusText && (
        <div className="rounded-lg border border-[#C3E49E] bg-[#F2F7EC] px-3 py-2 text-xs font-medium text-[#2F5212]">
          {uploadStatusText}
        </div>
      )}

      {uploadError && (
        <div className="flex items-start gap-2 rounded-lg border border-[#F2B8B5] bg-[#FCE8E6] px-3 py-2 text-xs text-[#8C1D18]">
          <AlertCircle size={14} className="shrink-0 mt-0.5" />
          <span>{uploadError}</span>
        </div>
      )}

      {/* Multi-image preview grid */}
      {stagedImages.length > 0 && (
        <div className="pt-2 border-t border-[#E5E5E5]/60 flex flex-wrap gap-2.5">
          {stagedImages.map((item, i) => (
            <div
              key={`${item.name}-${i}`}
              className="relative group rounded-lg overflow-hidden border border-[#D9D9D9] bg-white w-20 h-20 flex items-center justify-center"
            >
              {!item.previewFailed ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.previewUrl}
                  alt={`Preview ${i + 1}`}
                  onError={() => {
                    setStagedImages((prev) =>
                      prev.map((x, idx) => (idx === i ? { ...x, previewFailed: true } : x))
                    );
                  }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center p-1 text-center bg-[#F2F7EC] w-full h-full">
                  <FileImage size={16} className="text-[#47701E]" />
                  <span className="text-[10px] font-bold text-[#2F5212]">{item.ext}</span>
                  <span className="text-[9px] text-[#5C5C5C]">
                    {formatBytesCompact(item.size)}
                  </span>
                </div>
              )}
              <button
                type="button"
                disabled={uploadingImages}
                onClick={() => {
                  URL.revokeObjectURL(item.previewUrl);
                  setStagedImages((prev) => prev.filter((_, idx) => idx !== i));
                }}
                aria-label={`Remove staged image ${item.name}`}
                className="no-btn-slide absolute top-0.5 right-0.5 bg-white/95 text-[#B3261E] rounded-full p-0.5 shadow-xs hover:bg-[#FCE8E6] cursor-pointer"
              >
                <X size={11} />
              </button>
              <span className="absolute bottom-0 right-0 bg-black/70 text-white text-[9px] px-1 font-bold">
                #{i + 1}
              </span>
            </div>
          ))}
        </div>
      )}

      {!isEdit && (
        <p className="text-[11px] text-[#767676]">
          Selected images are uploaded and auto-optimised one by one right after the product is created.
        </p>
      )}
    </>
  );

  type SpecRow = { id: string; label: string; value: string };

  const initialSpecRows: SpecRow[] = (() => {
    const raw = product?.specs;
    if (!raw || typeof raw !== "object") {
      return [{ id: "spec-0", label: "", value: "" }];
    }
    const entries = Object.entries(raw).filter(
      ([k]) => k !== "compatibilityBundleAccessoryId"
    );
    if (entries.length === 0) {
      return [{ id: "spec-0", label: "", value: "" }];
    }
    return entries.map(([k, v], idx) => ({
      id: `spec-${idx}`,
      label: k,
      value: typeof v === "string" ? v : v == null ? "" : JSON.stringify(v),
    }));
  })();

  const [specRows, setSpecRows] = useState<SpecRow[]>(initialSpecRows);
  const specCounterRef = useRef(initialSpecRows.length);

  const addSpecRow = () => {
    const nextId = `spec-${specCounterRef.current++}`;
    setSpecRows((prev) => [...prev, { id: nextId, label: "", value: "" }]);
    setIsDirty(true);
  };

  const updateSpecRow = (id: string, field: "label" | "value", val: string) => {
    setSpecRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: val } : row))
    );
    setIsDirty(true);
  };

  const removeSpecRow = (id: string) => {
    setSpecRows((prev) => {
      const next = prev.filter((row) => row.id !== id);
      return next.length > 0 ? next : [{ id: `spec-${specCounterRef.current++}`, label: "", value: "" }];
    });
    setIsDirty(true);
  };

  const serializedSpecs = (() => {
    const obj: Record<string, string> = {};
    for (const row of specRows) {
      const k = row.label.trim();
      const v = row.value.trim();
      if (k) {
        obj[k] = v;
      }
    }
    return JSON.stringify(obj);
  })();

  return (
    <div>
      <PageHeader
        title={isEdit ? `Edit: ${product.name}` : "New product"}
        description={isEdit ? `Slug: ${product.slug}` : "Create a new product listing in your catalog"}
        breadcrumbs={[
          { label: "Products", href: "/admin/products" },
          { label: isEdit ? `Edit: ${product.name}` : "New product" },
        ]}
        action={
          <Link
            href="/admin/products"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#3F6B1A] hover:underline"
          >
            <ArrowLeft size={16} /> Back to products
          </Link>
        }
      />

      {/* Main product form */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6 mb-6">
        <form
          id="product-form"
          action={formAction}
          onChange={() => setIsDirty(true)}
          className="space-y-4"
        >
          {isEdit && <input type="hidden" name="id" value={product.id} />}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              label="Product Name"
              name="name"
              defaultValue={product?.name}
              required
              placeholder="e.g. 1kVA Starter Solar Kit"
            />
            <FormField
              label="Slug"
              name="slug"
              defaultValue={product?.slug}
              required
              placeholder="e.g. petfeb-1kva-starter-kit"
            />
          </div>

          <FormField
            label="Description"
            name="description"
            type="textarea"
            defaultValue={product?.description}
            placeholder="Detailed description of features, capacity, and use cases…"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <FormField
              label="Price (₦ NGN)"
              name="price"
              type="number"
              defaultValue={product?.price}
              required
              placeholder="450000"
            />
            <FormField
              label="Category"
              name="category"
              defaultValue={product?.category}
              required
              placeholder="e.g. Solar Home System (SHS)"
            >
              <input
                id="category"
                name="category"
                list="shop-category-options"
                value={categoryVal}
                onChange={(e) => {
                  setCategoryVal(e.target.value);
                  setIsDirty(true);
                }}
                required
                placeholder="e.g. Solar Home System (SHS)"
                className="w-full rounded-lg border border-[#8A8A8A] px-4 py-2.5 text-sm text-[#333] focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-transparent transition bg-white"
              />
              <datalist id="shop-category-options">
                <option value="Solar Home System (SHS)" />
                <option value="Inverters" />
                <option value="Batteries" />
                <option value="Solar Panels" />
                <option value="Charge controllers" />
                <option value="Flood lights" />
                <option value="Solar Fridge" />
                <option value="Solar Pump" />
                <option value="Solar Water Heater" />
                <option value="Solar Power Banks" />
                <option value="Accessories" />
              </datalist>
            </FormField>
            <FormField label="Publish Status" name="status">
              <Select
                id="status"
                name="status"
                value={statusVal}
                onChange={(e) => setStatusVal(e.target.value as "draft" | "published")}
                className="w-full rounded-lg border border-[#8A8A8A] px-4 py-2.5 text-sm text-[#333] focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-transparent transition bg-white"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </Select>
            </FormField>

            <FormField label="Availability" name="in_stock">
              {stockIsVerified || (isEdit && !canUpdateStock) ? (
                <div className="rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs text-[#333333] flex items-center justify-between gap-2">
                  <input
                    type="hidden"
                    name="in_stock"
                    value={product?.in_stock === false ? "false" : "true"}
                  />
                  <span>
                    {stockIsVerified
                      ? `Managed via verified stock (${product?.in_stock === false ? "Out of stock" : "In stock"})`
                      : `Managed by Inventory (${product?.in_stock === false ? "Out of stock" : "In stock"})`}
                  </span>
                  {canViewInventory && (
                    <Link
                      href="/admin/inventory"
                      className="font-semibold text-[#47701E] hover:underline shrink-0"
                    >
                      Open Inventory
                    </Link>
                  )}
                </div>
              ) : (
                <Select
                  id="in_stock"
                  name="in_stock"
                  defaultValue={product?.in_stock === false ? "false" : "true"}
                  className="w-full rounded-lg border border-[#8A8A8A] px-4 py-2.5 text-sm text-[#333] focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-transparent transition bg-white"
                >
                  <option value="true">In stock</option>
                  <option value="false">Out of stock</option>
                </Select>
              )}
            </FormField>
          </div>

          {/* ── Compatibility Bundle Accessory Field (Admin Configuration) ── */}
          <div className="rounded-xl border border-[#D9D9D9] bg-[#F8FAF6] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="compatibility_bundle_accessory_id"
                className="text-xs sm:text-sm font-bold text-[#1B1C1C] flex items-center gap-1.5"
              >
                <PackagePlus className="w-4 h-4 text-[#3F6B1A]" />
                <span>Compatibility Bundle Accessory</span>
              </label>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                  isShs
                    ? "bg-[#E8F3DA] text-[#3F6B1A] border border-[#C3E49E]"
                    : "bg-gray-100 text-gray-600 border border-gray-200"
                }`}
              >
                {isShs ? "Solar Home System (SHS) — Eligible" : "Non-SHS Category — Displays as N/A"}
              </span>
            </div>

            {isShs ? (
              <div className="space-y-2">
                <Select
                  id="compatibility_bundle_accessory_id"
                  name="compatibility_bundle_accessory_id"
                  value={bundleAccessoryId}
                  onChange={(e) => {
                    setBundleAccessoryId(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full rounded-lg border border-[#8A8A8A] px-4 py-2.5 text-sm text-[#333] focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-transparent transition bg-white"
                >
                  <option value="">-- Select Assigned Compatibility Bundle Accessory --</option>
                  {accessoriesList.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </Select>
                {!bundleAccessoryId ? (
                  <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Admin Attention Required:</strong> No Compatibility Bundle Accessory is currently assigned to this SHS product. Please assign an accessory so it displays on the product detail page.
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#3F6B1A] font-medium">
                    Included automatically with this Solar Home System (SHS) product (not sold as a separate cart item).
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <input type="hidden" name="compatibility_bundle_accessory_id" value="" />
                <input
                  id="compatibility_bundle_accessory_id"
                  type="text"
                  value="N/A"
                  disabled
                  readOnly
                  className="w-full rounded-lg border border-[#D9D9D9] bg-gray-100 px-4 py-2.5 text-sm font-semibold text-gray-500 cursor-not-allowed"
                />
                <p className="text-[11px] text-[#5C5C5C]">
                  Compatibility Bundle Accessories apply only to Solar Home System (SHS) products and are not shown on{" "}
                  {categoryVal || "non-SHS"} product detail pages.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-semibold text-black">
                  Technical Specifications
                </label>
                <p className="text-[11px] text-[#5C5C5C] mt-0.5">
                  Add clear, human-readable product specifications (e.g. Panel: 20 x 400W, Battery: 10,000mAh).
                </p>
              </div>
              <button
                type="button"
                onClick={addSpecRow}
                className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#1F3A0B] bg-[#E8F3DA] hover:bg-[#D8EBC2] transition cursor-pointer"
              >
                <Plus size={14} />
                <span>Add Specification</span>
              </button>
            </div>

            <input type="hidden" name="specs" value={serializedSpecs} />

            <div className="space-y-2.5">
              {specRows.map((row, idx) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-2.5 items-center"
                >
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) => updateSpecRow(row.id, "label", e.target.value)}
                    placeholder={idx === 0 ? "e.g. Inverter Capacity" : "Specification name"}
                    aria-label={`Specification ${idx + 1} name`}
                    className="w-full rounded-lg border border-[#D9D9D9] bg-white px-3.5 py-2 text-sm text-black placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/25 focus:border-[#47701E] transition"
                  />
                  <input
                    type="text"
                    value={row.value}
                    onChange={(e) => updateSpecRow(row.id, "value", e.target.value)}
                    placeholder={idx === 0 ? "e.g. 3kVA Hybrid Inverter" : "Specification details"}
                    aria-label={`Specification ${idx + 1} details`}
                    className="w-full rounded-lg border border-[#D9D9D9] bg-white px-3.5 py-2 text-sm text-black placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/25 focus:border-[#47701E] transition"
                  />
                  <button
                    type="button"
                    onClick={() => removeSpecRow(row.id)}
                    className="no-btn-slide w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:text-[#B3261E] hover:bg-[#FEF2F2] hover:border-[#FECACA] transition cursor-pointer justify-self-end sm:justify-self-auto"
                    title="Remove specification"
                    aria-label={`Remove specification ${idx + 1}`}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#F2F2F2]">
            <button
              type="submit"
              onClick={() => setStatusVal("published")}
              disabled={pending}
              className="no-btn-slide inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 size={16} />
              <span>{isEdit ? "Publish Product Changes" : "Publish Product"}</span>
            </button>
            <button
              type="submit"
              onClick={() => setStatusVal("draft")}
              disabled={pending}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-white border border-[#D9D9D9] text-[#333] hover:bg-[#F2F2F2] transition cursor-pointer disabled:opacity-50"
            >
              <span>Save as Draft</span>
            </button>
            <Link
              href="/admin/products"
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#5C5C5C] hover:bg-[#F2F2F2] rounded-lg transition"
            >
              Cancel
            </Link>
          </div>
        </form>
      </div>

      {/* Images section (edit mode only) */}
      {/* Images section */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-black" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
              Product Gallery
            </h2>
            <p className="text-xs text-[#767676]">
              {isEdit
                ? "Manage gallery images and choose the main product thumbnail"
                : "Choose images now — they upload right after the product is created"}
            </p>
          </div>
          <span className="text-xs text-[#5C5C5C] font-semibold bg-[#F8F8F8] border border-[#D9D9D9] px-2.5 py-1 rounded-lg">
            {(isEdit ? product.product_images.length : stagedImages.length)} image
            {(isEdit ? product.product_images.length : stagedImages.length) !== 1 ? "s" : ""}
          </span>
        </div>

        {/* Existing images grid */}
        {isEdit && product.product_images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 mb-6">
              {product.product_images
                .sort((a, b) => a.sort_order - b.sort_order)
                .map((img) => {
                  const thumbSrc =
                    img.thumbnail_url ||
                    deriveProcessedImageVariants(img.url).thumbnailUrl ||
                    img.url;
                  return (
                  <div key={img.id} className="relative group rounded-xl overflow-hidden border border-[#D9D9D9] shadow-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumbSrc} alt={img.alt_text} className="w-full h-36 object-cover bg-[#F2F2F2]" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-end justify-between p-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await setMainImage(img.id, product.id);
                          showToast("Updated main thumbnail", "success");
                          router.refresh();
                        }}
                        title={img.is_main ? "Main thumbnail" : "Set as main thumbnail"}
                        className={`p-1.5 rounded-lg ${img.is_main ? "bg-[#F5B82E] text-black" : "bg-white/95 text-[#333] hover:bg-[#F5B82E]"} transition shadow-sm`}
                      >
                        <Star size={15} fill={img.is_main ? "currentColor" : "none"} />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteProductImage(img.id);
                          showToast("Image removed", "success");
                          router.refresh();
                        }}
                        title="Remove image"
                        className="p-1.5 rounded-lg bg-white/95 text-[#B3261E] hover:bg-[#FCE8E6] transition shadow-sm"
                      >
                        <X size={15} />
                      </button>
                    </div>
                    {img.is_main && (
                      <span className="absolute top-2 left-2 text-[10px] font-bold bg-[#F5B82E] text-black px-2 py-0.5 rounded-md shadow-xs">
                        MAIN
                      </span>
                    )}
                  </div>
                  );
                })}
            </div>
          )}

          {/* Upload new images (supports multiple) */}
          <div className="bg-[#F8F8F8] rounded-xl p-4 sm:p-5 border border-[#E5E5E5] space-y-3">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold text-[#333]">Upload product images</p>
              {stagedImages.length > 0 && (
                <span className="text-[11px] font-semibold text-[#2F5212] bg-[#E8F3DA] px-2 py-0.5 rounded-full">
                  {stagedImages.length} photo{stagedImages.length > 1 ? "s" : ""} staged
                </span>
              )}
            </div>
            <div className="space-y-3">{imageControls}</div>
          </div>
      </div>

      {/* Accessories section (edit mode only) */}
      {isEdit && (
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-[#F2F2F2]">
            <div>
              <h2 className="text-lg font-bold text-black" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                Compatible Accessories
              </h2>
              <p className="text-xs text-[#767676]">Add and link accessories with images and specifications</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#5C5C5C] font-semibold bg-[#F8F8F8] border border-[#D9D9D9] px-2.5 py-1 rounded-lg">
                {attached.length} attached
              </span>
              <button
                type="button"
                onClick={() => setShowAddAccModal(true)}
                className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition cursor-pointer"
              >
                <Plus size={14} /> Add Accessory
              </button>
            </div>
          </div>

          {/* New Accessory Modal / Dialog */}
          {showAddAccModal && (
            <div className="mb-6 p-5 bg-[#F9FAFB] rounded-xl border border-[#7BB042] shadow-sm animate-in fade-in">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-black" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                  Create New Compatible Accessory
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddAccModal(false)}
                  className="p-1 text-[#767676] hover:text-black rounded"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-[#333] mb-1">Accessory Name *</label>
                  <input
                    type="text"
                    value={accName}
                    onChange={(e) => setAccName(e.target.value)}
                    placeholder="e.g. Heavy Duty Battery Rack (4-Tier)"
                    className="w-full rounded-lg border border-[#D9D9D9] px-3 py-2 text-xs text-black bg-white focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#333] mb-1">Price (₦ NGN) *</label>
                  <input
                    type="number"
                    value={accPrice}
                    onChange={(e) => setAccPrice(e.target.value)}
                    placeholder="e.g. 45000"
                    className="w-full rounded-lg border border-[#D9D9D9] px-3 py-2 text-xs text-black bg-white focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
                    required
                  />
                </div>
              </div>

              <div className="mb-4">
                <label className="block text-xs font-semibold text-[#333] mb-1">Description / Details</label>
                <textarea
                  value={accDesc}
                  onChange={(e) => setAccDesc(e.target.value)}
                  placeholder="e.g. Powder-coated steel rack compatible with 100Ah-220Ah tubular or lithium batteries."
                  rows={2}
                  className="w-full rounded-lg border border-[#D9D9D9] px-3 py-2 text-xs text-black bg-white focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
                />
              </div>

              <div className="space-y-4 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-[#333] mb-1.5">Accessory Image</label>
                  <AdminImageDropzone
                    category="accessory"
                    compact
                    currentUrl={accImageUrl || null}
                    altText={accName || "Accessory image"}
                    emptyLabel="Click to browse or drag & drop accessory photo"
                    onUploaded={(res) => setAccImageUrl(res.url)}
                    onClear={() => setAccImageUrl("")}
                    onUploadingChange={setIsUploadingAccImg}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#333] mb-1">Publish Status</label>
                  <Select
                    value={accStatus}
                    onChange={(e) => setAccStatus(e.target.value as "published" | "draft")}
                    className="w-full rounded-lg border border-[#D9D9D9] px-3 py-2 text-xs text-black bg-white focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowAddAccModal(false)}
                  className="px-3 py-1.5 text-xs text-[#5C5C5C] hover:bg-gray-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingAcc || isUploadingAccImg || !accName.trim() || !accPrice.trim()}
                  onClick={async () => {
                    setIsSavingAcc(true);
                    try {
                      const fd = new FormData();
                      fd.append("name", accName.trim());
                      fd.append("price", accPrice.trim());
                      if (accDesc.trim()) fd.append("description", accDesc.trim());
                      fd.append("status", accStatus);
                      if (accImageUrl) fd.append("image_url", accImageUrl);
                      fd.append("attach_to_product_id", product.id);

                      const res = await createAccessory({}, fd);
                      if (res.error) {
                        showToast(res.error, "error");
                      } else {
                        showToast("Compatible accessory created and attached", "success");
                        if (res.accessory) {
                          const newAcc = res.accessory as unknown as Accessory;
                          setAccessoriesList((prev) => [newAcc, ...prev]);
                          setAttached((prev) => [...prev, newAcc.id]);
                        }
                        setShowAddAccModal(false);
                        setAccName("");
                        setAccPrice("");
                        setAccDesc("");
                        setAccImageUrl("");
                      }
                    } catch (err: unknown) {
                      showToast(err instanceof Error ? err.message : "Failed to create accessory", "error");
                    } finally {
                      setIsSavingAcc(false);
                    }
                  }}
                  className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition disabled:opacity-50"
                >
                  {isSavingAcc ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                  <span>Save & Attach Accessory</span>
                </button>
              </div>
            </div>
          )}

          {/* Currently attached */}
          {attached.length > 0 ? (
            <div className="space-y-2 mb-6">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#767676] mb-2">
                Attached to this product ({attached.length})
              </p>
              {attached.map((accId) => {
                const acc = accessoriesList.find((a) => a.id === accId);
                if (!acc) return null;
                return (
                  <div
                    key={accId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F4F9EC] border border-[#C3E49E] rounded-xl p-3 sm:px-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-white border border-[#C3E49E] flex items-center justify-center shrink-0 overflow-hidden">
                        {acc.image_url ? (
                          <ResponsiveMediaImage src={acc.image_url} alt={acc.name} variantRole="thumbnail" className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon size={18} className="text-[#7BB042]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs sm:text-sm font-bold text-[#2F5212] truncate">{acc.name}</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-white text-[#2F5212] border border-[#C3E49E]">
                            ₦{Number(acc.price).toLocaleString()}
                          </span>
                        </div>
                        {acc.description && (
                          <p className="text-[11px] text-[#557B2F] line-clamp-1">{acc.description}</p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        await detachAccessory(product.id, accId);
                        setAttached((prev) => prev.filter((id) => id !== accId));
                        showToast(`Detached ${acc.name}`, "info");
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#B3261E] hover:underline shrink-0"
                    >
                      <Unlink size={13} /> Detach
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-4 text-center text-xs text-[#767676] bg-[#F9FAFB] rounded-xl border border-dashed border-[#D9D9D9] mb-6">
              No compatible accessories currently attached to this product.
            </div>
          )}

          {/* Available to attach from catalog */}
          {accessoriesList.filter((a) => !attached.includes(a.id)).length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#767676] mb-2">
                Available accessories in catalog ({accessoriesList.filter((a) => !attached.includes(a.id)).length})
              </p>
              <div className="space-y-2">
                {accessoriesList
                  .filter((a) => !attached.includes(a.id))
                  .map((acc) => (
                    <div
                      key={acc.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F8F8F8] border border-[#EBEBEB] rounded-xl p-3 sm:px-4 hover:border-[#D9D9D9] transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-white border border-[#E5E7EB] flex items-center justify-center shrink-0 overflow-hidden">
                          {acc.image_url ? (
                            <ResponsiveMediaImage src={acc.image_url} alt={acc.name} variantRole="thumbnail" className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon size={18} className="text-[#9CA3AF]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-[#333] truncate">{acc.name}</span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-white text-[#5C5C5C] border border-[#E5E7EB]">
                              ₦{Number(acc.price).toLocaleString()}
                            </span>
                          </div>
                          {acc.description && (
                            <p className="text-[11px] text-[#767676] line-clamp-1">{acc.description}</p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          await attachAccessory(product.id, acc.id);
                          setAttached((prev) => [...prev, acc.id]);
                          showToast(`Attached ${acc.name}`, "success");
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#3F6B1A] hover:underline shrink-0"
                      >
                        <LinkIcon size={13} /> Attach
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
