# Awaaz Diary: static web app served by nginx. No secret keys or environment variables needed.
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html call.html styles.css app.js call.js parser.js i18n.js sw.js manifest.webmanifest /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:8080/ >/dev/null || exit 1
