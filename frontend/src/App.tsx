import { useState } from "react";
import "./App.css";
import { Route, Routes, useNavigate } from "react-router";
import { GuestRoute } from "./components/auth/GuestRoute";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { Planner } from "./components/planner/Planner";
import {
  formatTermLabel,
  getPlannedCoursesCount,
  getPlannedUnits,
  termKey,
} from "./components/planner/plannerUtils";
import { ProgressRail } from "./components/ProgressRail";
import { SearchPanel } from "./components/SearchPanel";
import { useAuth } from "#contexts/AuthContext";
import type { Course } from "#types/Course";
import { Login } from "./pages/auth/Login";
import { Placeholder } from "./pages/auth/Placeholder";
import { SignUp } from "./pages/auth/SignUp";
import { usePlan } from "#services/hooks/usePlan";
import { logoutUser } from "#api/AuthApi";
import { usePrerequisites } from "./services/hooks/usePrerequisite";
import { useUserCourses } from "#contexts/UserCoursesContext";

function Dashboard() {
  const [activeConcentration, setActiveConcentration] = useState(
    "Artificial Intelligence",
  );
  const [years, setYears] = useState([1, 2, 3, 4]);
  const [selectedTerm, setSelectedTerm] = useState(termKey(1, "Fall"));
  const {
    planCourses,
    plannedCourses,
    isCoursePlanned,
    addCourse,
    removeCourse,
    moveCourse,
    status,
  } = usePlan();
  const [plannerMessage, setPlannerMessage] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);
  const navigate = useNavigate();
  const { currentUser, clearCurrentUser } = useAuth();

  const { userCourses, removeCourse: clearCompleted } = useUserCourses();
  const completedCourseIds = userCourses
  .filter((c) => c.status === "completed")
  .map((c) => c.course.id);
  const prerequisiteChecks = usePrerequisites(planCourses, completedCourseIds);
  const handleRemoveCourse = (term: string, courseId: number) => {
    removeCourse(term, courseId);
    if (userCourses.some((c) => c.course.id === courseId)) {
      clearCompleted(courseId).catch(() =>
        setPlannerMessage("Couldn't clear the completed status. Try again."),
      );
    }
  };

  const handleSelectCourse = (course: Course) => {
    if (isCoursePlanned(course.id)) {
      setPlannerMessage(`${course.courseCode} is already in your plan.`);
      return;
    }

    addCourse(course, selectedTerm);
    setPlannerMessage(
      `${course.courseCode} was added to ${formatTermLabel(selectedTerm)}.`,
    );
  };

  const handleMoveCourse = (
    fromTerm: string,
    toTerm: string,
    courseId: number,
  ) => {
    if (!toTerm || fromTerm === toTerm) return;
    moveCourse(fromTerm, toTerm, courseId);
  };

  const handleLogout = async () => {
    if (isLoggingOut) {
      return;
    }
    setIsLoggingOut(true);
    try {
      await logoutUser();
      clearCurrentUser();
      navigate("/login");
    } catch (error) {
      console.error("Error logging out", error);
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <a
          className="brand"
          href="#planner"
          aria-label="SFU CS Course Planner home"
        >
          <span className="brand-mark" aria-hidden="true">
            C
          </span>
          <span className="brand-copy">
            <span className="brand-name">Course Planner</span>
            <span className="brand-school">SFU Computing Science</span>
          </span>
        </a>
        <div className="topbar-actions">
          <span className="save-state">
            <span aria-hidden="true" />
            {status}
            {currentUser ? (
              <button type="button" onClick={handleLogout}>
                Log out
              </button>
            ) : (
              <button type="button" onClick={() => navigate("/login")}>
                Log in
              </button>
            )}
            <section id="temp-user-details">
              {currentUser
                ? `${currentUser.username} | ${currentUser.email}`
                : "Guest"}
            </section>
          </span>
        </div>
      </header>

      <div className="workspace">
        <ProgressRail plannedUnits={getPlannedUnits(plannedCourses)} />
        <Planner
          activeConcentration={activeConcentration}
          years={years}
          selectedTerm={selectedTerm}
          plannedCourses={plannedCourses}
          message={plannerMessage}
          onSelectConcentration={setActiveConcentration}
          onSelectTerm={setSelectedTerm}
          onAddYear={() =>
            setYears((current) => [...current, current.length + 1])
          }
          onMoveCourse={handleMoveCourse}
          onRemoveCourse={handleRemoveCourse}
          prerequisiteChecks={prerequisiteChecks}
        />
        <SearchPanel
          selectedTerm={selectedTerm}
          plannedCoursesCount={getPlannedCoursesCount(plannedCourses)}
          onSelectCourse={handleSelectCourse}
        />
      </div>
    </main>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Dashboard />} />

      <Route element={<GuestRoute />}>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<SignUp />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route path="/placeholder" element={<Placeholder />} />
      </Route>
    </Routes>
  );
}

export default App;
