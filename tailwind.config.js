/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#9333ea", // Purple
          hover: "#7e22ce",
          light: "#a855f7",
          dark: "#6b21a8",
        },
        accent: {
          DEFAULT: "#ea580c", // Burnt orange
          hover: "#c2410c",
          light: "#fb923c",
          dark: "#9a3412",
        },
        secondary: "#64748b",
      },
      spacing: {
        section: "2rem",
      },
      borderRadius: {
        container: "0.75rem",
      },
    },
  },
  plugins: [],
}
