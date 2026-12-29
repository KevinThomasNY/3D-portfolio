/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "node_modules/flowbite/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        "dark-bg": "#1C1C1C",
        "accent-green": "#3FCF8E",
        "accent-purple": "#7F57EF",
        "dark-green": "#36BB7F",
        // Green text and thin marks on light backgrounds.
        "deep-green": "#1A7F4E",
        "off-white": "#F8F9FA",
        "dark-card": "#232323",
      },
      keyframes: {
        "slide-progress": { from: { width: "0%" }, to: { width: "100%" } },
        "dialog-in": {
          from: { opacity: "0", transform: "translateY(1rem) scale(0.97)" },
        },
        "fade-in": { from: { opacity: "0" } },
        "fade-out": { to: { opacity: "0" } },
      },
      animation: {
        // How long the project demo shows each screenshot.
        "slide-progress": "slide-progress 5s linear forwards",
        "dialog-in": "dialog-in 300ms ease-out",
        "fade-in": "fade-in 300ms ease-out",
        "fade-out": "fade-out 200ms ease-in forwards",
      },
    },
  },
  plugins: [require("flowbite/plugin")],
  darkMode: "class",
};
