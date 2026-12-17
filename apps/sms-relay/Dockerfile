# syntax=docker/dockerfile:1.7
# 문자 중계 서버 이미지. 저장소 루트를 빌드 문맥으로 쓴다:
#   docker build -f apps/sms-relay/Dockerfile -t sms-relay .
# 크기: 실행 단계에는 alpine + strip한 node 실행 파일 + main.js 하나 + SQLite 마이그레이션(drizzle/)만 둔다
# (npm·yarn·corepack·node_modules 없음). 빌드 도구는 앞 단계에만 있다.

ARG NODE_VERSION=24
ARG ALPINE_VERSION=3.22

# 1) 빌드: 필요한 워크스페이스만 설치해 dist/main.js(의존성 포함 파일 하나)를 만든다
FROM node:${NODE_VERSION}-slim AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/sms-relay/package.json apps/sms-relay/
COPY packages/common/package.json packages/common/
COPY packages/solapi/package.json packages/solapi/
COPY packages/sms/package.json packages/sms/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
	pnpm install --frozen-lockfile --ignore-scripts --filter "sms-relay..."
COPY packages/common packages/common
COPY packages/solapi packages/solapi
COPY packages/sms packages/sms
COPY apps/sms-relay apps/sms-relay
RUN pnpm -C apps/sms-relay build

# 2) node 실행 파일만 꺼내 디버그 기호를 지운다
FROM node:${NODE_VERSION}-alpine AS node
RUN apk add --no-cache binutils && strip /usr/local/bin/node

# 3) 실행: root가 아닌 사용자, 쓰기는 /data(SQLite)만
#    main.js는 ../drizzle에서 마이그레이션을 읽으므로 저장소와 같은 배치(dist/, drizzle/)로 둔다
FROM alpine:${ALPINE_VERSION} AS runtime
RUN apk add --no-cache libstdc++ \
	&& addgroup -S -g 10001 relay \
	&& adduser -S -D -H -u 10001 -G relay relay \
	&& mkdir -p /data \
	&& chown relay:relay /data
COPY --from=node /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY --from=build /repo/apps/sms-relay/dist/main.js ./dist/main.js
COPY --from=build /repo/apps/sms-relay/drizzle ./drizzle

ENV NODE_ENV=production \
	PORT=8787 \
	DATABASE_PATH=/data/relay.sqlite
USER relay
VOLUME ["/data"]
EXPOSE 8787
STOPSIGNAL SIGTERM

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
	CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

CMD ["node", "dist/main.js"]
