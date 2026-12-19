def rd(p): return open(p, encoding='utf-8').read()
def wr(p, s): open(p, 'w', encoding='utf-8').write(s)
def rep(s, old, new, label):
    assert old in s, label
    return s.replace(old, new, 1)

# ---- item error map ----
p = 'apps/server/src/api/modules/item/item.error-map.ts'
s = rd(p)
s = rep(s, """  ITEM_CATEGORY_INVALID: errors.ITEM_CATEGORY_INVALID,""",
"""  ITEM_CATEGORY_INVALID: errors.ITEM_CATEGORY_INVALID,
  ITEM_TAX_CLASS_INVALID: errors.ITEM_TAX_CLASS_INVALID,""", "item error map")
wr(p, s)

# ---- item-category error map ----
p = 'apps/server/src/api/modules/item-category/item-category.error-map.ts'
s = rd(p)
s = rep(s, """  ITEM_CATEGORY_PARENT_NOT_FOUND: errors.ITEM_CATEGORY_PARENT_NOT_FOUND,""",
"""  ITEM_CATEGORY_PARENT_NOT_FOUND: errors.ITEM_CATEGORY_PARENT_NOT_FOUND,
  ITEM_CATEGORY_TAX_CLASS_INVALID: errors.ITEM_CATEGORY_TAX_CLASS_INVALID,""", "cat error map")
wr(p, s)

# ---- web: useTaxClasses lives in tax-api ----
p = 'apps/web/src/features/item-module/forms/update-item.tsx'
s = rd(p)
s = rep(s, """import {
  formatTaxClassOption,
  useTaxClasses,
} from "../../tax-module/use-tax-class-options\"""",
"""import { useTaxClasses } from "../../tax-module/tax-api"
import { formatTaxClassOption } from "../../tax-module/use-tax-class-options\"""", "web import")
wr(p, s)

# ---- item-category-api: carry the new field ----
p = 'apps/web/src/features/item-category-module/item-category-api.ts'
s = rd(p)
s = rep(s, """export function normalizeItemCategory(data: {
  id: string
  orgId: string
  parentId?: string | null
  name: string""",
"""export function normalizeItemCategory(data: {
  id: string
  orgId: string
  parentId?: string | null
  taxClassId?: string | null
  name: string""", "cat normalize input")
s = rep(s, """    parentId: data.parentId ?? null,
    name: data.name,""",
"""    parentId: data.parentId ?? null,
    taxClassId: data.taxClassId ?? null,
    name: data.name,""", "cat normalize output")
wr(p, s)
print("patched")
