"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"

type ThemeMode = "light" | "dark" | "system"

interface ThemeContextValue {
  mode: ThemeMode
  resolved: "light" | "dark"
  setMode: (mode: ThemeMode) => void
  toggle: () => void
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: "system",
  resolved: "light",
  setMode: () => {},
  toggle: () => {},
})

export function ThemeProvider({
  defaultMode = "system",
  children,
}: {
  defaultMode?: ThemeMode
  children: ReactNode
}) {
  const [mode, setModeState] = useState<ThemeMode>(defaultMode)
  const [resolved, setResolved] = useState<"light" | "dark">(defaultMode === "dark" ? "dark" : "light")

  useEffect(() => {
    const saved = window.localStorage.getItem("avuny-landing-theme") as ThemeMode | null
    if (saved === "light" || saved === "dark" || saved === "system") {
      setModeState(saved)
    }
  }, [])

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const apply = () => {
      const nextResolved = mode === "system" ? (media.matches ? "dark" : "light") : mode
      setResolved(nextResolved)
      document.documentElement.classList.toggle("dark", nextResolved === "dark")
    }
    apply()
    media.addEventListener("change", apply)
    return () => media.removeEventListener("change", apply)
  }, [mode])

  const setMode = (next: ThemeMode) => {
    setModeState(next)
    window.localStorage.setItem("avuny-landing-theme", next)
  }

  const toggle = () => {
    setMode(resolved === "dark" ? "light" : "dark")
  }

  return (
    <ThemeContext.Provider value={{ mode, resolved, setMode, toggle }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
