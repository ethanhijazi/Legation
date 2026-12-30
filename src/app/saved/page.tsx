import { Heading } from "@/components/Records";
import Link from "next/link";
export const metadata = { title: "Saved items" };
export default function Saved() {
  return (
    <>
      <Heading title="Saved items">
        Reading is open to everyone. Optional reader accounts and bookmarks are unavailable in this
        preview.
      </Heading>
      <Link className="primary" href="/proposals">
        Browse all items →
      </Link>
    </>
  );
}
