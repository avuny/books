import type { CmsDesignOverride, ColorPalette, DesignSettingsData } from "@/types/cms"

export const DEFAULT_LIGHT_PALETTE: ColorPalette = {
  primary: "#0f172a",
  secondary: "#1e293b",
  accent: "#2563eb",
  background: "#ffffff",
  surface: "#f8fafc",
  text: "#0f172a",
  muted: "#64748b",
  border: "#e2e8f0",
}

export const DEFAULT_DARK_PALETTE: ColorPalette = {
  primary: "#f8fafc",
  secondary: "#cbd5e1",
  accent: "#3b82f6",
  background: "#090d16",
  surface: "#111827",
  text: "#f8fafc",
  muted: "#94a3b8",
  border: "#1e293b",
}

export const DEFAULT_DESIGN_SETTINGS: DesignSettingsData = {
  defaultThemeMode: "system",
  lightPalette: DEFAULT_LIGHT_PALETTE,
  darkPalette: DEFAULT_DARK_PALETTE,
  gradientPreset: "oceanic",
  typography: {
    headingFont: "jakarta",
    bodyFont: "inter",
    arabicFont: "ibm-plex",
    headingScale: "balanced",
    lineHeight: "normal",
  },
  layout: {
    maxWidth: "1280px",
    sectionSpacing: "comfortable",
    borderRadius: "lg",
    buttonStyle: "rounded",
    cardStyle: "bordered",
    animationPreset: "subtle",
  },
}

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

export function sanitizeHexColor(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback
  const trimmed = value.trim()
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback
}

const RADIUS_MAP: Record<DesignSettingsData["layout"]["borderRadius"], string> = {
  sm: "0.375rem",
  md: "0.75rem",
  lg: "1rem",
  xl: "1.5rem",
}

const HEADING_FONT_MAP: Record<DesignSettingsData["typography"]["headingFont"], string> = {
  jakarta: '"Plus Jakarta Sans", "Inter", ui-sans-serif, system-ui, sans-serif',
  inter: '"Inter", "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  system: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
}

const BODY_FONT_MAP: Record<DesignSettingsData["typography"]["bodyFont"], string> = {
  inter: '"Inter", ui-sans-serif, system-ui, sans-serif',
  jakarta: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  system: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
}

const ARABIC_FONT_MAP: Record<DesignSettingsData["typography"]["arabicFont"], string> = {
  "ibm-plex": '"IBM Plex Sans Arabic", "Cairo", "Noto Sans Arabic", Tahoma, system-ui, sans-serif',
  cairo: '"Cairo", "IBM Plex Sans Arabic", "Noto Sans Arabic", Tahoma, system-ui, sans-serif',
}

const GRADIENT_MAP: Record<DesignSettingsData["gradientPreset"], { light: string; dark: string }> = {
  oceanic: {
    light: "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(37, 99, 235, 0.12), transparent 70%)",
    dark: "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(59, 130, 246, 0.22), transparent 70%)",
  },
  cobalt: {
    light: "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(79, 70, 229, 0.12), transparent 70%)",
    dark: "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(99, 102, 241, 0.24), transparent 70%)",
  },
  emerald: {
    light: "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(16, 185, 129, 0.12), transparent 70%)",
    dark: "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(16, 185, 129, 0.2), transparent 70%)",
  },
  monochrome: {
    light: "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(15, 23, 42, 0.06), transparent 70%)",
    dark: "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(248, 250, 252, 0.08), transparent 70%)",
  },
}

/** Builds a safe, validated CSS stylesheet string for the CMS design tokens. */
export function buildDesignCss(input?: Partial<DesignSettingsData> | null): string {
  const design: DesignSettingsData = {
    ...DEFAULT_DESIGN_SETTINGS,
    ...input,
    lightPalette: { ...DEFAULT_LIGHT_PALETTE, ...input?.lightPalette },
    darkPalette: { ...DEFAULT_DARK_PALETTE, ...input?.darkPalette },
    typography: { ...DEFAULT_DESIGN_SETTINGS.typography, ...input?.typography },
    layout: { ...DEFAULT_DESIGN_SETTINGS.layout, ...input?.layout },
  }

  const l = design.lightPalette
  const d = design.darkPalette
  const grad = GRADIENT_MAP[design.gradientPreset] ?? GRADIENT_MAP.oceanic
  const radius = RADIUS_MAP[design.layout.borderRadius] ?? "1rem"
  const maxW = design.layout.maxWidth || "1280px"

  return `
:root {
  --avuny-primary: ${sanitizeHexColor(l.primary, DEFAULT_LIGHT_PALETTE.primary)};
  --avuny-secondary: ${sanitizeHexColor(l.secondary, DEFAULT_LIGHT_PALETTE.secondary)};
  --avuny-accent: ${sanitizeHexColor(l.accent, DEFAULT_LIGHT_PALETTE.accent)};
  --avuny-bg: ${sanitizeHexColor(l.background, DEFAULT_LIGHT_PALETTE.background)};
  --avuny-surface: ${sanitizeHexColor(l.surface, DEFAULT_LIGHT_PALETTE.surface)};
  --avuny-text: ${sanitizeHexColor(l.text, DEFAULT_LIGHT_PALETTE.text)};
  --avuny-muted: ${sanitizeHexColor(l.muted, DEFAULT_LIGHT_PALETTE.muted)};
  --avuny-border: ${sanitizeHexColor(l.border, DEFAULT_LIGHT_PALETTE.border)};
  --avuny-hero-glow: ${grad.light};
  --avuny-radius: ${radius};
  --avuny-max-width: ${maxW};
  --avuny-font-heading: ${HEADING_FONT_MAP[design.typography.headingFont] ?? HEADING_FONT_MAP.jakarta};
  --avuny-font-body: ${BODY_FONT_MAP[design.typography.bodyFont] ?? BODY_FONT_MAP.inter};
  --avuny-font-arabic: ${ARABIC_FONT_MAP[design.typography.arabicFont] ?? ARABIC_FONT_MAP["ibm-plex"]};
}
.dark {
  --avuny-primary: ${sanitizeHexColor(d.primary, DEFAULT_DARK_PALETTE.primary)};
  --avuny-secondary: ${sanitizeHexColor(d.secondary, DEFAULT_DARK_PALETTE.secondary)};
  --avuny-accent: ${sanitizeHexColor(d.accent, DEFAULT_DARK_PALETTE.accent)};
  --avuny-bg: ${sanitizeHexColor(d.background, DEFAULT_DARK_PALETTE.background)};
  --avuny-surface: ${sanitizeHexColor(d.surface, DEFAULT_DARK_PALETTE.surface)};
  --avuny-text: ${sanitizeHexColor(d.text, DEFAULT_DARK_PALETTE.text)};
  --avuny-muted: ${sanitizeHexColor(d.muted, DEFAULT_DARK_PALETTE.muted)};
  --avuny-border: ${sanitizeHexColor(d.border, DEFAULT_DARK_PALETTE.border)};
  --avuny-hero-glow: ${grad.dark};
}
`.trim()
}

