import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ChevronLeft,
  Check,
  Zap,
  ShieldCheck,
  Truck,
  HelpCircle,
  AlertTriangle,
  ArrowRight,
  Package,
} from "lucide-react";
import {
  getProductBySlug,
  getPublishedProducts,
  getPublishedBlogPosts,
  formatNaira,
  resolveMediaUrl,
} from "@/lib/public-data";
import { isShsCategory } from "@/lib/products-store";
import type { Product } from "@/lib/public-types";
import { AddToCartSection } from "@/components/public/AddToCartSection";
import { ProductMediaGallery } from "@/components/public/ProductMediaGallery";
import { ResponsiveMediaImage } from "@/components/shared/ResponsiveMediaImage";
import { ProductFaqSection, type ProductFaq } from "@/components/public/ProductFaqSection";
import { TechnicalSpecsAccordion } from "@/components/public/TechnicalSpecsAccordion";

type PageProps = {
  params: Promise<{ slug: string }>;
};

const FALLBACK_RECOMMENDED_PRODUCTS: Product[] = [
  {
    id: "sample-micro-inverter",
    name: "Growatt 5kVA SPF 5000ES Hybrid Inverter",
    slug: "growatt-5kva-spf-hybrid-inverter",
    category: "Inverters",
    description: "Integrated 100A MPPT solar charge controller with pure sine wave output.",
    price: 1250000,
    status: "published",
    in_stock: true,
    specs: { "Min, Order": "1unit" },
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
    product_images: [
      {
        id: "1",
        url: "/products/inv-hybrid-max-main.jpg",
        is_main: true,
        product_id: "sample-1",
        sort_order: 1,
        alt_text: "Growatt 5kVA SPF Hybrid Inverter",
      },
    ],
  },
  {
    id: "sample-lithium-battery",
    name: "Felicity 5.12kWh 48V 100Ah LiFePO4 Lithium Battery",
    slug: "felicity-5kwh-lithium-battery",
    category: "Batteries",
    description: "High-density LiFePO4 rack battery with smart BMS.",
    price: 1450000,
    status: "published",
    in_stock: true,
    specs: { "Min, Order": "1unit" },
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
    product_images: [
      {
        id: "2",
        url: "/products/bat-lifepo4-5kwh-sub1.jpg",
        is_main: true,
        product_id: "sample-2",
        sort_order: 1,
        alt_text: "Felicity 5.12kWh LiFePO4 Lithium Battery",
      },
    ],
  },
  {
    id: "sample-mono-panel",
    name: "550W Tier-1 Monocrystalline Half-Cell Solar Panel",
    slug: "tier1-550w-mono-solar-panel",
    category: "Solar Panels",
    description: "High-efficiency multi-busbar PERC solar module.",
    price: 125000,
    status: "published",
    in_stock: true,
    specs: { "Min, Order": "1unit" },
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
    product_images: [
      {
        id: "3",
        url: "/products/panel-mono-550w-main.jpg",
        is_main: true,
        product_id: "sample-3",
        sort_order: 1,
        alt_text: "550W Tier-1 Monocrystalline Half-Cell Solar Panel",
      },
    ],
  },
];

