export const PERMISSION_RESOURCES = [
  "dashboard",
  "products",
  "inventory",
  "orders",
  "buy_small",
  "verifications",
  "banners",
  "blog",
  "projects",
  "training",
  "testimonials",
  "cms",
  "support",
  "team",
  "activity_logs",
  "settings",
  "reports",
] as const;

export type PermissionResource = (typeof PERMISSION_RESOURCES)[number];

export const ALL_GRANULAR_PERMISSIONS = [
  // Dashboard & Reports
  "dashboard.view",
  "reports.view",

  // Products & Inventory
  "products.view",
  "products.create",
  "products.edit",
  "products.delete",
  "products.publish",
  "inventory.view",
  "inventory.update",
  "inventory.manage",

  // Orders & Buy Small
  "orders.view",
  "orders.manage",
  "orders.status.update",
  "buy_small.view",
  "buy_small.review",
  "buy_small.approve",
  "buy_small.manage",
  "buy_small.payments.view",
  "buy_small.reports.view",

  // Customer Identity Verifications (KYC)
  "verifications.view",
  "verifications.review",
  "verifications.approve",
  "verifications.reject",
  "verifications.delete",

  // Banners & Promotions
  "banners.view",
  "banners.create",
  "banners.edit",
  "banners.publish",
  "banners.restore",

  // Editorial & Content
  "blog.view",
  "blog.create",
  "blog.edit",
  "blog.publish",
  "blog.archive",
  "blog.delete",
  "projects.view",
  "projects.create",
  "projects.edit",
  "projects.publish",
  "training.view",
  "training.manage",
  "testimonials.view",
  "testimonials.create",
  "testimonials.edit",
  "testimonials.publish",
  "testimonials.delete",
  "cms.view",
  "cms.edit",
  "cms.publish",

  // Support & Operations
  "support.view",
  "support.manage",
  "installations.view",
  "installations.manage",

  // Team, Roles, Audit & Settings
  "team.view",
  "team.invite",
  "team.manage",
  "team.requests.review",
  "team.roles.view",
  "team.roles.manage",
  "activity_logs.view",
  "activity_logs.view_all",
  "settings.view",
  "settings.manage",
] as const;

export type GranularPermission = (typeof ALL_GRANULAR_PERMISSIONS)[number];

export interface PermissionDefinition {
  key: GranularPermission;
  resource: PermissionResource | "installations";
  resourceLabel: string;
  actionLabel: string;
  description: string;
  isSensitive?: boolean;
  planned?: boolean;
  deprecated?: boolean;
}

/**
 * Retired permissions kept in ALL_GRANULAR_PERMISSIONS strictly for historical
 * database/migration compatibility (e.g. M11 check constraints and existing rows).
 * They must not be shown in active UI or assigned to new roles/staff.
 */
export const RETIRED_PERMISSIONS: ReadonlySet<GranularPermission> = new Set<GranularPermission>([
  "team.requests.review",
]);

