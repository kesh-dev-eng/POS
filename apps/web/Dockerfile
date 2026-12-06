FROM node:20-alpine
WORKDIR /app

COPY package.json package-lock.json* ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/web/package.json ./apps/web/

RUN npm install --workspace=@pos/shared --workspace=@pos/web

COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

RUN npm run build --workspace=@pos/shared

EXPOSE 5173
CMD ["npm", "run", "dev", "--workspace=@pos/web", "--", "--host", "0.0.0.0"]