function getSystemPowerMatrix(product: Product) {
  const name = product.name.toLowerCase();
  const cat = (product.category || "").toLowerCase();

  if (name.includes("1kva") || name.includes("starter")) {
    return {
      title: "What Can the 1kVA Starter System Power?",
      summary:
        "Engineered for apartments, small households, students, and home workstations needing clean continuous power for essential electronics.",
      appliances: [
        { name: "LED Lighting", spec: "Up to 8–10 bulbs (10W–15W each)", runtime: "10–14 Hours" },
        { name: "Standing / Ceiling Fans", spec: "2–3 low-wattage fans (65W)", runtime: "8–10 Hours" },
        { name: "LED Smart TV & Decoder", spec: "1 unit (up to 43-inch, ~80W)", runtime: "6–8 Hours" },
        { name: "Laptops & Mobile Phones", spec: "3–4 devices simultaneously", runtime: "Continuous" },
        { name: "Wi-Fi Router & Decoder", spec: "Core networking hardware", runtime: "Continuous" },
      ],
      caution:
        "High-surge inductive loads (refrigerators, deep freezers, air conditioners, electric kettles, pumping machines, and pressing irons) must NOT be connected to a 1kVA system.",
    };
  }

  if (name.includes("3kva") || name.includes("home kit")) {
    return {
      title: "What Can the 3kVA Home System Power?",
      summary:
        "Designed for 2–3 bedroom residential homes and professional offices requiring continuous daily productivity and refrigeration.",
      appliances: [
        { name: "Interior & Perimeter Lighting", spec: "15–20 LED points (~150W total)", runtime: "14–18 Hours" },
        { name: "Ceiling & Standing Fans", spec: "4–6 standard fans", runtime: "10–14 Hours" },
        { name: "LED Smart TVs & Sound System", spec: "2 units (up to 65-inch)", runtime: "8–12 Hours" },
        { name: "Inverter Refrigerator / Small Freezer", spec: "1 unit (energy-efficient A+ rated)", runtime: "12–16 Hours" },
        { name: "Laptops, Printers & Workstations", spec: "Multiple office devices", runtime: "Continuous" },
        { name: "0.5HP–1HP Water Pump", spec: "Intermittent daytime pumping (managed load)", runtime: "1–2 cycles/day" },
      ],
      caution:
        "Do not run high-wattage heating appliances (electric heaters, pressing irons, boiling rings) simultaneously. Pumping machine cycles should be managed while heavy appliances are paused.",
    };
  }

  if (name.includes("5kva") || name.includes("5kw")) {
    return {
      title: "What Can the 5kVA / 5kW Premium System Power?",
      summary:
        "Heavy-duty whole-home and commercial power system. Powers major refrigeration, water pumping, and controlled inverter air conditioning.",
      appliances: [
        { name: "Full Residence Lighting", spec: "25+ LED fixtures and security lights", runtime: "16–24 Hours" },
        { name: "Ceiling Fans & Ventilation", spec: "All rooms (6–8 units)", runtime: "16–20 Hours" },
        { name: "Inverter Refrigerator & Deep Freezer", spec: "2 units simultaneously (Inverter-grade)", runtime: "24 Hours" },
        { name: "Multiple Smart TVs & Sound Systems", spec: "3–4 entertainment setups", runtime: "Continuous" },
        { name: "1HP Inverter Air Conditioner", spec: "1 unit (daytime peak or managed battery)", runtime: "4–6 Hours" },
        { name: "1HP Borehole / Water Pumping Machine", spec: "Intermittent automatic filling", runtime: "Daily operation" },
        { name: "Washing Machine", spec: "1 cycle during peak daylight solar generation", runtime: "1–2 Hours/day" },
      ],
      caution:
        "Air conditioning usage should prioritize high-efficiency inverter models during daytime solar generation to preserve battery cycle life through nighttime hours.",
    };
  }

  if (name.includes("10kva") || name.includes("10kw") || cat.includes("commercial")) {
    return {
      title: "What Can the 10kVA Commercial System Power?",
      summary:
        "Engineered for diagnostic clinics, educational facilities, commercial offices, and estates requiring robust three-phase energy independence.",
      appliances: [
        { name: "Complete Facility Lighting", spec: "50+ LED points and perimeter floodlights", runtime: "24 Hours" },
        { name: "Inverter Air Conditioners", spec: "2–3 units (1.5HP Inverter ACs)", runtime: "6–10 Hours" },
        { name: "Commercial Cold Storage & Freezers", spec: "Multiple refrigeration units", runtime: "24 Hours" },
        { name: "Office Workstations, Servers & CCTV", spec: "Full enterprise IT stack", runtime: "24 Hours" },
        { name: "Submersible Borehole Pump", spec: "1.5HP–2HP pumping system", runtime: "Automatic cycles" },
      ],
      caution:
        "Enterprise load profiles should undergo an on-site technical energy audit by Pet-Feb engineers to calibrate array tilt and battery capacity to operational requirements.",
    };
  }

  // Component fallback
  return {
    title: `Operating Scope & Compatibility: ${product.name}`,
    summary:
      "Engineered as a core component within clean solar energy architectures across Nigeria. Tested for high thermal tolerance, low harmonic distortion, and grid stability.",
    appliances: [
      { name: "Certified Solar Integration", spec: "Compatible with standard hybrid inverters and battery buses", runtime: "Continuous" },
      { name: "High Operating Efficiency", spec: "Designed to minimize conversion losses and heat buildup", runtime: "Continuous" },
      { name: "Surge & Thermal Protection", spec: "Built-in protection circuitry against voltage spikes and over-discharge", runtime: "Continuous" },
    ],
    caution:
      "Ensure electrical installation is conducted by certified Pet-Feb technicians in compliance with Nigerian Electrical Management Services Agency (NEMSA) standards.",
  };
}

