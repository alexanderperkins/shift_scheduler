import type { ReactNode } from "react";

/** Props a Field passes to its input so the label, error and invalid state stay linked. */
export type FieldInputProps = {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
};

type FieldProps = {
  id: string;
  label: string;
  optional?: boolean;
  error?: string;
  children: (props: FieldInputProps) => ReactNode;
};

/** A labelled form field that shows its error message under the input. */
export function Field({ id, label, optional = false, error, children }: FieldProps) {
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-ops-muted">
        {label}
        {optional && <span className="font-normal"> (optional)</span>}
      </label>
      {children({
        id,
        "aria-invalid": Boolean(error),
        ...(error ? { "aria-describedby": errorId } : {}),
      })}
      {error && (
        <p id={errorId} className="mt-1 text-xs font-medium text-ops-err">
          {error}
        </p>
      )}
    </div>
  );
}
