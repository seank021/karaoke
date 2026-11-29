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
import { t, type Variant } from "@/lib/copy";
export interface SongPickerProps {
  songs: { id: string; label: string }[];
  songId: string | null;
  onSongChange(id: string): void;
  onLoadFiles(files: File[]): void;
  variant: Variant;
}
export function SongPicker({
  songs,
  songId,
  onSongChange,
  onLoadFiles,
  variant,
}: SongPickerProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Select
        value={songId ?? ""}
        items={songs.map((song) => ({ value: song.id, label: song.label }))}
        onValueChange={(value) => {
          if (value) onSongChange(value);
        }}
      >
        <SelectTrigger
          aria-label={t("songPicker", variant)}
          className="h-11 min-w-0 flex-1 sm:h-9"
        >
          <SelectValue placeholder={t("songPicker", variant)} />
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
        className="h-11 shrink-0 sm:h-9"
        onClick={() => fileInput.current?.click()}
      >
        {t("load", variant)}
      </Button>
    </div>
  );
}
