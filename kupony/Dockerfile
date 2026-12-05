FROM node:22-alpine AS frontend
WORKDIR /build
COPY package*.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts index.html ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build

FROM python:3.13-alpine
WORKDIR /app
COPY server/server.py ./server.py
COPY --from=frontend /build/dist ./dist
ENV HOST=0.0.0.0 PORT=8099 DATA_DIR=/data STATIC_DIR=/app/dist INGRESS_ONLY=1
EXPOSE 8099
CMD ["python3", "-u", "server.py"]
