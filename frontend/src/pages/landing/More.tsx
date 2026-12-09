import type { CSSProperties } from 'react';
import { Link } from 'react-router';

const FAQ: Array<[string, string]> = [
  [
    'Is it free?',
    'Yes. BriefReady is free to use, with no plans or limits beyond a fair-use rate limit on analyses.',
  ],
  [
    'Do I need an account?',
    'No. There is no sign-up. Open the app, paste a request, and your briefs are saved in your browser.',
  ],
  [
    'Where is my data stored?',
    'Your briefs, profile and the original message stay on your device. Only masked text is sent for analysis, and only if you create a share link is a copy of the brief stored, for 7 days.',
  ],
  [
    'Does it make things up?',
    "It's built not to. Every confirmed point quotes the client, and code checks each quote and number against the message. What isn't there becomes a question, never a guess.",
  ],
  [
    'What kinds of projects does it handle?',
    'Websites, apps, logos and branding, social media, online stores and more. Each type has its own list of decisions to check, and you can switch the type at any time.',
  ],
  [
    'Does it work with Hinglish?',
    'Yes. Mix Hindi and English, or write in Devanagari: quotes stay exactly as the client wrote them.',
  ],
  [
    'Can I use it on my phone?',
    'Yes. Every screen is designed for phones too, including importing a WhatsApp chat export.',
  ],
  [
    'What happens if the AI is down?',
    'Built-in rules still produce a brief straight away and say so. When the AI comes back, the full analysis replaces it.',
  ],
];

/** Privacy, FAQ and the final call to action, in the specimen's language (docs/05 §6, item 6). */
export function More() {
  return (
    <>
      <section className="privacy" id="privacy" aria-labelledby="privacy-title">
        <div className="wrap privacy-grid">
          <div className="privacy-copy">
            <h2 id="privacy-title" data-reveal="">
              Your client's words stay yours.
            </h2>
            <p data-reveal="" style={{ '--d': 1 } as CSSProperties}>
              No sign-up, no tracking. Phone numbers, emails and names are swapped for placeholders
              before anything leaves your device, and your briefs never do.
            </p>
            <Link className="privacy-link" to="/privacy" data-reveal="">
              Read the privacy policy →
            </Link>
          </div>
          <ol className="flow" data-reveal="" style={{ '--d': 1 } as CSSProperties}>
            <li className="flow-step">
              <span className="flow-where">On your device</span>
              <p className="flow-msg">
                Call me on <span className="flow-raw">98765 43210</span>
              </p>
              <p className="flow-note">The original message and its contact details stay here.</p>
            </li>
            <li className="flow-step is-sent">
              <span className="flow-where">Sent for analysis</span>
              <p className="flow-msg">
                Call me on <span className="flow-tok">[PHONE_1]</span>
              </p>
              <p className="flow-note">Only the masked text. Never stored on disk.</p>
            </li>
            <li className="flow-step">
              <span className="flow-where">Back on your device</span>
              <p className="flow-msg">Your brief</p>
              <p className="flow-note">Saved in your browser. Share it only if you choose to.</p>
            </li>
          </ol>
        </div>
        <ul className="wrap privacy-points" data-reveal="" style={{ '--d': 2 } as CSSProperties}>
          <li>No sign-up.</li>
          <li>Briefs stay on your device.</li>
          <li>Contact details are masked before analysis.</li>
        </ul>
      </section>

      <section className="faq" id="faq" aria-labelledby="faq-title">
        <div className="wrap faq-grid">
          <div>
            <h2 id="faq-title" data-reveal="">
              Questions, answered.
            </h2>
            <p data-reveal="" style={{ '--d': 1 } as CSSProperties}>
              Anything else? <Link to="/about">Get in touch</Link>.
            </p>
          </div>
          <div className="faq-list" data-reveal="" style={{ '--d': 1 } as CSSProperties}>
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                    <path
                      d="M4 6l4 4 4-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="final" aria-labelledby="final-title">
        <div className="wrap final-inner">
          <h2 id="final-title" data-reveal="">
            Your next client message is waiting.
          </h2>
          <div className="actions" data-reveal="" style={{ '--d': 1 } as CSSProperties}>
            <Link className="btn btn-light btn-lg" to="/app">
              Try BriefReady, free
            </Link>
            <Link className="final-link" to="/app/examples">
              Browse examples →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
