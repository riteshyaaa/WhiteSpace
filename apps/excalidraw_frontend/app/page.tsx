import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpRight, ArrowRight, Github, Plus } from "lucide-react";
import { DiagramPreview } from "@/components/DiagramPreview";
import { FeatureArt, Sketches } from "@/components/LandingArt";
import "./landing.css";

const github = "https://github.com/riteshyaaa/WhiteSpace";
const features = [
  ["route", "Map the moving parts", "Connect services, decisions and databases. Arrows bend around shapes as you lay out a system."],
  ["edit", "Change your mind", "Grab a corner to resize a shape, move a whole group or undo a change. Pan and zoom as the sketch grows."],
  ["share", "Draw side by side", "Invite a teammate into your room. Follow their cursor and watch the diagram change as you work."],
] as const;
const questions = [
  ["Can I try it before signing up?", "Yes. Drag the shapes above or switch to the system design example. The demo resets when you leave. Create an account to save your own drawings."],
  ["Where do my drawings go?", "Your personal board opens when you sign in. Open Rooms to start a separate diagram or return to a shared board. WhiteSpace saves shapes as you draw."],
  ["Who can edit my board?", "You choose. Invite a viewer to follow along or an editor to draw with you. Open Manage in Rooms to change a role or remove access."],
  ["How do I share a room?", "Open Rooms, choose Manage and enter your teammate's email. Send them the single-use link privately. They need to sign in with that address within seven days."],
];

function Brand() {
  return <a href="#top" className="ws-brand">
    <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
      <rect width="36" height="36" rx="11" fill="#3056ed"/>
      <path d="M6 13Q10 37 16 12Q18 37 29 9" stroke="white" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
    WhiteSpace
  </a>;
}

export default function Home() {
  return (
    <div className="ws-home" id="top">
      <header>
        <nav className="ws-wrap" aria-label="Main">
          <Brand />
          <div className="ws-links">
            <a href="#preview">Playground</a>
            <a href="#features">Features</a>
            <a href="#about">About</a>
          </div>
          <div className="ws-actions">
            <a href={github} aria-label="WhiteSpace on GitHub" target="_blank" rel="noopener noreferrer">
              <Github size={18} /><span>GitHub</span>
            </a>
            <Link href="/signin" className="ws-dark">Sign in <ArrowUpRight size={16}/></Link>
          </div>
        </nav>
      </header>
      <main>
        <section className="ws-hero">
          <div className="ws-wrap">
            <Sketches />
            <h1>Think out loud.<br/>Draw it <em>together.
              <svg viewBox="0 0 420 35" aria-hidden="true" preserveAspectRatio="none">
                <path pathLength="1" d="M5 25Q150 -2 413 14Q259 12 139 30" fill="none" stroke="#ffbf36" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </em></h1>
            <p>A shared whiteboard for rough sketches, system designs and those moments when words fall short.</p>
            <div className="ws-cta">
              <Link className="ws-primary" href="/signup">Start drawing <ArrowRight size={19}/></Link>
              <a href="#preview">Try the demo <ArrowDown size={16}/></a>
            </div>
            <div className="ws-demo"><DiagramPreview /></div>
          </div>
        </section>
        <section className="ws-wrap ws-features" id="features">
          <div className="ws-caption">The toolkit</div>
          <h2>From scribble to system.</h2>
          <div className="ws-cards">
            {features.map(([kind, title, copy]) => (
              <article key={kind}>
                <div><FeatureArt kind={kind} /></div>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="ws-wrap ws-about" id="about">
          <div>
            <div className="ws-caption">About WhiteSpace</div>
            <h2>Before you<br/>pick up the pen.</h2>
            <a href={github}><Github size={17}/> Explore the code <ArrowUpRight size={16}/></a>
          </div>
          <div>
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}<Plus size={20}/></summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="ws-end">
          <svg aria-hidden="true" viewBox="0 0 1200 300" preserveAspectRatio="none">
            <path d="M-40 240Q300 17 177 184C108 271 65 79 293 119L267 91M293 119L260 137M1250 34C984 88 1135 246 1052 215S1150 74 1240 258"/>
          </svg>
          <h2>What will you sketch?</h2>
          <Link href="/signup" className="ws-primary">Open a fresh board <ArrowRight size={19}/></Link>
        </section>
      </main>
      <footer className="ws-wrap"><Brand /><small>&copy; 2026 WhiteSpace</small><a href="#top">Back to top <ArrowUp size={16}/></a></footer>
    </div>
  );
}
