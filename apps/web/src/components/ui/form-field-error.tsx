interface FormFieldErrorProps {
  error?: string | null;
}

export const FormFieldError = ({ error }: FormFieldErrorProps) => {
  if (!error) return null;
  
  return (
    <p className="text-xs text-destructive mt-1">
      {error}
    </p>
  );
};
