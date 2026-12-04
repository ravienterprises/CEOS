import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "#14213D",
          deep: "#0E172B",
          elevated: "#1C2D52",
          border: "#2A3E6B",
        },
        cream: {
          DEFAULT: "#F4EDE0",
          soft: "#FAF6EE",
          muted: "#E8DEC9",
          border: "#D8CCB6",
        },
        coral: {
          DEFAULT: "#FF685B",
          hover: "#FF7D72",
          deep: "#D94336",
          glow: "rgba(255, 104, 91, 0.55)",
        },
      },
      boxShadow: {
        coral: "0 8px 28px -4px rgba(255, 104, 91, 0.65), 0 0 14px rgba(255, 104, 91, 0.4)",
      },
    },
  },
  plugins: [],
};

export default config;
