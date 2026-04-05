FROM node:18-alpine

WORKDIR /usr/src/app

# Install dependencies first by copying package manifests
COPY package*.json ./

RUN npm install --production

# Copy application source
COPY . .

ENV PORT=3000

EXPOSE 3000

CMD ["npm", "start"]
