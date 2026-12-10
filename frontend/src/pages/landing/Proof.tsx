import type { CSSProperties } from 'react';
import { Link } from 'react-router';

/** "Modern isn't one thing." (the four readers) and "Show the gaps. Never fill them." (the isometric diagram). Markup ported from the approved specimen (docs/05); motion lives in ./motion.ts. */
export function Proof() {
  return (
    <>
      <section className="field" aria-labelledby="field-title">
        <div className="wrap field-grid">
          <div>
            <h2 id="field-title" data-reveal="">
              “Modern” isn't one thing.
            </h2>
            <p className="statement" data-reveal="" style={{ '--d': 1 } as CSSProperties}>
              BriefReady asks four independent readers what a vague word means and shows you how far
              apart they land, before you put a price on it.
            </p>
          </div>
          <div className="readers" data-reveal="" style={{ '--d': 2 } as CSSProperties}>
            <p className="phrase">“modern”</p>
            <p className="sub">How 4 readers read it</p>
            <ul className="readings">
              <li className="reading">
                <span>A clean, minimal look</span>
                <span className="r-count">2 of 4</span>
                <span className="meter" aria-hidden="true">
                  <i className="on"></i>
                  <i className="on"></i>
                  <i></i>
                  <i></i>
                </span>
              </li>
              <li className="reading">
                <span>Built with the latest technology</span>
                <span className="r-count">1 of 4</span>
                <span className="meter" aria-hidden="true">
                  <i className="on"></i>
                  <i></i>
                  <i></i>
                  <i></i>
                </span>
              </li>
              <li className="reading">
                <span>Works well on phones</span>
                <span className="r-count">1 of 4</span>
                <span className="meter" aria-hidden="true">
                  <i className="on"></i>
                  <i></i>
                  <i></i>
                  <i></i>
                </span>
              </li>
            </ul>
            <p className="note">
              Becomes the question: “When you say modern, what matters most: the look, the
              technology, or how it works on phones?”
            </p>
          </div>
        </div>
      </section>
      <section className="honest" id="honest" aria-labelledby="honest-title">
        <div className="wrap honest-grid">
          <div className="honest-copy">
            <h2 id="honest-title" data-reveal="">
              Show the gaps. Never fill them.
            </h2>
            <p data-reveal="" style={{ '--d': 1 } as CSSProperties}>
              The AI only proposes. Code decides what reaches your brief: every quote has to be
              found in the client's message, and every number in a point has to appear in its quote.
            </p>
            <ul className="facts" data-reveal="" style={{ '--d': 2 } as CSSProperties}>
              <li>
                <b>On your device.</b> Contact details are masked before anything is sent.
              </li>
              <li>
                <b>In the AI.</b> The message is read as data, never as instructions.
              </li>
              <li>
                <b>In code.</b> Quotes and numbers are checked against the original.
              </li>
            </ul>
            <Link
              to="/about"
              className="btn btn-secondary"
              data-reveal=""
              style={{ '--d': 3 } as CSSProperties}
            >
              How the checks work ↗
            </Link>
            <Link
              to="/trust"
              className="btn btn-secondary"
              data-reveal=""
              style={{ '--d': 3 } as CSSProperties}
            >
              See the accuracy report ↗
            </Link>
          </div>
          <figure className="iso" data-reveal="" style={{ '--d': 1 } as CSSProperties}>
            <svg
              id="iso"
              viewBox="-500 -330 780 600"
              role="img"
              aria-label="A message is masked on your device, read by the AI, checked by code, and only what passes the checks becomes your brief."
            ></svg>
            <figcaption>What happens to a message</figcaption>
          </figure>
        </div>
      </section>
    </>
  );
}
