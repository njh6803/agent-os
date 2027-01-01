/**
 * 통합 배포 e2e 의 준비(globalSetup, deploy-package 티켓 13). 운영자의 "1시간의 길"(`deploy/reference/README.md` 4절)에서
 * 브라우저 앞의 단계를 차례로 친다.
 *
 * 1. Agent OS 이미지 여섯을 짓고(또는 환경 변수로 받고) 11 의 명령(`tools/release.py reference-bundle`)으로 통합 배포의 묶음을
 *    짓는다. 문서 검색 서버의 묶음은 잠금 파일의 주소에서 받고 해시를 대 본다.
 * 2. 묶음을 풀어, 묶음에서 나온 `manage.sh` 로 `setup` 과 `up` 을 친다.
 * 3. 양쪽의 첫 계정을 안내의 서버 명령으로 만들고, `manage.sh link-search` 를 친 뒤, 문서 하나를 안내의 명령으로 넣는다.
 *
 * 답을 쓰는 모델은 가짜 모델 서버(`tests/adapters/fake_model_server.py`)가 통합 배포의 밖, 곧 이 기계에서 낸다. 문서 검색
 * 서버는 고정한 판의 진짜 이미지이고 임베딩 모델도 진짜다.
 *
 * 프로젝트 이름(`agent-os`, `rag-engine`)은 구성 파일이 정한 그대로라, 이 기계에 그 이름의 컨테이너나 볼륨이 이미 있으면
 * 아무것도 하지 않고 던진다. 끝에 지우는 것이 남의 설치를 지우지 않게 하려는 것이다. 발행 포트(80, 443, 3000, 8443, 8444,
 * 8445, 9443)가 비어 있어야 한다. 끝나면 두 묶음의 로그를 비밀 값을 가린 채 `test-results/compose-<폴더>.log` 에 남기고,
 * `manage.sh down` 을 친 뒤 볼륨과 잇는 네트워크를 지운다.
 */

import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { createStack, interpreter, publish, REPO, type Stack, until } from "@agent-os/e2e-stack";
import { createSystemAdmin, newAccountPassword } from "@agent-os/e2e-standalone/account";
import { repositoryName, run, succeed } from "@agent-os/e2e-standalone/docker";
import { requireFreePorts, selfSignedCertificate } from "@agent-os/e2e-standalone/host";
import { type Images, imagesToRun } from "@agent-os/e2e-standalone/images";
import {
  ACCOUNT_NAME_ENV,
  ACCOUNT_PASSWORD_ENV,
  ANSWER,
  BUNDLE_ENV,
  CA_BUNDLE_ENV,
  DOCUMENT_TITLE,
  JOIN_NETWORK,
  MARKER_ENV,
  MODEL_CACHE_ENV,
  MODEL_NAME,
  MODEL_PORT_ENV,
  NAMESPACE_ENV,
  SERVER_NAME,
  VERSION_ENV,
} from "./env.ts";
import { Folder, operatorEnv, type Side } from "./folder.ts";
import { redact } from "./redact.ts";

const LOGS = join(import.meta.dirname, "..", "test-results");
const PUBLISHED_PORTS = [80, 443, 3000, 8443, 8444, 8445, 9443];
const SIDES: readonly Side[] = ["agent-os", "rag-engine"];
const ACCOUNT_NAME = "e2e-operator";
// 문서 검색 서버에는 임베딩 모델 처음 내려받기가 든다. 관리 명령의 대기 한도(1800초)보다 넉넉히 둔다.
const MINUTE_MS = 60_000;
const UP_MS = 45 * MINUTE_MS;