export function isRetiredPermission(permission: string): boolean {
  return RETIRED_PERMISSIONS.has(permission as GranularPermission);
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // Overview & Reports
  { key: "dashboard.view", resource: "dashboard", resourceLabel: "Dashboard", actionLabel: "View", description: "Access main admin overview metrics." },
  { key: "reports.view", resource: "reports", resourceLabel: "Reports", actionLabel: "View", description: "View operational and performance reports.", planned: true },

  // Team & Roles
  { key: "team.view", resource: "team", resourceLabel: "Team Management", actionLabel: "View Staff", description: "View staff directory and profiles.", isSensitive: true },
  { key: "team.invite", resource: "team", resourceLabel: "Team Management", actionLabel: "Invite Staff", description: "Send and revoke staff activation invitations.", isSensitive: true },
  { key: "team.requests.review", resource: "team", resourceLabel: "Team Management", actionLabel: "Review Requests (Retired)", description: "Retired: public staff access requests have been removed (kept for historical migration compatibility).", isSensitive: true, deprecated: true },
  { key: "team.manage", resource: "team", resourceLabel: "Team Management", actionLabel: "Manage Accounts", description: "Assign permissions, suspend, or deactivate staff.", isSensitive: true },
  { key: "team.roles.view", resource: "team", resourceLabel: "Roles & Permissions", actionLabel: "View Roles", description: "View configured staff roles and permissions.", isSensitive: true },
  { key: "team.roles.manage", resource: "team", resourceLabel: "Roles & Permissions", actionLabel: "Manage Roles", description: "Create, edit, or deactivate role templates.", isSensitive: true },

  // Activity & Settings
  { key: "activity_logs.view", resource: "activity_logs", resourceLabel: "Activity Logs", actionLabel: "View Own Activity", description: "View personal administrative activity history." },
  { key: "activity_logs.view_all", resource: "activity_logs", resourceLabel: "Activity Logs", actionLabel: "View All Team Activity", description: "Audit actions across all staff members.", isSensitive: true },
  { key: "settings.view", resource: "settings", resourceLabel: "Site Settings", actionLabel: "View Settings", description: "View approved site configuration.", planned: true },
  { key: "settings.manage", resource: "settings", resourceLabel: "Site Settings", actionLabel: "Manage Settings", description: "Update approved operational settings.", isSensitive: true, planned: true },

  // Verifications (KYC)
  { key: "verifications.view", resource: "verifications", resourceLabel: "Verifications (KYC)", actionLabel: "View Queue", description: "View customer identity verification queue and summaries.", isSensitive: true },
  { key: "verifications.review", resource: "verifications", resourceLabel: "Verifications (KYC)", actionLabel: "Review Documents", description: "Inspect KYC documents and record internal notes.", isSensitive: true },
  { key: "verifications.approve", resource: "verifications", resourceLabel: "Verifications (KYC)", actionLabel: "Approve KYC", description: "Approve customer identity verification.", isSensitive: true },
  { key: "verifications.reject", resource: "verifications", resourceLabel: "Verifications (KYC)", actionLabel: "Reject / Request Replacement", description: "Reject KYC submissions or request replacement uploads.", isSensitive: true },
  { key: "verifications.delete", resource: "verifications", resourceLabel: "Verifications (KYC)", actionLabel: "Delete Unapproved", description: "Delete pending/rejected unapproved KYC records.", isSensitive: true },

  // Buy Small
  { key: "buy_small.view", resource: "buy_small", resourceLabel: "Buy Small Financing", actionLabel: "View Applications", description: "View Buy Small applications and active plans." },
  { key: "buy_small.review", resource: "buy_small", resourceLabel: "Buy Small Financing", actionLabel: "Mark Under Review", description: "Move submitted Buy Small applications into review." },
  { key: "buy_small.approve", resource: "buy_small", resourceLabel: "Buy Small Financing", actionLabel: "Approve / Reject", description: "Approve or reject Buy Small financing applications.", isSensitive: true },
  { key: "buy_small.manage", resource: "buy_small", resourceLabel: "Buy Small Financing", actionLabel: "Full Management", description: "Full Buy Small customer & plan management.", isSensitive: true },
  { key: "buy_small.payments.view", resource: "buy_small", resourceLabel: "Buy Small Financing", actionLabel: "View Payments", description: "View Buy Small repayment schedules and transactions." },
  { key: "buy_small.reports.view", resource: "buy_small", resourceLabel: "Buy Small Financing", actionLabel: "View Reports", description: "View Buy Small metrics and financial summaries." },

  // Products & Inventory
  { key: "products.view", resource: "products", resourceLabel: "Products", actionLabel: "View", description: "View product & accessory catalog." },
  { key: "products.create", resource: "products", resourceLabel: "Products", actionLabel: "Create", description: "Create new solar products and accessories." },
  { key: "products.edit", resource: "products", resourceLabel: "Products", actionLabel: "Edit", description: "Edit product details, pricing, and specs." },
  { key: "products.publish", resource: "products", resourceLabel: "Products", actionLabel: "Publish", description: "Publish or unpublish products live." },
  { key: "products.delete", resource: "products", resourceLabel: "Products", actionLabel: "Delete", description: "Delete products and accessories.", isSensitive: true },
  { key: "inventory.view", resource: "inventory", resourceLabel: "Inventory", actionLabel: "View", description: "View stock levels and alerts." },
  { key: "inventory.update", resource: "inventory", resourceLabel: "Inventory", actionLabel: "Update Stock", description: "Toggle or update item stock status." },
  { key: "inventory.manage", resource: "inventory", resourceLabel: "Inventory", actionLabel: "Manage Inventory", description: "Full inventory configuration & management." },

  // Banners & Promotions
  { key: "banners.view", resource: "banners", resourceLabel: "Banners & Promotions", actionLabel: "View", description: "View banner placements and history." },
  { key: "banners.create", resource: "banners", resourceLabel: "Banners & Promotions", actionLabel: "Upload Media", description: "Upload banner images and animated GIFs to draft." },
  { key: "banners.edit", resource: "banners", resourceLabel: "Banners & Promotions", actionLabel: "Edit Drafts", description: "Save banner alt text, CTAs, and mobile overrides." },
  { key: "banners.publish", resource: "banners", resourceLabel: "Banners & Promotions", actionLabel: "Publish Live", description: "Publish or unpublish banners on the live site.", isSensitive: true },
  { key: "banners.restore", resource: "banners", resourceLabel: "Banners & Promotions", actionLabel: "Restore Default / Version", description: "Restore previous banner versions or built-in defaults." },

  // CMS, Blog, Testimonials, Projects, Training, Support, Orders, Installations
  { key: "cms.view", resource: "cms", resourceLabel: "Website Content (CMS)", actionLabel: "View", description: "View CMS content blocks." },
  { key: "cms.edit", resource: "cms", resourceLabel: "Website Content (CMS)", actionLabel: "Edit", description: "Create and edit CMS content entries." },
  { key: "cms.publish", resource: "cms", resourceLabel: "Website Content (CMS)", actionLabel: "Publish / Delete", description: "Publish live or remove CMS content entries." },

  { key: "blog.view", resource: "blog", resourceLabel: "Blog & Journal", actionLabel: "View", description: "View draft and published journal articles." },
  { key: "blog.create", resource: "blog", resourceLabel: "Blog & Journal", actionLabel: "Create", description: "Draft new journal articles." },
  { key: "blog.edit", resource: "blog", resourceLabel: "Blog & Journal", actionLabel: "Edit", description: "Edit existing journal content." },
  { key: "blog.publish", resource: "blog", resourceLabel: "Blog & Journal", actionLabel: "Publish", description: "Publish or unpublish journal posts live." },
  { key: "blog.archive", resource: "blog", resourceLabel: "Blog & Journal", actionLabel: "Archive", description: "Unpublish/archive journal articles." },
  { key: "blog.delete", resource: "blog", resourceLabel: "Blog & Journal", actionLabel: "Delete", description: "Permanently delete journal posts." },

  { key: "testimonials.view", resource: "testimonials", resourceLabel: "Testimonials", actionLabel: "View", description: "View client testimonials." },
  { key: "testimonials.create", resource: "testimonials", resourceLabel: "Testimonials", actionLabel: "Create", description: "Add client testimonials." },
  { key: "testimonials.edit", resource: "testimonials", resourceLabel: "Testimonials", actionLabel: "Edit", description: "Edit customer reviews." },
  { key: "testimonials.publish", resource: "testimonials", resourceLabel: "Testimonials", actionLabel: "Publish / Hide", description: "Control testimonial visibility on storefront." },
  { key: "testimonials.delete", resource: "testimonials", resourceLabel: "Testimonials", actionLabel: "Delete", description: "Delete testimonials." },

  { key: "projects.view", resource: "projects", resourceLabel: "Projects", actionLabel: "View", description: "View published solar portfolio entries." },
  { key: "projects.create", resource: "projects", resourceLabel: "Projects", actionLabel: "Create", description: "Add completed solar projects." },
  { key: "projects.edit", resource: "projects", resourceLabel: "Projects", actionLabel: "Edit", description: "Update project showcase details." },
  { key: "projects.publish", resource: "projects", resourceLabel: "Projects", actionLabel: "Publish", description: "Publish project showcase entries." },

  { key: "training.view", resource: "training", resourceLabel: "Training Academy", actionLabel: "View", description: "View training cohorts and programmes." },
  { key: "training.manage", resource: "training", resourceLabel: "Training Academy", actionLabel: "Manage Programmes", description: "Manage training cohorts, applications, and alumni." },

  { key: "orders.view", resource: "orders", resourceLabel: "Orders", actionLabel: "View", description: "View order fulfillment status.", planned: true },
  { key: "orders.status.update", resource: "orders", resourceLabel: "Orders", actionLabel: "Update Status", description: "Update delivery and order fulfillment status.", planned: true },
  { key: "orders.manage", resource: "orders", resourceLabel: "Orders", actionLabel: "Manage Orders", description: "Full order management privileges.", planned: true },

  { key: "installations.view", resource: "installations", resourceLabel: "Installations", actionLabel: "View", description: "View site installation requests.", planned: true },
  { key: "installations.manage", resource: "installations", resourceLabel: "Installations", actionLabel: "Manage Installations", description: "Assign and manage field installations.", planned: true },

  { key: "support.view", resource: "support", resourceLabel: "Customer Support", actionLabel: "View", description: "View customer inquiries and support requests.", planned: true },
  { key: "support.manage", resource: "support", resourceLabel: "Customer Support", actionLabel: "Manage Follow-Ups", description: "Handle customer inquiries and support updates.", planned: true },
];

