import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import sanFrancisco from "./assets/scrapbook/san-francisco-photo.webp";
import sanFranciscoSmall from "./assets/scrapbook/san-francisco-photo-320.webp";
import tokyo from "./assets/scrapbook/tokyo-photo.webp";
import tokyoSmall from "./assets/scrapbook/tokyo-photo-320.webp";
import buenosAires from "./assets/scrapbook/buenos-aires-photo.webp";
import buenosAiresSmall from "./assets/scrapbook/buenos-aires-photo-320.webp";
import "./landing.css";

// Unsplash License. San Francisco by Sam (1UkWgsyj5_g), Tokyo by Ayumi
// Kubo (Ig3DU3lgzgU), and Buenos Aires by Rikin Katyal (svnYytR6fz0).
const photos = [
  {
    city: "San Francisco",
    src: sanFrancisco,
    smallSrc: sanFranciscoSmall,
    alt: "Cable car tracks on a steep street",
  },
  {
    city: "Tokyo",
    src: tokyo,
    smallSrc: tokyoSmall,
    alt: "Neon signs lighting a Shibuya alley",
  },
  {
    city: "Buenos Aires",
    src: buenosAires,
    smallSrc: buenosAiresSmall,
    alt: "People gathering outside a colorful building in Caminito",
  },
];

export function Landing() {
  const [active, setActive] = useState(0);
  const gesture = useRef<{ x: number; y: number } | null>(null);

  function step(direction: number) {
    setActive(
      (current) => (current + direction + photos.length) % photos.length,
    );
  }

  return (
    <div className="scrapbook">
      <header className="scrapbook-header">
        <Link to="/" className="wordmark" aria-label="Atlas home">
          <span className="brand-mark" aria-hidden="true" />
          atlas
          <span className="wordmark-dot" aria-hidden="true" />
        </Link>
        <Button asChild variant="outline">
          <Link to="/sign-in">Log in</Link>
        </Button>
      </header>
      <main className="scrapbook-stage">
        <div className="scrapbook-gallery">
          <div
            className="scrapbook-photos"
            onPointerDown={(event) => {
              if (event.pointerType !== "touch" || !event.isPrimary) return;
              gesture.current = { x: event.clientX, y: event.clientY };
            }}
            onPointerCancel={() => {
              gesture.current = null;
            }}
            onPointerUp={(event) => {
              if (event.pointerType !== "touch" || !event.isPrimary) return;
              const start = gesture.current;
              gesture.current = null;
              if (!start) return;
              const dx = event.clientX - start.x;
              const dy = event.clientY - start.y;
              if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy))
                step(dx < 0 ? 1 : -1);
            }}
          >
            {photos.map(({ city, src, smallSrc, alt }, index) => (
              <figure
                className="scrapbook-photo"
                key={city}
                data-city={index}
                data-depth={(index - active + photos.length) % photos.length}
              >
                <img
                  src={src}
                  srcSet={`${smallSrc} 320w, ${src} 560w`}
                  sizes="(max-width: 900px) clamp(153px, calc(56vw - 18px), 264px), clamp(156px, 19.3vw, 309px)"
                  alt={alt}
                  fetchPriority={index === 0 ? "high" : "auto"}
                  decoding="async"
                  draggable={false}
                />
                <figcaption>{city}</figcaption>
              </figure>
            ))}
          </div>
          <div
            className="scrapbook-navigation"
            aria-label="City photos"
            role="group"
          >
            <Button
              variant="outline"
              type="button"
              aria-label="Previous city"
              onClick={() => step(-1)}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
            <span className="sr-only" role="status">
              {photos[active]?.city}
            </span>
            <span aria-hidden="true" className="scrapbook-dots">
              {photos.map(({ city }, index) => (
                <i key={city} data-active={index === active} />
              ))}
            </span>
            <Button
              variant="outline"
              type="button"
              aria-label="Next city"
              onClick={() => step(1)}
            >
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="scrapbook-extras" aria-hidden="true">
          <span className="scrapbook-ticket scrapbook-ticket-sf" />
          <span className="scrapbook-ticket scrapbook-ticket-tokyo" />
          <span className="scrapbook-ticket scrapbook-ticket-ba" />
          <span className="scrapbook-object scrapbook-object-sf" />
          <span className="scrapbook-object scrapbook-object-tokyo" />
          <span className="scrapbook-object scrapbook-object-ba" />
        </div>

        <section className="scrapbook-copy" aria-labelledby="scrapbook-title">
          <h1 id="scrapbook-title">
            Everything you wish you knew <em>before rotation.</em>
          </h1>
          <p>
            Find places, practical tips, and advice from Minerva students across
            rotation cities.
          </p>
          <div className="scrapbook-actions">
            <Button asChild>
              <Link to="/sign-up">
                Sign up <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Link to="/sign-in" className="text-link">
              Log in
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