export default async function globalSetup(): Promise<() => Promise<void>> {
  // 남의 설치가 있으면 거두기 없이 그 자리에서 끝낸다.
  await requireFreePorts(PUBLISHED_PORTS);
  await requireNoLeftovers();

  const stack = createStack({ prefix: "agent-os-reference-e2e-", logs: LOGS });
  const password = newAccountPassword();
  let bundle: string | undefined;
  let images: Images | undefined;
  const cleanup = async (): Promise<void> => {
    try {
      if (bundle !== undefined && images !== undefined) {
        await takeDown(stack, bundle, images, [password]);
      }
    } finally {
      await stack.teardown();
    }
  };

  try {
    images = await imagesToRun(NAMESPACE_ENV, VERSION_ENV);
    bundle = await unpackBundle(stack, images);
    await overrideSearchServer(bundle, images);

    const port = await startFakeModel(stack);
    const certificate = {
      cert: join(stack.work, "fullchain.pem"),
      key: join(stack.work, "privkey.pem"),
    };
    await selfSignedCertificate(certificate.cert, certificate.key, stack.work);
    await manage(bundle, [
      "setup",
      "--server-name",
      SERVER_NAME,
      "--tls-cert",
      certificate.cert,
      "--tls-key",
      certificate.key,
      "--model-url",
      `http://${await hostAddress()}:${String(port)}/v1`,
      "--model-name",
      MODEL_NAME,
    ]);
    await manage(bundle, ["up"], UP_MS);

    const agentOs = new Folder(bundle, "agent-os");
    const search = new Folder(bundle, "rag-engine");
    await createSystemAdmin(agentOs, ACCOUNT_NAME, password);
    // 두 번 묻는다.
    await search.inService(
      "server",
      ["rag-engine", "create-system-admin", ACCOUNT_NAME],
      2 * MINUTE_MS,
      `${password}\n${password}\n`,
    );
    await manage(bundle, ["link-search"], 10 * MINUTE_MS);

    const marker = `agentos-reference-${randomBytes(8).toString("hex")}`;
    await ingest(stack, search, marker);

    publish(BUNDLE_ENV, bundle);
    publish(ACCOUNT_NAME_ENV, ACCOUNT_NAME);
    publish(ACCOUNT_PASSWORD_ENV, password);
    publish(MODEL_PORT_ENV, String(port));
    publish(MARKER_ENV, marker);
    return cleanup;
  } catch (error: unknown) {
    // 거두기의 실패가 준비가 멈춘 까닭을 가리지 않게 한다.
    await cleanup().catch((failure: unknown) => {
      console.error(`거두기도 실패했다: ${String(failure)}`);
    });
    throw error;
  }
}

/** 묶음에서 나온 관리 명령을 운영자처럼 묶음 폴더에서 친다. 표준 입력은 터미널이 아니라 묻지 않는다. */
function manage(
  bundle: string,
  args: readonly string[],
  timeoutMs = 10 * MINUTE_MS,
): Promise<string> {
  return succeed("bash", ["manage.sh", ...args], { cwd: bundle, env: operatorEnv(), timeoutMs });
}

async function requireNoLeftovers(): Promise<void> {
  const found: string[] = [];
  const list = async (args: readonly string[], what: string): Promise<void> => {
    const printed = await succeed("docker", args, { timeoutMs: MINUTE_MS });
    if (printed.trim() !== "") {
      found.push(what);
    }
  };
  for (const project of SIDES) {
    const label = `label=com.docker.compose.project=${project}`;
    await list(["ps", "--all", "--quiet", "--filter", label], `${project} 의 컨테이너`);
    await list(["volume", "ls", "--quiet", "--filter", label], `${project} 의 볼륨`);
  }
  await list(["network", "ls", "--quiet", "--filter", `name=^${JOIN_NETWORK}$`], JOIN_NETWORK);
  if (found.length > 0) {
    throw new Error(
      `이 기계에 이미 ${found.join(", ")} 가 있다. 끝에 지우는 것이라 그대로 두고 멈춘다. 쓰지 않는 것이면 지운 뒤 다시 친다`,
    );
  }
}

/** 11 의 명령으로 통합 배포의 묶음을 짓고 풀어 그 폴더를 돌려준다. */
async function unpackBundle(stack: Stack, images: Images): Promise<string> {
  const python = interpreter();
  const tarball = (
    await succeed(
      python,
      [
        "tools/release.py",
        "reference-bundle",
        "--number",
        images.version,
        "--namespace",
        images.namespace,
        "--out",
        join(stack.work, "dist"),
      ],
      { cwd: REPO, timeoutMs: 10 * MINUTE_MS },
    )
  ).trim();
  const unpacked = join(stack.work, "unpacked");
  await succeed(
    python,
    [
      "-I",
      "-c",
      "import sys, tarfile; tarfile.open(sys.argv[1]).extractall(sys.argv[2], filter='data')",
      tarball,
      unpacked,
    ],
    { cwd: stack.work, timeoutMs: MINUTE_MS },
  );
  return join(unpacked, `agent-os-reference-${images.version}`);
}

/** serve 이미지의 root 로 그 폴더의 주인을 바꾼다. 컨테이너가 만든 파일은 이 프로세스가 지우지 못할 수 있다. */
async function giveOwnership(dir: string, owner: string, images: Images): Promise<void> {
  const serve = `${images.namespace}/${await repositoryName("serve")}:${images.version}`;
  await succeed(
    "docker",
    [
      "run",
      "--rm",
      "--network",
      "none",
      "--user",
      "0:0",
      "--volume",
      `${dir}:/owned`,
      "--entrypoint",
      "chown",
      serve,
      "-R",
      owner,
      "/owned",
    ],
    { timeoutMs: 5 * MINUTE_MS },
  );
}

