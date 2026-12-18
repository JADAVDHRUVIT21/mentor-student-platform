/**
 * Mentor Student Platform
 * Profile Avatar Uploader
 */

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Camera,
  ImagePlus,
  Upload,
  Trash2,
  UserRound,
  Loader2,
  AlertCircle,
  X,
} from "lucide-react";

import { toast } from "sonner";

import {
  AVATAR_CONFIG,
  validateAvatarFile,
} from "../../api/user";

import type {
  AvatarUploadResponse,
  AvatarDeleteResponse,
} from "../../types/user";

import {
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import { normalizeApiError } from "../../utils/apiError";

import { cn } from "../../utils/cn";

interface AvatarUploaderProps {
  fullName: string;
  avatarUrl?: string | null;
  disabled?: boolean;
  isUploading?: boolean;
  isDeleting?: boolean;

  onUpload: (
    file: File,
  ) => Promise<AvatarUploadResponse>;

  onDelete: () => Promise<AvatarDeleteResponse>;
}

export function AvatarUploader({
  fullName,
  avatarUrl,
  disabled = false,
  isUploading = false,
  isDeleting = false,
  onUpload,
  onDelete,
}: AvatarUploaderProps) {
  const inputRef =
    useRef<HTMLInputElement>(null);

  const lockRef = useRef(false);

  const [selectedFile, setSelectedFile] =
    useState<File | null>(null);

  const [previewUrl, setPreviewUrl] =
    useState<string | null>(null);

  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const [error, setError] =
    useState<string | null>(null);

  const [localAction, setLocalAction] =
    useState<"upload" | "delete" | null>(null);

  const [confirmDelete, setConfirmDelete] =
    useState(false);

  const busy =
    localAction !== null ||
    isUploading ||
    isDeleting;

  const controlsDisabled = disabled || busy;

  const initials = fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => name.charAt(0).toUpperCase())
    .join("");

  const displayUrl = previewUrl || avatarUrl;

  // Create and clean up local image previews.

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }

    const url =
      URL.createObjectURL(selectedFile);

    setPreviewUrl(url);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  function clearSelection(): void {
    setSelectedFile(null);
    setError(null);

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  function handleFileSelection(
    file?: File,
  ): void {
    if (!file || controlsDisabled) {
      return;
    }

    setError(null);
    setConfirmDelete(false);

    try {
      validateAvatarFile(file);

      setSelectedFile(file);
    } catch (error) {
      setSelectedFile(null);

      setError(
        normalizeApiError(error).message,
      );

      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  async function handleUpload(): Promise<void> {
    if (
      !selectedFile ||
      controlsDisabled ||
      lockRef.current
    ) {
      return;
    }

    lockRef.current = true;

    const generation = getAuthGeneration();

    setLocalAction("upload");
    setError(null);

    try {
      await onUpload(selectedFile);

      if (
        getAuthGeneration() !== generation ||
        isLogoutInProgress()
      ) {
        return;
      }

      clearSelection();
      setFailedUrl(null);

      toast.success(
        "Profile picture updated successfully.",
      );
    } catch (error) {
      if (
        getAuthGeneration() === generation &&
        !isLogoutInProgress()
      ) {
        setError(
          normalizeApiError(error).message,
        );
      }
    } finally {
      lockRef.current = false;
      setLocalAction(null);
    }
  }

  async function handleDelete(): Promise<void> {
    if (
      !avatarUrl ||
      controlsDisabled ||
      lockRef.current
    ) {
      return;
    }

    lockRef.current = true;

    const generation = getAuthGeneration();

    setLocalAction("delete");
    setError(null);

    try {
      await onDelete();

      if (
        getAuthGeneration() !== generation ||
        isLogoutInProgress()
      ) {
        return;
      }

      setConfirmDelete(false);
      clearSelection();

      toast.success(
        "Profile picture removed.",
      );
    } catch (error) {
      if (
        getAuthGeneration() === generation &&
        !isLogoutInProgress()
      ) {
        setError(
          normalizeApiError(error).message,
        );
      }
    } finally {
      lockRef.current = false;
      setLocalAction(null);
    }
  }

  return (
    <section className="rounded-window border border-border bg-surface p-5 shadow-soft sm:p-6">
      <div className="flex items-center gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-panel bg-primary-soft text-primary">
          <Camera size={21} />
        </div>

        <div>
          <h2 className="font-semibold text-foreground">
            Profile Picture
          </h2>

          <p className="mt-1 text-xs text-muted-foreground">
            Personalize your account.
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-col items-center gap-5 sm:flex-row">
        <div className="relative flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-surface-secondary bg-linear-to-br from-blue-500 to-violet-600 text-3xl font-bold text-white shadow-soft">
          {displayUrl && failedUrl !== displayUrl ? (
            <img
              src={displayUrl}
              alt="Profile picture preview"
              onError={() =>
                setFailedUrl(displayUrl)
              }
              className="size-full object-cover"
            />
          ) : (
            initials || <UserRound size={40} />
          )}

          {busy && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40">
              <Loader2
                size={28}
                className="animate-spin text-white"
              />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Upload a JPEG, PNG or WebP image.
            Maximum file size is 5 MB.
          </p>

          <input
            ref={inputRef}
            type="file"
            accept={AVATAR_CONFIG.ACCEPT}
            disabled={controlsDisabled}
            className="hidden"
            onChange={(event) =>
              handleFileSelection(
                event.target.files?.[0],
              )
            }
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={controlsDisabled}
              onClick={() =>
                inputRef.current?.click()
              }
              className="inline-flex min-h-10 items-center gap-2 rounded-control border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground transition-smooth hover:bg-surface-hover disabled:opacity-50"
            >
              <ImagePlus size={17} />

              {avatarUrl
                ? "Change Photo"
                : "Choose Photo"}
            </button>

            {avatarUrl && !selectedFile && (
              <button
                type="button"
                disabled={controlsDisabled}
                onClick={() => {
                  setError(null);
                  setConfirmDelete(true);
                }}
                className="inline-flex min-h-10 items-center gap-2 rounded-control bg-danger-soft px-4 py-2 text-sm font-medium text-danger transition-smooth hover:opacity-80 disabled:opacity-50"
              >
                <Trash2 size={16} />
                Remove
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Selected file */}

      {selectedFile && (
        <div className="mt-5 space-y-4 rounded-panel border border-border bg-surface-secondary p-4">
          <div className="flex items-center gap-3">
            <ImagePlus
              size={22}
              className="shrink-0 text-primary"
            />

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">
                {selectedFile.name}
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                {(selectedFile.size / 1024).toFixed(1)} KB
              </p>
            </div>

            <button
              type="button"
              aria-label="Clear selected image"
              disabled={controlsDisabled}
              onClick={clearSelection}
              className="rounded-control p-2 text-muted-foreground hover:bg-surface-hover disabled:opacity-50"
            >
              <X size={17} />
            </button>
          </div>

          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => void handleUpload()}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-smooth hover:bg-primary-hover disabled:opacity-50 sm:w-auto"
          >
            {isUploading ||
            localAction === "upload" ? (
              <Loader2
                size={17}
                className="animate-spin"
              />
            ) : (
              <Upload size={17} />
            )}

            {isUploading ||
            localAction === "upload"
              ? "Uploading..."
              : "Upload Profile Picture"}
          </button>
        </div>
      )}

      {/* Delete confirmation */}

      {confirmDelete && (
        <div className="mt-5 rounded-panel border border-danger/20 bg-danger-soft p-4">
          <p className="text-sm font-semibold text-danger">
            Remove profile picture?
          </p>

          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Your current profile picture will be removed
            and replaced by your initials.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={controlsDisabled}
              onClick={() => setConfirmDelete(false)}
              className="rounded-control border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={controlsDisabled}
              onClick={() => void handleDelete()}
              className="inline-flex items-center gap-2 rounded-control bg-danger px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {isDeleting ||
              localAction === "delete" ? (
                <Loader2
                  size={16}
                  className="animate-spin"
                />
              ) : (
                <Trash2 size={16} />
              )}

              Remove Photo
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-control bg-danger-soft p-3 text-sm text-danger"
        >
          <AlertCircle
            size={17}
            className="mt-0.5 shrink-0"
          />

          <span>{error}</span>
        </div>
      )}
    </section>
  );
}

export default AvatarUploader;