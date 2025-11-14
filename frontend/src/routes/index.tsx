import Landing from "@/features/landing/_components/Landing";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: App });

function App() {
  return <Landing />;
}
