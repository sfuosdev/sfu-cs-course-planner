import type { Course } from "./Course";

export type Status = "in_progress" | "completed";
export type Grade =
  | "A+"
  | "A"
  | "A-"
  | "B+"
  | "B"
  | "B-"
  | "C+"
  | "C"
  | "C-"
  | "D"
  | "F"
  | "N"
  | "P"
  | "W";

export interface UserCourseUpdate {
  status: Status;
  grade: Grade | null;
}

export interface UserCourse {
  id: number;
  course: Course;
  status: Status;
  grade: Grade | null;
}
