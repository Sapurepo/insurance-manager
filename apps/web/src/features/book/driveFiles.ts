import type { BookFile } from "./sync";

const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER = "application/vnd.google-apps.folder";

export const ROOT_FOLDER = "보험관리툴";
export const BACKUP_FOLDER = "백업";
export const DATA_FILE = "data.json";
export const KEEP_BACKUPS = 30;

/** 토큰이 만료됐거나 권한이 사라짐 — 다시 연결해야 한다. */
export class DriveAuthError extends Error {
  constructor() {
    super("드라이브 연결이 끊겼어요. 다시 연결해 주세요.");
  }
}

const todayKst = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(
    new Date(),
  );

/**
 * `drive.file` 범위라 이 앱이 만든 파일만 보인다(사용자의 다른 파일은 읽을 수 없음).
 * 내 드라이브/보험관리툴/data.json + 보험관리툴/백업/data-YYYY-MM-DD.json
 */
export function createBookFile(getToken: () => string): BookFile {
  let rootId: string | null = null;
  let fileId: string | null = null;

  async function call(url: string, init: RequestInit = {}) {
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${getToken()}`, ...init.headers },
    });
    if (res.status === 401) throw new DriveAuthError();
    if (!res.ok) throw new Error(`드라이브 요청이 실패했어요(${res.status}).`);
    return res;
  }

  const json = async <T>(url: string, init?: RequestInit) =>
    (await (await call(url, init)).json()) as T;

  async function findOne(query: string) {
    const { files } = await json<{ files: { id: string }[] }>(
      `${API}?q=${encodeURIComponent(`${query} and trashed=false`)}&fields=files(id)&pageSize=1`,
    );
    return files[0]?.id ?? null;
  }

  async function ensureFolder(name: string, parent?: string) {
    const inParent = parent ? ` and '${parent}' in parents` : "";
    const found = await findOne(
      `name='${name}' and mimeType='${FOLDER}'${inParent}`,
    );
    if (found) return found;
    const created = await json<{ id: string }>(`${API}?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        mimeType: FOLDER,
        parents: parent ? [parent] : undefined,
      }),
    });
    return created.id;
  }

  async function locate() {
    rootId ??= await ensureFolder(ROOT_FOLDER);
    fileId ??= await findOne(`name='${DATA_FILE}' and '${rootId}' in parents`);
    return fileId;
  }

  const versionOf = async (id: string) =>
    (await json<{ version: string }>(`${API}/${id}?fields=version`)).version;

  return {
    async read() {
      const id = await locate();
      if (!id) return { text: null, version: null };
      const version = await versionOf(id);
      const text = await (await call(`${API}/${id}?alt=media`)).text();
      return { text, version };
    },

    async version() {
      const id = await locate();
      return id ? versionOf(id) : null;
    },

    async write(text) {
      const id = await locate();
      if (id) {
        const res = await json<{ version: string }>(
          `${UPLOAD}/${id}?uploadType=media&fields=version`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: text,
          },
        );
        return res.version;
      }
      const boundary = `book-${crypto.randomUUID()}`;
      const meta = JSON.stringify({
        name: DATA_FILE,
        parents: [rootId],
        mimeType: "application/json",
      });
      const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${boundary}--`;
      const created = await json<{ id: string; version: string }>(
        `${UPLOAD}?uploadType=multipart&fields=id,version`,
        {
          method: "POST",
          headers: {
            "Content-Type": `multipart/related; boundary=${boundary}`,
          },
          body,
        },
      );
      fileId = created.id;
      return created.version;
    },

    async backupDaily() {
      const id = await locate();
      if (!id || !rootId) return;
      const backupId = await ensureFolder(BACKUP_FOLDER, rootId);
      const name = `data-${todayKst()}.json`;
      if (await findOne(`name='${name}' and '${backupId}' in parents`)) return;
      await call(`${API}/${id}/copy?fields=id`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, parents: [backupId] }),
      });
      const { files } = await json<{ files: { id: string }[] }>(
        `${API}?q=${encodeURIComponent(`'${backupId}' in parents and trashed=false`)}&orderBy=${encodeURIComponent("name desc")}&fields=files(id)&pageSize=100`,
      );
      for (const old of files.slice(KEEP_BACKUPS)) {
        await call(`${API}/${old.id}`, { method: "DELETE" });
      }
    },
  };
}
