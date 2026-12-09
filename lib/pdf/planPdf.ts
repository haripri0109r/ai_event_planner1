import { PDFDocument, PageSizes, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { ChecklistItem, PlanResponse } from "@/lib/schemas/plan";

const PAGE_WIDTH = PageSizes.A4[0]; // 595.28
const PAGE_HEIGHT = PageSizes.A4[1]; // 841.89
const MARGIN_X = 42;
const MARGIN_TOP = 46;
const MARGIN_BOTTOM = 52;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2; // 511.28

const BLACK = rgb(0.04, 0.04, 0.04);
const MUTED = rgb(0.25, 0.25, 0.27);
const LIGHT_BG = rgb(0.96, 0.96, 0.96);
const BORDER = rgb(0.82, 0.82, 0.84);

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function computeDurationMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if (
    sh === undefined ||
    sm === undefined ||
    eh === undefined ||
    em === undefined
  ) {
    return 0;
  }
  return Math.max(0, eh * 60 + em - (sh * 60 + sm));
}

function formatDuration(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60}h`;
  if (minutes > 60) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  return `${minutes}m`;
}

function getItemPriority(
  item: ChecklistItem,
  taskPriorities: Map<string, "high" | "medium" | "low">
): "High" | "Medium" | "Low" {
  const mapped = taskPriorities.get(item.stage);
  if (item.essential) return "High";
  if (mapped === "low") return "Low";
  return "Medium";
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number
): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [""];

  const lines: string[] = [];
  const words = cleaned.split(" ");
  let current = "";

  const pushLongWord = (word: string) => {
    let chunk = "";
    for (const ch of word) {
      const candidate = chunk + ch;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        chunk = candidate;
      } else {
        if (chunk) lines.push(chunk);
        chunk = ch;
      }
    }
    if (chunk) current = chunk;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      current = "";
    }

    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      current = word;
    } else {
      pushLongWord(word);
    }
  }

  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

export function buildPlanPdfFilename(result: PlanResponse): string {
  const rawName =
    result.input.eventType === "Other" && result.input.customEventName
      ? result.input.customEventName
      : result.input.eventType;
  const slug =
    rawName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "event-plan";
  return `${slug}-${result.input.date}.pdf`;
}

export async function buildPlanPdf(
  result: PlanResponse,
  fontBytes: Uint8Array | ArrayBuffer,
  generatedAt: Date = new Date()
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  const font = await pdfDoc.embedFont(fontBytes, { subset: true });

  let page: PDFPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN_TOP;

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < MARGIN_BOTTOM) {
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN_TOP;
    }
  };

  const drawTextLines = (
    lines: string[],
    x: number,
    startY: number,
    size: number,
    lineHeight: number,
    color = BLACK
  ) => {
    let cursorY = startY;
    for (const line of lines) {
      page.drawText(line, { x, y: cursorY, size, font, color });
      cursorY -= lineHeight;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(34);
    y -= 10;
    page.drawText(title, {
      x: MARGIN_X,
      y,
      size: 13,
      font,
      color: BLACK,
    });
    y -= 6;
    page.drawLine({
      start: { x: MARGIN_X, y },
      end: { x: MARGIN_X + CONTENT_WIDTH, y },
      thickness: 1,
      color: BLACK,
    });
    y -= 14;
  };

  // 1. Title block
  const eventLabel =
    result.input.eventType === "Other" && result.input.customEventName
      ? result.input.customEventName
      : result.input.eventType;
  const titleLines = wrapText(eventLabel, font, 18, CONTENT_WIDTH);
  ensureSpace(titleLines.length * 22 + 44);
  drawTextLines(titleLines, MARGIN_X, y, 18, 22, BLACK);
  y -= titleLines.length * 22;

  const generatedDate = generatedAt.toISOString().slice(0, 10);
  const metaLine = `Date: ${result.input.date}  |  Guests: ${result.input.guests.toLocaleString("en-IN")}  |  Budget: ${formatInr(result.input.budget)}  |  Venue: ${result.input.venue}  |  Generated: ${generatedDate}`;
  const metaLines = wrapText(metaLine, font, 9.5, CONTENT_WIDTH);
  drawTextLines(metaLines, MARGIN_X, y, 9.5, 13, MUTED);
  y -= metaLines.length * 13 + 6;

  page.drawLine({
    start: { x: MARGIN_X, y },
    end: { x: MARGIN_X + CONTENT_WIDTH, y },
    thickness: 1.2,
    color: BLACK,
  });
  y -= 12;

  // Helper for tables
  const drawTable = (
    columns: Array<{ header: string; width: number }>,
    rows: string[][],
    footerRow?: string
  ) => {
    const padX = 5;
    const padY = 5;
    const headerSize = 8.5;
    const cellSize = 8.5;
    const lineHeight = 11.5;

    const drawHeader = () => {
      ensureSpace(24);
      page.drawRectangle({
        x: MARGIN_X,
        y: y - 16,
        width: CONTENT_WIDTH,
        height: 18,
        color: LIGHT_BG,
        borderColor: BLACK,
        borderWidth: 0.75,
      });
      let cx = MARGIN_X;
      for (const col of columns) {
        page.drawText(col.header, {
          x: cx + padX,
          y: y - 11.5,
          size: headerSize,
          font,
          color: BLACK,
        });
        cx += col.width;
      }
      y -= 18;
    };

    drawHeader();

    for (const row of rows) {
      const wrappedCells = columns.map((col, idx) =>
        wrapText(row[idx] ?? "", font, cellSize, col.width - padX * 2)
      );
      const maxLines = Math.max(...wrappedCells.map((c) => c.length));
      const rowHeight = maxLines * lineHeight + padY * 2;

      if (y - rowHeight < MARGIN_BOTTOM) {
        page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        y = PAGE_HEIGHT - MARGIN_TOP;
        drawHeader();
      }

      page.drawRectangle({
        x: MARGIN_X,
        y: y - rowHeight,
        width: CONTENT_WIDTH,
        height: rowHeight,
        borderColor: BORDER,
        borderWidth: 0.5,
      });

      let cx = MARGIN_X;
      for (let i = 0; i < columns.length; i++) {
        const col = columns[i]!;
        const lines = wrappedCells[i]!;
        drawTextLines(
          lines,
          cx + padX,
          y - padY - cellSize + 1,
          cellSize,
          lineHeight,
          BLACK
        );
        cx += col.width;
      }
      y -= rowHeight;
    }

    if (footerRow) {
      const footerLines = wrapText(
        footerRow,
        font,
        9.5,
        CONTENT_WIDTH - padX * 2
      );
      const footerHeight = footerLines.length * 13 + padY * 2;
      ensureSpace(footerHeight);
      page.drawRectangle({
        x: MARGIN_X,
        y: y - footerHeight,
        width: CONTENT_WIDTH,
        height: footerHeight,
        color: LIGHT_BG,
        borderColor: BLACK,
        borderWidth: 0.75,
      });
      drawTextLines(
        footerLines,
        MARGIN_X + padX,
        y - padY - 9.5 + 1,
        9.5,
        13,
        BLACK
      );
      y -= footerHeight;
    }
    y -= 8;
  };

  // 2. Timeline table (sum widths = 511.28)
  drawSectionHeading("Timeline");
  drawTable(
    [
      { header: "Time", width: 82 },
      { header: "Activity", width: 205 },
      { header: "Duration", width: 52 },
      { header: "Location", width: 68 },
      { header: "Owner", width: 104.28 },
    ],
    result.plan.schedule.map((slot) => {
      const mins = computeDurationMinutes(slot.time_start, slot.time_end);
      return [
        `${slot.time_start}–${slot.time_end}`,
        slot.notes ? `${slot.title} — ${slot.notes}` : slot.title,
        formatDuration(mins),
        result.input.venue,
        slot.owner,
      ];
    })
  );

  // 3. Budget table
  drawSectionHeading("Budget Allocation");
  const totalAllocated = result.plan.budget_split.reduce(
    (sum, b) => sum + b.amount,
    0
  );
  drawTable(
    [
      { header: "Category", width: 120 },
      { header: "Amount", width: 92 },
      { header: "Share", width: 48 },
      { header: "Notes", width: 251.28 },
    ],
    result.plan.budget_split.map((row) => [
      row.category,
      formatInr(row.amount),
      `${row.percentage}%`,
      row.notes,
    ]),
    `Total allocated: ${formatInr(totalAllocated)} of ${formatInr(result.input.budget)}`
  );

  // 4. Checklist grouped by stage
  drawSectionHeading("Checklist");
  const taskPriorities = new Map<string, "high" | "medium" | "low">();
  for (const t of result.mastermind.tasks) {
    if (!taskPriorities.has(t.stage)) {
      taskPriorities.set(t.stage, t.priority);
    }
  }

  const checklistGroups = [
    {
      title: "Before Event",
      items: result.plan.checklist.filter(
        (c) => c.stage === "Pre-Event" || c.stage === "Setup"
      ),
    },
    {
      title: "Event Day",
      items: result.plan.checklist.filter((c) => c.stage === "During Event"),
    },
    {
      title: "After Event",
      items: result.plan.checklist.filter((c) => c.stage === "Post-Event"),
    },
  ];

  for (const group of checklistGroups) {
    ensureSpace(22);
    page.drawText(group.title, {
      x: MARGIN_X,
      y,
      size: 10.5,
      font,
      color: BLACK,
    });
    y -= 14;

    if (group.items.length === 0) {
      ensureSpace(14);
      page.drawText("No items in this stage.", {
        x: MARGIN_X + 10,
        y,
        size: 9,
        font,
        color: MUTED,
      });
      y -= 14;
      continue;
    }

    for (const item of group.items) {
      const priority = getItemPriority(item, taskPriorities);
      const lineText = `☐  ${item.item} [${priority} · ${item.owner}]`;
      const lines = wrapText(lineText, font, 9, CONTENT_WIDTH - 10);
      const needed = lines.length * 12 + 3;
      ensureSpace(needed);
      drawTextLines(lines, MARGIN_X + 8, y, 9, 12, BLACK);
      y -= needed;
    }
    y -= 4;
  }

  // 5. Risks and mitigations
  drawSectionHeading("Risks & Mitigations");
  for (const risk of result.audit.risks) {
    const rLines = wrapText(`• ${risk.risk}`, font, 9.5, CONTENT_WIDTH);
    const mLines = wrapText(
      `Mitigation: ${risk.mitigation}`,
      font,
      8.5,
      CONTENT_WIDTH - 12
    );
    const blockHeight = rLines.length * 12.5 + mLines.length * 11.5 + 6;
    ensureSpace(blockHeight);
    drawTextLines(rLines, MARGIN_X, y, 9.5, 12.5, BLACK);
    y -= rLines.length * 12.5;
    drawTextLines(mLines, MARGIN_X + 12, y, 8.5, 11.5, MUTED);
    y -= mLines.length * 11.5 + 6;
  }

  // 6. Footer on every page
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;
  for (let i = 0; i < totalPages; i++) {
    const p = pages[i]!;
    const footerY = 26;
    p.drawLine({
      start: { x: MARGIN_X, y: footerY + 12 },
      end: { x: MARGIN_X + CONTENT_WIDTH, y: footerY + 12 },
      thickness: 0.5,
      color: BORDER,
    });
    p.drawText("AI Event Planner", {
      x: MARGIN_X,
      y: footerY,
      size: 8.5,
      font,
      color: MUTED,
    });
    const pageLabel = `Page ${i + 1} of ${totalPages}`;
    const labelWidth = font.widthOfTextAtSize(pageLabel, 8.5);
    p.drawText(pageLabel, {
      x: MARGIN_X + CONTENT_WIDTH - labelWidth,
      y: footerY,
      size: 8.5,
      font,
      color: MUTED,
    });
  }

  return pdfDoc.save();
}
