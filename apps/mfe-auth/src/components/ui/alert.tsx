import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const alertVariants = cva(
  "flex gap-3 rounded-lg border p-3 text-sm [&>svg]:mt-0.5 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-border bg-surface-secondary text-accent-muted [&>svg]:text-accent-subtle",
        info: "border-info/25 bg-info-light text-info-fg [&>svg]:text-info",
        success: "border-success/25 bg-success-light text-success-fg [&>svg]:text-success",
        warning: "border-warning/30 bg-warning-light text-warning-fg [&>svg]:text-warning",
        danger: "border-danger/25 bg-danger-light text-danger-fg [&>svg]:text-danger",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

interface AlertProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof alertVariants> {}

const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  ({ className, variant, ...props }, ref) => (
    <div ref={ref} role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
  ),
);
Alert.displayName = "Alert";

export { Alert };
