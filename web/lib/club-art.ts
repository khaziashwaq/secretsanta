import { clubColors, type ClubColor, type PlannedPost } from "./club";
import { formatDay } from "./dates";

export type Shape = "post" | "story";
export const sizes: Record<Shape, { width: number; height: number; name: string }> = {
  post: { width: 1080, height: 1350, name: "Post" },
  story: { width: 1080, height: 1920, name: "Story" },
};

export type Art = {
  kind: PlannedPost["kind"];
  shape: Shape;
  color: ClubColor;
  club: string;
  box: string;
  item: string;
  price: string;
  closes: string;
  photo: ImageBitmap | null;
  font: string;
};

const PAPER = "#fffdf8";
const INK = "#22332a";
type Pen = CanvasRenderingContext2D;

/** Break text into lines that fit, cutting only words that are wider than a whole line. */
export function wrap(measure: (text: string) => number, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word;
    if (measure(longer) <= width) {
      line = longer;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const letter of word) {
      if (line && measure(line + letter) > width) {
        lines.push(line);
        line = "";
      }
      line += letter;
    }
  }
  return line ? [...lines, line] : lines;
}

type Block = { text: string; size: number; least?: number; weight?: number; rows: number; color: string; align?: CanvasTextAlign };

/** Writes text as large as fits in the rows allowed, and returns the height used. */
function write(pen: Pen, font: string, x: number, y: number, width: number, { text, size, least = 34, weight = 700, rows, color, align = "left" }: Block): number {
  let lines: string[] = [];
  let now = size;
  for (; now >= least; now -= 4) {
    pen.font = `${weight} ${now}px ${font}`;
    lines = wrap((part) => pen.measureText(part).width, text, width);
    if (lines.length <= rows) break;
  }
  now = Math.max(now, least);
  if (lines.length > rows) {
    lines = lines.slice(0, rows);
    lines[rows - 1] = `${lines[rows - 1].replace(/.$/u, "")}…`;
  }
  pen.fillStyle = color;
  pen.textAlign = align;
  pen.textBaseline = "alphabetic";
  const step = now * 1.08;
  const at = align === "center" ? x + width / 2 : x;
  lines.forEach((line, i) => pen.fillText(line, at, y + now * 0.82 + i * step));
  return lines.length * step;
}

function cover(pen: Pen, photo: ImageBitmap | null, x: number, y: number, width: number, height: number, empty: string) {
  if (!photo) {
    pen.fillStyle = empty;
    pen.fillRect(x, y, width, height);
    return;
  }
  const scale = Math.max(width / photo.width, height / photo.height);
  const [w, h] = [width / scale, height / scale];
  pen.drawImage(photo, (photo.width - w) / 2, (photo.height - h) / 2, w, h, x, y, width, height);
}

/** A postage stamp holding the photo: paper with holes bitten out of its edges. */
function stamp(pen: Pen, art: Art, x: number, y: number, width: number, height: number, tilt = 0) {
  const [hole, margin] = [13, 34];
  pen.save();
  pen.translate(x + width / 2, y + height / 2);
  pen.rotate((tilt * Math.PI) / 180);
  pen.translate(-width / 2, -height / 2);
  const shape = new Path2D();
  shape.rect(0, 0, width, height);
  // The corners belong to the top and bottom edges: a hole drawn twice would fill itself in again.
  const along = (length: number, corners: boolean, place: (at: number) => [number, number]) => {
    const count = Math.round(length / 42);
    for (let i = corners ? 0 : 1; i <= (corners ? count : count - 1); i++) {
      const [cx, cy] = place((length * i) / count);
      shape.moveTo(cx + hole, cy);
      shape.arc(cx, cy, hole, 0, Math.PI * 2);
    }
  };
  // Cut the holes with a clip, so whatever is behind the stamp shows through them.
  const clip = new Path2D();
  clip.rect(0, 0, width, height);
  along(width, true, (at) => [at, 0]);
  along(width, true, (at) => [at, height]);
  along(height, false, (at) => [0, at]);
  along(height, false, (at) => [width, at]);
  pen.clip(clip);
  pen.clip(shape, "evenodd");
  pen.fillStyle = PAPER;
  pen.fillRect(0, 0, width, height);
  cover(pen, art.photo, margin, margin, width - margin * 2, height - margin * 2, clubColors[art.color].soft);
  pen.restore();
}

