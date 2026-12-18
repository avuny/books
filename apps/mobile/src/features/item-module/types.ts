/**
 * Item types. Re-exported from contracts — never redefined here.
 * Mirrors apps/web/src/features/item-module/types.ts.
 */
export type {
  CreateItemInput,
  ItemDto,
  ItemListItemDto,
  UpdateItemInput,
} from '@avuny/contracts/item';
export type { ItemCategoryDto } from '@avuny/contracts/item-category';
export type { OptionDto } from '@avuny/contracts/common';
export type { UnitDto } from '@avuny/contracts/unit';

/** Status filter for the item list. `all` sends no `isActive` param. */
export type ItemStatus = 'all' | 'active' | 'inactive';
