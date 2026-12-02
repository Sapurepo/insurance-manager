// 브라우저가 직접 받는 Drive 토큰. 서버로 보내지 않고 메모리에만 둔다(BYOD).
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

interface TokenResponse {
  access_token: string;
  expires_in: number;
  error?: string;
}

interface Gis {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        login_hint?: string;
        callback: (r: TokenResponse) => void;
        error_callback?: (e: { type: string }) => void;
      }): { requestAccessToken(o?: { prompt?: string }): void };
      hasGrantedAllScopes(r: TokenResponse, ...scopes: string[]): boolean;
    };
  };
}

declare global {
  interface Window {
    google?: Gis;
  }
}

let gisLoading: Promise<Gis> | null = null;

function loadGis(): Promise<Gis> {
  gisLoading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => resolve(window.google!);
    script.onerror = () => {
      gisLoading = null;
      reject(new Error("구글 로그인 도구를 불러오지 못했어요."));
    };
    document.head.appendChild(script);
  });
  return gisLoading;
}

export interface DriveToken {
  value: string;
  expiresAt: number;
}

/** 팝업이 뜨므로 버튼 클릭 안에서 불러야 한다. 로그인한 계정으로 고정(login_hint). */
export async function requestDriveToken(
  clientId: string,
  email: string,
): Promise<DriveToken> {
  const gis = await loadGis();
  return new Promise((resolve, reject) => {
    const client = gis.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      login_hint: email,
      callback: (r) => {
        if (r.error)
          return reject(new Error("드라이브 연결을 허용하지 않았어요."));
        if (!gis.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) {
          return reject(
            new Error("드라이브 파일 권한에 체크해야 저장할 수 있어요."),
          );
        }
        resolve({
          value: r.access_token,
          expiresAt: Date.now() + r.expires_in * 1000,
        });
      },
      error_callback: () => reject(new Error("드라이브 연결 창이 닫혔어요.")),
    });
    client.requestAccessToken({ prompt: "" });
  });
}
