import type { ReactNode } from "react";
import { useIsPhone } from "../../lib/use-phone";
import { useLanguageStore, t } from "../../lib/language";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./dialog";
import { AddFormPage } from "./role-phone";

/** An add / edit form: its own page on phones (`AddFormPage`), the usual dialog on larger screens. */
export function FormShell({ open, onClose, title, subtitle, className, children, admin }: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  className?: string;
  children: ReactNode;
  /** Admin app: the admin Overview's hero on the phone page. */
  admin?: boolean;
}) {
  const isPhone = useIsPhone();
  const language = useLanguageStore((s) => s.language);
  if (isPhone) return <AddFormPage open={open} onClose={onClose} title={title} subtitle={subtitle} admin={admin} backLabel={t(language, "f1Back")}>{children}</AddFormPage>;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className={className}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {subtitle ? <DialogDescription>{subtitle}</DialogDescription> : null}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
