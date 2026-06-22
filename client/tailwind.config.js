/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        wx: {
          green: "#07c160",
          "green-dark": "#06ad56",
          bg: "#ededed",
          text: "#333333",
          secondary: "#888888",
          border: "#e5e5e5",
          link: "#576b95",
          red: "#fa5151",
          orange: "#ff976a",
        },
        pdd: {
          red: "#e02e24",
          "red-dark": "#c62828",
          orange: "#ff7700",
          bg: "#f4f4f4",
          pink: "#fff0ed",
        },
        primary: {
          50: "#fff0ed",
          100: "#ffe0db",
          200: "#ffc1b7",
          300: "#ff9a8d",
          400: "#ff6b59",
          500: "#e02e24",
          600: "#c62828",
          700: "#a82020",
          800: "#8a1a1a",
          900: "#6b1414",
        },
      },
      fontSize: {
        wx: ["17px", { lineHeight: "1.4" }],
        "wx-sm": ["14px", { lineHeight: "1.4" }],
        "wx-xs": ["12px", { lineHeight: "1.4" }],
      },
    },
  },
  plugins: [],
};
