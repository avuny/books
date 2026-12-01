import type { GlobalConfig } from "payload"

import { authenticatedOnly } from "../cms/fields/access"
import { createGlobalRevalidateHook } from "../cms/fields/revalidate"

function paletteFields(name: string, label: string, defaults: Record<string, string>) {
  return {
    name,
    label,
    type: "group" as const,
    fields: [
      {
        type: "row" as const,
        fields: [
          { name: "primary", type: "text" as const, defaultValue: defaults.primary, required: true },
          { name: "secondary", type: "text" as const, defaultValue: defaults.secondary, required: true },
          { name: "accent", type: "text" as const, defaultValue: defaults.accent, required: true },
        ],
      },
      {
        type: "row" as const,
        fields: [
          { name: "background", type: "text" as const, defaultValue: defaults.background, required: true },
          { name: "surface", type: "text" as const, defaultValue: defaults.surface, required: true },
          { name: "text", type: "text" as const, defaultValue: defaults.text, required: true },
        ],
      },
      {
        type: "row" as const,
        fields: [
          { name: "muted", type: "text" as const, defaultValue: defaults.muted, required: true },
          { name: "border", type: "text" as const, defaultValue: defaults.border, required: true },
        ],
      },
    ],
  }
}

export const DesignSettings: GlobalConfig = {
  slug: "design-settings",
  label: "Branding & Design Settings",
  admin: { group: "Configuration" },
  access: {
    read: () => true,
    update: authenticatedOnly,
  },
  hooks: { afterChange: [createGlobalRevalidateHook()] },
  fields: [
    {
      name: "defaultThemeMode",
      type: "select",
      defaultValue: "system",
      options: [
        { label: "System", value: "system" },
        { label: "Light", value: "light" },
        { label: "Dark", value: "dark" },
      ],
    },
    paletteFields("lightPalette", "Light Palette (Hex Colors)", {
      primary: "#0f172a",
      secondary: "#1e293b",
      accent: "#2563eb",
      background: "#ffffff",
      surface: "#f8fafc",
      text: "#0f172a",
      muted: "#64748b",
      border: "#e2e8f0",
    }),
    paletteFields("darkPalette", "Dark Palette (Hex Colors)", {
      primary: "#f8fafc",
      secondary: "#cbd5e1",
      accent: "#3b82f6",
      background: "#090d16",
      surface: "#111827",
      text: "#f8fafc",
      muted: "#94a3b8",
      border: "#1e293b",
    }),
    {
      name: "gradientPreset",
      type: "select",
      defaultValue: "oceanic",
      options: [
        { label: "Oceanic Slate", value: "oceanic" },
        { label: "Cobalt Mist", value: "cobalt" },
        { label: "Emerald Subtle", value: "emerald" },
        { label: "Monochrome", value: "monochrome" },
      ],
    },
    {
      name: "typography",
      type: "group",
      fields: [
        {
          type: "row",
          fields: [
            {
              name: "headingFont",
              type: "select",
              defaultValue: "jakarta",
              options: [
                { label: "Plus Jakarta Sans", value: "jakarta" },
                { label: "Inter", value: "inter" },
                { label: "System Geometric", value: "system" },
              ],
            },
            {
              name: "bodyFont",
              type: "select",
              defaultValue: "inter",
              options: [
                { label: "Inter", value: "inter" },
                { label: "Plus Jakarta Sans", value: "jakarta" },
                { label: "System Sans", value: "system" },
              ],
            },
            {
              name: "arabicFont",
              type: "select",
              defaultValue: "ibm-plex",
              options: [
                { label: "IBM Plex Sans Arabic", value: "ibm-plex" },
                { label: "Cairo", value: "cairo" },
              ],
            },
          ],
        },
        {
          type: "row",
          fields: [
            {
              name: "headingScale",
              type: "select",
              defaultValue: "balanced",
              options: [
                { label: "Compact", value: "compact" },
                { label: "Balanced", value: "balanced" },
                { label: "Editorial", value: "editorial" },
              ],
            },
            {
              name: "lineHeight",
              type: "select",
              defaultValue: "normal",
              options: [
                { label: "Tight", value: "tight" },
                { label: "Normal", value: "normal" },
                { label: "Relaxed", value: "relaxed" },
              ],
            },
          ],
        },
      ],
    },
    {
      name: "layout",
      type: "group",
      fields: [
        {
          type: "row",
          fields: [
            {
              name: "maxWidth",
              type: "select",
              defaultValue: "1280px",
              options: [
                { label: "1120px", value: "1120px" },
                { label: "1280px", value: "1280px" },
                { label: "1400px", value: "1400px" },
              ],
            },
            {
              name: "sectionSpacing",
              type: "select",
              defaultValue: "comfortable",
              options: [
                { label: "Compact", value: "compact" },
                { label: "Comfortable", value: "comfortable" },
                { label: "Spacious", value: "spacious" },
              ],
            },
            {
              name: "borderRadius",
              type: "select",
              defaultValue: "lg",
              options: [
                { label: "Sharp (0.375rem)", value: "sm" },
                { label: "Medium (0.75rem)", value: "md" },
                { label: "Large (1rem)", value: "lg" },
                { label: "Pill (1.5rem)", value: "xl" },
              ],
            },
          ],
        },
        {
          type: "row",
          fields: [
            {
              name: "buttonStyle",
              type: "select",
              defaultValue: "rounded",
              options: [
                { label: "Rounded", value: "rounded" },
                { label: "Pill", value: "pill" },
                { label: "Sharp", value: "sharp" },
              ],
            },
            {
              name: "cardStyle",
              type: "select",
              defaultValue: "bordered",
              options: [
                { label: "Bordered", value: "bordered" },
                { label: "Elevated", value: "elevated" },
                { label: "Soft Surface", value: "soft" },
              ],
            },
            {
              name: "animationPreset",
              type: "select",
              defaultValue: "subtle",
              options: [
                { label: "Subtle", value: "subtle" },
                { label: "Elevated", value: "elevated" },
                { label: "None (Static)", value: "none" },
              ],
            },
          ],
        },
      ],
    },
  ],
}
