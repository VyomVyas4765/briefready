import type { CSSProperties } from 'react';
import { Link } from 'react-router';

/** "There's a check for that.": 11 deep-colour feature cards in a carousel with category tabs. Markup ported from the approved specimen (docs/05); motion lives in ./motion.ts. */
export function Features() {
  return (
    <>
      <section className="features" id="features" data-tone="deep" aria-labelledby="features-title">
        <div className="wrap features-head">
          <div>
            <h2 id="features-title" data-reveal="">
              There's a check for that.
            </h2>
            <p data-reveal="" style={{ '--d': 1 } as CSSProperties}>
              Each one looks for a different kind of gap, and shows you the client's own words as
              evidence.
            </p>
          </div>
          <div
            className="cat-tabs"
            role="tablist"
            aria-label="Feature groups"
            data-reveal=""
            style={{ '--d': 2 } as CSSProperties}
          >
            <button role="tab" aria-selected="true" data-cat="review">
              Review
            </button>
            <button role="tab" aria-selected="false" data-cat="brief">
              Brief
            </button>
            <button role="tab" aria-selected="false" data-cat="share">
              Share
            </button>
            <button role="tab" aria-selected="false" data-cat="privacy">
              Privacy
            </button>
          </div>
        </div>
        <div className="track" id="track" data-reveal="" style={{ '--d': 2 } as CSSProperties}>
          <article
            className="fcard "
            data-cat="review"
            style={
              {
                '--c-base': '#155c3b',
                '--c-glow': '#3dba7a',
                '--c-tint': '#e5f2ea',
              } as CSSProperties
            }
          >
            <div className="fcard-top">
              <span className="ficon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M4 5h16v10H9l-5 4z" />
                  <path d="M8.5 10l2.2 2.2 4.6-4.6" />
                </svg>
              </span>
              <h3>Quotes, checked</h3>
              <Link
                to="/app/review/sample-bakery-hinglish"
                className="fgo"
                aria-label="Quotes, checked: try it on a sample"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.5L10.5 8 6 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
            <p className="fdesc">
              Every confirmed point carries the client's exact words. Code finds them in the
              message; the AI never gets the last word.
            </p>
            <div className="fvis" aria-hidden="true">
              <div className="mini">
                <p className="mini-label">Confirmed point</p>
                <p className="mini-stmt">Online ordering</p>
                <p className="mini-quote">
                  <span>“jisme menu dikhe aur log online order kar sakein”</span>
                  <i className="scanbar"></i>
                </p>
                <p className="mini-ok">
                  <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true">
                    <path
                      d="M2 6.5l2.6 2.5L10 3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Found in the message, word for word
                </p>
              </div>
            </div>
          </article>
          <article
            className="fcard "
            data-cat="review"
            style={
              {
                '--c-base': '#6b3f07',
                '--c-glow': '#f0a23a',
                '--c-tint': '#f7eedf',
              } as CSSProperties
            }
          >
            <div className="fcard-top">
              <span className="ficon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M3 12h6" />
                  <path d="M9 12c3 0 4-5 7-5h5M9 12h12M9 12c3 0 4 5 7 5h5" />
                </svg>
              </span>
              <h3>Four readers</h3>
              <Link
                to="/app/review/sample-modern-website"
                className="fgo"
                aria-label="Four readers: try it on a sample"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.5L10.5 8 6 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
            <p className="fdesc">
              Vague words go to four independent readers. When they read it differently, it is
              marked Unclear.
            </p>
            <div className="fvis" aria-hidden="true">
              <p className="vr-word">“modern”</p>
              <ul className="vr-list">
                <li>
                  <span>A clean, minimal look</span>
                  <span className="meter">
                    <i className="on"></i>
                    <i className="on"></i>
                    <i></i>
                    <i></i>
                  </span>
                </li>
                <li>
                  <span>The latest technology</span>
                  <span className="meter">
                    <i className="on"></i>
                    <i></i>
                    <i></i>
                    <i></i>
                  </span>
                </li>
                <li>
                  <span>Works well on phones</span>
                  <span className="meter">
                    <i className="on"></i>
                    <i></i>
                    <i></i>
                    <i></i>
                  </span>
                </li>
              </ul>
              <p className="vr-foot">3 readings from 4 readers, so it's Unclear</p>
            </div>
          </article>
          <article
            className="fcard "
            data-cat="review"
            style={
              {
                '--c-base': '#7a2233',
                '--c-glow': '#e9607a',
                '--c-tint': '#f8e6e9',
              } as CSSProperties
            }
          >
            <div className="fcard-top">
              <span className="ficon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="8" strokeDasharray="3 3" />
                  <path d="M12 8.5v4.5M12 16v.01" />
                </svg>
              </span>
              <h3>Missing decisions</h3>
              <Link
                to="/app/review/sample-modern-website"
                className="fgo"
                aria-label="Missing decisions: try it on a sample"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.5L10.5 8 6 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
            <p className="fdesc">
              Each kind of project has its own list of decisions. Whatever the message skips becomes
              a question.
            </p>
            <div className="fvis" aria-hidden="true">
              <ul className="slots">
                <li>
                  <svg className="g ok" viewBox="0 0 20 20">
                    <circle cx="10" cy="10" r="8" />
                    <path d="M6.5 10.2l2.4 2.3 4.6-4.8" />
                  </svg>
                  Website<span className="st">Confirmed</span>
                </li>
                <li>
                  <svg className="g un" viewBox="0 0 20 20">
                    <circle cx="10" cy="10" r="8" />
                    <path className="half" d="M10 2a8 8 0 0 1 0 16z" />
                  </svg>
                  Deadline<span className="st">Unclear</span>
                </li>
                <li>
                  <svg className="g mi" viewBox="0 0 20 20">
                    <circle cx="10" cy="10" r="8" />
                  </svg>
                  Pages<span className="st">Missing</span>
                </li>
                <li>
                  <svg className="g mi" viewBox="0 0 20 20">
                    <circle cx="10" cy="10" r="8" />
                  </svg>
                  Budget<span className="st">Missing</span>
                </li>
                <li>
                  <svg className="g mi" viewBox="0 0 20 20">
                    <circle cx="10" cy="10" r="8" />
                  </svg>
                  Who approves<span className="st">Missing</span>
                </li>
              </ul>
            </div>
          </article>
          <article
            className="fcard is-lang"
            data-cat="review"
            style={
              {
                '--c-base': '#124a78',
                '--c-glow': '#47a3ea',
                '--c-tint': '#e4eff9',
              } as CSSProperties
            }
          >
            <div className="fcard-top">
              <span className="ficon" aria-hidden="true">
                <span className="ficon-text">अ</span>
              </span>
              <h3>Hinglish and Devanagari</h3>
              <Link
                to="/app/review/sample-bakery-hinglish"
                className="fgo"
                aria-label="Hinglish and Devanagari: try it on a sample"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.5L10.5 8 6 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
            <p className="fdesc">
              Mix Hindi and English, or write in Devanagari. Quotes stay exactly as the client wrote
              them.
            </p>
            <div className="fvis" aria-hidden="true">
              <div className="lang-mask">
                <ul className="lang">
                  <li>
                    <span className="ph">Diwali se pehle</span>
                    <span className="tg">deadline · unclear</span>
                  </li>
                  <li>
                    <span className="ph">दिवाली से पहले</span>
                    <span className="tg">deadline · unclear</span>
                  </li>
                  <li>
                    <span className="ph">budget zyada nahi</span>
                    <span className="tg">budget · unclear</span>
                  </li>
                  <li>
                    <span className="ph">kuch Zomato jaisa</span>
                    <span className="tg">like X · unclear</span>
                  </li>
                  <li>
                    <span className="ph">ek simple website</span>
                    <span className="tg">pages · unclear</span>
                  </li>
                  <li>
                    <span className="ph">बजट ₹15,000 तक</span>
                    <span className="tg">budget · confirmed</span>
                  </li>
                  <li>
                    <span className="ph">Photos main bhej dunga</span>
                    <span className="tg">photos · confirmed</span>
                  </li>
                  <li>
                    <span className="ph">Diwali se pehle</span>
                    <span className="tg">deadline · unclear</span>
                  </li>
                  <li>
                    <span className="ph">दिवाली से पहले</span>
                    <span className="tg">deadline · unclear</span>
                  </li>
                  <li>
                    <span className="ph">budget zyada nahi</span>
                    <span className="tg">budget · unclear</span>
                  </li>
                  <li>
                    <span className="ph">kuch Zomato jaisa</span>
                    <span className="tg">like X · unclear</span>
                  </li>
                  <li>
                    <span className="ph">ek simple website</span>
                    <span className="tg">pages · unclear</span>
                  </li>
                  <li>
                    <span className="ph">बजट ₹15,000 तक</span>
                    <span className="tg">budget · confirmed</span>
                  </li>
                  <li>
                    <span className="ph">Photos main bhej dunga</span>
                    <span className="tg">photos · confirmed</span>
                  </li>
                </ul>
              </div>
            </div>
          </article>
          <article
            className="fcard "
            data-cat="brief"
            style={
              {
                '--c-base': '#1e3aa8',
                '--c-glow': '#6684ff',
                '--c-tint': '#e8ecfb',
              } as CSSProperties
            }
          >
            <div className="fcard-top">
              <span className="ficon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M4 5h16v10H9l-5 4z" />
                  <path d="M10 8.6a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9v.4M12 13.8v.01" />
                </svg>
              </span>
              <h3>Seven questions, ranked</h3>
              <Link
                to="/app/review/sample-modern-website"
                className="fgo"
                aria-label="Seven questions, ranked: try it on a sample"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.5L10.5 8 6 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
            <p className="fdesc">
              Never more than seven, ordered by how much each answer changes the work, with options
              the client can tap.
            </p>
            <div className="fvis" aria-hidden="true">
              <div className="mini qmini">
                <p className="qn">
                  <b>1</b>By what date do you need it live?
                </p>
                <div className="qchips">
                  <span>Within a week</span>
                  <span className="pick">Within a month</span>
                  <span>No fixed date</span>
                </div>
                <p className="qn dim">
                  <b>2</b>Which pages do you need?
                </p>
                <p className="qn dim">
                  <b>3</b>What budget range do you have in mind?
                </p>
                <p className="qmore">and 4 more, ranked by impact</p>
              </div>
            </div>
          </article>
          <article
            className="fcard "
            data-cat="brief"
            style={
              {
                '--c-base': '#263041',
                '--c-glow': '#8190aa',
                '--c-tint': '#eceef2',
              } as CSSProperties
            }
          >
            <div className="fcard-top">
              <span className="ficon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M4.5 16a8 8 0 1 1 15 0" />
                  <path d="M12 15l3.5-4" />
                </svg>
              </span>
              <h3>Readiness score</h3>
              <Link
                to="/app/brief/sample-modern-website"
                className="fgo"
                aria-label="Readiness score: try it on a sample"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.5L10.5 8 6 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
            <p className="fdesc">
              A score out of 100, and the answers that would raise it the most.
            </p>
            <div className="fvis" aria-hidden="true">
              <div
                className="v-ready"
                id="ready-card"
                style={{ '--v': 34, '--rc': '#e9607a' } as CSSProperties}
              >
                <div className="rg">
                  <svg viewBox="0 0 120 120">
                    <circle className="rt" cx="60" cy="60" r="50" />
                    <circle className="rf" cx="60" cy="60" r="50" pathLength="100" />
                  </svg>
                  <span className="rnum">34</span>
                </div>
                <p className="rband">Not ready to quote</p>
                <p className="rdrv">+9 if they answer: Which pages do you need?</p>
              </div>
            </div>
          </article>
          <article
            className="fcard "
            data-cat="brief"
            style={
              {
                '--c-base': '#1a1d26',
                '--c-glow': '#4e5a75',
                '--c-tint': '#eeede8',
              } as CSSProperties
            }
          >
            <div className="fcard-top">
              <span className="ficon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <rect x="3" y="7" width="18" height="11" rx="2" />
                  <path d="M7 11h.01M11 11h.01M15 11h.01M8 14.5h8" />
                </svg>
              </span>
              <h3>Keyboard first</h3>
              <Link to="/app" className="fgo" aria-label="Keyboard first: try it on a sample">
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.5L10.5 8 6 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
            <p className="fdesc">
              Paste, analyse and switch between piles without reaching for the mouse.
            </p>
            <div className="fvis" aria-hidden="true">
              <div className="v-keys">
                <div className="krow">
                  <kbd className="key k1">1</kbd>
                  <kbd className="key k2">2</kbd>
                  <kbd className="key k3">3</kbd>
                </div>
                <div className="krow">
                  <kbd className="key kw kc">Ctrl</kbd>
                  <kbd className="key kw ke">Enter</kbd>
                </div>
                <p className="kcap">Ctrl + Enter to analyse · 1, 2, 3 to switch piles</p>
              </div>
            </div>
          </article>
          <article
            className="fcard "
            data-cat="share"
            style={
              {
                '--c-base': '#0b4f4d',
                '--c-glow': '#2bb3a6',
                '--c-tint': '#e2f2f0',
              } as CSSProperties
            }
          >
            <div className="fcard-top">
              <span className="ficon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M4 6h11v7H8l-4 3z" />
                  <path d="M15 10h5v7l-3-2h-6v-2" />
                </svg>
              </span>
              <h3>WhatsApp chats</h3>
              <Link
                to="/app/review/sample-chat-sweet-shop"
                className="fgo"
                aria-label="WhatsApp chats: try it on a sample"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.5L10.5 8 6 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
            <p className="fdesc">
              Import an exported chat and pick who the client is. Only their words can confirm a
              point.
            </p>
            <div className="fvis" aria-hidden="true">
              <div className="chat">
                <p className="bub in">
                  Hi bhaiya, bakery ke liye website chahiye<time>10:42</time>
                </p>
                <p className="bub out">
                  Sure. Kitne pages chahiye?<time>10:44</time>
                </p>
                <p className="bub in">
                  Simple sa, Zomato jaisa<time>10:45</time>
                </p>
              </div>
              <div className="picker">
                <p className="pk-t">Who is the client?</p>
                <p className="pk sel">
                  <i></i>[NAME_1]<span>12 messages</span>
                </p>
                <p className="pk">
                  <i></i>You<span>9 messages</span>
                </p>
              </div>
            </div>
          </article>
          <article
            className="fcard paperish"
            data-cat="share"
            style={
              {
                '--c-base': '#ece7db',
                '--c-glow': '#ffffff',
                '--c-tint': '#f4f1ea',
              } as CSSProperties
            }
          >
            <div className="fcard-top">
              <span className="ficon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M7 3h7l5 5v13H7z" />
                  <path d="M14 3v5h5M10 13h6M10 17h4" />
                </svg>
              </span>
              <h3>Client-ready PDF</h3>
              <Link
                to="/app/brief/sample-modern-website"
                className="fgo"
                aria-label="Client-ready PDF: try it on a sample"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.5L10.5 8 6 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
            <p className="fdesc">A clean brief with your name on it, ready to send as it is.</p>
            <div className="fvis" aria-hidden="true">
              <div className="page">
                <p className="pt">Website brief</p>
                <p className="pm">Prepared by Riya Sharma · 8 Dec 2026</p>
                <span className="badge b-band">Not ready to quote</span>
                <p className="ph">Confirmed requirements</p>
                <p className="pl">A website · “Build a modern website quickly”</p>
                <p className="ph">Questions for the client</p>
                <ol>
                  <li>By what date do you need it live?</li>
                  <li>Which pages do you need?</li>
                  <li>What budget range do you have in mind?</li>
                </ol>
                <p className="pf">
                  <span>Prepared with BriefReady</span>
                  <span>1 of 2</span>
                </p>
              </div>
            </div>
          </article>
          <article
            className="fcard "
            data-cat="privacy"
            style={
              {
                '--c-base': '#0c1229',
                '--c-glow': '#2e55e6',
                '--c-tint': '#e9ecf6',
              } as CSSProperties
            }
          >
            <div className="fcard-top">
              <span className="ficon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
                  <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
                </svg>
              </span>
              <h3>Masked on your device</h3>
              <Link
                to="/app"
                className="fgo"
                aria-label="Masked on your device: try it on a sample"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.5L10.5 8 6 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
            <p className="fdesc">
              Phone numbers, emails and names are swapped for placeholders before anything leaves
              your device.
            </p>
            <div className="fvis" aria-hidden="true">
              <div className="mini mask-demo">
                <p>
                  Call me on{' '}
                  <span className="swap">
                    <span className="raw">98765 43210</span>
                    <span className="tok">[PHONE_1]</span>
                  </span>
                </p>
                <p>
                  or mail{' '}
                  <span className="swap">
                    <span className="raw">priya.bakes@gmail.com</span>
                    <span className="tok">[EMAIL_1]</span>
                  </span>
                </p>
                <p className="mnote">
                  <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true">
                    <path
                      d="M2 6.5l2.6 2.5L10 3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Only the masked text is sent for analysis
                </p>
              </div>
            </div>
          </article>
          <article
            className="fcard "
            data-cat="privacy"
            style={
              {
                '--c-base': '#2c3127',
                '--c-glow': '#8fa36b',
                '--c-tint': '#eef0e8',
              } as CSSProperties
            }
          >
            <div className="fcard-top">
              <span className="ficon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M13 3L5 14h6l-1 7 8-11h-6z" />
                </svg>
              </span>
              <h3>Never stuck</h3>
              <Link to="/app" className="fgo" aria-label="Never stuck: try it on a sample">
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.5L10.5 8 6 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </div>
            <p className="fdesc">
              If the AI is slow or down, built-in rules still give you a brief, and say so.
            </p>
            <div className="fvis" aria-hidden="true">
              <div className="mini">
                <p className="qs-row">
                  <i className="dot off"></i>AI<span>Not reachable</span>
                </p>
                <p className="qs-row">
                  <i className="dot on"></i>Quick mode<span>Built-in rules</span>
                </p>
                <p className="qs-brief">Brief ready: 1 confirmed · 2 unclear · 12 missing</p>
              </div>
            </div>
          </article>
        </div>
        <div className="wrap track-foot">
          <Link to="/app/examples" className="more-link">
            Try it on a sample →
          </Link>
          <div className="track-nav">
            <button className="key-btn" data-dir="-1" aria-label="Previous cards">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M10 3.5L5.5 8 10 12.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button className="key-btn" data-dir="1" aria-label="Next cards">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M6 3.5L10.5 8 6 12.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
