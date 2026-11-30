import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors [&_svg]:h-3.5 [&_svg]:w-3.5",
  {
    variants: {
      variant: {
        default: "bg-surface-tertiary text-accent-muted",
        info: "bg-info-light text-info-fg",
        success: "bg-[#dff4ec] text-[#156b55] dark:bg-success-light dark:text-success-fg",
        warning: "bg-[#fde9c8] text-[#b45309] dark:bg-warning-light dark:text-warning-fg",
        danger: "bg-danger-light text-danger-fg",
        outline: "bg-transparent text-accent-subtle ring-1 ring-inset ring-border",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
