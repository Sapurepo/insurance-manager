import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../utils";

// 규격 출처: 구노 SolidButton(gds_buttons) — 모서리 round_3, 높이 48/40/32/28, 비활성 gray_2 배경.
const variants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-transparent transition-[background-color,color,border-color] duration-250 outline-none select-none focus-visible:ring-3 focus-visible:ring-primary-100 disabled:pointer-events-none disabled:border-gray-500 disabled:bg-gray-200 disabled:text-gray-500 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-white hover:bg-primary-700 active:bg-primary-800",
        primaryLine:
          "border-primary bg-white text-primary hover:border-primary-700 hover:bg-primary-50 hover:text-primary-700 active:bg-primary-100",
        white:
          "bg-white text-body hover:bg-cool-gray-50 active:bg-cool-gray-100",
        gray: "bg-gray-400 text-body hover:bg-gray-600 hover:text-white active:bg-gray-800",
        grayLine:
          "border-gray-300 bg-white text-body hover:border-gray-700 hover:bg-gray-50 active:border-gray-800 active:bg-gray-100 active:text-gray-800",
        coolGray:
          "bg-cool-gray-500 text-white hover:bg-cool-gray-600 active:bg-cool-gray-700",
        coolGrayLine:
          "border-cool-gray-300 bg-white text-cool-gray-700 hover:border-cool-gray-700 hover:bg-cool-gray-50 active:border-cool-gray-800 active:bg-cool-gray-100",
        green: "bg-green-700 text-white hover:bg-green-800 active:bg-green-900",
        danger: "bg-danger text-white hover:bg-danger-600 active:bg-danger-700",
        navy: "bg-primary-900 text-white hover:bg-primary-1000 active:bg-black",
      },
      size: {
        xl: "text-ele1-m h-12 px-6 [&_svg]:size-6",
        lg: "text-ele1-m h-10 px-6 [&_svg]:size-5",
        md: "text-ele2-m h-8 px-4 [&_svg]:size-5",
        sm: "text-ele3-m h-7 px-3 [&_svg]:size-4",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

type ButtonVariantProps = VariantProps<typeof variants>;

/**
 * 버튼 모양 클래스. 링크(<a>, next/link)에 버튼 모양을 입힐 때도 이 함수를 쓴다.
 * 클래스 충돌 정리(cn)를 여기서 거친다 — 거치지 않으면 기본 `border-transparent` 가 변형의 테두리 색을 덮어
 * 테두리 있는 변형(grayLine 등)의 테두리가 보이지 않는다.
 */
const buttonVariants = (props?: Parameters<typeof variants>[0]) =>
  cn(variants(props));

function Button({
  className,
  variant,
  size,
  ...props
}: ButtonPrimitive.Props & ButtonVariantProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  );
}

export { Button, buttonVariants };
