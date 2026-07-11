# Phino AI web app — Vite/React build served by nginx.
# Build:  docker build -t phino-web --build-arg VITE_API_BASE_URL=https://api.example.com .
FROM node:22-bookworm-slim AS build

WORKDIR /app

# Vite inlines env at build time, so the API base URL must be provided here.
ARG VITE_API_BASE_URL=http://127.0.0.1:8000
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# --- Serve the static bundle with nginx ---
FROM nginx:1.27-alpine AS runtime

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
