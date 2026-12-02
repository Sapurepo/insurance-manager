import { buttonVariants, cn } from "@insurance/ui";

import { GOOGLE_LOGIN_URL } from "@/features/auth/api";

const ERRORS: Record<string, string> = {
  denied: "로그인이 취소됐거나 확인하지 못했어요. 다시 시도해 주세요.",
  forbidden: "판매자로 등록된 구글 계정이 아니에요.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const message = error ? (ERRORS[error] ?? ERRORS.denied) : null;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gray-50 px-5">
      <section className="flex w-full max-w-[400px] flex-col gap-6 rounded-xl bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-2">
          <h1 className="text-h3 text-title">판매자 관리</h1>
          <p className="text-b3-r text-body">
            판매자로 등록된 구글 계정으로만 들어올 수 있어요.
          </p>
        </div>
        {message ? (
          <p
            role="alert"
            className="text-b4-m bg-danger-50 text-danger-600 rounded-md px-3 py-2"
          >
            {message}
          </p>
        ) : null}
        <a
          href={GOOGLE_LOGIN_URL}
          className={cn(buttonVariants({ size: "lg" }), "w-full")}
        >
          Google 계정으로 로그인
        </a>
      </section>
    </main>
  );
}
