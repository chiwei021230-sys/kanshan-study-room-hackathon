# 自习室服务容器：安装运行依赖并启动 HTTP 服务与静态页面。
FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY prototype ./prototype
COPY local-speech.cjs local-speech-models.json qwen-speech.cjs ./
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
EXPOSE 8080
USER node
CMD ["node", "prototype/serve.js"]
