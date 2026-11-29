import { lazy, Suspense } from "react";
import HomePage from "./HomePage";
import Error from "./components/Error";
import { BrowserRouter, Routes, Route } from "react-router-dom";

const Background = lazy(() => import("./components/canvas/Background"));
const backgroundRoutes = [
  { path: "/dark", image: "./images/dark_hero.jpeg" },
  { path: "/light", image: "./images/light_hero.jpeg" },
];

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        {backgroundRoutes.map(({ path, image }) => (
          <Route
            key={path}
            path={path}
            element={
              <Suspense fallback={null}>
                <Background image={image} />
              </Suspense>
            }
          />
        ))}
        <Route path="*" element={<Error />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
