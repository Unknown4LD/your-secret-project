import { createFileRoute } from "@tanstack/react-router";
import PlasmaCore from "@/components/PlasmaCore";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Angel AI — Plasma Core Interface" },
      {
        name: "description",
        content:
          "A living plasma core: a fluid, water-like energy sphere rendered in real time with WebGL.",
      },
      { property: "og:title", content: "Angel AI — Plasma Core Interface" },
      {
        property: "og:description",
        content: "A fluid, water-like energy sphere rendered in real time with WebGL.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="relative h-screen w-full overflow-hidden bg-black">
      <h1 className="sr-only">Angel AI plasma core</h1>
      <div className="absolute inset-0">
        <PlasmaCore />
      </div>
    </main>
  );
}
