// 커밋 전 개인정보·비밀값 검사(G-24). 스테이징된 추가 줄만 본다. `--all` 은 저장소 전체(CI), `--self-test` 는 자체 점검.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// 테스트용으로 쓰는 가짜 값 — 마스킹 테스트의 가짜 주민번호.
const FAKE = ["900101-1234567"];

const RULES = [
  ["주민등록번호 모양", /\d{6}-[1-4]\d{6}/g],
  // 0000·1111 처럼 한 숫자만 반복하는 가짜 번호는 통과.
  ["휴대전화 번호 모양", /01[016789]-(?!(\d)\1+-(\d)\2+\b)\d{3,4}-\d{4}/g],
  ["구글 클라이언트 시크릿", /GOCSPX-[\w-]{20,}/g],
  ["구글 API 키", /AIza[\w-]{35}/g],
  ["개인 키", /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
];

export function findIn(text) {
  const hits = [];
  for (const [name, re] of RULES)
    for (const m of text.match(re) ?? [])
      if (!FAKE.includes(m)) hits.push(name);
  return hits;
}

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const isEnvFile = (f) => /(^|\/)\.env(\.|$)/.test(f) && !f.endsWith(".example");

function scan(all) {
  const problems = [];
  const files = git(
    ...(all
      ? ["ls-files"]
      : ["diff", "--cached", "--name-only", "--diff-filter=AM"]),
  )
    .split("\n")
    .filter(Boolean);
  for (const f of files)
    if (isEnvFile(f)) problems.push(`${f}: .env 파일은 커밋하지 않는다`);

  if (all) {
    for (const f of files) {
      if (/\.(png|jpg|woff2?|ico|pdf)$|pnpm-lock\.yaml$/.test(f)) continue;
      readFileSync(f, "utf8")
        .split("\n")
        .forEach((line, i) => {
          for (const name of findIn(line))
            problems.push(`${f}:${i + 1}: ${name}`);
        });
    }
    return problems;
  }
  let file = "";
  for (const line of git("diff", "--cached", "-U0", "--diff-filter=AM").split(
    "\n",
  )) {
    if (line.startsWith("+++ b/")) file = line.slice(6);
    else if (line.startsWith("+") && !line.startsWith("+++"))
      for (const name of findIn(line)) problems.push(`${file}: ${name}`);
  }
  return problems;
}

if (process.argv.includes("--self-test")) {
  const ok = (cond, what) => {
    if (!cond) throw new Error(`self-test 실패: ${what}`);
  };
  // 검사에 걸리는 예시는 조각으로 이어 붙여, 이 파일 자체가 걸리지 않게 한다.
  ok(findIn("850304" + "-1234567").length === 1, "주민번호");
  ok(findIn("010" + "-2345-6789").length === 1, "전화번호");
  ok(findIn("010-0000-0000 010-1111-2222").length === 0, "가짜 전화번호 통과");
  ok(findIn(FAKE[0]).length === 0, "가짜 주민번호 통과");
  ok(findIn("GOCSPX" + "-abcdefghijklmnopqrstuvwx").length === 1, "시크릿");
  ok(
    isEnvFile("apps/server/.env") && !isEnvFile("apps/web/.env.example"),
    ".env",
  );
  console.log("checkSecrets self-test 통과");
} else {
  const problems = scan(process.argv.includes("--all"));
  if (problems.length) {
    console.error("개인정보·비밀값으로 보이는 내용이 있어요 (G-24):");
    for (const p of problems) console.error(`  ${p}`);
    console.error(
      "가짜 값이면 0000 같은 반복 숫자로 바꾸거나, scripts/checkSecrets.mjs 의 FAKE 에 넣으세요.",
    );
    process.exit(1);
  }
}
