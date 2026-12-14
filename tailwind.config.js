/** Tailwind v3 config: builds public/tailwind.css from the classes used in public/index.html.
 *  Rebuild after editing the HTML:  npx tailwindcss@3 -c tailwind.config.js -i tailwind.input.css -o public/tailwind.css --minify */
module.exports = {
  content: ['./public/index.html'],
  theme: { extend: {} },
  plugins: [],
};