function stripes(pen: Pen, width: number, y: number, height: number, color: string) {
  pen.save();
  pen.beginPath();
  pen.rect(0, y, width, height);
  pen.clip();
  pen.fillStyle = PAPER;
  pen.fillRect(0, y, width, height);
  for (let x = -height, i = 0; x < width + height; x += 62, i++) {
    pen.fillStyle = i % 2 ? "#c6a270" : color;
    pen.beginPath();
    pen.moveTo(x, y + height);
    pen.lineTo(x + 38, y + height);
    pen.lineTo(x + 38 + height, y);
    pen.lineTo(x + height, y);
    pen.fill();
  }
  pen.restore();
}

/** Draws one picture ready to share. Every photo in it is the owner's own. */
export function draw(pen: Pen, art: Art): void {
  const { width, height } = sizes[art.shape];
  const { deep, soft } = clubColors[art.color];
  const edge = 80;
  const inner = width - edge * 2;
  // Instagram covers the top and bottom of a story with its own buttons.
  const top = art.shape === "story" ? 250 : 0;
  const bottom = art.shape === "story" ? height - 250 : height;
  const text = (x: number, y: number, w: number, block: Block) => write(pen, art.font, x, y, w, block);
  pen.clearRect(0, 0, width, height);

  if (art.kind === "item") {
    pen.fillStyle = soft;
    pen.fillRect(0, 0, width, height);
    const size = bottom - top - 380;
    stamp(pen, art, edge, top + 80, inner, size);
    text(edge, top + 80 + size + 50, inner, { text: art.item, size: 88, rows: 2, color: deep });
    text(edge, bottom - 76, inner, { text: `${art.box}, ${art.club}`, size: 38, least: 30, weight: 500, rows: 1, color: INK });
    return;
  }

  if (art.kind === "closing_soon" || art.kind === "last_day") {
    pen.fillStyle = deep;
    pen.fillRect(0, 0, width, height);
    const last = art.kind === "last_day";
    const used = text(edge, top + 90, inner, { text: last ? "Last day" : "Three days left", size: last ? 230 : 190, rows: 2, color: PAPER });
    text(edge, top + 90 + used + 20, inner, { text: last ? "Orders close tonight" : `Orders close ${formatDay(art.closes)}`, size: 58, weight: 500, rows: 1, color: PAPER });
    const from = top + 90 + used + 140;
    const size = Math.min(bottom - from - 170, 720);
    stamp(pen, art, (width - size) / 2, from, size, size, -4);
    text(edge, bottom - 100, inner, { text: `${art.box}, ${art.club}`, size: 44, least: 30, weight: 600, rows: 1, color: PAPER, align: "center" });
    return;
  }

  if (art.kind === "posting") {
    pen.fillStyle = PAPER;
    pen.fillRect(0, 0, width, height);
    stripes(pen, width, 0, 56, deep);
    stripes(pen, width, height - 56, 56, deep);
    const size = 480;
    stamp(pen, art, width - edge - size, top + 130, size, size, 3);
    // A postmark: rings and wavy lines, as if it had just been through the machine.
    pen.strokeStyle = deep;
    pen.lineWidth = 7;
    for (const radius of [132, 104]) {
      pen.beginPath();
      pen.arc(edge + 180, top + 320, radius, 0, Math.PI * 2);
      pen.stroke();
    }
    for (let i = 0; i < 4; i++) {
      pen.beginPath();
      for (let x = 0; x <= 260; x += 6) pen.lineTo(edge + 315 + x, top + 262 + i * 38 + Math.sin(x / 22) * 9);
      pen.stroke();
    }
    text(edge + 90, top + 292, 180, { text: "Posted", size: 48, least: 24, rows: 1, color: deep, align: "center" });
    text(edge, top + 720, inner, { text: "On its way to you", size: 150, rows: 3, color: deep });
    text(edge, bottom - 170, inner, { text: `${art.box}, ${art.club}`, size: 46, least: 32, weight: 500, rows: 1, color: INK });
    return;
  }

  pen.fillStyle = "#fbf5e9";
  pen.fillRect(0, 0, width, height);
  stripes(pen, width, 0, 40, deep);
  text(edge, top + 76, inner, { text: art.club, size: 50, least: 32, weight: 600, rows: 1, color: INK });
  const size = bottom - top - 610;
  stamp(pen, art, edge, top + 160, inner, size);
  const used = text(edge, top + 160 + size + 50, inner, { text: art.box, size: 116, rows: 2, color: deep });
  text(edge, Math.min(top + 160 + size + 50 + used + 24, bottom - 90), inner, { text: `${art.price} a month. Order by ${formatDay(art.closes)}.`, size: 44, least: 30, weight: 500, rows: 1, color: INK });
}
