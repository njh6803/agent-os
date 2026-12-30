// 요청 처리기(`handler.ts`)를 `node:http` 에 거는 얇은 겉. 요청을 값으로 옮기고 응답 값을 쓰는 일만 한다. 판단은 처리기에
// 있고, 실제 소켓은 e2e 가 지난다. 접근 로그를 남기지 않는다(접근 기록은 프록시의 몫이고, 쿠키와 토큰이 섞일 길을 열지
// 않는다. ADR 0050 결정 "기록"). 설정의 `host` 와 `port` 에서만 듣는다.

import { createReadStream } from "node:fs";
import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  type Server,
  type ServerResponse,
} from "node:http";
import { parseCookieHeader } from "./cookies.ts";
import { type PortalRequest, type PortalResponse, SERVER_ERROR } from "./handler.ts";

export type Handler = (request: PortalRequest) => Promise<PortalResponse>;

/** 응답의 머리. `Set-Cookie` 는 줄마다 하나씩 쓰려고 배열로 둔다(합치면 쿠키 속성이 섞인다). */
function headersOf(response: PortalResponse): OutgoingHttpHeaders {
  return response.setCookies === undefined
    ? response.headers
    : { ...response.headers, "Set-Cookie": [...response.setCookies] };
}

/** 요청 대상을 경로와 질의(물음표 포함, 없으면 빈 글)로 가른다. 퍼센트 인코딩은 풀지 않는다. */
function splitTarget(target: string | undefined): { path: string; query: string } {
  const raw = target ?? "/";
  const mark = raw.indexOf("?");
  return mark < 0 ? { path: raw, query: "" } : { path: raw.slice(0, mark), query: raw.slice(mark) };
}

function flatten(headers: IncomingHttpHeaders): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value !== undefined) {
      flat[name] = Array.isArray(value) ? value.join(", ") : value;
    }
  }
  return flat;
}

/**
 * 읽는 본문의 상한(바이트). 모든 요청의 본문을 이 상한까지 읽고, 넘으면 처리기를 부르지 않고 413 으로 답한다(그래서 브라우저 머리를 단
 * 요청이 큰 본문을 달고 오면 처리기의 403 이 아니라 413 이 난다. 둘 다 거절이다). 본문을 쓰는 끝점은 토큰 끝점과 위젯 관리
 * 서버가 부르는 안쪽 길들이다. 토큰 끝점은 처리기가 더 작은 상한을 둔다. 로그인 서버 항목의 상태를 묻는 본문은 항목의 칸이 길면 항목 수의 상한(1,000개)에 닿기 전에 이 상한을 넘는다(portal-login-admin
 * 명세 "비밀 값이 지나는 길").
 */
export const MAX_BODY_BYTES = 1024 * 1024;

/** 본문이 상한을 넘었다는 표지. 처리기를 부르지 않고 413 으로 답한다. */
const TOO_LARGE = Symbol("too-large");

/**
 * 본문을 글로 읽는다. 상한을 넘으면 쌓은 것을 버리고 나머지는 쌓지 않고 흘려보내 끝까지 받은 뒤 표지를 낸다(넘는 본문을 메모리에
 * 쌓지 않는다. 읽다 멈추면 스트림이 소켓을 끊어 413 응답이 나가지 못한다). 느린 큰 본문이 연결을 오래 쥐는 것은 따로 막지 않는다.
 * 방문자 쪽 nginx 가 1m 에서 끊고 안쪽 길은 같은 네트워크에서만 닿으며, 그 밖은 Node 의 기본 요청 제한 시간이 끊는다.
 */
function readBody(incoming: IncomingMessage): Promise<string | typeof TOO_LARGE> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    incoming.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        chunks.length = 0;
      } else {
        chunks.push(chunk);
      }
    });
    incoming.once("end", () => {
      resolve(size > MAX_BODY_BYTES ? TOO_LARGE : Buffer.concat(chunks).toString("utf8"));
    });
    incoming.once("error", reject);
  });
}

function toRequest(incoming: IncomingMessage, body: string): PortalRequest {
  return {
    method: incoming.method ?? "GET",
    ...splitTarget(incoming.url),
    headers: flatten(incoming.headers),
    cookies: parseCookieHeader(incoming.headers.cookie),
    body,
  };
}

const PAYLOAD_TOO_LARGE: PortalResponse = {
  status: 413,
  headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" },
  body: "요청이 너무 큽니다.",
};

/**
 * 처리기가 던져도 그 요청만 500 으로 답한다. 던진 예외를 그대로 두면 프로세스가 죽어 요청 하나가 모든 사이트의 서비스를
 * 멈춘다. 오류의 이름만 stderr 에 남기고 메시지는 싣지 않는다(메시지에 쿠키 값이나 토큰이 섞일 수 있다).
 */
async function answer(handler: Handler, incoming: IncomingMessage): Promise<PortalResponse> {
  try {
    const body = await readBody(incoming);
    return body === TOO_LARGE ? PAYLOAD_TOO_LARGE : await handler(toRequest(incoming, body));
  } catch (error: unknown) {
    logFailure(error);
    return SERVER_ERROR;
  }
}

function logFailure(error: unknown): void {
  console.error(
    `요청을 처리하지 못했다(${error instanceof Error ? error.name : "알 수 없는 오류"})`,
  );
}

/**
 * 파일 응답은 열리는 것을 보고 나서 머리를 쓴다. 열지 못하면(목록에 있던 파일이 그 뒤에 지워졌다 등) 그 요청만 500 으로
 * 답한다. 처리기의 `try`/`catch` 는 이 스트림의 `error` 를 잡지 못해 여기서 따로 다룬다. 머리를 쓴 뒤의 읽기 오류는 연결을
 * 끊는다. 오류의 이름만 남기고 경로는 싣지 않는다.
 */
function sendFile(response: PortalResponse, file: string, outgoing: ServerResponse): void {
  const stream = createReadStream(file);
  stream.once("open", () => {
    outgoing.writeHead(response.status, headersOf(response));
    stream.pipe(outgoing);
  });
  stream.on("error", (error: unknown) => {
    logFailure(error);
    if (outgoing.headersSent) {
      outgoing.destroy();
    } else {
      outgoing.writeHead(SERVER_ERROR.status, SERVER_ERROR.headers);
      outgoing.end(SERVER_ERROR.body);
    }
  });
  outgoing.once("close", () => {
    stream.destroy();
  });
}

/**
 * `host` 와 `port` 에서 듣기 시작한다. 서지 못하면(포트가 쓰이는 중 등) 그 오류로 거부한다. 선 뒤의 서버 `error` 는 처리기를
 * 두지 않아 프로세스가 죽는다. 듣던 소켓이 깨진 서버는 요청을 받지 못하니 프로세스 관리자가 다시 띄우는 편이 낫다.
 */
export function listen(handler: Handler, host: string, port: number): Promise<Server> {
  const server = createServer((incoming, outgoing) => {
    void answer(handler, incoming).then((response) => {
      if (response.file !== undefined) {
        sendFile(response, response.file, outgoing);
        return;
      }
      outgoing.writeHead(response.status, headersOf(response));
      outgoing.end(response.body);
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen({ host, port }, () => {
      server.off("error", reject);
      resolve(server);
    });
  });
}
