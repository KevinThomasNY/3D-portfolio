import { lazy, Suspense } from "react";
import HomePage from "./HomePage";
import Error from "./components/Error";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ROUTE, backgroundRoute, imageUrl } from "./constants";
import { THEMES } from "./theme";

const Background = lazy(() => import("./components/canvas/Background"));
const backgroundRoutes = THEMES.map((theme) => ({
  path: backgroundRoute(theme),
  image: imageUrl(`${theme}_hero.jpeg`),
}));

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path={ROUTE.Home} element={<HomePage />} />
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
        <Route path={ROUTE.NotFound} element={<Error />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
