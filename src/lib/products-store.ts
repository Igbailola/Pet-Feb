import type { Product, Accessory } from "./public-types";
import { resolvePublicStockStatus } from "@/services/inventory";

export const DEFAULT_ACCESSORIES: Accessory[] = [
  {
    id: "acc-rails-01",
    name: "Heavy-Duty Aluminium Mounting Rails (Set of 4)",
    description: "Anodized corrosion-resistant aluminum roof rails with stainless steel mid/end clamps.",
    price: 45000,
    image_url: "/products/acc-mounting-rails.jpg",
    status: "published",
  },
  {
    id: "acc-cleaning-02",
    name: "Telescopic Solar Panel Cleaning Kit (6-Meter)",
    description: "Soft anti-scratch water-fed brush and extendable pole for rooftop solar panel maintenance.",
    price: 18000,
    image_url: "https://framerusercontent.com/images/h86onno5G4w20Bz4ZvuI3lx6wc.png?width=2444&height=2208",
    status: "published",
  },
  {
    id: "acc-wifi-03",
    name: "Smart Wi-Fi & Cloud Telemetry Dongle",
    description: "Plug-and-play remote monitoring dongle with iOS/Android mobile dashboard and SMS fault alerts.",
    price: 35000,
    image_url: "https://framerusercontent.com/images/ouN3rsXAKyw7PjwEu9a9id2jDhk.png?width=1524&height=764",
    status: "published",
  },
  {
    id: "acc-surge-04",
    name: "Industrial DC Surge Protective Device (SPD) & Breaker Box",
    description: "600V/1000V DC surge arrester with dual bipolar circuit breakers for lightning protection.",
    price: 32000,
    image_url: "https://framerusercontent.com/images/Y3j8zNOm4nfoGxKBpqE07Vb5Nq8.png?width=4032&height=2268",
    status: "published",
  },
  {
    id: "acc-cable-05",
    name: "25mm² Pure Copper Battery Interconnect Cables (Pair)",
    description: "Double-insulated high-amperage copper battery cables with crimped tinned copper lugs.",
    price: 24000,
    image_url: "https://framerusercontent.com/images/1QjfCy9Y4m1AwsOYggwt8cs8oY.png?width=1524&height=764",
    status: "published",
  },
];

