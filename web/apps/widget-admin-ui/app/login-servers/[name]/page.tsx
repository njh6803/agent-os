import { LoginServerPage } from "../../../components/pages/LoginServerPage";

/** 주소의 이름을 풀어 준다. `%` 열이 깨졌으면 풀지 못하고 오류가 나므로 받은 그대로 쓴다. */
function readable(name: string): string {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

export default async function Page({ params }: { readonly params: Promise<{ name: string }> }) {
  const { name } = await params;
  return <LoginServerPage name={readable(name)} />;
}
