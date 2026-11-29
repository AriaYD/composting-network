# 孢子堆肥网络：单容器部署（Node 服务 + 前端静态文件 + SQLite 数据文件）

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY web web
RUN npm run build -w web

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --omit=dev -w server && npm cache clean --force
COPY server server
COPY seed seed
COPY --from=build /app/web/dist web/dist
# 数据库和上传的图片放在这个卷里
ENV DATA_DIR=/app/data PORT=8787
# 数据卷由部署平台挂载到 /app/data（Railway 不支持 VOLUME 指令；docker run 时用 -v 挂载）
EXPOSE 8787
CMD ["npm", "run", "start", "-w", "server"]
