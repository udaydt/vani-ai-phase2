/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Primary text / near-black (FluxReal uses crisp black on white)
        night: "#0e0f13",
        // Light surfaces — page is light gray, cards sit brighter on top
        ink: {
          950: "#e7e8ec", // faint fills inside cards (used at low opacity)
          900: "#f3f3f5", // panels / sidebars
          800: "#f6f6f8",
          700: "#eeeef1",
          600: "#e5e5ea",
        },
        // Brand — warm amber (the FluxReal accent)
        brand: {
          50: "#fff8ec",
          100: "#fdecc8",
          200: "#fbd894",
          300: "#f8c25a",
          400: "#f5a623",
          500: "#ef9810",
          600: "#d17e0b",
          700: "#a8630c",
          800: "#864f11",
          900: "#6f4111",
        },
        // Secondary warm accent — orange
        glow: {
          400: "#fb923c",
          500: "#f97316",
          600: "#ea580c",
        },
        // Deep navy used inside product mockups (orange-on-navy like FluxReal)
        navy: {
          700: "#1e293b",
          800: "#162032",
          900: "#0f172a",
        },
        border: "rgba(14,15,19,0.08)",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Archivo", "Inter", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      borderRadius: {
        "4xl": "2rem",
      },
      backgroundImage: {
        "grid-faint":
          "linear-gradient(to right, rgba(14,15,19,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(14,15,19,0.04) 1px, transparent 1px)",
        "radial-glow":
          "radial-gradient(600px circle at var(--x,50%) var(--y,0%), rgba(245,166,35,0.16), transparent 70%)",
        "brand-gradient":
          "linear-gradient(135deg, #f8c25a 0%, #f5a623 45%, #f97316 100%)",
      },
      boxShadow: {
        glow: "0 14px 40px -14px rgba(245,166,35,0.5)",
        "glow-cyan": "0 14px 40px -14px rgba(249,115,22,0.5)",
        card: "0 1px 2px rgba(14,15,19,0.04), 0 12px 32px -16px rgba(14,15,19,0.18)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        float: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-14px)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        "spin-slow": {
          to: { transform: "rotate(360deg)" },
        },
        "pulse-ring": {
          "0%": { transform: "scale(0.8)", opacity: "0.7" },
          "100%": { transform: "scale(2.4)", opacity: "0" },
        },
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
        "gradient-x": {
          "0%,100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.6s cubic-bezier(0.22,1,0.36,1) forwards",
        float: "float 6s ease-in-out infinite",
        shimmer: "shimmer 2s infinite",
        "spin-slow": "spin-slow 18s linear infinite",
        "pulse-ring": "pulse-ring 2.4s cubic-bezier(0.4,0,0.2,1) infinite",
        marquee: "marquee 30s linear infinite",
        "gradient-x": "gradient-x 6s ease infinite",
      },
    },
  },
  plugins: [],
};
