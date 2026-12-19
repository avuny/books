import json

def rd(p): return open(p, encoding='utf-8').read()
def wr(p, s): open(p, 'w', encoding='utf-8').write(s)
def rep(s, old, new, label):
    assert old in s, label
    return s.replace(old, new, 1)

MSG_EN = "Choose a tax class from this organization"
MSG_AR = "اختر فئة ضريبية من هذه المؤسسة"

# ---------- contracts: item error code ----------
p = 'packages/contracts/src/item/errors.ts'
s = rd(p)
s = rep(s, """  ITEM_CATEGORY_INVALID: "ITEM_CATEGORY_INVALID",""",
"""  ITEM_CATEGORY_INVALID: "ITEM_CATEGORY_INVALID",
  ITEM_TAX_CLASS_INVALID: "ITEM_TAX_CLASS_INVALID",""", "item error code")
wr(p, s)

# ---------- contracts: item-category error code ----------
p = 'packages/contracts/src/item-category/errors.ts'
s = rd(p)
if 'ITEM_CATEGORY_TAX_CLASS_INVALID' not in s:
    s = rep(s, """  ITEM_CATEGORY_NOT_FOUND: "ITEM_CATEGORY_NOT_FOUND",""",
"""  ITEM_CATEGORY_NOT_FOUND: "ITEM_CATEGORY_NOT_FOUND",
  ITEM_CATEGORY_TAX_CLASS_INVALID: "ITEM_CATEGORY_TAX_CLASS_INVALID",""", "cat error code")
    wr(p, s)

# ---------- contracts: locale copy ----------
def add_error(path, code, msg):
    d = json.loads(rd(path))
    errors = d.setdefault('errors', {})
    errors[code] = msg
    d['errors'] = dict(sorted(errors.items()))
    wr(path, json.dumps(d, ensure_ascii=False, indent=2) + "\n")

add_error('packages/contracts/src/item/locales/en.json', 'ITEM_TAX_CLASS_INVALID', MSG_EN)
add_error('packages/contracts/src/item/locales/ar.json', 'ITEM_TAX_CLASS_INVALID', MSG_AR)
add_error('packages/contracts/src/item-category/locales/en.json', 'ITEM_CATEGORY_TAX_CLASS_INVALID', MSG_EN)
add_error('packages/contracts/src/item-category/locales/ar.json', 'ITEM_CATEGORY_TAX_CLASS_INVALID', MSG_AR)

# ---------- server: item rules ----------
p = 'apps/server/src/api/modules/item/item.rules.ts'
s = rd(p)
s = rep(s, """/** The base unit must exist in the global catalog and is active. */""",
"""/**
 * The tax class must belong to this organization (#1654). Mirrors requireCategory:
 * a class that is not there answers with a named code, not a foreign-key error.
 */
export function requireTaxClass<T>(taxClass: T | null | undefined): RuleResult<T, Code> {
  return taxClass ? pass(taxClass) : reject(Err.ITEM_TAX_CLASS_INVALID, "Choose a tax class from this organization")
}

/** The base unit must exist in the global catalog and is active. */""", "item rules")
if 'requireTaxClass,' not in s:
    s = rep(s, """  requireCategory,""", """  requireCategory,
  requireTaxClass,""", "rules export")
wr(p, s)
print("patched contracts + rules")
