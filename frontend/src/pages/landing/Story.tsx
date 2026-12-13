import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { startTour } from '../../lib/tour';

/** Hero and "how it works" as one pinned scene: the copy scrolls while the ribbons and the product window stay. Markup ported from the approved specimen (docs/05); motion lives in ./motion.ts. */
export function Story() {
  return (
    <>
      <section className="story" id="story" aria-labelledby="hero-title">
        <div className="story-copy">
          <div className="beat beat-hero" data-step="0">
            <h1 id="hero-title" className="rise" style={{ '--d': 0 } as CSSProperties}>
              Know what your client actually asked for.
            </h1>
            <p className="lede rise" style={{ '--d': 2 } as CSSProperties}>
              BriefReady sorts a client's message into what they said, what's unclear and what's
              missing, then gives you the questions to ask. It never fills the gaps with guesses.
            </p>
            <div className="actions rise" style={{ '--d': 3 } as CSSProperties}>
              <Link to="/app" className="btn btn-primary btn-lg">
                Try BriefReady, free
              </Link>
              {/* The tour walks through an example on the real screens, step by step. */}
              <button type="button" onClick={startTour} className="btn btn-secondary btn-lg">
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <circle
                    cx="12"
                    cy="12"
                    r="10"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                  <path d="M10 8.5v7l5.5-3.5z" fill="currentColor" />
                </svg>
                Take the 90-second tour
              </button>
            </div>
            <p className="fine rise" style={{ '--d': 4 } as CSSProperties}>
              No sign-up. Your briefs stay on your device.
            </p>
          </div>
          <div className="beat beat-step" data-step="1">
            <h2 data-reveal="">See what's settled, and what isn't.</h2>
            <p data-reveal="" style={{ '--d': 1 } as CSSProperties}>
              Every point lands in one of three piles: Confirmed, Unclear or Missing. Confirmed
              points carry the client's exact words, checked by code, so nothing in the brief is a
              guess.
            </p>
          </div>
          <div className="beat beat-step" data-step="2">
            <h2 data-reveal="">Ask the questions that matter.</h2>
            <p data-reveal="" style={{ '--d': 1 } as CSSProperties}>
              At most seven, ranked by how much each answer changes the work, with options the
              client can tap. Edit the brief, then copy it, share a link or export a PDF.
            </p>
          </div>
        </div>

        <div className="story-stage">
          <div className="stage-inner">
            <div className="art">
              <canvas id="ribbons" aria-hidden="true"></canvas>
            </div>
            <div
              className="window"
              id="demo"
              role="img"
              aria-label="BriefReady at work: the message “Build a modern website quickly” is sorted into 1 confirmed point, 2 unclear words and 12 missing decisions, then turned into a brief with 7 questions to ask first."
            >
              <div aria-hidden="true">
                <div className="win-head">
                  <span>New brief</span>
                  <ol className="win-steps">
                    <li className="current">Paste</li>
                    <li>Review</li>
                    <li>Brief</li>
                  </ol>
                </div>
                <div className="screens">
                  <div className="screen on">
                    <p className="from">Client, on WhatsApp</p>
                    <p className="bubble" id="bubble">
                      Build a modern website quickly
                    </p>
                    <p className="scan">
                      <svg width="16" height="8" viewBox="0 0 16 8">
                        <path
                          d="M1 4q1.75-3.5 3.5 0t3.5 0 3.5 0 3.5 0"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      </svg>
                      2 words could be read different ways
                    </p>
                    <ul className="hits">
                      <li>
                        <span className="hit-word">“modern”</span>
                        <span>The look, the technology, or working well on phones?</span>
                      </li>
                      <li>
                        <span className="hit-word">“quickly”</span>
                        <span>No date given</span>
                      </li>
                    </ul>
                    <div className="win-actions">
                      <span className="btn btn-primary btn-sm">
                        Analyse request <span className="kbd">Ctrl ↵</span>
                      </span>
                      <span className="note">Contact details are masked first</span>
                    </div>
                  </div>

                  <div className="screen">
                    <p className="bubble small">
                      Build a{' '}
                      <span className="w on" data-k="unclear">
                        modern
                        <svg viewBox="0 0 100 8" preserveAspectRatio="none">
                          <path
                            pathLength="1"
                            d="M0 4 Q 5 0 10 4 Q 15 8 20 4 Q 25 0 30 4 Q 35 8 40 4 Q 45 0 50 4 Q 55 8 60 4 Q 65 0 70 4 Q 75 8 80 4 Q 85 0 90 4 Q 95 8 100 4"
                          />
                        </svg>
                      </span>{' '}
                      <span className="w on" data-k="confirmed">
                        website
                        <svg viewBox="0 0 100 8" preserveAspectRatio="none">
                          <path pathLength="1" d="M0 4 L100 4" />
                        </svg>
                      </span>{' '}
                      <span className="w on" data-k="unclear">
                        quickly
                        <svg viewBox="0 0 100 8" preserveAspectRatio="none">
                          <path
                            pathLength="1"
                            d="M0 4 Q 5 0 10 4 Q 15 8 20 4 Q 25 0 30 4 Q 35 8 40 4 Q 45 0 50 4 Q 55 8 60 4 Q 65 0 70 4 Q 75 8 80 4 Q 85 0 90 4 Q 95 8 100 4"
                          />
                        </svg>
                      </span>
                    </p>
                    <div className="piles">
                      <div className="pile">
                        <div className="pile-head">
                          <span className="badge b-confirmed">
                            <svg viewBox="0 0 16 8">
                              <path d="M1 4h14" />
                            </svg>
                            Confirmed
                          </span>
                          <span className="count" data-n="1">
                            1
                          </span>
                        </div>
                        <ul>
                          <li>A website</li>
                        </ul>
                      </div>
                      <div className="pile">
                        <div className="pile-head">
                          <span className="badge b-unclear">
                            <svg viewBox="0 0 16 8">
                              <path d="M1 4q1.75-3.5 3.5 0t3.5 0 3.5 0 3.5 0" />
                            </svg>
                            Unclear
                          </span>
                          <span className="count" data-n="2">
                            2
                          </span>
                        </div>
                        <ul>
                          <li className="q">“modern”</li>
                          <li className="q">“quickly”</li>
                        </ul>
                      </div>
                      <div className="pile">
                        <div className="pile-head">
                          <span className="badge b-missing">
                            <svg viewBox="0 0 16 8">
                              <path d="M2 4h12" strokeDasharray="0 4" strokeWidth="2.6" />
                            </svg>
                            Missing
                          </span>
                          <span className="count" data-n="12">
                            12
                          </span>
                        </div>
                        <ul>
                          <li>Pages</li>
                          <li>Budget</li>
                          <li className="more">and 10 more</li>
                        </ul>
                      </div>
                    </div>
                    <p className="win-foot">
                      <svg width="12" height="12" viewBox="0 0 12 12">
                        <path
                          d="M2 6.5l2.6 2.5L10 3.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      Every confirmed point quotes the client, checked by code
                    </p>
                  </div>

                  <div className="screen">
                    <div className="brief-head">
                      <h3>Website brief</h3>
                      <span className="badge b-band">Not ready to quote</span>
                    </div>
                    <div className="quill-line">
                      <div className="hand-wrap">
                        <svg className="quill" viewBox="0 0 34 34">
                          <path
                            d="M30 3C20 4 12 10 8.5 20L7 26l2.2.8 2-5.6C20 19 27 12 30 3Z"
                            fill="currentColor"
                            opacity=".16"
                          />
                          <path
                            d="M30 3C20 4 12 10 8.5 20M7 26l-2 6M12.5 15.5l7.5-1.2M16.5 11.2l6.8-1.3M20.5 7.6l5.5-1.2"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                          />
                        </svg>
                        <span className="hand">7 questions to ask first</span>
                      </div>
                    </div>
                    <ol className="brief-qs">
                      <li>
                        By what date do you need it live?
                        <div className="opts">
                          <span>Within a week</span>
                          <span>Within two weeks</span>
                          <span>Within a month</span>
                        </div>
                      </li>
                      <li>
                        Which pages do you need?
                        <div className="opts">
                          <span>Just one page</span>
                          <span>3–5 pages</span>
                          <span>Not sure, suggest some</span>
                        </div>
                      </li>
                      <li>What budget range do you have in mind?</li>
                    </ol>
                    <div className="win-actions">
                      <span className="btn btn-primary btn-sm">Copy brief</span>
                      <span className="btn btn-secondary btn-sm">Share link</span>
                      <span className="btn btn-secondary btn-sm">PDF</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
