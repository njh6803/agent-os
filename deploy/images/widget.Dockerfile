# 위젯 이미지. 빌드 맥락은 저장소의 web/ 이다. 라이선스 글은 저장소 맨 위를
# 둘째 빌드 맥락(repo)으로 받아 복사한다(web/ 의 제외 목록은 그 맥락에 걸리지 않고 저장소 맨 위에는
# 제외 목록이 없는데 PC 의 맨 위에는 .env 가 있으므로, 통째로나 와일드카드가 아니라 복사할 경로를 하나씩 적는다).
#
#   docker build -f deploy/images/widget.Dockerfile \
#     --build-arg IMAGE_VERSION=0.1.0-rc.1 --build-arg IMAGE_REVISION=<커밋 해시 40자> \
#     --build-arg IMAGE_SOURCE=<저장소 주소> --build-context repo=. -t widget web
#
# 위젯은 이미지를 지을 때 한 번, 사이트 파일 없이 빌드해 둔다(응답 머리는 frame-ancestors 'none' 으로 굳고 번들은 사이트
# 파일의 값을 담지 않는다). 컨테이너가 뜰 때는 빌드하지 않는다. 시작 래퍼(tools/start.ts start)가 사이트 파일을 읽어 두 파일만
# 쓰고 Next 를 부른다(ADR 0064, widget-runtime-values 명세 "위젯 이미지"). 사이트 파일은 컨테이너 안의
# /etc/agent-os/site/sites.toml 에 얹힌다. 그 경로는 시작 명령이 늘 환경 변수로 넘기므로, 파일이 없거나 깨졌거나 읽을 수
# 없으면 시작 래퍼가 Next 를 부르기 전에 까닭을 적고 종료 1로 끝난다.
#
# 뜰 때 쓰는 파일은 둘이다. Next 가 읽는 응답 머리 목록의 사본(.next/routes-manifest.json)과 값 파일(public/runtime.json)이다.
# 이미지는 앱 폴더 안의 그 두 자리를 /run/agent-os-widget 안을 가리키는 심볼릭 링크로 두고, 그 폴더를 앱 사용자 소유로
# 만들어 둔다. 그래서 루트를 읽기 전용으로 두고 그 폴더 하나만 쓸 수 있게(compose 는 메모리 폴더로 준다) 띄워도 선다. 시작
# 래퍼를 거치지 않고 Next 만 부르면 링크가 가리키는 사본이 없어 Next 가 ENOENT 로 열지 못하고 종료 1로 끝난다(단독 배포
# e2e 가 이 이미지로 그 출력을 본다). 이 이미지는 지을 때 정한 uid(10001)로만 뜬다.
# 근거는 .scratch/widget-runtime-values/spec.md 의 "위젯 이미지"와 그 프로브(probes/prebuilt_start)다.

ARG NODE_IMAGE=node:24-trixie-slim@sha256:af02d57b57719b9657a45199a79264a9437940cd55b3c7b3fc99615654f124a0

# ---------------------------------------------------------------------------------------------------------------------
# 바탕: node 와 pnpm, tini, 앱 사용자, 루프백 예외의 표지 파일, 사이트 파일 폴더.
FROM ${NODE_IMAGE} AS base
ENV COREPACK_HOME=/opt/corepack \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    CI=1
RUN apt-get update \
    && apt-get install -y --no-install-recommends tini \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 agentos \
    && useradd --uid 10001 --gid 10001 --create-home --home-dir /home/agentos --shell /usr/sbin/nologin agentos \
    && mkdir -p /etc/agent-os/site \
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

# 워크스페이스 전체 의존성을 잠금 파일을 얼려 깐다. 이미지를 지을 때의 빌드만 쓴다(Vite, Tailwind 의 Vite 플러그인, 앱의
# tsconfig 가 시험 파일까지 담아 타입 검사가 요구하는 시험 쪽 패키지). 이 단계는 뜬 뒤의 이미지에 남지 않는다. pnpm 의
# 저장소와 메타데이터 캐시는 캐시 마운트라 이미지에 남지 않는다.
FROM manifests AS deps-full
RUN --mount=type=cache,id=agent-os-pnpm-store,target=/pnpm/store \
    --mount=type=cache,id=agent-os-pnpm-meta,target=/root/.cache/pnpm \
    pnpm install --frozen-lockfile --store-dir /pnpm/store

