import { Plus } from "lucide-react"
import { useTranslation } from "react-i18next"
import {
  SITE_FOOTER_COLUMNS_MAX,
  SITE_FOOTER_LINKS_MAX,
  SITE_NAVIGATION_MAX,
  SITE_SOCIAL_MAX,
  type SiteFooterColumn,
  type SiteNavigationItem,
  type SiteSocialLink,
} from "@avuny/contracts/platform-admin"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"

import { LocalizedField, RowHeader } from "./site-settings-fields"
import { moveItem } from "./site-settings-order"

/**
 * The three ordered lists of the settings document: header navigation, social links and the footer
 * with its columns. Each list is edited as a whole and written back whole, so the order on screen is
 * the array order the build reads.
 */

export function NavigationSection({
  items,
  canUpdate,
  onChange,
}: {
  items: SiteNavigationItem[]
  canUpdate: boolean
  onChange: (next: SiteNavigationItem[]) => void
}) {
  const { t } = useTranslation("platform-admin")
  const replace = (index: number, patch: Partial<SiteNavigationItem>) =>
    onChange(
      items.map((item, i) => (i === index ? { ...item, ...patch } : item))
    )

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">
          {t("site.settings.navigation")}
        </h2>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!canUpdate || items.length >= SITE_NAVIGATION_MAX}
          onClick={() => onChange([...items, { label: {}, href: "/" }])}
        >
          <Plus className="size-4" />
          {t("site.settings.addItem")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("site.settings.navigationHint")}
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("site.settings.emptyNavigation")}
        </p>
      ) : null}
      {items.map((item, index) => (
        <div
          key={index}
          className="space-y-2 rounded-md border border-border p-3"
        >
          <RowHeader
            position={index + 1}
            index={index}
            count={items.length}
            disabled={!canUpdate}
            onMove={(to) => onChange(moveItem(items, index, to))}
            onRemove={() => onChange(items.filter((_, i) => i !== index))}
          />
          <LocalizedField
            label={t("site.settings.label")}
            value={item.label}
            disabled={!canUpdate}
            onChange={(label) => replace(index, { label })}
          />
          <div className="space-y-1">
            <Label className="text-xs">{t("site.settings.link")}</Label>
            <Input
              value={item.href}
              disabled={!canUpdate}
              placeholder="/pricing"
              onChange={(event) => replace(index, { href: event.target.value })}
            />
          </div>
        </div>
      ))}
    </section>
  )
}

export function SocialSection({
  items,
  canUpdate,
  onChange,
}: {
  items: SiteSocialLink[]
  canUpdate: boolean
  onChange: (next: SiteSocialLink[]) => void
}) {
  const { t } = useTranslation("platform-admin")
  const replace = (index: number, patch: Partial<SiteSocialLink>) =>
    onChange(
      items.map((item, i) => (i === index ? { ...item, ...patch } : item))
    )

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{t("site.settings.social")}</h2>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!canUpdate || items.length >= SITE_SOCIAL_MAX}
          onClick={() => onChange([...items, { platform: "", url: "" }])}
        >
          <Plus className="size-4" />
          {t("site.settings.addItem")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("site.settings.socialHint")}
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("site.settings.emptySocial")}
        </p>
      ) : null}
      {items.map((item, index) => (
        <div
          key={index}
          className="space-y-2 rounded-md border border-border p-3"
        >
          <RowHeader
            position={index + 1}
            index={index}
            count={items.length}
            disabled={!canUpdate}
            onMove={(to) => onChange(moveItem(items, index, to))}
            onRemove={() => onChange(items.filter((_, i) => i !== index))}
          />
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">{t("site.settings.platform")}</Label>
              <Input
                value={item.platform}
                disabled={!canUpdate}
                placeholder="linkedin"
                onChange={(event) =>
                  replace(index, { platform: event.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("site.settings.url")}</Label>
              <Input
                value={item.url}
                disabled={!canUpdate}
                placeholder="https://"
                onChange={(event) =>
                  replace(index, { url: event.target.value })
                }
              />
            </div>
          </div>
        </div>
      ))}
    </section>
  )
}

