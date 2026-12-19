FROM nginx:1.29-alpine
# Pick up Alpine security fixes that are newer than the base image (curl, expat, libxml2, openssl, brotli).
RUN apk upgrade --no-cache
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY public /usr/share/nginx/html
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1
