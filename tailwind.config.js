/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                background: '#1a1b2e',
                surface: '#24283b',
                secondary: '#414868',
                accent: '#7aa2f7',
                terminal: '#16161e',
            },
        },
    },
    plugins: [],
}