export const DEFAULT_PRODUCTS: Product[] = [
  // ─── 1. SOLAR HOME SYSTEM (SHS) ─────────────────────────────
  {
    id: "prod-kit-1kva",
    slug: "petfeb-1kva-starter-kit",
    name: "1kVA Starter Solar Kit",
    description:
      "Compact, reliable plug-and-play solar kit designed for lighting, fans, LED TV, decoding systems, and phone charging in apartments, student lodgings, and small households.",
    price: 450000,
    category: "Solar Home System (SHS)",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: "acc-surge-04",
    compatibility_bundle: DEFAULT_ACCESSORIES[3],
    specs: {
      inverter: "1kVA / 12V Pure Sine Wave Inverter",
      battery: "1 x 100Ah Deep Cycle Tubular Gel Battery",
      panels: "2 x 200W Monocrystalline PV Panels (400W Total)",
      transferTime: "< 10ms Seamless Automatic Changeover",
      estimatedRuntime: "8–12 Hours on continuous standard load",
      warranty: "2 Years Equipment Warranty",
      compatibilityBundleAccessoryId: "acc-surge-04",
    },
    created_at: "2026-01-15T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-kit-1kva-main",
        product_id: "prod-kit-1kva",
        url: "/products/shs-1kva-starter-main.jpg",
        alt_text: "1kVA Starter Solar Kit with hybrid inverter, breaker box, and 25.6V 100Ah ESS battery",
        sort_order: 0,
        is_main: true,
      },
      {
        id: "img-kit-1kva-sub1",
        product_id: "prod-kit-1kva",
        url: "/products/shs-1kva-starter-sub1.jpg",
        alt_text: "1kVA Inverter and energy storage setup",
        sort_order: 1,
        is_main: false,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[0], DEFAULT_ACCESSORIES[3]],
  },
  {
    id: "prod-kit-3kva",
    slug: "petfeb-3kva-home-kit",
    name: "3kVA Home Solar Kit",
    description:
      "Complete home backup system capable of running refrigeration, lighting, home entertainment, fans, and pumping systems with seamless zero-flicker power transfer.",
    price: 1850000,
    category: "Solar Home System (SHS)",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: "acc-rails-01",
    compatibility_bundle: DEFAULT_ACCESSORIES[0],
    specs: {
      systemClassification: "Residence",
      inverter: "3kVA / 24V Smart Hybrid Pure Sine Wave Inverter",
      battery: "2 x 200Ah 12V Heavy-Duty Deep Cycle Batteries",
      panels: "6 x 400W Monocrystalline Solar Panels (2.4kWp)",
      transferTime: "< 8ms Zero-Flicker Automatic UPS Switching",
      estimatedRuntime: "14–18 Hours on residential load",
      warranty: "3 Years Comprehensive Warranty",
      compatibilityBundleAccessoryId: "acc-rails-01",
    },
    created_at: "2026-01-20T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-kit-3kva-main",
        product_id: "prod-kit-3kva",
        url: "/products/shs-3kva-home-main.jpg",
        alt_text: "3kVA Home Solar Kit battery and hybrid inverter setup",
        sort_order: 0,
        is_main: true,
      },
      {
        id: "img-kit-3kva-sub1",
        product_id: "prod-kit-3kva",
        url: "/products/shs-3kva-home-sub1.jpg",
        alt_text: "3kVA Home Solar Kit inverter, lithium battery, and solar modules",
        sort_order: 1,
        is_main: false,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[0], DEFAULT_ACCESSORIES[1], DEFAULT_ACCESSORIES[2]],
  },
  {
    id: "prod-kit-5kva",
    slug: "petfeb-5kva-premium-kit",
    name: "5kVA Premium Hybrid Solar Kit",
    description:
      "High-capacity residential and office solar system powering inverter air conditioners, refrigerators, water pumping machines, laptops, and continuous workstations.",
    price: 3450000,
    category: "Solar Home System (SHS)",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: "acc-wifi-03",
    compatibility_bundle: DEFAULT_ACCESSORIES[2],
    specs: {
      inverter: "5kVA / 48V Low-Frequency Smart Hybrid Inverter",
      battery: "5.12kWh 48V 100Ah LiFePO4 Lithium Battery Rack",
      panels: "8 x 550W Tier-1 Monocrystalline Panels (4.4kWp)",
      transferTime: "< 5ms Sub-Cycle UPS Switching",
      estimatedRuntime: "24/7 continuous uninterrupted operation",
      warranty: "5 Years Battery & Inverter Warranty",
      compatibilityBundleAccessoryId: "acc-wifi-03",
    },
    created_at: "2026-02-01T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-kit-5kva-main",
        product_id: "prod-kit-5kva",
        url: "/products/shs-5kva-premium-main.jpg",
        alt_text: "5kVA Premium Hybrid Solar Kit wall-mounted inverter and LiFePO4 battery system",
        sort_order: 0,
        is_main: true,
      },
      {
        id: "img-kit-5kva-sub1",
        product_id: "prod-kit-5kva",
        url: "/products/shs-5kva-premium-sub1.jpg",
        alt_text: "5kVA Lithium rack battery storage and hybrid inverter setup",
        sort_order: 1,
        is_main: false,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[0], DEFAULT_ACCESSORIES[2], DEFAULT_ACCESSORIES[3], DEFAULT_ACCESSORIES[4]],
  },
  {
    id: "prod-kit-10kva",
    slug: "petfeb-10kva-commercial-kit",
    name: "10kVA Commercial Hybrid Solar Kit",
    description:
      "Heavy-duty commercial energy system designed for medical clinics, supermarkets, multi-room corporate offices, and mini-estates with heavy daytime self-consumption.",
    price: 6800000,
    category: "Solar Home System (SHS)",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: "acc-surge-04",
    compatibility_bundle: DEFAULT_ACCESSORIES[3],
    specs: {
      systemClassification: "Commercial",
      inverter: "10kVA / 48V Industrial Low-Frequency Inverter",
      battery: "15.36kWh High-Cycle LiFePO4 Storage Array (3 x 5.12kWh)",
      panels: "16 x 550W Half-Cell Monocrystalline Modules (8.8kWp)",
      transferTime: "Sub-8ms Continuous Power",
      surgeCapacity: "30kVA (300% Surge for Inductive Motors)",
      warranty: "5 Years Industrial Warranty",
      compatibilityBundleAccessoryId: "acc-surge-04",
    },
    created_at: "2026-02-10T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-kit-10kva-main",
        product_id: "prod-kit-10kva",
        url: "/products/shs-10kva-commercial-main.jpg",
        alt_text: "10kVA Commercial Hybrid Solar Kit 3-unit inverter and LiFePO4 battery array",
        sort_order: 0,
        is_main: true,
      },
      {
        id: "img-kit-10kva-sub1",
        product_id: "prod-kit-10kva",
        url: "/products/shs-10kva-commercial-sub1.jpg",
        alt_text: "10kVA Commercial solar array rooftop installation",
        sort_order: 1,
        is_main: false,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[0], DEFAULT_ACCESSORIES[2], DEFAULT_ACCESSORIES[3]],
  },

  // ─── 2. INVERTERS ──────────────────────────────────────────
  {
    id: "prod-inv-growatt-5kva",
    slug: "growatt-5kva-spf-hybrid-inverter",
    name: "Growatt 5kVA SPF 5000ES Hybrid Inverter",
    description:
      "Integrated 100A MPPT solar charge controller with pure sine wave output, configurable AC/solar input priority, and remote Wi-Fi mobile cloud monitoring.",
    price: 1250000,
    category: "Inverters",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      ratedPower: "5000VA / 5000W Output",
      batteryVoltage: "48VDC",
      mpptController: "100A Integrated High-Voltage MPPT",
      maxPvInput: "450VDC Open Circuit Voltage",
      parallelCapability: "Up to 6 units parallel operation",
      warranty: "2 Years Manufacturer Warranty",
    },
    created_at: "2026-03-01T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-inv-growatt-main",
        product_id: "prod-inv-growatt-5kva",
        url: "/products/inv-hybrid-max-main.jpg",
        alt_text: "Growatt 5kVA SPF Hybrid Inverter installed by Pet-Feb Solar",
        sort_order: 0,
        is_main: true,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[2], DEFAULT_ACCESSORIES[3]],
  },
  {
    id: "prod-inv-felicity-10kva",
    slug: "felicity-10kva-low-frequency-inverter",
    name: "Felicity Solar 10kVA 48V Low-Frequency Inverter",
    description:
      "Industrial-grade copper toroidal transformer inverter with triple surge power capability for heavy inductive compressor and commercial motor loads.",
    price: 2100000,
    category: "Inverters",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      ratedPower: "10,000VA / 8,000W Continuous",
      peakSurge: "24,000W (300% for 20ms)",
      nominalVoltage: "48VDC / 230VAC 50Hz",
      transformer: "Pure Copper Toroidal Transformer",
      peakEfficiency: "> 94%",
      warranty: "2 Years Replacement Warranty",
    },
    created_at: "2026-03-05T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-inv-felicity-main",
        product_id: "prod-inv-felicity-10kva",
        url: "/products/inv-felicity-10kva-main.jpg",
        alt_text: "Felicity Solar 10kVA Low-Frequency Pure Sine Wave Inverter",
        sort_order: 0,
        is_main: true,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[3], DEFAULT_ACCESSORIES[4]],
  },
  {
    id: "prod-inv-petfeb-3kva",
    slug: "petfeb-3kva-smart-sine-wave-inverter",
    name: "Pet-Feb 3kVA 24V Pure Sine Wave Smart Inverter",
    description:
      "High-efficiency domestic inverter with intelligent battery charging profiles, low idle standby consumption, and backlit LCD status display.",
    price: 680000,
    category: "Inverters",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      ratedPower: "3000VA / 2400W",
      batteryVoltage: "24VDC",
      chargingCurrent: "40A Selectable",
      waveform: "Pure Sine Wave (< 3% THD)",
      protection: "Overload, High Temp, Short Circuit, Low Battery",
      warranty: "2 Years Full Warranty",
    },
    created_at: "2026-03-10T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-inv-petfeb-main",
        product_id: "prod-inv-petfeb-3kva",
        url: "/products/inv-evo-smart-main.jpg",
        alt_text: "Pet-Feb 3kVA Smart Pure Sine Wave Inverter",
        sort_order: 0,
        is_main: true,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[3], DEFAULT_ACCESSORIES[4]],
  },

  // ─── 3. BATTERIES ──────────────────────────────────────────
  {
    id: "prod-bat-felicity-5kwh",
    slug: "felicity-5kwh-lithium-battery",
    name: "Felicity 5.12kWh 48V 100Ah LiFePO4 Lithium Battery",
    description:
      "Grade-A lithium iron phosphate cells with integrated intelligent Battery Management System (BMS), 6,000+ deep cycles, and RS485/CAN inverter communication.",
    price: 1450000,
    category: "Batteries",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      nominalCapacity: "100Ah / 5.12kWh",
      nominalVoltage: "51.2VDC",
      cycleLife: "6,000+ Deep Cycles @ 80% DoD",
      bmsProtection: "Overcharge, Overdischarge, Overcurrent, Thermal Runaway",
      communication: "CAN / RS485 / RS232 protocols",
      warranty: "5 Years Performance Warranty",
    },
    created_at: "2026-03-15T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-bat-felicity-main",
        product_id: "prod-bat-felicity-5kwh",
        url: "/products/bat-lifepo4-5kwh-sub1.jpg",
        alt_text: "Felicity 5.12kWh LiFePO4 Low Voltage Energy Storage Lithium Battery",
        sort_order: 0,
        is_main: true,
      },
      {
        id: "img-bat-felicity-sub1",
        product_id: "prod-bat-felicity-5kwh",
        url: "/products/bat-lifepo4-5kwh-main.jpg",
        alt_text: "LiFePO4 5.12kWh Lithium Battery Cabinet installed by Pet-Feb Solar",
        sort_order: 1,
        is_main: false,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[4]],
  },
  {
    id: "prod-bat-powerwall-10kwh",
    slug: "petfeb-10kwh-powerwall-battery",
    name: "Pet-Feb 10kWh Wall-Mounted LiFePO4 Powerwall",
    description:
      "Sleek wall-mounted residential energy storage system engineered with active cell balancing, thermal runaway prevention, and 95% round-trip efficiency.",
    price: 2850000,
    category: "Batteries",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      energyCapacity: "10.24kWh / 200Ah",
      nominalVoltage: "51.2VDC",
      maxDischargeCurrent: "150A Continuous",
      cycleLife: "6,500 Cycles @ 25°C",
      display: "Digital SOC% & Cell Temperature Screen",
      warranty: "5 Years Full Replacement Warranty",
    },
    created_at: "2026-03-18T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-bat-powerwall-main",
        product_id: "prod-bat-powerwall-10kwh",
        url: "/products/bat-powerwall-10kwh-main.jpg",
        alt_text: "Pet-Feb 10kWh Wall-Mounted LiFePO4 Powerwall",
        sort_order: 0,
        is_main: true,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[4]],
  },
  {
    id: "prod-bat-amaron-200ah",
    slug: "amaron-200ah-tubular-battery",
    name: "Amaron 200Ah 12V Tall Tubular Solar Battery",
    description:
      "Heavy-duty deep-cycle lead-acid tubular battery built to endure extreme Nigerian ambient temperatures and frequent deep discharge recovery.",
    price: 385000,
    category: "Batteries",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      capacity: "200Ah @ C10 Rating",
      nominalVoltage: "12V",
      technology: "High-Pressure Cast Tall Tubular Plates",
      electrolyte: "High Acid Volume for Cooler Operation",
      warranty: "2 Years Replacement Warranty",
    },
    created_at: "2026-03-22T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-bat-amaron-main",
        product_id: "prod-bat-amaron-200ah",
        url: "https://framerusercontent.com/images/sP2hoh0nwA36XvBioDrY5MDpFI.png?width=4032&height=2268",
        alt_text: "Amaron 200Ah 12V Tall Tubular Battery",
        sort_order: 0,
        is_main: true,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[4]],
  },

  // ─── 4. SOLAR PANELS ──────────────────────────────────────────
  {
    id: "prod-pan-mono-550w",
    slug: "tier1-550w-mono-solar-panel",
    name: "550W Tier-1 Monocrystalline Half-Cell Solar Panel",
    description:
      "High-efficiency multi-busbar PERC solar module engineered for maximum energy yield even under cloudy or high-heat Nigerian environmental conditions.",
    price: 125000,
    category: "Solar Panels",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      ratedPower: "550W Peak Power (Pmax)",
      cellType: "144 Half-Cut Monocrystalline PERC Cells",
      moduleEfficiency: "21.3%",
      maxSystemVoltage: "1500VDC",
      frame: "35mm Anodized Aluminium Alloy",
      warranty: "12 Years Product / 25 Years Linear Performance",
    },
    created_at: "2026-04-01T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-pan-550w-main",
        product_id: "prod-pan-mono-550w",
        url: "/products/panel-mono-550w-main.jpg",
        alt_text: "550W Tier-1 Monocrystalline Half-Cell Solar Panel",
        sort_order: 0,
        is_main: true,
      },
      {
        id: "img-pan-550w-sub1",
        product_id: "prod-pan-mono-550w",
        url: "/products/panel-mono-550w-sub1.jpg",
        alt_text: "550W Monocrystalline Solar Panel Rooftop Array",
        sort_order: 1,
        is_main: false,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[0], DEFAULT_ACCESSORIES[1]],
  },
  {
    id: "prod-pan-bifacial-450w",
    slug: "450w-bifacial-solar-panel",
    name: "450W Bifacial Dual-Glass Monocrystalline PV Panel",
    description:
      "Dual-glass bifacial architecture generating up to 25% additional power from rear-side ground reflection, with anti-PID and anti-microcrack durability.",
    price: 110000,
    category: "Solar Panels",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      ratedPower: "450W (+25% Bifacial Yield Gain)",
      glass: "2.0mm Front + 2.0mm Rear Heat-Strengthened Glass",
      moduleEfficiency: "20.8%",
      fireRating: "Class A Fire Resistance",
      junctionBox: "IP68 with Bypass Diodes",
      warranty: "30 Years Linear Power Warranty",
    },
    created_at: "2026-04-05T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-pan-450w-main",
        product_id: "prod-pan-bifacial-450w",
        url: "/products/panel-bifacial-450w-main.jpg",
        alt_text: "450W Bifacial Dual-Glass Monocrystalline Panel",
        sort_order: 0,
        is_main: true,
      },
      {
        id: "img-pan-450w-sub1",
        product_id: "prod-pan-bifacial-450w",
        url: "/products/panel-bifacial-450w-sub1.jpg",
        alt_text: "450W Bifacial Solar Panel Rooftop Installation",
        sort_order: 1,
        is_main: false,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[0], DEFAULT_ACCESSORIES[1]],
  },

  // ─── 5. CHARGE CONTROLLERS ──────────────────────────────────
  {
    id: "prod-cc-mppt-60a",
    slug: "60a-mppt-smart-charge-controller",
    name: "60A MPPT Smart Solar Charge Controller (12V/24V/48V)",
    description:
      "Ultra-fast maximum power point tracking with 99.5% efficiency, automatic battery voltage recognition, and multi-stage programmable charging algorithms.",
    price: 145000,
    category: "Charge Controllers",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      maxChargeCurrent: "60A",
      batteryVoltage: "12V / 24V / 36V / 48V Auto Detect",
      maxPvVoc: "150VDC Max Open Circuit",
      mpptEfficiency: "> 99.5%",
      cooling: "Die-Cast Heat Sink Convection Cooling",
      warranty: "2 Years Replacement Warranty",
    },
    created_at: "2026-04-10T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-cc-60a-main",
        product_id: "prod-cc-mppt-60a",
        url: "https://framerusercontent.com/images/50LeTCmNyusbHkKeDFtzG7XcuI0.png?width=2444&height=2208",
        alt_text: "60A MPPT Smart Solar Charge Controller",
        sort_order: 0,
        is_main: true,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[3]],
  },
  {
    id: "prod-cc-mppt-100a",
    slug: "100a-high-voltage-mppt-controller",
    name: "100A High-Voltage Solar MPPT Controller",
    description:
      "Commercial-grade MPPT regulator with support for up to 200V PV open-circuit input, Bluetooth telemetry, and dual smart cooling fans.",
    price: 240000,
    category: "Charge Controllers",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      maxChargeCurrent: "100A",
      pvOpenCircuitVoltage: "200VDC Max",
      nominalPvInput: "5400W @ 48V Bank",
      display: "Multifunction Color LCD + RS485 Comm",
      cooling: "Dual Intelligent Temperature-Controlled Fans",
      warranty: "2 Years Full Warranty",
    },
    created_at: "2026-04-15T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-cc-100a-main",
        product_id: "prod-cc-mppt-100a",
        url: "https://framerusercontent.com/images/LyQItTyVKaZ2rEqNlufBHms8.png?width=2444&height=2208",
        alt_text: "100A High-Voltage Solar MPPT Controller",
        sort_order: 0,
        is_main: true,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[3]],
  },

  // ─── 6. FLOOD LIGHTS ──────────────────────────────────────────
  {
    id: "prod-fl-solar-300w",
    slug: "300w-commercial-solar-flood-light",
    name: "300W All-In-One Commercial Solar Street & Flood Light",
    description:
      "Integrated solar street and flood lighting fixture with high-capacity LiFePO4 battery, radar motion sensor, IP66 weatherproofing, and automatic dusk-to-dawn operation.",
    price: 85000,
    category: "FLOOD lights",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      lightOutput: "3,000 Lumens Pure Daylight (6500K)",
      battery: "3.2V 30,000mAh Lithium Iron Phosphate (LiFePO4)",
      solarPanel: "6V 25W High-Efficiency Monocrystalline",
      dischargeTime: "12–16 Hours continuous nightly lighting",
      waterproofRating: "IP66 Heavy Rain Resistant",
      warranty: "2 Years Replacement Warranty",
    },
    created_at: "2026-04-20T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-fl-300w-main",
        product_id: "prod-fl-solar-300w",
        url: "/products/flood-light-300w-main.jpg",
        alt_text: "300W Commercial Solar Street and Flood Light",
        sort_order: 0,
        is_main: true,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[0]],
  },
  {
    id: "prod-fl-stadium-500w",
    slug: "500w-ultra-bright-solar-floodlight",
    name: "500W Ultra-Bright Stadium & Compound Solar Floodlight",
    description:
      "Heavy-duty outdoor solar floodlight featuring 6000K daylight LED beads, wireless remote control with dimming and timer, and an external high-yield PV panel.",
    price: 135000,
    category: "FLOOD lights",
    status: "published",
    in_stock: true,
    compatibility_bundle_accessory_id: null,
    compatibility_bundle: null,
    specs: {
      lightOutput: "5,500 Lumens Ultra-Bright 6000K Daylight",
      battery: "3.2V 48,000mAh High-Cycle LiFePO4",
      solarPanel: "6V 40W Heavy-Duty Monocrystalline Module",
      coverageArea: "Up to 350 Square Meters",
      housing: "Die-Cast Anti-Corrosion Aluminium Alloy (IP67)",
      warranty: "2 Years Full Warranty",
    },
    created_at: "2026-04-25T08:00:00Z",
    updated_at: "2026-10-24T12:00:00Z",
    product_images: [
      {
        id: "img-fl-500w-main",
        product_id: "prod-fl-stadium-500w",
        url: "https://framerusercontent.com/images/t9tRc4eUkv0WKXcaxW9yAYUscc.png?width=2444&height=2208",
        alt_text: "500W Ultra-Bright Compound Solar Floodlight",
        sort_order: 0,
        is_main: true,
      },
    ],
    accessories: [DEFAULT_ACCESSORIES[0]],
  },
];

