# Container image for hosting platforms (Render, Railway, Fly.io, ...).
# Node.js 24 includes the built-in node:sqlite module used by Paperly.
FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production

# Install only production dependencies first (better layer caching)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Copy the application source code
COPY . .

# The SQLite database and uploaded images live here. Mount a persistent disk/volume on /data.
ENV DATA_DIR=/data
RUN mkdir -p /data

EXPOSE 3000
CMD ["node", "server.js"]
