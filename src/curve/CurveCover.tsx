import { Link } from "react-router-dom";
import { CurveBrandMark } from "../components/CurveBrandMark";
import { LearningSketch } from "../learning/lessons/LearningSketch";
import "./curve-cover.css";

export default function CurveCover() {
  return (
    <div className="curve-cover">
      <header className="curve-cover-header">
        <Link to="/" className="curve-cover-brand" aria-label="Curve workspace">
          <CurveBrandMark size={36} />
          <span>curve</span>
        </Link>
        <nav aria-label="Cover navigation">
          <Link to="/subjects">Explore subjects</Link>
        </nav>
      </header>

      <main className="curve-cover-main">
        <div className="curve-cover-copy">
          <h1>Learn by doing.</h1>
          <p>Ask a question, then explore the answer in an interactive lesson.</p>
          <Link to="/" className="curve-cover-primary">Open workspace</Link>
        </div>
        <div className="curve-cover-illustration" aria-hidden="true">
          <LearningSketch />
        </div>
      </main>
    </div>
  );
}