export const SHOP_CATEGORIES = [
  "All Product",
  "Solar Home System (SHS)",
  "Inverters",
  "Batteries",
  "Solar Panels",
  "Charge controllers",
  "Flood lights",
  "Solar Fridge",
  "Solar Pump",
  "Solar Water Heater",
  "Solar Power Banks",
  "Accessories",
] as const;

export type ShsSystemClassification = "Commercial" | "Residence";

/**
 * Checks whether a product belongs to the Solar Home System (SHS) category
 * and explicitly excludes all non-SHS categories (Solar Fridge, Solar Pump,
 * Solar Water Heater, Solar Power Banks, Accessories, Inverters, Batteries,
 * Solar Panels, Charge controllers, Flood lights).
 */
export function isShsCategory(category: string | undefined | null): boolean {
  const cat = (category || "").trim().toLowerCase();
  if (!cat) return false;

  // Explicitly exclude non-SHS categories
  const excludedKeywords = [
    "fridge",
    "pump",
    "water heater",
    "heater",
    "power bank",
    "powerbank",
    "accessor",
    "inverter",
    "batter",
    "panel",
    "charge",
    "controller",
    "flood",
    "light",
  ];
  if (excludedKeywords.some((kw) => cat.includes(kw))) {
    return false;
  }

  return (
    cat === "solar home system (shs)" ||
    cat.includes("solar home system") ||
    cat === "shs" ||
    cat.includes("(shs)") ||
    cat === "solar kit" ||
    cat === "solar kits"
  );
}