export function FooterSection({
  note,
  columns,
  canUpdate,
  onNoteChange,
  onColumnsChange,
}: {
  note: { en?: string; ar?: string }
  columns: SiteFooterColumn[]
  canUpdate: boolean
  onNoteChange: (next: { en?: string; ar?: string }) => void
  onColumnsChange: (next: SiteFooterColumn[]) => void
}) {
  const { t } = useTranslation("platform-admin")
  const replaceColumn = (index: number, patch: Partial<SiteFooterColumn>) =>
    onColumnsChange(
      columns.map((column, i) =>
        i === index ? { ...column, ...patch } : column
      )
    )

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold">{t("site.settings.footer")}</h2>
      <LocalizedField
        label={t("site.settings.footerNote")}
        value={note}
        disabled={!canUpdate}
        onChange={onNoteChange}
      />
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold">
          {t("site.settings.footerColumns")}
        </h3>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!canUpdate || columns.length >= SITE_FOOTER_COLUMNS_MAX}
          onClick={() =>
            onColumnsChange([...columns, { heading: {}, links: [] }])
          }
        >
          <Plus className="size-4" />
          {t("site.settings.addColumn")}
        </Button>
      </div>
      {columns.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("site.settings.emptyFooter")}
        </p>
      ) : null}
      {columns.map((column, index) => (
        <div
          key={index}
          className="space-y-2 rounded-md border border-border p-3"
        >
          <RowHeader
            position={index + 1}
            index={index}
            count={columns.length}
            disabled={!canUpdate}
            onMove={(to) => onColumnsChange(moveItem(columns, index, to))}
            onRemove={() =>
              onColumnsChange(columns.filter((_, i) => i !== index))
            }
            removeLabel={t("site.settings.removeColumn")}
          />
          <LocalizedField
            label={t("site.settings.columnHeading")}
            value={column.heading}
            disabled={!canUpdate}
            onChange={(heading) => replaceColumn(index, { heading })}
          />
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-medium">
              {t("site.settings.columnLinks")}
            </h4>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={
                !canUpdate || column.links.length >= SITE_FOOTER_LINKS_MAX
              }
              onClick={() =>
                replaceColumn(index, {
                  links: [...column.links, { label: {}, href: "/" }],
                })
              }
            >
              <Plus className="size-4" />
              {t("site.settings.addLink")}
            </Button>
          </div>
          {column.links.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t("site.settings.emptyColumn")}
            </p>
          ) : null}
          {column.links.map((link, linkIndex) => (
            <div
              key={linkIndex}
              className="space-y-2 rounded-md bg-muted/40 p-2"
            >
              <RowHeader
                position={linkIndex + 1}
                index={linkIndex}
                count={column.links.length}
                disabled={!canUpdate}
                onMove={(to) =>
                  replaceColumn(index, {
                    links: moveItem(column.links, linkIndex, to),
                  })
                }
                onRemove={() =>
                  replaceColumn(index, {
                    links: column.links.filter((_, i) => i !== linkIndex),
                  })
                }
                removeLabel={t("site.settings.removeLink")}
              />
              <LocalizedField
                label={t("site.settings.label")}
                value={link.label}
                disabled={!canUpdate}
                onChange={(label) =>
                  replaceColumn(index, {
                    links: column.links.map((item, i) =>
                      i === linkIndex ? { ...item, label } : item
                    ),
                  })
                }
              />
              <div className="space-y-1">
                <Label className="text-xs">{t("site.settings.link")}</Label>
                <Input
                  value={link.href}
                  disabled={!canUpdate}
                  placeholder="/about"
                  onChange={(event) =>
                    replaceColumn(index, {
                      links: column.links.map((item, i) =>
                        i === linkIndex
                          ? { ...item, href: event.target.value }
                          : item
                      ),
                    })
                  }
                />
              </div>
            </div>
          ))}
        </div>
      ))}
    </section>
  )
}