/**
 * 문서 검색 서버 폴더에 운영자의 덧씌움 파일을 둔다. 임베딩 모델을 실행 사이에 남기는 폴더에 붙이고, TLS 를 가로채는
 * 기계에서는 그 인증 기관을 믿게 한다. 관리 명령이 이 파일을 잇는 파일과 함께 싣는다.
 */
async function overrideSearchServer(bundle: string, images: Images): Promise<void> {
  // 받은 폴더 전체의 주인을 바꾸지 않게, 그 아래에 이 시험만의 하위 폴더를 만들어 붙인다. 상대 경로는 Docker 가 볼륨
  // 이름으로 읽는다.
  const base = process.env[MODEL_CACHE_ENV] ?? join(homedir(), ".cache", "agent-os-e2e-reference");
  if (!isAbsolute(base)) {
    throw new Error(`${MODEL_CACHE_ENV} 는 절대 경로여야 한다: ${base}`);
  }
  const cache = join(base, "model");
  mkdirSync(cache, { recursive: true });
  // root 로 주인을 바꾸는 자리라, 링크이거나 비어 있지 않은데 모델 캐시(`models--…`)가 하나도 없는 폴더는 건드리지 않는다.
  const entries = readdirSync(cache);
  if (
    lstatSync(cache).isSymbolicLink() ||
    (entries.length > 0 && !entries.some((name) => name.startsWith("models--")))
  ) {
    throw new Error(`${cache} 가 이 시험의 모델 캐시가 아니다. ${MODEL_CACHE_ENV} 를 바꾼다`);
  }
  // 임베딩 서버는 uid 10001 로 돈다.
  await giveOwnership(cache, "10001:10001", images);

  const folder = join(bundle, "rag-engine");
  const volumes = [`${cache}:/data`];
  const lines = ["services:", "  embedding:"];
  const ca = process.env[CA_BUNDLE_ENV];
  if (ca !== undefined && ca !== "") {
    await succeed("cp", [ca, join(folder, "proxy-ca.crt")], { timeoutMs: MINUTE_MS });
    chmodSync(join(folder, "proxy-ca.crt"), 0o644);
    volumes.push("./proxy-ca.crt:/proxy-ca.crt:ro");
    lines.push("    environment:", "      SSL_CERT_FILE: /proxy-ca.crt");
  }
  lines.push("    volumes:", ...volumes.map((volume) => `      - ${JSON.stringify(volume)}`), "");
  writeFileSync(join(folder, "compose.override.yaml"), lines.join("\n"));
}

/** 가짜 모델 서버를 모든 주소에 띄우고 포트를 돌려준다. 대본은 검색 도구를 부르는 답과, 그 결과를 받은 뒤의 답 둘이다. */
async function startFakeModel(stack: Stack): Promise<number> {
  const script = join(stack.work, "script.json");
  writeFileSync(
    script,
    JSON.stringify({
      models: [MODEL_NAME],
      replies: [
        { tool_calls: [{ name: "search", arguments: JSON.stringify({ query: "육아휴직 기간" }) }] },
        { content: ANSWER },
      ],
    }),
  );
  const server = stack.launch(
    "fake-model",
    interpreter(),
    ["tests/adapters/fake_model_server.py", "--host", "0.0.0.0", "--script", script],
    REPO,
    process.env,
  );
  return until(server, "가짜 모델 서버가 뜨지 않았다", () => {
    const found = /^listening (\d+)/mu.exec(server.output());
    return found?.[1] === undefined ? null : Number(found[1]);
  });
}

/** 컨테이너에서 이 기계에 닿는 주소. Docker 의 기본 bridge 의 게이트웨이다. */
async function hostAddress(): Promise<string> {
  const printed = await succeed(
    "docker",
    ["network", "inspect", "bridge", "--format", "{{(index .IPAM.Config 0).Gateway}}"],
    { timeoutMs: MINUTE_MS },
  );
  const address = printed.trim();
  if (address === "") {
    throw new Error("docker 의 bridge 네트워크에서 게이트웨이 주소를 읽지 못했다");
  }
  return address;
}

