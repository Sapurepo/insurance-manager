import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "../utils";

// 규격 출처: 구노 GoonoTextField — 모서리 round_4, 높이 40/48/56, 포커스 primary 테두리 + 3px primary_100.
const inputVariants = cva(
  "text-b2-r text-body w-full rounded-lg border border-gray-300 bg-white px-3 text-ellipsis sm:px-4 transition-[border-color,box-shadow] duration-200 outline-none placeholder:text-gray-500 hover:border-gray-500 focus:border-primary focus:shadow-[0_0_0_3px_var(--color-primary-100)] disabled:bg-gray-200 aria-invalid:border-danger",
  {
    variants: {
      size: { sm: "h-10", md: "h-12", lg: "h-14" },
    },
    defaultVariants: { size: "sm" },
  },
);

function Input({
  className,
  size,
  ...props
}: Omit<ComponentProps<"input">, "size"> & VariantProps<typeof inputVariants>) {
  return (
    <input
      data-slot="input"
      // 날짜 입력란은 브라우저가 그리는 달력 아이콘 몫만큼 좁아, 좁은 화면에서 여백을 더 줄여야 날짜가 잘리지 않는다.
      className={cn(
        inputVariants({ size }),
        props.type === "date" && "max-sm:px-2",
        className,
      )}
      {...props}
      // 날짜 입력란은 어디를 눌러도 달력이 열린다(달력 아이콘이 작고, 서랍 안에서는 잘 안 눌린다).
      onClick={(e) => {
        props.onClick?.(e);
        if (props.type !== "date") return;
        try {
          e.currentTarget.showPicker();
        } catch {
          // 브라우저가 지원하지 않거나 막으면 기본 동작에 맡긴다.
        }
      }}
    />
  );
}

export { Input, inputVariants };