function getProductFaqs(product: Product): ProductFaq[] {
  const name = product.name;
  return [
    {
      question: `What appliances can ${name} realistically run?`,
      answer:
        "System runtimes depend on your total continuous load, battery capacity, and daytime solar irradiation. Essential electronics (LED lights, fans, TVs, laptops) run effortlessly. High-surge appliances like water pumps and inverter refrigerators can be supported on 3kVA and 5kVA+ systems with proper load management.",
    },
    {
      question: "Is professional installation included in the listed price?",
      answer:
        "The displayed price covers the certified hardware package. Professional installation by certified Pet-Feb engineers is available nationwide as an optional add-on during checkout or following an on-site assessment.",
    },
    {
      question: "What warranty coverage is included and how do I get support?",
      answer:
        "All equipment includes verified manufacturer and Pet-Feb warranty coverage against technical defects. If you ever require servicing, our dedicated engineering teams in Port Harcourt, Abuja, and Lagos provide rapid nationwide support.",
    },
  ];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    return {
      title: "Product Not Found | Pet-Feb Solar",
    };
  }

  const mainImg =
    product.product_images?.find((img) => img.is_main) || product.product_images?.[0];
  const ogImage = resolveMediaUrl(mainImg?.url);

  return {
    title: `${product.name} | Pet-Feb Solar`,
    description:
      product.description ||
      `Buy ${product.name} from Pet-Feb Solar. Genuine equipment, certified warranties, and installation across Nigeria.`,
    openGraph: ogImage
      ? {
          title: product.name,
          description: product.description || undefined,
          images: [{ url: ogImage }],
        }
      : undefined,
  };
}

