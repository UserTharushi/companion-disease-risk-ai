/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      // One typeface for everything: headings differ by weight and size, not family.
      fontFamily: {
        // Pre-sign-in screens (welcome-screen design).
        display: ["Figtree", "\"Noto Sans Sinhala Variable\"", "\"Noto Sans Tamil Variable\"", "\"Noto Sans Sinhala\"", "\"Noto Sans Tamil\"", "ui-sans-serif", "system-ui", "sans-serif"],
        brand: ["Poppins", "Figtree", "ui-sans-serif", "system-ui", "sans-serif"],
        // Handwritten taglines on the shop/admin banners ("Happy pets, healthy lives").
        hand: ["Caveat", "\"Noto Sans Sinhala Variable\"", "\"Noto Sans Tamil Variable\"", "\"Noto Sans Sinhala\"", "\"Noto Sans Tamil\"", "cursive"],
        // Figtree (the design PNGs' typeface) for Latin; Sinhala and Tamil glyphs
        // come from the matching Noto families instead of whatever the device has.
        sans: ['"Figtree"', '"Noto Sans Sinhala Variable"', '"Noto Sans Tamil Variable"', '"Noto Sans Sinhala"', '"Noto Sans Tamil"', 'ui-sans-serif', 'system-ui', '"Segoe UI"', 'sans-serif'],
        heading: ['"Figtree"', '"Noto Sans Sinhala Variable"', '"Noto Sans Tamil Variable"', '"Noto Sans Sinhala"', '"Noto Sans Tamil"', 'ui-sans-serif', 'system-ui', '"Segoe UI"', 'sans-serif'],
      },
      // Standard type scale: 14px body, 12px captions (professional apps sit
      // here; 15/13 read as oversized). Line heights are slightly roomier than
      // Tailwind's defaults for Sinhala and Tamil glyphs.
      fontSize: {
        xs: ["0.75rem", { lineHeight: "1.125rem" }],
        sm: ["0.875rem", { lineHeight: "1.375rem" }],
        base: ["1rem", { lineHeight: "1.5rem" }],
        lg: ["1.125rem", { lineHeight: "1.75rem" }],
        xl: ["1.25rem", { lineHeight: "1.75rem" }],
        "2xl": ["1.5rem", { lineHeight: "2rem" }],
        "3xl": ["1.875rem", { lineHeight: "2.25rem" }],
      },
      colors: {
        // True slate neutrals (the old scale was tinted blue, which made every
        // grey surface and border read as faintly blue).
        neutral: {
          50: "#f8fafc",
          100: "#f1f5f9",
          200: "#e2e8f0",
          300: "#cbd5e1",
          400: "#94a3b8",
          500: "#64748b",
          600: "#475569",
          700: "#334155",
          800: "#1e293b",
          900: "#0f172a",
          950: "#020617",
        },
        slate: {
          50: "#f8fafc",
          100: "#f1f5f9",
          200: "#e2e8f0",
          300: "#cbd5e1",
          400: "#94a3b8",
          500: "#64748b",
          600: "#475569",
          700: "#334155",
          800: "#1e293b",
          900: "#0f172a",
        },
        blue: {
          50: "#eff6ff",
          100: "#dbeafe",
          200: "#bfdbfe",
          300: "#93c5fd",
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
          800: "#1e40af",
          900: "#1e3a8a",
        },
        emerald: {
          50: "#ecfdf5",
          100: "#d1fae5",
          200: "#a7f3d0",
          300: "#6ee7b7",
          400: "#34d399",
          500: "#10b981",
          600: "#059669",
          700: "#047857",
          800: "#065f46",
          900: "#064e3b",
        },
        rose: {
          50: "#fff1f2",
          100: "#ffe4e6",
          200: "#fecdd3",
          300: "#fda4af",
          400: "#fb7185",
          500: "#f43f5e",
          600: "#e11d48",
          700: "#be123c",
          800: "#9f1239",
          900: "#881337",
        },
        surface: {
          DEFAULT: "rgb(var(--color-surface) / <alpha-value>)",
          secondary: "rgb(var(--color-surface-secondary) / <alpha-value>)",
          tertiary: "rgb(var(--color-surface-tertiary) / <alpha-value>)",
          invert: "rgb(var(--color-surface-invert) / <alpha-value>)",
        },
        border: {
          DEFAULT: "rgb(var(--color-border) / <alpha-value>)",
          subtle: "rgb(var(--color-border-subtle) / <alpha-value>)",
          strong: "rgb(var(--color-border-strong) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "rgb(var(--color-accent) / <alpha-value>)",
          muted: "rgb(var(--color-accent-muted) / <alpha-value>)",
          subtle: "rgb(var(--color-accent-subtle) / <alpha-value>)",
          faint: "rgb(var(--color-accent-faint) / <alpha-value>)",
        },
        // Brand: teal-green from the welcome-screen design (between the logo's
        // blue and green). Distinct from the yellower green used for success /
        // low risk and from the amber/red risk levels.
        primary: {
          50: "#effaf7",
          100: "#d5f1ea",
          200: "#ace3d6",
          300: "#76cdb9",
          400: "#3fb29b",
          500: "#1d9480",
          600: "#117365",
          700: "#0c5a4f",
          800: "#0b4840",
          900: "#0a3b35",
          DEFAULT: "rgb(var(--color-primary) / <alpha-value>)",
          hover: "rgb(var(--color-primary-hover) / <alpha-value>)",
          fg: "rgb(var(--color-primary-fg) / <alpha-value>)",
        },
        info: {
          DEFAULT: "rgb(var(--color-info) / <alpha-value>)",
          light: "rgb(var(--color-info-light) / <alpha-value>)",
          fg: "rgb(var(--color-info-fg) / <alpha-value>)",
        },
        success: {
          DEFAULT: "rgb(var(--color-success) / <alpha-value>)",
          light: "rgb(var(--color-success-light) / <alpha-value>)",
          fg: "rgb(var(--color-success-fg) / <alpha-value>)",
        },
        warning: {
          DEFAULT: "rgb(var(--color-warning) / <alpha-value>)",
          light: "rgb(var(--color-warning-light) / <alpha-value>)",
          fg: "rgb(var(--color-warning-fg) / <alpha-value>)",
        },
        danger: {
          DEFAULT: "rgb(var(--color-danger) / <alpha-value>)",
          light: "rgb(var(--color-danger-light) / <alpha-value>)",
          fg: "rgb(var(--color-danger-fg) / <alpha-value>)",
        },
        // Wordmark only: "Sath" in the logo blue, "Suwā" in the logo green.
        brand: {
          DEFAULT: "rgb(var(--color-brand) / <alpha-value>)",
          ink: "rgb(var(--color-brand-ink) / <alpha-value>)",
        },
        // Rating stars only.
        star: "rgb(var(--color-star) / <alpha-value>)",
        // Warm accent for friendly touches (never for status or actions).
        peach: {
          DEFAULT: "rgb(var(--color-peach) / <alpha-value>)",
          light: "rgb(var(--color-peach-light) / <alpha-value>)",
        },
        pet: {
          peach: "#ff9b68",
          sky: "#72b5ff",
          cream: "#ffe4c4",
          mint: "#e8f7ff",
          violet: "#5b73ff",
        },
      },
      boxShadow: {
        xs: "0 1px 2px 0 rgb(15 23 42 / 0.04)",
        sm: "0 1px 3px 0 rgb(15 23 42 / 0.06), 0 1px 2px -1px rgb(15 23 42 / 0.04)",
        md: "0 4px 6px -1px rgb(15 23 42 / 0.06), 0 2px 4px -2px rgb(15 23 42 / 0.04)",
        lg: "0 10px 15px -3px rgb(15 23 42 / 0.08), 0 4px 6px -4px rgb(15 23 42 / 0.04)",
        panel: "0 0 0 1px rgb(15 23 42 / 0.04), 0 2px 4px rgb(15 23 42 / 0.03), 0 12px 24px rgb(15 23 42 / 0.06)",
      },
      animation: {
        "in": "animIn 0.2s ease-out",
        "in-slow": "animIn 0.35s ease-out",
        "slide-up": "slideUp 0.25s ease-out",
        "slide-down": "slideDown 0.2s ease-out",
        bump: "bump 0.45s ease-out",
      },
      keyframes: {
        bump: {
          "0%": { transform: "scale(1)" },
          "35%": { transform: "scale(1.35)" },
          "100%": { transform: "scale(1)" },
        },
        animIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        slideDown: {
          "0%": { opacity: "0", transform: "translateY(-6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};
