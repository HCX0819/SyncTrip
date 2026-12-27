"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Compass, Heart, MapPin, Route, Bookmark, Users } from "lucide-react";
import "./welcome.css";

const stops = ["Fushimi Inari", "Pontocho Alley", "Nishiki Market"];
export default function Welcome() {
  const [likes, setLikes] = useState<number[]>([]);
  const [plan, setPlan] = useState(false);
  const votes = (i: number) => [3, 2, 3][i] + Number(likes.includes(i));
  return (
    <main className="welcome">
      <header>
        <strong>
          <Compass size={30} /> SyncTrip
        </strong>
        <nav>
          <a href="#steps">How it works</a>
          <a href="#demo">Demo trip</a>
          <a href="#faq">FAQ</a>
        </nav>
        <Link className="outline" href="/login">
          Sign in <ArrowRight size={16} />
        </Link>
      </header>
      <section className="hero">
        <div>
          <small>
            <span /> GROUP TRAVEL PLANNER
          </small>
          <h1>
            From saved reels
            <br />
            to <em>real trips.</em>
          </h1>
          <p>
            Collect places from TikTok and Instagram, vote with friends, and turn your favorites into a day-by-day
            plan.
          </p>
          <div className="actions">
            <Link className="go" href="/login">
              Start planning <ArrowRight size={18} />
            </Link>
            <a href="#demo">Try a demo trip ↓</a>
          </div>
        </div>
        <div className="postcard">
          <div className="caption">
            <small>
              <MapPin size={15} /> JAPAN
            </small>
            <h2>Kyoto in bloom</h2>4 travelers · 3 days
          </div>
          <div className="pick">
            <div />
            <div>
              <small>GROUP FAVORITE</small>
              <b>Fushimi Inari</b>
              <span>♥ 4 of 4 votes</span>
            </div>
          </div>
        </div>
      </section>
      <section id="steps">
        {[Bookmark, Users, Route].map((Icon, i) => (
          <article key={i}>
            <Icon />
            <div>
              <b>{["Save your finds", "Decide together", "Plan each day"][i]}</b>
              <p>
                {
                  [
                    "Keep links and notes in one place.",
                    "Vote on the places you love.",
                    "Map your stops and share costs.",
                  ][i]
                }
              </p>
            </div>
          </article>
        ))}
      </section>
      <section id="demo">
        <small>INTERACTIVE DEMO · KYOTO</small>
        <h2>{plan ? "Your day in Kyoto" : "Pick your favorites"}</h2>
        <p>
          {plan
            ? "Stops sorted by group votes. Try changing your choices."
            : "Tap a heart to vote, then see your group’s itinerary."}
        </p>
        <div className="sample">
          {(plan ? [0, 1, 2].sort((a, b) => votes(b) - votes(a)) : [0, 1, 2]).map((i, n) => (
            <button
              key={i}
              aria-pressed={likes.includes(i)}
              onClick={() => {
                setLikes(likes.includes(i) ? likes.filter((x) => x !== i) : [...likes, i]);
                setPlan(false);
              }}
            >
              <span style={{ backgroundImage: "url(/travel/" + (i + 1) + ".jpg)" }} />
              <b>
                {plan ? n + 1 + ". " : ""}
                {stops[i]}
              </b>
              <Heart size={18} fill={likes.includes(i) ? "currentColor" : "none"} /> {votes(i)}
            </button>
          ))}
        </div>
        <button className="go" onClick={() => setPlan(!plan)}>
          {plan ? "Back to voting" : "Build a sample day"} <ArrowRight size={18} />
        </button>
      </section>
      <section id="faq">
        <h2>Before you go</h2>
        <details>
          <summary>How do friends join?</summary>Share your trip invite link. Friends sign in to join and vote.
        </details>
        <details>
          <summary>Can I plan without dates?</summary>Yes. Save places first and add your travel dates later.
        </details>
        <details>
          <summary>Will my demo votes be saved?</summary>The demo resets when you reload. Sign in to create a
          shared trip.
        </details>
      </section>
      <footer>
        <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
      </footer>
    </main>
  );
}
