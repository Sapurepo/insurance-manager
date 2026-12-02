import type { ComponentProps } from "react";
import type { VariantProps } from "class-variance-authority";

import { cn } from "../utils";
import { inputVariants } from "./input";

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
      className={cn(inputVariants({ size, className }))}
      {...props}
    />
  );
}

export { Select };
