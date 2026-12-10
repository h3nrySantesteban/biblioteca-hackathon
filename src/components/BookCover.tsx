import { useState } from "react";
import type { Book } from "../types";

// Color estable por título, para las portadas generadas cuando no hay imagen.
function hueFromTitle(title: string): number {
  let h = 0;
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

interface Props {
  book: Book;
  onSelect: (book: Book) => void;
}

export function BookCover({ book, onSelect }: Props) {
  const [failed, setFailed] = useState(false);
  const showImage = book.cover && !failed;
  const hue = hueFromTitle(book.title);

  return (
    <button
      className="book"
      onClick={() => onSelect(book)}
      title={`${book.title} — ${book.authors.join(", ")}`}
      aria-label={`${book.title}, ${book.authors.join(", ")}`}
    >
      {showImage ? (
        <img
          src={book.cover}
          alt={`Portada de ${book.title}`}
          loading="lazy"
          onError={() => setFailed(true)}
          // Open Library devuelve un GIF de 1x1 cuando no tiene portada.
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth <= 1) setFailed(true);
          }}
        />
      ) : (
        <span
          className="book-fallback"
          style={{
            background: `linear-gradient(160deg, hsl(${hue} 45% 38%), hsl(${(hue + 40) % 360} 50% 22%))`,
          }}
        >
          <span className="fb-title">{book.title}</span>
          <span className="fb-author">{book.authors[0]}</span>
        </span>
      )}
      <span className="spine" aria-hidden="true" />
      {book.status === "quiero leer" && (
        <span className="wish-heart" role="img" aria-label="En tu lista de deseos">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
            />
          </svg>
        </span>
      )}
    </button>
  );
}
