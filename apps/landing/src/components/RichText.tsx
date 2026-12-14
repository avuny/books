import type { ReactNode } from "react"

interface LexicalNode {
  type?: string
  tag?: string
  text?: string
  format?: number
  url?: string
  listType?: "bullet" | "number"
  children?: LexicalNode[]
}

function renderTextNode(node: LexicalNode, key: number): ReactNode {
  let content: ReactNode = node.text ?? ""
  const fmt = node.format ?? 0
  if (fmt & 1) content = <strong key={`b-${key}`}>{content}</strong>
  if (fmt & 2) content = <em key={`i-${key}`}>{content}</em>
  if (fmt & 16) {
    content = (
      <code key={`c-${key}`} className="rounded bg-[var(--avuny-surface)] px-1.5 py-0.5 text-sm">
        {content}
      </code>
    )
  }
  return <span key={key}>{content}</span>
}

function renderNode(node: LexicalNode, key: number): ReactNode {
  const children = (node.children ?? []).map((child, idx) => renderNode(child, idx))

  switch (node.type) {
    case "root":
      return <div key={key} className="space-y-4">{children}</div>
    case "paragraph":
      return (
        <p key={key} className="leading-relaxed text-[var(--avuny-muted)]">
          {children}
        </p>
      )
    case "heading": {
      const Tag = (node.tag === "h1" || node.tag === "h2" || node.tag === "h3" || node.tag === "h4"
        ? node.tag
        : "h3") as "h1" | "h2" | "h3" | "h4"
      const cls =
        Tag === "h2"
          ? "text-2xl font-semibold tracking-tight text-[var(--avuny-text)] pt-4"
          : "text-xl font-semibold tracking-tight text-[var(--avuny-text)] pt-2"
      return (
        <Tag key={key} className={cls}>
          {children}
        </Tag>
      )
    }
    case "list":
      if (node.listType === "number") {
        return (
          <ol key={key} className="list-decimal space-y-2 ps-6 text-[var(--avuny-muted)]">
            {children}
          </ol>
        )
      }
      return (
        <ul key={key} className="list-disc space-y-2 ps-6 text-[var(--avuny-muted)]">
          {children}
        </ul>
      )
    case "listitem":
      return <li key={key}>{children}</li>
    case "quote":
      return (
        <blockquote
          key={key}
          className="border-s-2 border-[var(--avuny-accent)] ps-4 italic text-[var(--avuny-muted)]"
        >
          {children}
        </blockquote>
      )
    case "link":
      return (
        <a
          key={key}
          href={node.url || "#"}
          className="font-medium text-[var(--avuny-accent)] underline underline-offset-4"
        >
          {children}
        </a>
      )
    case "text":
      return renderTextNode(node, key)
    default:
      return children.length > 0 ? <div key={key}>{children}</div> : null
  }
}

export function RichText({ content }: { content: unknown }) {
  if (!content || typeof content !== "object") return null
  const root = (content as { root?: LexicalNode }).root ?? (content as LexicalNode)
  return <div className="prose-avuny max-w-none">{renderNode(root, 0)}</div>
}
