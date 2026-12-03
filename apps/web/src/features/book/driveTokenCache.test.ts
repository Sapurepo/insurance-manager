import {
  cachedDriveToken,
  forgetDriveToken,
  rememberDriveToken,
} from "./driveTokenCache";

const NOW = 1_000_000;
beforeEach(() => forgetDriveToken());

describe("드라이브 토큰 보관", () => {
  it("같은 계정의 남은 시간이 있는 토큰만 돌려준다", () => {
    rememberDriveToken("a@example.com", {
      value: "t",
      expiresAt: NOW + 600_000,
    });
    expect(cachedDriveToken("a@example.com", NOW)).toEqual({
      value: "t",
      expiresAt: NOW + 600_000,
    });
    expect(cachedDriveToken("b@example.com", NOW)).toBeNull();
    // 만료 1분 전부터는 쓰지 않는다.
    expect(cachedDriveToken("a@example.com", NOW + 550_000)).toBeNull();
  });

  it("지우면 없고, 깨진 값도 없는 것으로 본다", () => {
    rememberDriveToken("a@example.com", {
      value: "t",
      expiresAt: NOW + 600_000,
    });
    forgetDriveToken();
    expect(cachedDriveToken("a@example.com", NOW)).toBeNull();
    sessionStorage.setItem("driveToken", "{깨짐");
    expect(cachedDriveToken("a@example.com", NOW)).toBeNull();
  });
});
