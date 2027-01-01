# 위젯 관리 화면 이미지. 빌드 맥락은 저장소의 web/ 이다. 라이선스 글은 저장소 맨 위를
# 둘째 빌드 맥락(repo)으로 받아 복사한다(web/ 의 제외 목록은 그 맥락에 걸리지 않고 저장소 맨 위에는
# 제외 목록이 없는데 PC 의 맨 위에는 .env 가 있으므로, 통째로나 와일드카드가 아니라 복사할 경로를 하나씩 적는다).
#
#   docker build -f deploy/images/widget-admin-ui.Dockerfile \
#     --build-arg IMAGE_VERSION=0.1.0-rc.1 --build-arg IMAGE_REVISION=<커밋 해시 40자> \
#     --build-arg IMAGE_SOURCE=<저장소 주소> --build-context repo=. -t widget-admin-ui web
#
# 이미지를 지을 때 시작 래퍼의 build(`node tools/start.ts build`)로 `next build` 까지 돌려 산출물(.next)을 담는다. 래퍼를 거치는
# 까닭은 빌드가 끝날 때 경로 목록의 원본(`.next/routes-manifest.original.json`)을 남기기 때문이다. 시작 래퍼가 뜰 때 그 원본에서
# 중계 규칙의 목적지를 받은 상류(`WIDGET_ADMIN_UI_SERVER_URL`)로 바꾼 사본을 쓴다. 그래서 상류도, 화면이 링크로 쓰는 시작 값 둘
# (`WIDGET_ADMIN_UI_ADMIN_URL`, `WIDGET_ADMIN_UI_PORTAL_URL`)도 이미지에 굳지 않고 compose 가 컨테이너를 띄울 때 준다. 빌드는 시작
# 값을 읽지 않아 짓는 단계에는 루프백 규칙의 예외(환경 변수)를 두지 않는다. 시작 때의 검사는 컨테이너의 표지 파일과 compose 가
# 주는 환경 변수 AGENT_OS_CONTAINER_NETWORK=1 로 지난다. 근거는 .scratch/portal-admin/spec.md 의 "포트와 compose"와 ADR 0064 결정
# "배포에 느는 것"이다.

ARG NODE_IMAGE=node:24-trixie-slim@sha256:af02d57b57719b9657a45199a79264a9437940cd55b3c7b3fc99615654f124a0

# ---------------------------------------------------------------------------------------------------------------------
# 바탕: node 와 pnpm, tini, 앱 사용자, 루프백 예외의 표지 파일.
FROM ${NODE_IMAGE} AS base
ENV COREPACK_HOME=/opt/corepack \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    CI=1
RUN apt-get update \
    && apt-get install -y --no-install-recommends tini \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 agentos \
    && useradd --uid 10001 --gid 10001 --create-home --home-dir /home/agentos --shell /usr/sbin/nologin agentos \
    && mkdir -p /etc/agent-os \
    && echo "agent-os image" > /etc/agent-os/image \
    && corepack enable pnpm \
    && corepack prepare pnpm@11.24.0 --activate
WORKDIR /app/web

# 의존성 설치에 드는 파일만. 소스를 고쳐도 설치 층이 다시 돌지 않는다.
FROM base AS manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/admin/package.json apps/admin/package.json
COPY apps/portal/package.json apps/portal/package.json
COPY apps/widget/package.json apps/widget/package.json
COPY apps/widget-admin-ui/package.json apps/widget-admin-ui/package.json
COPY packages/api-client/package.json packages/api-client/package.json
COPY packages/e2e-reference/package.json packages/e2e-reference/package.json
COPY packages/e2e-stack/package.json packages/e2e-stack/package.json
COPY packages/e2e-standalone/package.json packages/e2e-standalone/package.json
COPY packages/react-18/package.json packages/react-18/package.json
COPY packages/portal-policy/package.json packages/portal-policy/package.json
COPY packages/site-file/package.json packages/site-file/package.json
COPY packages/ui/package.json packages/ui/package.json
COPY packages/widget-admin-client/package.json packages/widget-admin-client/package.json
COPY packages/widget-ui/package.json packages/widget-ui/package.json

# pnpm 의 저장소와 메타데이터 캐시는 캐시 마운트라 이미지에 남지 않는다.
FROM manifests AS deps-full
RUN --mount=type=cache,id=agent-os-pnpm-store,target=/pnpm/store \
    --mount=type=cache,id=agent-os-pnpm-meta,target=/root/.cache/pnpm \
    pnpm install --frozen-lockfile --store-dir /pnpm/store

FROM manifests AS deps-prod
RUN --mount=type=cache,id=agent-os-pnpm-store,target=/pnpm/store \
    --mount=type=cache,id=agent-os-pnpm-meta,target=/root/.cache/pnpm \
    pnpm install --frozen-lockfile --prod --store-dir /pnpm/store --filter "@agent-os/widget-admin-ui..."

# ---------------------------------------------------------------------------------------------------------------------
# 산출물을 짓는 단계. 시작 래퍼의 build 는 상류를 자리표시 출처로 굳히고 경로 목록의 원본을 남긴다.
FROM deps-full AS build
COPY . .
WORKDIR /app/web/apps/widget-admin-ui
ENV NEXT_TELEMETRY_DISABLED=1
RUN node tools/start.ts build && rm -rf .next/cache

# ---------------------------------------------------------------------------------------------------------------------
# 이미지: 운영 의존성과 산출물, 시작에 드는 파일만. 읽기 전용 루트로 돈다.
FROM base AS image
ARG IMAGE_VERSION=unknown
ARG IMAGE_REVISION=unknown
ARG IMAGE_SOURCE=unknown
LABEL org.opencontainers.image.version=${IMAGE_VERSION} \
      org.opencontainers.image.revision=${IMAGE_REVISION} \
      org.opencontainers.image.source=${IMAGE_SOURCE}