export interface ResolvedSectionStyle {
  wrapperClass: string
  containerClass: string
  alignClass: string
  cardClass: string
  animation: "none" | "fade" | "slideUp" | "stagger"
}

export function resolveSectionStyle(
  override?: CmsDesignOverride | null,
  design: DesignSettingsData = DEFAULT_DESIGN_SETTINGS,
): ResolvedSectionStyle {
  const paddingMap = {
    compact: "py-12 md:py-16",
    comfortable: "py-16 md:py-24",
    spacious: "py-20 md:py-32",
  } as const

  const paddingKey =
    override?.paddingY && override.paddingY !== "default"
      ? override.paddingY
      : design.layout.sectionSpacing
  const paddingClass = paddingMap[paddingKey] ?? paddingMap.comfortable

  const bgMap = {
    default: "",
    surface: "bg-[var(--avuny-surface)]",
    gradient: "bg-[var(--avuny-surface)] [background-image:var(--avuny-hero-glow)]",
    grid: "bg-grid-pattern",
  } as const
  const bgClass = bgMap[override?.backgroundVariant ?? "default"] ?? ""

  const schemeMap = {
    inherit: "",
    light: "bg-white text-slate-950",
    dark: "bg-[#090d16] text-slate-50 dark",
    accent: "bg-[var(--avuny-accent)] text-white",
  } as const
  const schemeClass = schemeMap[override?.colorScheme ?? "inherit"] ?? ""

  const widthMap = {
    default: "mx-auto max-w-[var(--avuny-max-width)] px-4 sm:px-6 lg:px-8",
    narrow: "mx-auto max-w-4xl px-4 sm:px-6 lg:px-8",
    wide: "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8",
    full: "w-full px-4 sm:px-6 lg:px-8",
  } as const
  const containerClass = widthMap[override?.containerWidth ?? "default"] ?? widthMap.default

  const alignClass =
    override?.textAlign === "center"
      ? "text-center"
      : override?.textAlign === "start"
        ? "text-start"
        : ""

  const cardKey =
    override?.cardStyle && override.cardStyle !== "inherit"
      ? override.cardStyle
      : design.layout.cardStyle
  const cardMap = {
    bordered: "border border-[var(--avuny-border)] bg-[var(--avuny-bg)]",
    elevated: "border border-[var(--avuny-border)] bg-[var(--avuny-bg)] shadow-lg shadow-slate-950/5 dark:shadow-black/30",
    soft: "border border-transparent bg-[var(--avuny-surface)]",
  } as const
  const cardClass = cardMap[cardKey] ?? cardMap.bordered

  let animation: ResolvedSectionStyle["animation"] = "slideUp"
  if (override?.animation && override.animation !== "inherit") {
    animation = override.animation
  } else if (design.layout.animationPreset === "none") {
    animation = "none"
  } else if (design.layout.animationPreset === "elevated") {
    animation = "stagger"
  }

  return {
    wrapperClass: [paddingClass, bgClass, schemeClass].filter(Boolean).join(" "),
    containerClass,
    alignClass,
    cardClass,
    animation,
  }
}

export function getButtonVariantClass(
  variant: "primary" | "secondary" | "outline" | "ghost" = "primary",
  buttonStyle: DesignSettingsData["layout"]["buttonStyle"] = "rounded",
): string {
  const radiusMap = {
    rounded: "rounded-xl",
    pill: "rounded-full",
    sharp: "rounded-md",
  }
  const radius = radiusMap[buttonStyle] ?? "rounded-xl"

  const variantMap = {
    primary:
      "bg-[var(--avuny-accent)] text-white shadow-sm hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--avuny-accent)]",
    secondary:
      "bg-[var(--avuny-primary)] text-[var(--avuny-bg)] hover:opacity-90",
    outline:
      "border border-[var(--avuny-border)] bg-[var(--avuny-bg)] text-[var(--avuny-text)] hover:bg-[var(--avuny-surface)]",
    ghost:
      "text-[var(--avuny-text)] hover:bg-[var(--avuny-surface)]",
  }

  return `inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold transition-all duration-200 ${radius} ${variantMap[variant]}`
}
