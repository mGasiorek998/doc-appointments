import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  const [health, setHealth] = useState<string>("unknown");

  const checkHealth = async () => {
    try {
      const res = await fetch("/api/health");
      const data = (await res.json()) as { status: string };
      setHealth(data.status);
    } catch (err) {
      setHealth("error");
      console.error(err);
    }
  };

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">Welcome</h1>
        <p className="text-muted-foreground">
          React + Vite + Tailwind v4 + shadcn + Tanstack Router on the web side,
          Hono + Drizzle on the api side.
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Button onClick={checkHealth}>Check API health</Button>
        <span className="text-sm">
          status: <span className="font-mono">{health}</span>
        </span>
      </div>
    </section>
  );
}
