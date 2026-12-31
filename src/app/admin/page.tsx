import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isReviewer, reviewerCookie } from "@/admin/reviewer";

export const metadata = { title: "Reviewer access", robots: { index: false, follow: false } };

export default async function Admin() {
  const token = (await cookies()).get(reviewerCookie)?.value;
  if (!(await isReviewer(token))) redirect("/admin/login");
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Reviewer access verified</h1>
      <p>Review actions are not available yet.</p>
      <form method="post" action="/api/admin/session">
        <button name="action" value="logout" className="rounded bg-slate-900 p-3 text-white">
          Sign out
        </button>
      </form>
    </section>
  );
}
