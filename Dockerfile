FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund
COPY *.mjs ./
RUN mkdir -p /app/.runtime && chown -R node:node /app
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node","service.mjs"]