export const ACTIVE_PERMISSION_CATALOG: PermissionDefinition[] =
  PERMISSION_CATALOG.filter((p) => !p.deprecated);

export const PERMISSION_MAP: Record<GranularPermission, PermissionDefinition> =
  PERMISSION_CATALOG.reduce(
    (acc, def) => {
      acc[def.key] = def;
      return acc;
    },
    {} as Record<GranularPermission, PermissionDefinition>
  );

export const STAFF_ACCOUNT_STATUSES = [
  "pending_approval",
  "invited",
  "pending_activation",
  "active",
  "suspended",
  "deactivated",
] as const;

export type StaffAccountStatus = (typeof STAFF_ACCOUNT_STATUSES)[number];

export interface RoleTemplateSeed {
  slug: string;
  name: string;
  description: string;
  department: string;
  isSystem: boolean;
  isSuperAdmin: boolean;
  permissions: GranularPermission[];
}

export const INITIAL_ROLE_TEMPLATES: RoleTemplateSeed[] = [
  {
    slug: "super_admin",
    name: "Super Admin",
    description:
      "Unrestricted administrative oversight across staff onboarding, role templates, security audit logs, verifications, Buy Small, commerce, and publishing.",
    department: "Executive",
    isSystem: true,
    isSuperAdmin: true,
    permissions: [...ALL_GRANULAR_PERMISSIONS],
  },
  {
    slug: "operations_manager",
    name: "Operations Manager",
    description:
      "Manages orders, site installations, Buy Small lifecycle approvals, inventory coordination, and operational reporting.",
    department: "Operations",
    isSystem: false,
    isSuperAdmin: false,
    permissions: [
      "dashboard.view",
      "reports.view",
      "orders.view",
      "orders.manage",
      "orders.status.update",
      "installations.view",
      "installations.manage",
      "buy_small.view",
      "buy_small.review",
      "buy_small.approve",
      "buy_small.manage",
      "buy_small.payments.view",
      "buy_small.reports.view",
      "inventory.view",
      "inventory.update",
      "inventory.manage",
      "projects.view",
      "activity_logs.view",
    ],
  },
  {
    slug: "content_manager",
    name: "Content Manager",
    description:
      "Manages website CMS content, homepage/informational banners, journal posts, project showcases, and testimonials.",
    department: "Content & Editorial",
    isSystem: false,
    isSuperAdmin: false,
    permissions: [
      "dashboard.view",
      "cms.view",
      "cms.edit",
      "cms.publish",
      "banners.view",
      "banners.create",
      "banners.edit",
      "banners.publish",
      "banners.restore",
      "blog.view",
      "blog.create",
      "blog.edit",
      "blog.publish",
      "projects.view",
      "projects.create",
      "projects.edit",
      "projects.publish",
      "testimonials.view",
      "testimonials.create",
      "testimonials.edit",
      "testimonials.publish",
      "activity_logs.view",
    ],
  },
  {
    slug: "product_inventory_manager",
    name: "Product & Inventory Manager",
    description:
      "Manages products, categories, compatibility accessories, pricing, stock availability, and shop banners.",
    department: "Commerce & Inventory",
    isSystem: false,
    isSuperAdmin: false,
    permissions: [
      "dashboard.view",
      "products.view",
      "products.create",
      "products.edit",
      "products.publish",
      "products.delete",
      "inventory.view",
      "inventory.update",
      "inventory.manage",
      "banners.view",
      "banners.create",
      "banners.edit",
      "banners.publish",
      "activity_logs.view",
    ],
  },
  {
    slug: "verification_officer",
    name: "Verification Officer",
    description:
      "Reviews submitted KYC identity documents, evaluates detection/quality/authenticity signals, and records audited approval or rejection decisions.",
    department: "Compliance & KYC",
    isSystem: false,
    isSuperAdmin: false,
    permissions: [
      "dashboard.view",
      "verifications.view",
      "verifications.review",
      "verifications.approve",
      "verifications.reject",
      "buy_small.view",
      "activity_logs.view",
    ],
  },
  {
    slug: "training_manager",
    name: "Training Manager",
    description:
      "Manages Solar Academy cohorts, training programmes, applications, alumni updates, and training banner placements.",
    department: "Solar Academy",
    isSystem: false,
    isSuperAdmin: false,
    permissions: [
      "dashboard.view",
      "training.view",
      "training.manage",
      "projects.view",
      "banners.view",
      "banners.create",
      "banners.edit",
      "banners.publish",
      "activity_logs.view",
    ],
  },
  {
    slug: "marketing_manager",
    name: "Marketing Manager",
    description:
      "Manages campaigns, journal stories, testimonials, promotional banners, and campaign reporting.",
    department: "Marketing & Growth",
    isSystem: false,
    isSuperAdmin: false,
    permissions: [
      "dashboard.view",
      "reports.view",
      "blog.view",
      "blog.create",
      "blog.edit",
      "blog.publish",
      "testimonials.view",
      "testimonials.create",
      "testimonials.edit",
      "testimonials.publish",
      "banners.view",
      "banners.create",
      "banners.edit",
      "banners.publish",
      "banners.restore",
      "activity_logs.view",
    ],
  },
  {
    slug: "customer_support_officer",
    name: "Customer Support Officer",
    description:
      "Handles customer inquiries, order tracking assistance, and customer follow-up coordination without modifying staff or KYC decisions.",
    department: "Customer Support",
    isSystem: false,
    isSuperAdmin: false,
    permissions: [
      "dashboard.view",
      "support.view",
      "support.manage",
      "orders.view",
      "orders.status.update",
      "installations.view",
      "activity_logs.view",
    ],
  },
];