COPY --from=deps-prod /app/web /app/web
COPY apps/widget-admin-ui/package.json apps/widget-admin-ui/next.config.ts apps/widget-admin-ui/
COPY apps/widget-admin-ui/tools/start.ts apps/widget-admin-ui/tools/loopback.ts apps/widget-admin-ui/tools/manifest.ts apps/widget-admin-ui/tools/
COPY apps/widget-admin-ui/lib/start-values.ts apps/widget-admin-ui/lib/
COPY --from=build /app/web/apps/widget-admin-ui/.next apps/widget-admin-ui/.next
WORKDIR /app/web/apps/widget-admin-ui
# 뜰 때 쓰는 파일은 하나다. Next 가 읽는 경로 목록의 사본(.next/routes-manifest.json)이다. 그 자리를 /run/agent-os-widget-admin-ui
# 안을 가리키는 심볼릭 링크로 바꾸고, 그 폴더를 앱 사용자 소유(권한 0700)로 만들어 둔다. 그래서 루트를 읽기 전용으로 두고 그
# 폴더 하나만 쓸 수 있게(compose 는 메모리 폴더로 준다) 띄워도 선다. 원본(.next/routes-manifest.original.json)은 그대로 둔다.
# 시작 래퍼를 거치지 않고 Next 만 부르면 링크가 가리키는 사본이 없어 Next 가 열지 못하고 끝난다. 위젯 이미지와 같은 모양이다.
RUN mkdir -p /run/agent-os-widget-admin-ui \
    && chown agentos:agentos /run/agent-os-widget-admin-ui \
    && chmod 0700 /run/agent-os-widget-admin-ui \
    && rm -f .next/routes-manifest.json \
    && ln -s /run/agent-os-widget-admin-ui/routes-manifest.json .next/routes-manifest.json
ENV NEXT_TELEMETRY_DISABLED=1
# 라이선스 글(pilot-release 명세 "이미지에 든 오픈소스의 라이선스 글"). 제품의 LICENSE 와, 이 이미지에 든 패키지 가운데
# 패키지 폴더에 글이 없는 남의 것의 글이다. 둘째 빌드 맥락 repo(저장소 맨 위)에서 경로를 하나씩 적어 복사한다. 표는
# deploy/images/third-party/README.md 이다.
COPY --from=repo LICENSE /usr/share/licenses/agent-os/LICENSE
COPY --from=repo deploy/images/third-party/@img/sharp-libvips-linux-x64 /usr/share/licenses/agent-os/third-party/@img/sharp-libvips-linux-x64
COPY --from=repo deploy/images/third-party/@next/env /usr/share/licenses/agent-os/third-party/@next/env
COPY --from=repo deploy/images/third-party/@next/swc-linux-x64-gnu /usr/share/licenses/agent-os/third-party/@next/swc-linux-x64-gnu
COPY --from=repo deploy/images/third-party/client-only /usr/share/licenses/agent-os/third-party/client-only
COPY --from=repo deploy/images/third-party/@npmcli/agent /usr/share/licenses/agent-os/third-party/@npmcli/agent
COPY --from=repo deploy/images/third-party/@sigstore/verify /usr/share/licenses/agent-os/third-party/@sigstore/verify
COPY --from=repo deploy/images/third-party/spdx-exceptions /usr/share/licenses/agent-os/third-party/spdx-exceptions
COPY --from=repo deploy/images/third-party/spdx-license-ids /usr/share/licenses/agent-os/third-party/spdx-license-ids
COPY --from=repo deploy/images/third-party/@reflink/reflink /usr/share/licenses/agent-os/third-party/@reflink/reflink
COPY --from=repo deploy/images/third-party/@reflink/reflink-darwin-arm64 /usr/share/licenses/agent-os/third-party/@reflink/reflink-darwin-arm64
COPY --from=repo deploy/images/third-party/@reflink/reflink-darwin-x64 /usr/share/licenses/agent-os/third-party/@reflink/reflink-darwin-x64
COPY --from=repo deploy/images/third-party/@reflink/reflink-win32-arm64-msvc /usr/share/licenses/agent-os/third-party/@reflink/reflink-win32-arm64-msvc
COPY --from=repo deploy/images/third-party/@reflink/reflink-win32-x64-msvc /usr/share/licenses/agent-os/third-party/@reflink/reflink-win32-x64-msvc
COPY --from=repo deploy/images/third-party/chownr /usr/share/licenses/agent-os/third-party/chownr
COPY --from=repo deploy/images/third-party/isexe /usr/share/licenses/agent-os/third-party/isexe
COPY --from=repo deploy/images/third-party/minipass /usr/share/licenses/agent-os/third-party/minipass
COPY --from=repo deploy/images/third-party/tar /usr/share/licenses/agent-os/third-party/tar
COPY --from=repo deploy/images/third-party/yallist /usr/share/licenses/agent-os/third-party/yallist
USER agentos
EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--"]
# 0.0.0.0 은 compose 가 AGENT_OS_CONTAINER_NETWORK=1 을 줄 때만 받는다. 주지 않으면 시작 래퍼가 진단과 함께 끝난다. 상류는
# WIDGET_ADMIN_UI_SERVER_URL 이 없으면 뜨지 않는다.
CMD ["node", "tools/start.ts", "start", "--hostname", "0.0.0.0", "--port", "3000"]
