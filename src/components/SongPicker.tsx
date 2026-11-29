"use client";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Music2, Upload } from "lucide-react";
import { t, type Variant } from "@/lib/copy";
export interface SongPickerProps {
  songs: { id: string; label: string }[];
  songId: string | null;
  onSongChange(id: string): void;
  onLoadFiles(files: File[]): void;
  variant: Variant;
  layout?: "default" | "toolbar";
}
export function SongPicker({
  songs,
  songId,
  onSongChange,
  onLoadFiles,
  variant,
  layout = "default",
}: SongPickerProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const toolbar = layout === "toolbar";
  return (
    <div
      className={`flex min-w-0 items-center gap-2${toolbar ? " w-full" : ""}`}
    >
      <Select
        value={songId ?? ""}
        items={songs.map((song) => ({ value: song.id, label: song.label }))}
        onValueChange={(value) => {
          if (value) onSongChange(value);
        }}
      >
        <SelectTrigger
          aria-label={t("songPicker", variant)}
          className={
            toolbar
              ? "h-10 min-w-0 flex-1 bg-background"
              : "h-11 min-w-0 flex-1 sm:h-9"
          }
        >
          {toolbar ? (
            <Music2 className="size-4 text-muted-foreground" />
          ) : null}
          <SelectValue
            className={toolbar ? "min-w-0 truncate" : undefined}
            placeholder={t("songPicker", variant)}
          />
        </SelectTrigger>
        <SelectContent>
          {songs.map((song) => (
            <SelectItem key={song.id} value={song.id}>
              {song.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <input
        ref={fileInput}
        className="hidden"
        type="file"
        accept=".txt,audio/*"
        multiple
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          if (files.length) onLoadFiles(files);
          event.currentTarget.value = "";
        }}
      />
      <Button
        type="button"
        variant="outline"
        size={toolbar ? "icon" : "default"}
        className={toolbar ? "size-10 shrink-0" : "h-11 shrink-0 sm:h-9"}
        aria-label={toolbar ? t("load", variant) : undefined}
        title={toolbar ? t("load", variant) : undefined}
        onClick={() => fileInput.current?.click()}
      >
        {toolbar ? <Upload className="size-4" /> : t("load", variant)}
      </Button>
    </div>
  );
}