# 위젯과 그것이 기대는 워크스페이스 패키지의 운영 의존성만. 뜬 뒤의 이미지가 이것으로 선다(Next 는 들고 Vite, Tailwind 의
# Vite 플러그인, TypeScript 와 시험 쪽 패키지는 없다). 한 가지는 설치가 끌어와서 지운다. Next 의 선택 피어 의존성인
# @playwright/test 를 pnpm 이 위젯의 개발 의존성에서 찾아 운영 설치에도 풀어 놓아, playwright 와 그 코어(약 20MB)가 든다.
# 위젯은 그것을 부르지 않으므로(Next 의 시험 모드에서만 쓴다) 폴더를 지운다. 폴더를 가리키던 Next 쪽 링크는 끊긴 채 남는다.
FROM manifests AS deps-prod
RUN --mount=type=cache,id=agent-os-pnpm-store,target=/pnpm/store \
    --mount=type=cache,id=agent-os-pnpm-meta,target=/root/.cache/pnpm \
    pnpm install --frozen-lockfile --prod --store-dir /pnpm/store --filter "@agent-os/widget..." \
    && rm -rf /app/web/node_modules/.pnpm/@playwright+test@* \
              /app/web/node_modules/.pnpm/playwright@* \
              /app/web/node_modules/.pnpm/playwright-core@*

# ---------------------------------------------------------------------------------------------------------------------
# 산출물을 짓는 단계. 시작 래퍼로 한 번 빌드하고, 사이트 파일은 주지 않는다. 그래서 응답 머리는 frame-ancestors 'none' 으로
# 굳고 래퍼가 응답 머리 목록의 원본(.next/routes-manifest.original.json)을 남긴다. 글꼴과 페이지 안 번들(public/)도 이
# 빌드가 짓는다.
FROM deps-full AS build
COPY . .
WORKDIR /app/web/apps/widget
ENV NEXT_TELEMETRY_DISABLED=1
RUN node tools/start.ts build && rm -rf .next/cache

# ---------------------------------------------------------------------------------------------------------------------
# 이미지: 운영 의존성, 빌드 산출물, 공개 파일, 서비스 시작에 드는 파일만. 읽기 전용 루트로 돈다.
FROM base AS image
ARG IMAGE_VERSION=unknown
ARG IMAGE_REVISION=unknown
ARG IMAGE_SOURCE=unknown
LABEL org.opencontainers.image.version=${IMAGE_VERSION} \
      org.opencontainers.image.revision=${IMAGE_REVISION} \
      org.opencontainers.image.source=${IMAGE_SOURCE}
COPY --from=deps-prod /app/web /app/web
# 서비스 시작에 드는 파일: 시작 래퍼와 그것이 부르는 둘(tools/manifest.ts, tools/runtime.ts), Next 의 설정, 사이트 파일을 읽는
# 패키지. 스크립트를 짓는 도구(tools/element.ts)와 시험은 담지 않는다.
COPY packages/site-file/src packages/site-file/src
COPY apps/widget/package.json apps/widget/next.config.ts apps/widget/
COPY apps/widget/tools/start.ts apps/widget/tools/manifest.ts apps/widget/tools/runtime.ts apps/widget/tools/
COPY --from=build /app/web/apps/widget/.next apps/widget/.next
COPY --from=build /app/web/apps/widget/public apps/widget/public
WORKDIR /app/web/apps/widget
# 뜰 때 쓰는 두 자리를 쓰는 폴더 안의 링크로 바꾼다. 응답 머리 목록의 원본(.next/routes-manifest.original.json)은 그대로 둔다.
# 쓰는 폴더는 앱 사용자 소유(권한 0700)로 이미지에도 만들어 두어, 루트를 읽기 전용으로 두지 않고 띄워도 선다.
RUN mkdir -p /run/agent-os-widget \
    && chown agentos:agentos /run/agent-os-widget \
    && chmod 0700 /run/agent-os-widget \
    && rm -f .next/routes-manifest.json public/runtime.json \
    && ln -s /run/agent-os-widget/routes-manifest.json .next/routes-manifest.json \
    && ln -s /run/agent-os-widget/runtime.json public/runtime.json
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
# 사이트 파일의 경로를 늘 넘긴다(환경 변수를 주지 않으면 위젯이 어느 사이트에도 끼워 넣을 수 없는 채로 조용히 뜬다).
# 서비스로는 exec 로 갈아타 tini 의 자식이 서비스가 된다. 뜰 때 빌드의 자식 프로세스가 없어 tini 에 -g 를 주지 않는다.
# 0.0.0.0 은 compose 가 AGENT_OS_CONTAINER_NETWORK=1 을 줄 때만 받는다. 주지 않으면 시작 래퍼가 진단과 함께 끝난다.
CMD ["sh", "-c", "export AGENT_OS_SITE_FILE=/etc/agent-os/site/sites.toml; exec node tools/start.ts start --hostname 0.0.0.0 --port 3000"]
