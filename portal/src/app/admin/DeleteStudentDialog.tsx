"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import type { StudentRow } from "@/lib/students";
import { ErrorNote, Modal } from "@/components/ui";
import { deleteStudent } from "./actions";

export default function DeleteStudentDialog({
  student,
  onClose,
}: {
  student: StudentRow;
  onClose: () => void;
}) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const confirm = () => {
    setError(undefined);
    start(async () => {
      const res = await deleteStudent(student.id);
      if (!res.ok) return setError(res.error);
      onClose();
    });
  };

  return (
    <Modal title="Delete student" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-on-surface">
          Are you sure you want to permanently delete{" "}
          <span className="font-semibold text-heading-dark">{student.full_name}</span>{" "}
          (<span className="font-medium text-primary">{student.student_code}</span>)?
        </p>
        <p className="rounded-lg bg-surface-container-low px-4 py-3 text-xs leading-relaxed text-body-muted">
          This removes their profile, {student.auth_user_id ? "parent/student login account, " : ""}
          {student.photo_url ? "profile photo, " : ""}Lichess rating history, and attendance records. This action cannot be undone.
        </p>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex items-center justify-end gap-3 pt-1">
          <button type="button" onClick={onClose} disabled={pending} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={pending}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-error px-5 py-3 font-medium text-on-error shadow-sm transition-all duration-150 hover:bg-error/90 active:scale-95 disabled:pointer-events-none disabled:opacity-60"
          >
            {pending ? <LoaderCircle size={18} className="animate-spin" /> : <Trash2 size={16} />}
            Delete student
          </button>
        </div>
      </div>
    </Modal>
  );
}
