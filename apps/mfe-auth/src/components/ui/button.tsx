import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:pointer-events-none disabled:border-transparent disabled:bg-surface-tertiary disabled:text-accent-faint disabled:shadow-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Colour says what an action does, the same way everywhere:
        //   default   indigo — the main action on a screen (Save, Continue)
        //   success   green  — approving / confirming (Approve, Confirm booking)
        //   danger    red    — the final destructive step (Delete in a dialog)
        //   dangerOutline tonal red — destructive actions in lists
        //             (Reject, Deactivate, Revoke, Withdraw, Cancel appointment)
        //   dangerGhost   red icon/text — delete icons on rows and cards
        //   tertiary  indigo text — link-style secondary actions
        //             (View all, Show all, Add pet in a section header)
        //   secondary — tonal indigo (View, Edit, Share, a Cancel that only closes a dialog)
        //   ghost     — neutral icon-only buttons (edit pencil, close)
        //   Disabled buttons are neutral grey whatever their variant, so an
        //   unavailable action never looks like a faded version of a live one.
        default: "bg-primary text-primary-fg shadow-xs hover:bg-primary-hover",
        // Tonal (tinted indigo), not plain white: secondary actions read as
        // buttons at a glance while staying quieter than the solid main action.
        secondary: "bg-primary/10 text-primary hover:bg-primary/15",
        ghost: "text-accent-subtle hover:text-accent hover:bg-surface-tertiary",
        tertiary: "font-semibold text-primary hover:bg-primary/10",
        success: "bg-primary text-primary-fg shadow-xs hover:bg-primary-hover",
        danger: "bg-danger text-white shadow-xs hover:bg-danger-fg dark:hover:bg-[#b91c1c]",
        // Tonal red (the red counterpart of `secondary`), not white with a border.
        dangerOutline: "bg-danger-light text-danger-fg hover:bg-danger/15",
        dangerGhost: "text-danger-fg hover:bg-danger-light",
        // Bordered white, for the welcome page's second option (per the design);
        // elsewhere secondary actions stay tonal so they always look like buttons.
        outline: "border border-border-strong bg-surface text-accent hover:border-primary/50 hover:bg-primary/5",
        link: "text-primary underline-offset-4 hover:underline p-0 h-auto",
      },
      size: {
        sm: "h-8 px-3 text-xs rounded-full",
        default: "h-9 px-4 rounded-full",
        lg: "h-10 px-5 rounded-full text-sm",
        xl: "h-11 px-6 rounded-full text-sm",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
