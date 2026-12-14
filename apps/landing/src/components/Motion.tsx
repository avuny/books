"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

export type AnimationKind = "none" | "fade" | "slideUp" | "stagger"

export function Reveal({
  children,
  animation = "slideUp",
  delayMs = 0,
  className = "",
}: {
  children: ReactNode
  animation?: AnimationKind
  delayMs?: number
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(animation === "none")

  useEffect(() => {
    if (animation === "none") {
      setVisible(true)
      return
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduced) {
      setVisible(true)
      return
    }
    const el = ref.current
    if (!el) return

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true)
            observer.disconnect()
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -30px 0px" },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [animation])

  if (animation === "none") {
    return <div className={className}>{children}</div>
  }

  const hiddenClass =
    animation === "fade" ? "opacity-0" : "opacity-0 translate-y-4"

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-500 ease-out motion-reduce:transform-none motion-reduce:opacity-100 ${
        visible ? "opacity-100 translate-y-0" : hiddenClass
      } ${className}`}
    >
      {children}
    </div>
  )
}
