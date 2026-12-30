import { Heading, ItemCard, Notice, sample } from "@/components/Records";
export const metadata = { title: "All items" };
export default async function Items({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const state = sample() ? (await searchParams).state : undefined;
  return (
    <>
      <Heading title="All items">
        Proposals, hearings and discussions belong here, including routine consent items.
      </Heading>
      {state === "loading" || state === "error" || state === "empty" ? (
        <Notice state={state} />
      ) : (
        <>
          {state === "stale" && <Notice state="stale" />}
          <section className="reading">
            <h2>Agenda entries</h2>
            <ItemCard />
          </section>
        </>
      )}
    </>
  );
}