/**
 * Determines whether a Shop product matches a selected Shop category tab.
 */
export function matchesShopCategory(product: Product, selectedCategory: string): boolean {
  if (!selectedCategory || selectedCategory === "All Product") return true;

  const cat = (product.category || "").trim().toLowerCase();
  const target = selectedCategory.trim().toLowerCase();

  if (
    target === "solar home system (shs)" ||
    target === "solar home system" ||
    target === "shs" ||
    target === "solar kit" ||
    target === "solar kits" ||
    target === "kits"
  ) {
    return isShsCategory(product.category);
  }
  if (target === "inverters" || target === "inverter") {
    return cat.includes("inverter");
  }
  if (target === "batteries" || target === "battery") {
    return cat.includes("batter");
  }
  if (target === "solar panels" || target === "panels" || target === "panel") {
    return cat.includes("panel");
  }
  if (target === "charge controllers" || target === "controllers") {
    return cat.includes("charge") || cat.includes("controller");
  }
  if (target === "flood lights" || target === "lights") {
    return cat.includes("flood") || cat.includes("light");
  }
  if (target === "solar fridge" || target === "fridge") {
    return cat === "solar fridge" || cat.includes("solar fridge") || cat === "fridge";
  }
  if (target === "solar pump" || target === "pump") {
    return cat === "solar pump" || cat.includes("solar pump") || cat === "pump";
  }
  if (target === "solar water heater" || target === "water heater") {
    return cat === "solar water heater" || cat.includes("water heater");
  }
  if (target === "solar power banks" || target === "power banks") {
    return cat === "solar power banks" || cat.includes("power bank");
  }
  if (target === "accessories" || target === "accessory") {
    return cat === "accessories" || cat === "accessory" || cat.includes("accessor");
  }

  return cat === target;
}

