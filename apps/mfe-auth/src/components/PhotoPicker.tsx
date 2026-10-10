import { useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import { Dropzone } from "./ui/dropzone";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { t, useLanguageStore } from "../lib/language";

/**
 * Profile photo: the current avatar with "Change photo" / "Remove".
 *
 * Replaces an always-open drop area that took half the profile page (vet,
 * admin) or overflowed its circle (owner). The upload-and-crop step still uses
 * Dropzone, opened in a dialog only when the user asks for it.
 */
export function PhotoPicker({
  value, name, onChange, onClear, disabled,
}: {
  value?: string;
  name: string;
  onChange: (dataUrl: string) => void;
  onClear: () => void;
  disabled?: boolean;
}) {
  const language = useLanguageStore((state) => state.language);
  const tr = (key: string) => t(language, key);
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col items-center text-center">
      {/* Solid surface behind the tinted fallback, so it stays opaque over a profile cover. */}
      <Avatar className="h-24 w-24 bg-surface ring-4 ring-surface shadow-sm">
        {value ? <AvatarImage src={value} alt={name} className="object-cover" /> : null}
        <AvatarFallback className="text-3xl">{(name.trim()[0] || "?").toUpperCase()}</AvatarFallback>
      </Avatar>
      {!disabled && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}><Camera />{value ? tr("changePhoto") : tr("addPhoto")}</Button>
          {value ? <Button size="sm" variant="dangerGhost" onClick={onClear} aria-label={tr("removePhoto")}><Trash2 />{tr("removePhoto")}</Button> : null}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{value ? tr("changePhoto") : tr("addPhoto")}</DialogTitle>
            <DialogDescription>{tr("photoHint")}</DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <Dropzone
              avatar
              cropShape="round"
              label={tr("profilePhotoChoose")}
              onChange={(dataUrl) => { onChange(dataUrl); setOpen(false); }}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
