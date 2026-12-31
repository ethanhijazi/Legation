export const metadata = { title: "Reviewer sign in", robots: { index: false, follow: false } };

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ failed?: string }>;
}) {
  const { failed } = await searchParams;
  return (
    <section className="mx-auto max-w-sm space-y-5">
      <h1 className="text-2xl font-semibold">Reviewer sign in</h1>
      <p>Invited reviewers only. Use your enrolled authenticator.</p>
      {failed && (
        <p role="alert">
          {failed === "logout"
            ? "Local cookie cleared. Remote sign-out could not be confirmed. Contact the administrator."
            : "Unable to sign in. Check your credentials and access."}
        </p>
      )}
      <form method="post" action="/api/admin/session" className="grid gap-4">
        <label>
          Email
          <input
            className="block w-full rounded border p-2"
            name="email"
            type="email"
            autoComplete="username"
            required
          />
        </label>
        <label>
          Password
          <input
            className="block w-full rounded border p-2"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <label>
          Authenticator code
          <input
            className="block w-full rounded border p-2"
            name="code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            autoComplete="one-time-code"
            required
          />
        </label>
        <button className="rounded bg-slate-900 p-3 text-white">Sign in</button>
      </form>
    </section>
  );
}