export default async function ProductDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const [allProducts, blogPosts] = await Promise.all([
    getPublishedProducts(),
    getPublishedBlogPosts(),
  ]);

  const dbRelated = allProducts.filter((p) => p.id !== product.id).slice(0, 3);
  const relatedProducts =
    dbRelated.length >= 3
      ? dbRelated
      : [
          ...dbRelated,
          ...FALLBACK_RECOMMENDED_PRODUCTS.filter(
            (fb) => fb.slug !== product.slug && !dbRelated.some((r) => r.slug === fb.slug)
          ),
        ].slice(0, 3);

  const relatedArticles = blogPosts.slice(0, 3);

  const mainImg =
    product.product_images?.find((img) => img.is_main) || product.product_images?.[0];
  const mainImgUrl = resolveMediaUrl(mainImg?.url);
  const fallbackImg =
    product.category.toLowerCase().includes("panel") ||
    product.name.toLowerCase().includes("panel")
      ? "/products/panel-mono-550w-main.jpg"
      : "/products/bat-lifepo4-5kwh-sub1.jpg";
  const displayMainImg = mainImgUrl || fallbackImg;

  const isShs = isShsCategory(product.category);
  const powerMatrix = getSystemPowerMatrix(product);
  const faqs = getProductFaqs(product);

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: displayMainImg.startsWith("http")
      ? displayMainImg
      : `https://petfeb.com${displayMainImg}`,
    sku: product.id,
    brand: {
      "@type": "Brand",
      name: "Pet-Feb Solar",
    },
    offers: {
      "@type": "Offer",
      url: `https://petfeb.com/shop/${product.slug}`,
      priceCurrency: "NGN",
      price: product.price,
      itemCondition: "https://schema.org/NewCondition",
      availability: product.in_stock
        ? "https://schema.org/InStock"
        : "https://schema.org/PreOrder",
      seller: {
        "@type": "Organization",
        name: "Pet-Feb Solar",
      },
    },
  };

  return (
    <div className="bg-white pb-16 sm:pb-24 overflow-x-clip font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />
      {/* ── Unified Page Header & Breadcrumb Band ────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-6 sm:pt-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 sm:pb-5 border-b border-[#D9D9D9] mb-6 sm:mb-8">
          {/* Left: Yellow dot + Heading */}
          <div className="flex items-center gap-3">
            <span
              className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#F5B82E] shrink-0"
              aria-hidden="true"
            />
            <span className="font-heading font-bold text-[20px] sm:text-[28px] lg:text-[34px] text-[#333333] tracking-[0.5px] uppercase leading-tight">
              Pet-Feb Solar Shop
              <span className="text-[#7BB042]">.</span>
            </span>
          </div>

          {/* Right: Breadcrumb & Back to Shop Button */}
          <div className="flex items-center justify-between sm:justify-end gap-3 text-xs sm:text-sm">
            <nav aria-label="Breadcrumb" className="hidden md:flex items-center gap-2 text-gray-500 font-sans">
              <Link href="/shop" className="hover:text-[#3F6B1A] transition">
                Shop
              </Link>
              <span>/</span>
              <Link
                href={`/shop?category=${encodeURIComponent(product.category)}`}
                className="hover:text-[#3F6B1A] transition font-medium text-gray-700"
              >
                {product.category}
              </Link>
              <span>/</span>
              <span className="text-gray-900 font-semibold truncate max-w-[220px]">
                {product.name}
              </span>
            </nav>

            <Link
              href="/shop"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black hover:bg-[#3F6B1A] text-white font-heading font-semibold text-xs sm:text-sm transition shrink-0"
            >
              <ChevronLeft className="w-4 h-4 text-[#F5B82E]" />
              <span>Back to Shop</span>
            </Link>
          </div>
        </div>
      </section>

      {/* ── Main Product Showcase Section (Black Outer Frame + White Inner Card) ────── */}
      <section className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 mb-10 sm:mb-12">
        <div className="bg-black text-white rounded-[24px] sm:rounded-[32px] p-3.5 sm:p-6 lg:p-8 shadow-2xl">
          <div className="bg-white text-black rounded-[20px] sm:rounded-[26px] p-4 sm:p-6 lg:p-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-start">
              {/* Left Column: Sticky Product Gallery (6 cols) */}
              <div className="lg:col-span-6 w-full lg:sticky lg:top-28">
                <ProductMediaGallery
                  productName={product.name}
                  defaultMainUrl={displayMainImg}
                  images={product.product_images}
                />
              </div>

              {/* Right Column: Product Info, Bundle, Actions & Buy Small (6 cols) */}
              <div className="lg:col-span-6 w-full">
                <AddToCartSection
                  product={{
                    id: product.id,
                    name: product.name,
                    slug: product.slug,
                    description: product.description,
                    price: product.price,
                    in_stock: product.in_stock,
                    category: product.category,
                    imageUrl: displayMainImg,
                    specs: product.specs,
                  }}
                  compatibilityBundle={product.compatibility_bundle ?? null}
                  accessories={product.accessories ?? []}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Technical Specifications Accordion (Full-Width, Collapsed by Default on All Products) ── */}
      <section className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 mb-10 sm:mb-12">
        <TechnicalSpecsAccordion
          productName={product.name}
          category={product.category}
          specs={product.specs}
        />
      </section>

      {/* ── Operating Scope ("What Can This System Power?") — SHS Products Only ───────── */}
      {isShs && (
        <section className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 mb-10 sm:mb-12">
          <div className="bg-[#F8F9FA] border border-gray-200 rounded-[24px] sm:rounded-[28px] p-5 sm:p-8 lg:p-10 space-y-6">
            <div className="space-y-2.5 max-w-3xl">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-full bg-[#7BB042] flex items-center justify-center shrink-0">
                  <Zap className="w-3.5 h-3.5 text-white fill-white" />
                </div>
                <h2 className="font-heading font-bold text-[20px] sm:text-[26px] text-gray-950 tracking-tight">
                  {powerMatrix.title}
                </h2>
              </div>
              <p className="text-xs sm:text-sm lg:text-base text-gray-600 leading-relaxed font-sans">
                {powerMatrix.summary}
              </p>
            </div>

            {/* Appliances Table Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {powerMatrix.appliances.map((app, i) => (
                <div
                  key={i}
                  className="bg-white rounded-[16px] border border-gray-200/90 p-4 sm:p-5 flex flex-col justify-between space-y-3 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-heading font-bold text-[15px] sm:text-[16px] text-gray-950">
                      {app.name}
                    </div>
                    <span className="font-heading font-semibold text-[11px] px-2 py-0.5 rounded-full bg-[#E8F3DA] text-[#3F6B1A] shrink-0">
                      Supported
                    </span>
                  </div>
                  <div className="space-y-1 text-xs sm:text-[13px]">
                    <div className="text-gray-500 font-medium">Quantity / Load:</div>
                    <div className="text-gray-900 font-semibold">{app.spec}</div>
                  </div>
                  <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs">
                    <span className="text-gray-500">Typical Runtime:</span>
                    <span className="font-heading font-bold text-[#3F6B1A]">{app.runtime}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Technical Load Disclaimer Banner */}
            <div className="p-4 rounded-[16px] bg-amber-50/90 border border-amber-200 text-amber-950 text-xs sm:text-sm flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-heading font-bold block">
                  Engineering Load Note:
                </span>
                <p className="text-amber-900/90 leading-relaxed font-sans">
                  {powerMatrix.caution} Appliance runtimes are estimates based on standard battery depths of discharge and daylight solar irradiation. Actual runtime varies based on continuous concurrent usage.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── Balanced 2-Column Hardware Package & Nationwide Delivery Section ──────────── */}
      <section className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 mb-10 sm:mb-12">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Left Card: What's Included in the Box */}
          <div className="bg-[#F2F7EC] rounded-[24px] border border-[#D6E7C4] p-5 sm:p-7 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white border border-[#D6E7C4] flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5 text-[#3F6B1A]" />
                </div>
                <h2 className="font-heading font-bold text-[18px] sm:text-[20px] text-gray-950">
                  What&apos;s Included in the Box?
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-sans text-xs sm:text-sm">
                <div className="bg-white/90 rounded-xl p-3.5 border border-[#D6E7C4]/80 space-y-1">
                  <div className="flex items-center gap-1.5 text-[#3F6B1A] font-heading font-bold">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Primary Hardware</span>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Factory-certified {product.name} in sealed protective packaging.
                  </p>
                </div>

                <div className="bg-white/90 rounded-xl p-3.5 border border-[#D6E7C4]/80 space-y-1">
                  <div className="flex items-center gap-1.5 text-[#3F6B1A] font-heading font-bold">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Mounting &amp; Lugs</span>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Standard mounting plates, hardware lugs, and connection terminals.
                  </p>
                </div>

                <div className="bg-white/90 rounded-xl p-3.5 border border-[#D6E7C4]/80 space-y-1">
                  <div className="flex items-center gap-1.5 text-[#3F6B1A] font-heading font-bold">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Warranty &amp; Manual</span>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    OEM user manual, wiring schematic, and official warranty certificate.
                  </p>
                </div>
              </div>
            </div>

            <p className="pt-3 border-t border-[#D6E7C4] text-xs text-gray-700 font-sans">
              <strong>Certified Installation:</strong> Baseline price covers hardware. Professional NEMSA-compliant Pet-Feb installation can be selected at checkout.
            </p>
          </div>

          {/* Right Card: Logistics & Nationwide Delivery Terms */}
          <div className="bg-white rounded-[24px] border border-gray-200 p-5 sm:p-7 flex flex-col justify-between space-y-5 shadow-xs">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#F2F7EC] border border-[#D6E7C4] flex items-center justify-center shrink-0">
                  <Truck className="w-5 h-5 text-[#3F6B1A]" />
                </div>
                <h2 className="font-heading font-bold text-[18px] sm:text-[20px] text-gray-950">
                  Logistics &amp; Nationwide Delivery
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-sans text-xs sm:text-sm">
                <div className="bg-[#F8F9FA] rounded-xl p-3.5 border border-gray-200/80 space-y-1">
                  <strong className="font-heading font-bold text-gray-900 block">
                    Express Hubs
                  </strong>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    <strong>24–48 hours</strong> dispatch across Port Harcourt, Lagos, and Abuja.
                  </p>
                </div>

                <div className="bg-[#F8F9FA] rounded-xl p-3.5 border border-gray-200/80 space-y-1">
                  <strong className="font-heading font-bold text-gray-900 block">
                    All 36 States
                  </strong>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    <strong>3–5 business days</strong> nationwide delivery via regional logistics hubs.
                  </p>
                </div>

                <div className="bg-[#F8F9FA] rounded-xl p-3.5 border border-gray-200/80 space-y-1">
                  <strong className="font-heading font-bold text-gray-900 block">
                    Insured Transit
                  </strong>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Full transit insurance and live dispatch tracking provided on every order.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 font-sans">
              <span>Need a custom site energy audit before ordering?</span>
              <Link
                href="/contact"
                className="font-heading font-bold text-[#3F6B1A] hover:underline inline-flex items-center gap-1"
              >
                <span>Request Site Assessment</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Product FAQs & Verified Project Reviews Strip ─────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 mb-10 sm:mb-12 space-y-5">
        <div className="bg-[#F8F9FA] border border-gray-200 rounded-[24px] sm:rounded-[28px] p-5 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="w-5 h-5 text-[#7BB042]" />
            <h2 className="font-heading font-bold text-[19px] sm:text-[22px] text-gray-950">
              Frequently Asked Questions
            </h2>
          </div>
          <ProductFaqSection productName={product.name} faqs={faqs} />
        </div>

        <div className="bg-white border border-gray-200 rounded-[20px] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h3 className="font-heading font-bold text-sm sm:text-[15px] text-gray-950 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#7BB042]" />
              Verified Project Reviews Policy
            </h3>
            <p className="text-xs sm:text-sm text-gray-600 font-sans">
              Pet-Feb values transparent customer feedback. We only publish verified reviews gathered from actual post-installation surveys.
            </p>
          </div>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-heading font-bold text-[#3F6B1A] hover:underline shrink-0"
          >
            <span>Explore Real Installed Projects</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>

      {/* ── Recommended Products Section (Yellow Card) ────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 mb-10 sm:mb-12">
        <div className="bg-[#F5B82E] border border-[#D9D9D9] rounded-[24px] sm:rounded-[28px] p-4 sm:p-8 lg:p-10 relative overflow-hidden">
          <div className="flex flex-col gap-1.5 max-w-[742px] mb-6 sm:mb-7 relative">
            <div className="flex items-center gap-2.5">
              <div className="w-[22px] h-[22px] rounded-full bg-black flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 text-[#F5B82E] stroke-[3]" />
              </div>
              <h2 className="font-heading font-bold text-[20px] sm:text-[26px] text-black leading-tight">
                Recommended Solar Solutions
              </h2>
            </div>
            <p className="font-sans font-normal text-xs sm:text-sm lg:text-base text-[#242424] leading-relaxed">
              Explore complementary equipment and alternate capacity options to match your energy demand.
            </p>
          </div>

          {/* 3 Uniform Product Cards with Full-Size Uncropped Image Containers */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 items-stretch relative">
            {relatedProducts.map((rel) => {
              const relMainImg =
                rel.product_images?.find((img) => img.is_main) ||
                rel.product_images?.[0];
              const relImg =
                relMainImg?.url ||
                (rel.category.toLowerCase().includes("battery")
                  ? "/products/bat-lifepo4-5kwh-sub1.jpg"
                  : "/products/inv-hybrid-max-main.jpg");

              const specSummary =
                rel.specs?.["Min, Order"] ||
                rel.specs?.["Min Order"] ||
                "Min. Order: 1 unit";

              return (
                <div
                  key={rel.id}
                  className="bg-white rounded-[20px] p-4 sm:p-5 shadow-sm flex flex-col justify-between hover:shadow-md transition-all group h-full"
                >
                  <div className="flex flex-col gap-3.5 w-full">
                    {/* Tall Full-Image Stage (Uniform Card Height + Zero Cropping) */}
                    <Link
                      href={`/shop/${rel.slug}`}
                      className="h-[300px] sm:h-[340px] rounded-[16px] bg-[#F4F6F3] overflow-hidden relative flex items-center justify-center p-2"
                      aria-label={`View ${rel.name}`}
                    >
                      <ResponsiveMediaImage
                        src={resolveMediaUrl(relImg) || relImg}
                        alt={rel.name}
                        variantRole="card"
                        thumbnailUrl={relMainImg?.thumbnail_url}
                        mobileUrl={relMainImg?.mobile_url}
                        width={relMainImg?.width}
                        height={relMainImg?.height}
                        className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </Link>

                    <div className="space-y-1">
                      <span className="text-[10px] font-heading font-bold uppercase tracking-wider text-[#3F6B1A] bg-[#E8F3DA] px-2.5 py-0.5 rounded-full inline-block">
                        {rel.category}
                      </span>
                      <h3 className="font-heading font-bold text-[17px] sm:text-[19px] text-black line-clamp-1 pt-0.5">
                        <Link
                          href={`/shop/${rel.slug}`}
                          className="hover:text-[#3F6B1A] transition"
                        >
                          {rel.name}
                        </Link>
                      </h3>
                    </div>

                    <div className="flex items-end justify-between gap-2 pt-1 border-t border-gray-100">
                      <span className="font-heading font-bold text-[19px] sm:text-[21px] text-[#111827]">
                        {formatNaira(rel.price)}
                      </span>
                      <span className="font-sans text-xs text-[#5C5C5C]">
                        {specSummary}
                      </span>
                    </div>
                  </div>

                  <div className="pt-4 w-full">
                    <Link
                      href={`/shop/${rel.slug}`}
                      className="bg-black text-[#F2F7EC] font-heading font-bold text-sm sm:text-[15px] rounded-[12px] min-h-[46px] px-4 py-2.5 flex items-center justify-center hover:bg-[#3F6B1A] transition text-center w-full"
                    >
                      View Details
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── PHASE 3 J: Related Educational & Installation Articles ─────────────────────── */}
      {relatedArticles.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8">
          <div className="bg-[#F8F9FA] border border-gray-200 rounded-[24px] p-4 sm:p-10 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-heading font-bold text-[20px] sm:text-[24px] text-gray-950">
                  Solar Guides &amp; Installation Articles
                </h2>
                <p className="text-xs sm:text-sm text-gray-600 font-sans mt-0.5">
                  Learn how to choose, size, and maintain your solar energy setup for maximum lifespan.
                </p>
              </div>
              <Link
                href="/blog"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-heading font-semibold text-[#3F6B1A] hover:underline"
              >
                <span>Read More Articles</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {relatedArticles.map((art) => (
                <Link
                  key={art.id}
                  href={`/blog/${art.slug}`}
                  className="bg-white rounded-[16px] border border-gray-200 p-4 space-y-3 hover:shadow-sm hover:border-[#7BB042]/50 transition block group"
                >
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-heading font-semibold uppercase tracking-wider text-[#7BB042]">
                      {art.category || "Solar Education"}
                    </span>
                    <h3 className="font-heading font-bold text-[15px] sm:text-[16px] text-gray-950 group-hover:text-[#3F6B1A] transition line-clamp-2">
                      {art.title}
                    </h3>
                  </div>
                  {art.body && (
                    <p className="text-xs text-gray-600 line-clamp-2 font-sans leading-relaxed">
                      {art.body.slice(0, 120)}...
                    </p>
                  )}
                  <div className="pt-2 flex items-center text-xs font-heading font-semibold text-[#3F6B1A] group-hover:underline">
                    <span>Read Article</span>
                    <ArrowRight className="w-3 h-3 ml-1" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
