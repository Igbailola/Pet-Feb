-- Compatibility Bundle Accessory (admin-managed, one per product).
--
-- Each product may reference ONE row in public.accessories as its
-- Compatibility Bundle Accessory. The storefront only displays it for
-- products whose category is Solar Home System (SHS); every non-SHS
-- product displays "N/A". The bundle is informational and is never a
-- separately purchasable cart item.
--
-- Reuses the existing accessories table (no separate data source).

alter table public.products
  add column if not exists compatibility_bundle_accessory_id uuid
    references public.accessories (id) on delete set null;

create index if not exists products_compat_bundle_idx
  on public.products (compatibility_bundle_accessory_id);

comment on column public.products.compatibility_bundle_accessory_id is
  'Admin-assigned Compatibility Bundle Accessory. Only meaningful for Solar Home System (SHS) products; non-SHS products always render N/A.';

