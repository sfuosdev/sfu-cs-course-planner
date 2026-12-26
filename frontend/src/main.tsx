import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { BrowserRouter } from "react-router";
import { AuthContextProvider } from "./contexts/AuthContextProvider.tsx";
import { CourseContextProvider } from "./contexts/CourseContextProvider.tsx";
import { UserCoursesContextProvider } from "./contexts/UserCoursesContextProvider.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthContextProvider>
        <CourseContextProvider>
          <UserCoursesContextProvider>
            <App />
          </UserCoursesContextProvider>
        </CourseContextProvider>
      </AuthContextProvider>
    </BrowserRouter>
  </StrictMode>,
);
