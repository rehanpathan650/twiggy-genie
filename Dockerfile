FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && mkdir /data && chown node /data
COPY *.mjs ./
COPY public public
COPY twiggy_genie_v1/*.json ./twiggy_genie_v1/
ENV DB=/data/genie.db
USER node
EXPOSE 3000
CMD ["node","server.mjs"]
