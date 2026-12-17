# 중계 서버 이미지 (ADR-0038). 먼저 `pnpm -C apps/sms-relay build`로 dist/main.js를 만든 뒤
# 이 폴더를 빌드 문맥으로 쓴다. 의존성은 main.js에 모두 들어 있어 node_modules가 필요 없다.
FROM node:24-slim

ENV NODE_ENV=production \
	PORT=8787 \
	DATABASE_PATH=/data/relay.sqlite

WORKDIR /app
RUN mkdir -p /data && chown node:node /data
COPY --chown=node:node dist/main.js ./main.js

USER node
VOLUME ["/data"]
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
	CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

CMD ["node", "main.js"]