/**
 * Classifies an eligible SHS product into "Commercial" or "Residence"
 * strictly using its approved classification or explicit product name.
 * Returns null if the product lacks an approved Commercial/Residence classification.
 */
export function classifyShsProduct(product: Product): ShsSystemClassification | null {
  const specs = product.specs || {};
  const explicitSpec = (
    specs.systemClassification ||
    specs["System Classification"] ||
    specs.systemType ||
    specs.classification ||
    ""
  )
    .toString()
    .trim()
    .toLowerCase();

  if (explicitSpec === "commercial") return "Commercial";
  if (explicitSpec === "residence" || explicitSpec === "residential") return "Residence";

  const nameLower = (product.name || "").trim().toLowerCase();
  if (nameLower.includes("commercial")) return "Commercial";
  if (
    nameLower.includes("home solar kit") ||
    nameLower.includes("residence") ||
    nameLower.includes("residential")
  ) {
    return "Residence";
  }

  return null;
}

/**
 * Returns eligible SHS products from the Shop catalogue (source of truth),
 * grouped by Commercial and Residence.
 * Rules enforced:
 * 1. Only products in Solar Home System (SHS) category.
 * 2. Excludes Solar Fridge, Solar Pump, Solar Water Heater, Solar Power Banks, Accessories, etc.
 * 3. Only products currently available in the Shop catalogue (status === "published" && in_stock !== false).
 * 4. Assigned to Commercial or Residence according to approved classification.
 */
