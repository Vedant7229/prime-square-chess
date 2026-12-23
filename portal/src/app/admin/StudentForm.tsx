"use client";

import { useEffect, useState, useTransition } from "react";
import { ImagePlus, LoaderCircle, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  LEVELS,
  PHOTO_BUCKET,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  whatsappMessage,
  type StudentRow,
} from "@/lib/students";
import { CopyCredentials, ErrorNote, Field, Modal, inputCls } from "@/components/ui";
import { createPhotoUpload, saveStudent, setStudentPhoto } from "./actions";
import { PasswordInput } from "./PasswordDialog";

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD

export default function StudentForm({
  student,
  suggestedCode,
  portalUrl,
  onClose,
}: {
  student?: StudentRow;
  suggestedCode?: string;
  portalUrl: string;
  onClose: () => void;
}) {
  const isEdit = !!student;
  const [password, setPassword] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(student?.photo_signed_url ?? null);
  const [error, setError] = useState<string>();
  const [credentials, setCredentials] = useState<string>();
  const [pending, start] = useTransition();

  useEffect(() => () => void (preview?.startsWith("blob:") && URL.revokeObjectURL(preview)), [preview]);

  const pickFile = (f: File | undefined) => {
    setError(undefined);
    if (!f) return;
    if (!(PHOTO_TYPES as readonly string[]).includes(f.type)) return setError("Use a JPG, PNG or WebP image.");
    if (f.size > PHOTO_MAX_BYTES) return setError("Photo must be under 5 MB.");
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const uploadPhoto = async (id: string) => {
    if (!file) return null;
    const signed = await createPhotoUpload(id, file.type);
    if (!signed.ok) return signed.error;
    const { error: upErr } = await createClient()
      .storage.from(PHOTO_BUCKET)
      .uploadToSignedUrl(signed.path, signed.token, file, { contentType: file.type });
    if (upErr) return upErr.message;
    const saved = await setStudentPhoto(id, signed.path);
    return saved.ok ? null : saved.error;
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(undefined);
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const res = await saveStudent(fd);
      if (!res.ok) return setError(res.error);
      const photoErr = await uploadPhoto(res.id);
      if (isEdit) {
        if (photoErr) return setError(`Saved, but photo upload failed: ${photoErr}`);
        return onClose();
      }
      if (photoErr) setError(`Student created, but photo upload failed: ${photoErr}`);
      setCredentials(whatsappMessage(portalUrl, res.code, password));
    });
  };

  if (credentials) {
    return (
      <Modal title="Student created" onClose={onClose}>
        <div className="space-y-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          <p className="text-sm text-body-muted">Send these login details to the parent:</p>
          <CopyCredentials message={credentials} />
        </div>
      </Modal>
    );
  }

  const v = (k: keyof StudentRow) => (student?.[k] as string | number | null | undefined) ?? "";

  return (
    <Modal title={isEdit ? `Edit ${student.full_name}` : "Add student"} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-6">
        {isEdit && <input type="hidden" name="id" value={student.id} />}

        <div className="flex items-center gap-4">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- blob/signed URL
            <img src={preview} alt="" className="h-20 w-20 rounded-full object-cover" />
          ) : (
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-surface-container text-outline">
              <UserRound size={32} />
            </span>
          )}
          <label className="btn-secondary cursor-pointer !px-4 !py-2 text-sm">
            <ImagePlus size={16} /> {preview ? "Change photo" : "Upload photo"}
            <input
              type="file"
              accept={PHOTO_TYPES.join(",")}
              className="sr-only"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
          </label>
        </div>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          {isEdit ? (
            <Field label="Student ID">
              <input value={student.student_code} disabled className={`${inputCls} bg-surface-container-low`} />
            </Field>
          ) : (
            <>
              <Field label="Student ID *">
                <input
                  name="student_code"
                  defaultValue={suggestedCode}
                  required
                  pattern="[Pp][Ss][Cc][Aa]-[0-9]+"
                  title="Format: PSCA-101"
                  className={`${inputCls} uppercase`}
                />
              </Field>
              <PasswordInput name="password" value={password} onChange={setPassword} label="Login password *" />
            </>
          )}
          <Field label="Full name *">
            <input name="full_name" defaultValue={v("full_name")} required className={inputCls} />
          </Field>
          <Field label="Parent name">
            <input name="parent_name" defaultValue={v("parent_name")} className={inputCls} />
          </Field>
          <Field label="Age">
            <input name="age" type="number" min={3} max={99} defaultValue={v("age")} className={inputCls} />
          </Field>
          <Field label="Date joined">
            <input name="date_joined" type="date" defaultValue={v("date_joined") || today()} className={inputCls} />
          </Field>
          <Field label="Level">
            <select name="level" defaultValue={student?.level ?? "Beginner"} className={inputCls}>
              {LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </Field>
          <Field label="Lichess username">
            <input name="lichess_username" defaultValue={v("lichess_username")} className={inputCls} />
          </Field>
          <Field label="FIDE ID">
            <input name="fide_id" defaultValue={v("fide_id")} inputMode="numeric" className={inputCls} />
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <input name="address" defaultValue={v("address")} className={inputCls} />
          </Field>
          <Field label="City">
            <input name="city" defaultValue={v("city")} className={inputCls} />
          </Field>
          <Field label="State">
            <input name="state" defaultValue={v("state")} className={inputCls} />
          </Field>
          <Field label="Country">
            <input name="country" defaultValue={v("country")} className={inputCls} />
          </Field>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <Field label="Coach note">
            <textarea name="coach_note" rows={4} defaultValue={v("coach_note")} className={inputCls} />
          </Field>
          <Field label="Homework">
            <textarea name="homework" rows={4} defaultValue={v("homework")} className={inputCls} />
          </Field>
        </fieldset>

        {error && <ErrorNote>{error}</ErrorNote>}

        <div className="flex justify-end gap-3 border-t border-border-warm pt-4">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={pending} className="btn-primary">
            {pending && <LoaderCircle size={18} className="animate-spin" />}
            {isEdit ? "Save changes" : "Create student"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
