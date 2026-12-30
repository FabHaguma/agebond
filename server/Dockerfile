FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY index.js questionStore.js questions.js ./
EXPOSE 3001
CMD ["node", "index.js"]
