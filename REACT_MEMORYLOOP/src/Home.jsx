import { Link } from "react-router-dom";
import "./home.css";

const features = [
  { name: "My Subjects", image: "img2.png", text: "Manage and organise your courses.", path: "/subjects" },
  { name: "Study Materials", image: "img3.png", text: "Read, generate and organise study content.", path: "/study-material" },
  { name: "Study Schedule", image: "img4.png", text: "Build your personalised revision plan.", path: "/study-schedule" },
  { name: "AI Quizzes", image: "img10.png", text: "Practise and test your understanding.", path: "/quizzes" },
  { name: "Revision Notes", image: "img5.png", text: "Revisit important concepts and definitions.", path: "/revision-notes" },
  { name: "Flashcards", image: "img6.png", text: "Strengthen your memory through active recall.", path: "/flashcards" },
  { name: "Mock Exams", image: "img7.png", text: "Prepare for examinations with confidence.", path: "/mock-exams" },
  { name: "Performance", image: "img8.png", text: "Analyse your results and identify weak topics.", path: "/performance" },
  { name: "Progress Dashboard", image: "img9.png", text: "Track your learning and examination readiness.", path: "/progress" }
];

function MenuLinks({ items }) {
  return items.map(feature =>
    <Link className="ml_home_link" key={feature.name} to={feature.path}>{feature.name}</Link>
  );
}

function FeatureCard({ feature }) {
  return (
    <Link className="ML_feature_card ml_home_card" to={feature.path}>
      <img src={"/ML_img/" + feature.image} alt="" />
      <h3>{feature.name}</h3>
      <p>{feature.text}</p>
    </Link>
  );
}

export default function Home({ onLogout }) {
  return (
    <main className="MemeoryLoop_home_parent0 ml_home">
      <aside className="MemoryLoop_home_container1">
        <div className="MemoryLoop_home_container1_0">
          <img src="/ML_img/LOGO.png" id="MemoryLoop_home_img0" alt="MemoryLoop logo" />
          <h1 id="MemoryLoop_home_heading0">MemoryLoop</h1>
        </div>
        <nav aria-label="Main menu">
          <div id="MemoryLoop_home_container1_1">
            <h2 id="MemoryLoop_home_heading1">WORKSPACE</h2>
            <Link to="/home" className="ml_home_link ml_home_active" aria-current="page">Dashboard</Link>
            <MenuLinks items={features.slice(0, 3)} />
          </div>
          <div id="MemoryLoop_home_container1_2">
            <h2 id="MemoryLoop_home_heading6">LEARNING TOOLS</h2>
            <MenuLinks items={features.slice(3, 7)} />
          </div>
          <div id="MemoryLoop_home_container1_3">
            <h2 id="MemoryLoop_home_heading11">ANALYTICS</h2>
            <MenuLinks items={features.slice(7)} />
          </div>
          <button className="ml_secondary" onClick={onLogout}>Logout</button>
        </nav>
      </aside>

      <div className="MemoryLoop_home_container2">
        <div className="MemoryLoop_home_container2_0">
          <section className="MemoryLoop_home_container2_1">
            <div id="MemoryLoop_home_section10">
              <h3 id="MemoryLoop_home_heading13">YOUR PERSONAL STUDY SPACE</h3>
              <h2 id="MemoryLoop_home_heading14">Ready to learn something today?</h2>
              <p id="MemoryLoop_home_heading15">Small steps today. Stronger memories tomorrow.</p>
            </div>
          </section>
          <div className="MemoryLoop_home_container2_2">
            <img src="/ML_img/img1.png" id="MemoryLoop_home_img1" alt="" />
          </div>
        </div>
        <section className="MemoryLoop_home_container3">
          <h2 id="ML_features_heading">Make today count.</h2>
          <p id="ML_features_para">Choose a tool to begin your learning journey.</p>
          <div className="MemoryLoop_home_container3_1">
            {features.map(feature => <FeatureCard key={feature.name} feature={feature} />)}
          </div>
        </section>
      </div>
    </main>
  );
}
