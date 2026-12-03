import type { ComponentProps } from "react";
import type { VariantProps } from "class-variance-authority";

import { cn } from "../utils";
import { inputVariants } from "./input";

// 브라우저 기본 화살표는 안쪽 여백(padding)을 무시하고 테두리에 붙는다. 기본 화살표를 끄고 직접 그려 오른쪽 12px 에 둔다.
// 화살표 그림은 styles/globals.css 의 [data-slot="select"] 에 있다(클래스에 넣으면 CSS 가 깨진다).
const ARROW =
  "appearance-none bg-no-repeat bg-[position:right_0.75rem_center] bg-[length:1rem] pr-10";

/** 브라우저 기본 select 에 Input 과 같은 겉모양만 입힌다(모바일에서 기기 선택기가 뜬다). */
function Select({
  className,
  size,
  ...props
}: Omit<ComponentProps<"select">, "size"> &
  VariantProps<typeof inputVariants>) {
  return (
    <select
      data-slot="select"
      className={cn(inputVariants({ size }), ARROW, className)}
      {...props}
    />
  );
}

export { Select };