// 문단 하나짜리 DOCX. 문서 검색 서버의 파서(python-docx)가 읽는 가장 작은 꼴이다.
const WRITE_DOCX = `
import sys, zipfile
from xml.sax.saxutils import escape
path, text = sys.argv[1], sys.argv[2]
main = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"
relation = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
    archive.writestr("[Content_Types].xml",
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        f'<Override PartName="/word/document.xml" ContentType="{main}"/></Types>')
    archive.writestr("_rels/.rels",
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        f'<Relationship Id="rId1" Type="{relation}" Target="word/document.xml"/></Relationships>')
    archive.writestr("word/document.xml",
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body><w:p><w:r><w:t>{escape(text)}</w:t></w:r></w:p></w:body></w:document>")
`;

/** 문서 하나를 안내의 명령(4-8)으로 넣는다. `--wait` 는 색인이 끝날 때까지 기다린다. */
async function ingest(stack: Stack, search: Folder, marker: string): Promise<void> {
  const documents = join(stack.work, "documents");
  mkdirSync(documents);
  const file = join(documents, `${DOCUMENT_TITLE}.docx`);
  await succeed(
    interpreter(),
    [
      "-I",
      "-c",
      WRITE_DOCX,
      file,
      `${marker}: 육아휴직은 자녀 한 명마다 최대 일 년까지 쓸 수 있다.`,
    ],
    { cwd: stack.work, timeoutMs: MINUTE_MS },
  );
  // 작업자 컨테이너(uid 10001)가 읽는다. mkdtemp 의 폴더와 umask 에 기대지 않는다.
  chmodSync(documents, 0o755);
  chmodSync(file, 0o644);
  await search.ensure(
    [
      "run",
      "--rm",
      "-T",
      "--volume",
      `${documents}:/import:ro`,
      "worker",
      "rag-engine",
      "ingest",
      "/import",
      "--wait",
    ],
    30 * MINUTE_MS,
  );
}

/** 로그를 남기고, 관리 명령으로 내린 뒤 볼륨과 잇는 네트워크를 지운다. */
async function takeDown(
  stack: Stack,
  bundle: string,
  images: Images,
  secrets: readonly string[],
): Promise<void> {
  const failures: string[] = [];
  mkdirSync(LOGS, { recursive: true });
  for (const side of SIDES) {
    // 로그를 못 남겨도 배치는 내려야 다음 실행이 막히지 않는다.
    try {
      const logs = await new Folder(bundle, side).call(
        ["logs", "--no-color", "--timestamps"],
        2 * MINUTE_MS,
      );
      writeFileSync(
        join(LOGS, `compose-${side}.log`),
        redact(`${logs.stdout}\n${logs.stderr}`, secrets),
      );
    } catch (error) {
      console.error(`${side} 의 로그를 남기지 못했다: ${String(error)}`);
    }
  }
  const attempt = async (what: string, command: string, args: readonly string[], cwd: string) => {
    const outcome = await run(command, args, { cwd, env: operatorEnv(), timeoutMs: 5 * MINUTE_MS });
    if (outcome.code !== 0) {
      failures.push(`${what}: 종료 ${String(outcome.code)}\n${outcome.stderr}`);
    }
  };
  // .env 가 없는 폴더는 compose 가 읽지 못한다. 관리 명령은 두 폴더를 모두 읽어야 0 으로 끝나므로, 하나라도 없으면
  // 치지 않는다. 처음 채우기 앞에서 멈춰 띄운 것이 없는데 "배치가 남았을 수 있다"가 찍히지 않게 하려는 것이다.
  const filled = SIDES.filter((name) => existsSync(join(bundle, name, ".env")));
  if (filled.length === SIDES.length) {
    await attempt("manage.sh down", "bash", ["manage.sh", "down"], bundle);
  }
  for (const side of filled) {
    await attempt(
      `${side} 의 볼륨 지우기`,
      "docker",
      ["compose", "down", "--volumes", "--remove-orphans", "--timeout", "10"],
      join(bundle, side),
    );
  }
  // 처음 채우기 앞에서 멈추면 네트워크가 없다.
  const network = await run("docker", ["network", "inspect", JOIN_NETWORK], {
    timeoutMs: MINUTE_MS,
  });
  if (network.code === 0) {
    await attempt("잇는 네트워크 지우기", "docker", ["network", "rm", JOIN_NETWORK], bundle);
  }
  // 컨테이너가 만든 파일(root, uid 10001)을 되찾아야 임시 폴더를 지울 수 있다.
  const owner = `${String(process.getuid?.() ?? 0)}:${String(process.getgid?.() ?? 0)}`;
  await giveOwnership(stack.work, owner, images);
  if (failures.length > 0) {
    throw new Error(`배치가 남았을 수 있다.\n${failures.join("\n")}`);
  }
}
