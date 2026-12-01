import type { Engine } from "../../../supabase/functions/_shared/visual-lessons";
export interface CurriculumNode {
  id: string;
  title: string;
  prerequisiteIds: string[];
  engine?: Engine;
  prompt?: string;
}
export const curriculumNodes: CurriculumNode[] = [
  { id: "pre-algebra", title: "Pre-Algebra", prerequisiteIds: [] },
  {
    id: "geometry",
    title: "Geometry · right triangles",
    prerequisiteIds: ["pre-algebra"],
    engine: "geometry",
    prompt: "Show me the Pythagorean theorem",
  },
  { id: "trigonometry", title: "Trigonometry", prerequisiteIds: ["geometry"] },
  { id: "calculus", title: "Calculus", prerequisiteIds: ["trigonometry"] },
  { id: "statistics", title: "Statistics", prerequisiteIds: ["pre-algebra"] },
  {
    id: "projectiles",
    title: "Physics · projectile motion",
    prerequisiteIds: ["geometry"],
    engine: "projectile",
    prompt: "Launch a ball at 20 m/s and 30 degrees",
  },
  {
    id: "algorithms",
    title: "Computer science · bubble sort",
    prerequisiteIds: [],
    engine: "algorithms",
    prompt: "How does bubble sort work?",
  },
  {
    id: "intervals",
    title: "Music · intervals and major chords",
    prerequisiteIds: [],
    engine: "music",
    prompt: "Build a major chord and a drum groove",
  },
  {
    id: "electronics",
    title: "Electronics · resistor and LED circuit",
    prerequisiteIds: [],
    engine: "breadboard",
    prompt: "Connect an LED and a resistor on a breadboard",
  },
  {
    id: "language",
    title: "Languages · vocabulary and recall",
    prerequisiteIds: [],
    engine: "language",
    prompt: "Teach me a few French words",
  },
];