export function getEligibleShsProducts(products: Product[]): {
  commercial: Product[];
  residence: Product[];
  unclassified: Product[];
} {
  const source = Array.isArray(products) ? products : DEFAULT_PRODUCTS;
  const commercial: Product[] = [];
  const residence: Product[] = [];
  const unclassified: Product[] = [];

  for (const product of source) {
    if (product.status !== "published") continue;
    if (
      resolvePublicStockStatus({
        in_stock: product.in_stock,
        stock_status: product.stock_status,
      }) === "out_of_stock"
    ) {
      continue;
    }
    if (!isShsCategory(product.category)) continue;

    const group = classifyShsProduct(product);
    if (group === "Commercial") {
      commercial.push(product);
    } else if (group === "Residence") {
      residence.push(product);
    } else {
      unclassified.push(product);
    }
  }

  return { commercial, residence, unclassified };
}

/**
 * Filters Buy Small calculator choices strictly to published products whose resolved
 * public stock status is NOT out_of_stock. Never falls back to unavailable products.
 */
export function filterSelectableBuySmallProducts(products: Product[]): Product[] {
  if (!Array.isArray(products)) return [];
  return products.filter(
    (product) =>
      product.status === "published" &&
      resolvePublicStockStatus({
        in_stock: product.in_stock,
        stock_status: product.stock_status,
      }) !== "out_of_stock"
  );
}

