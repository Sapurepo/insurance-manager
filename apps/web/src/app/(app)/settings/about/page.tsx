const CREDITS = [
  {
    name: "Rare UI",
    href: "https://rareui.com",
    note: "애니메이션 UI 컴포넌트 일부 · MIT + Commons Clause + Attribution",
  },
  {
    name: "Noto Sans KR",
    href: "https://fonts.google.com/noto/specimen/Noto+Sans+KR",
    note: "글꼴 · SIL Open Font License 1.1",
  },
];

export default function AboutPage() {
  return (
    <section className="flex flex-col gap-4 rounded-md bg-white p-6 shadow-sm">
      <h2 className="text-h4 text-title">정보 · 오픈소스 크레딧</h2>
      <ul className="flex flex-col gap-3">
        {CREDITS.map((c) => (
          <li key={c.name} className="flex flex-col">
            <a
              href={c.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-b2-m text-primary underline-offset-4 hover:underline"
            >
              {c.name}
            </a>
            <span className="text-b4-r text-body">{c.note}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
