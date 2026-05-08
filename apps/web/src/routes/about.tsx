import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({
  component: AboutPage,
});

function AboutPage() {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">About</h1>
      <p className="text-muted-foreground">
        A pnpm workspace monorepo scaffold.
      </p>
    </section>
  );
}
