import type { JSX } from "hono/jsx/jsx-runtime";

export function StatusBanners({
  notice,
  error,
  loadError,
}: {
  notice: string;
  error: string;
  loadError: string;
}): JSX.Element {
  return (
    <>
      {notice ? (
        <p class="notice" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p class="error" role="alert">
          {error}
        </p>
      ) : null}
      {loadError ? (
        <p class="error" role="alert">
          {loadError}
        </p>
      ) : null}
    </>
  );
}
