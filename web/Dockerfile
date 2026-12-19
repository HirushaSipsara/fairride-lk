FROM nginx:1.29-alpine
# Pick up Alpine security fixes newer than the base image (curl, expat, openssl...).
RUN apk upgrade --no-cache
# At start, nginx turns templates/*.template into conf.d/*.conf, filling in ${VARS}.
COPY default.conf.template /etc/nginx/templates/default.conf.template
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    DRIVER_API_HOST=driver-api \
    TRIP_SERVICE_HOST=trip-service
COPY public /usr/share/nginx/html
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1
