/**
 * A full page load on purpose, in and out. It drops everything the patient
 * pages were holding in memory before a visit starts.
 */
export function ClinicLink({ className }: { className: string }) {
  return (
    <a href="/clinical" className={className}>
      Clinic mode
    </a>
  );
}