export const LEGACY_SECTION_TO_PERMISSIONS: Record<
  "cms" | "blog" | "products" | "verifications" | "testimonials" | "other_updates",
  GranularPermission[]
> = {
  cms: [
    "dashboard.view",
    "cms.view",
    "cms.edit",
    "cms.publish",
    "settings.view",
    "activity_logs.view",
  ],
  blog: [
    "dashboard.view",
    "blog.view",
    "blog.create",
    "blog.edit",
    "blog.publish",
    "blog.archive",
    "blog.delete",
    "activity_logs.view",
  ],
  products: [
    "dashboard.view",
    "products.view",
    "products.create",
    "products.edit",
    "products.delete",
    "products.publish",
    "inventory.view",
    "inventory.update",
    "inventory.manage",
    "activity_logs.view",
  ],
  verifications: [
    "dashboard.view",
    "verifications.view",
    "verifications.review",
    "verifications.approve",
    "verifications.reject",
    "verifications.delete",
    "activity_logs.view",
  ],
  testimonials: [
    "dashboard.view",
    "testimonials.view",
    "testimonials.create",
    "testimonials.edit",
    "testimonials.publish",
    "testimonials.delete",
    "activity_logs.view",
  ],
  other_updates: [
    "dashboard.view",
    "projects.view",
    "projects.create",
    "projects.edit",
    "projects.publish",
    "training.view",
    "training.manage",
    "orders.view",
    "orders.manage",
    "orders.status.update",
    "installations.view",
    "installations.manage",
    "support.view",
    "support.manage",
    "activity_logs.view",
  ],
};