/**
 * Resolves up to 3 recommended products for a Product Detail Page.
 * Never pads a live Supabase catalogue with fabricated demo products; fallback
 * demo products are permitted ONLY when Supabase is unavailable/unconfigured
 * and explicit demo fallback is enabled.
 */
export function selectRecommendedProducts(params: {
  currentProductId: string;
  currentProductSlug: string;
  publishedProducts: Product[];
  supabaseConfigured: boolean;
  demoFallbackAllowed: boolean;
  fallbackProducts?: Product[];
}): Product[] {
  const dbRelated = (params.publishedProducts ?? [])
    .filter(
      (p) =>
        p.id !== params.currentProductId &&
        p.slug !== params.currentProductSlug &&
        p.status === "published"
    )
    .slice(0, 3);

  if (params.supabaseConfigured || !params.demoFallbackAllowed) {
    return dbRelated;
  }

  if (dbRelated.length >= 3) {
    return dbRelated;
  }

  const fallbackPool = params.fallbackProducts ?? DEFAULT_PRODUCTS;
  return [
    ...dbRelated,
    ...fallbackPool.filter(
      (fb) =>
        fb.id !== params.currentProductId &&
        fb.slug !== params.currentProductSlug &&
        !dbRelated.some((r) => r.slug === fb.slug)
    ),
  ].slice(0, 3);
}

