// 백업의 요청 함수(ops-backup-upgrade 티켓 10, 명세 "관리 경로"). 공용 운영자 클라이언트만 쓰고 데이터만 돌려준다. 데이터가
// 아니면 RequestFailure 를 던진다. 이 함수들은 SWR 의 fetcher 나 이벤트 처리기에서만 부른다(`api/plugins` 의 머리 설명과 같다).

import type { components } from "@agent-os/api-client";
import { failureOf, unreachable } from "../failure";
import { operatorClient } from "../session";

export type BackupRow = components["schemas"]["Backup"];
export type BackupPage = components["schemas"]["BackupPage"];
export type BackupSummary = components["schemas"]["BackupSummary"];
export type BackupTrigger = components["schemas"]["BackupTrigger"];

/**
 * 백업 목록의 한 쪽(`GET /backups`). 시작한 때가 최근인 행이 먼저이고, 요약은 쪽과 상관없이 볼륨 전체의 값이다. 커서가
 * null 이면 첫 쪽이다. null 인 질의는 싣지 않는다(openapi-fetch 가 뺀다).
 */
export async function listBackups(after: string | null): Promise<BackupPage> {
  const { data, error, response } = await operatorClient()
    .GET("/backups", { params: { query: { after } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/**
 * '지금 백업'(`POST /backups`). 백업을 시작만 하고 돌아오며(202) 목록에는 잠시 뒤에 만드는 중이거나 끝난 행으로 나타난다.
 * 다른 백업이나 복원이 도는 중이면 409 이고 그 글이 봉투에 든다.
 */
export async function createBackup(): Promise<void> {
  const { error, response } = await operatorClient()
    .POST("/backups")
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 백업이나 실패의 기록 하나를 지운다(`DELETE /backups/{name}`). 만드는 중인 것은 409 이고 답은 본문 없는 204 다. */
export async function deleteBackup(name: string): Promise<void> {
  const { error, response } = await operatorClient()
    .DELETE("/backups/{name}", { params: { path: { name } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}
