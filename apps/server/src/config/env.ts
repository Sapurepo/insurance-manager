import { z } from "zod";

const emailList = z
  .string()
  .default("")
  .transform((s) =>
    s
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url(),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  /** 로그인 후 돌아갈 설계사 앱·판매자 앱 주소. 구글 콜백도 이 주소의 /api/auth/google/callback 로 온다. */
  WEB_ORIGIN: z.url().default("http://localhost:3000"),
  ADMIN_ORIGIN: z.url().default("http://localhost:3001"),
  ADMIN_EMAILS: emailList,
  TRIAL_DAYS: z.coerce.number().int().positive().default(3),
  SESSION_DAYS: z.coerce.number().int().positive().default(14),
  /** https 배포에서는 true. 로컬 http 에서는 false 여야 쿠키가 저장된다. */
  COOKIE_SECURE: z.stringbool().default(false),
});

export type Env = z.infer<typeof envSchema>;

export const ENV = Symbol("ENV");

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  return envSchema.parse(source);
}
