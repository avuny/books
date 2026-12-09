import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"

/**
 * Editor for the `rich_text` block: paragraphs and bullet lists of spans, where a span can be bold or a
 * link. The structure is the one `RichTextBlockSchema` validates, so there is no markup string anywhere
 * and nothing has to be sanitized at render time.
 */

type Span = { text: string; bold: boolean; href: string | null }
type Paragraph = { kind: "paragraph"; spans: Span[] }
type Bullets = { kind: "bullets"; items: { spans: Span[] }[] }
type TextBlock = Paragraph | Bullets
type Data = { blocks: TextBlock[] }

const span = (value?: Partial<Span>): Span => ({
  text: value?.text ?? "",
  bold: value?.bold ?? false,
  href: value?.href ?? null,
})

const asData = (value: unknown): Data => {
  const record = (value ?? {}) as { blocks?: unknown }
  return {
    blocks: Array.isArray(record.blocks) ? (record.blocks as TextBlock[]) : [],
  }
}

const replace = (
  blocks: TextBlock[],
  index: number,
  next: TextBlock
): TextBlock[] => blocks.map((block, i) => (i === index ? next : block))

const move = (blocks: TextBlock[], from: number, to: number): TextBlock[] => {
  if (to < 0 || to >= blocks.length) return blocks
  const next = [...blocks]
  const [moved] = next.splice(from, 1)
  if (!moved) return blocks
  next.splice(to, 0, moved)
  return next
}

export function RichTextEditor({
  data,
  disabled,
  onSave,
  onCancel,
}: {
  data: Record<string, unknown>
  disabled: boolean
  onSave: (next: Data) => void
  onCancel: () => void
}) {
  const { t } = useTranslation("platform-admin")
  const [draft, setDraft] = useState<Data>(asData(data))
  const blocks = draft.blocks

  const setBlocks = (next: TextBlock[]) => setDraft({ blocks: next })

  return (
    <div className="space-y-3 border-t border-border pt-3">
      {blocks.map((block, index) => (
        <div
          key={index}
          className="space-y-2 rounded-md border border-border p-2"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Label className="text-xs">
              {block.kind === "paragraph"
                ? t("site.richText.paragraph")
                : t("site.richText.bullets")}
            </Label>
            <div className="flex flex-wrap gap-1 sm:ml-auto">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled || index === 0}
                onClick={() => setBlocks(move(blocks, index, index - 1))}
              >
                {t("site.editor.moveUp")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled || index === blocks.length - 1}
                onClick={() => setBlocks(move(blocks, index, index + 1))}
              >
                {t("site.editor.moveDown")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={() => setBlocks(blocks.filter((_, i) => i !== index))}
              >
                {t("site.editor.remove")}
              </Button>
            </div>
          </div>

          {block.kind === "paragraph" ? (
            <SpanList
              spans={block.spans}
              disabled={disabled}
              onChange={(spans) =>
                setBlocks(replace(blocks, index, { kind: "paragraph", spans }))
              }
            />
          ) : (
            <div className="space-y-2">
              {block.items.map((item, itemIndex) => (
                <div
                  key={itemIndex}
                  className="space-y-1 rounded border border-border p-2"
                >
                  <SpanList
                    spans={item.spans}
                    disabled={disabled}
                    onChange={(spans) =>
                      setBlocks(
                        replace(blocks, index, {
                          kind: "bullets",
                          items: block.items.map((old, i) =>
                            i === itemIndex ? { spans } : old
                          ),
                        })
                      )
                    }
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={disabled}
                    onClick={() =>
                      setBlocks(
                        replace(blocks, index, {
                          kind: "bullets",
                          items: block.items.filter((_, i) => i !== itemIndex),
                        })
                      )
                    }
                  >
                    {t("site.richText.removeItem")}
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() =>
                  setBlocks(
                    replace(blocks, index, {
                      kind: "bullets",
                      items: [...block.items, { spans: [span()] }],
                    })
                  )
                }
              >
                {t("site.richText.addItem")}
              </Button>
            </div>
          )}
        </div>
      ))}

      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() =>
            setBlocks([...blocks, { kind: "paragraph", spans: [span()] }])
          }
        >
          {t("site.richText.addParagraph")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() =>
            setBlocks([
              ...blocks,
              { kind: "bullets", items: [{ spans: [span()] }] },
            ])
          }
        >
          {t("site.richText.addBullets")}
        </Button>
      </div>

      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={disabled}
          onClick={() => onSave(draft)}
        >
          {t("site.editor.saveBlock")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={onCancel}
        >
          {t("site.editor.cancel")}
        </Button>
      </div>
    </div>
  )
}

function SpanList({
  spans,
  disabled,
  onChange,
}: {
  spans: Span[]
  disabled: boolean
  onChange: (spans: Span[]) => void
}) {
  const { t } = useTranslation("platform-admin")

  return (
    <div className="space-y-1">
      {spans.map((current, index) => (
        <div
          key={index}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <Input
            className="w-full sm:flex-1"
            value={current.text}
            disabled={disabled}
            placeholder={t("site.richText.spanText")}
            onChange={(event) =>
              onChange(
                spans.map((old, i) =>
                  i === index ? { ...old, text: event.target.value } : old
                )
              )
            }
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              <Checkbox
                checked={current.bold}
                disabled={disabled}
                onCheckedChange={(checked) =>
                  onChange(
                    spans.map((old, i) =>
                      i === index ? { ...old, bold: checked === true } : old
                    )
                  )
                }
              />
              {t("site.richText.bold")}
            </label>
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              <Checkbox
                checked={current.href !== null}
                disabled={disabled}
                onCheckedChange={(checked) =>
                  onChange(
                    spans.map((old, i) =>
                      i === index
                        ? { ...old, href: checked === true ? "" : null }
                        : old
                    )
                  )
                }
              />
              {t("site.richText.link")}
            </label>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled}
              onClick={() => onChange(spans.filter((_, i) => i !== index))}
            >
              {t("site.editor.remove")}
            </Button>
            {current.href !== null ? (
              <Input
                className="w-full sm:w-56"
                value={current.href}
                disabled={disabled}
                placeholder="/pricing"
                onChange={(event) =>
                  onChange(
                    spans.map((old, i) =>
                      i === index ? { ...old, href: event.target.value } : old
                    )
                  )
                }
              />
            ) : null}
          </div>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled}
        onClick={() => onChange([...spans, span()])}
      >
        {t("site.richText.addSpan")}
      </Button>
    </div>
  )
}
