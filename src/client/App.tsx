import { useEffect } from "react";
import { Login } from "./pages/Login.tsx";
import { CourseMap } from "./pages/Map.tsx";
import { Practice } from "./pages/Practice.tsx";
import { Stats } from "./pages/Stats.tsx";
import { Study } from "./pages/Study.tsx";
import { Talk } from "./pages/Talk.tsx";
import { usePath } from "./shell/router.ts";
import { Shell } from "./shell/Shell.tsx";

const TITLES: Record<string, string> = {
  "/": "Course map",
  "/study": "Study",
  "/practice": "Practice",
  "/stats": "Your progress",
  "/talk": "Talk",
};

function pageFor(path: string) {
  if (path === "/study") return <Study />;
  if (path === "/practice") return <Practice />;
  if (path === "/stats") return <Stats />;
  if (path === "/talk") return <Talk />;
  return <CourseMap />;
}

export function App() {
  const path = usePath();

  useEffect(() => {
    document.title = TITLES[path] ?? "Learn Japanese";
  }, [path]);

  if (path === "/login") return <Login />;

  return (
    <Shell path={path} fullHeight={path === "/talk"}>
      {pageFor(path)}
    </Shell>
  );
}
