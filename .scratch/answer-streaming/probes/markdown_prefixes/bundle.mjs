// 이 폴더의 입구 파일(`.tsx`)을 저장소의 esbuild 로 임시 폴더에 묶어 불러온다. `prefixes.mjs` 와 `held.mjs` 가 함께 쓴다.
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const WEB = resolve(HERE, "../../../../web");
const STORE = join(WEB, "node_modules/.pnpm");

function installed(name) {
  const folder = readdirSync(STORE).find((entry) => entry.startsWith(`${name}@`));
  if (folder === undefined) throw new Error(`${name} 이 web/node_modules 에 없다`);
  return createRequire(join(STORE, folder, "node_modules", name, "package.json"))(name);
}

/** 이 폴더의 입구 파일 하나를 묶어 그것이 내보내는 것을 낸다. */
export async function load(entry) {
  const out = mkdtempSync(join(tmpdir(), "markdown-prefixes-"));
  try {
    await installed("esbuild").build({
      entryPoints: [join(HERE, entry)],
      outfile: join(out, "entry.cjs"),
      bundle: true,
      platform: "node",
      format: "cjs",
      jsx: "automatic",
      nodePaths: [join(WEB, "packages/ui/node_modules")],
      define: { "process.env.NODE_ENV": '"production"' },
      logLevel: "error",
    });
    return createRequire(import.meta.url)(join(out, "entry.cjs"));
  } finally {
    rmSync(out, { recursive: true, force: true, maxRetries: 5 });
  }
}

export const { JSDOM } = createRequire(join(WEB, "package.json"))("jsdom");
