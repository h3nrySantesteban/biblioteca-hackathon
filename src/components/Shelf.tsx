import { useEffect, useRef, useState } from "react";
import type { Book } from "../types";
import { BookCover } from "./BookCover";

// Valores de respaldo; el tamaño real sale de --book-w y --book-gap en CSS (cambian en móvil).
const DEFAULT_BOOK_W = 128;
const DEFAULT_GAP = 18;

function chunk<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
  return rows;
}

interface Props {
  books: Book[];
  onSelect: (book: Book) => void;
}

export function Shelf({ books, onSelect }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [perRow, setPerRow] = useState(5);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const cs = getComputedStyle(el);
      const bookW = parseFloat(cs.getPropertyValue("--book-w")) || DEFAULT_BOOK_W;
      const gap = parseFloat(cs.getPropertyValue("--book-gap")) || DEFAULT_GAP;
      setPerRow(Math.max(1, Math.floor((el.clientWidth + gap) / (bookW + gap))));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Siempre se muestran al menos 3 estantes, aunque estén vacíos.
  const rows = chunk(books, perRow);
  while (rows.length < 3) rows.push([]);

  return (
    <div className="bookcase" ref={ref}>
      {rows.map((row, i) => (
        <div className="shelf" key={i}>
          <div className="shelf-books">
            {row.map((book) => (
              <BookCover key={book.id} book={book} onSelect={onSelect} />
            ))}
          </div>
          <div className="plank" />
        </div>
      ))}
    </div>
  );
}
