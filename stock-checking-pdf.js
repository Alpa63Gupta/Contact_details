async function buildStockCheckingPdf(report) {
  const width = 842;
  const height = 595;
  const margin = 30;
  const tableWidth = width - 2 * margin;
  const bottom = 552;
  const lineHeight = 12;
  const columns = [
    ["Item", 176], ["Category", 108], ["Software Stock", 86], ["Physical Stock", 84],
    ["Qty Difference", 81], ["Rate", 79], ["Stock Value", 84], ["Value Difference", 84],
  ];
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);

  function font(size, weight = 400) {
    ctx.font = `${weight} ${size}px Arial, "Nirmala UI", Mangal, sans-serif`;
  }

  function text(value, x, y, color, maxWidth, align = "left") {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, maxWidth);
  }

  function box(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  const pages = [[]];
  const tableStart = (page) => page === 0 ? 212 : 118;
  let y = tableStart(0);
  for (const [index, row] of report.rows.entries()) {
    const values = [
      row.item.name, row.item.category || "-", row.system, row.physical ?? "Not counted",
      row.quantityDiff, row.rate, row.stockValue, row.valueDiff,
    ];
    let lines = values.map((value, i) => {
      font(9.5, i === 0 ? 700 : 400);
      return wrapStockPdfText(ctx, value, columns[i][1] - 14);
    });
    let remaining = Math.max(...lines.map((cell) => cell.length));
    while (remaining > 0) {
      const room = bottom - y;
      const capacity = Math.floor((room - 10) / lineHeight);
      if (room < 24 || (remaining > capacity && pages.at(-1).length)) {
        pages.push([]);
        y = tableStart(pages.length - 1);
        continue;
      }
      const take = Math.min(remaining, capacity);
      const rowHeight = Math.max(24, take * lineHeight + 10);
      pages.at(-1).push({ row, index, y, rowHeight, lines: lines.map((cell) => cell.slice(0, take)) });
      lines = lines.map((cell) => cell.slice(take));
      remaining -= take;
      y += rowHeight;
    }
  }

  const images = [];
  for (const [pageIndex, rows] of pages.entries()) {
    box(0, 0, width, height, "#ffffff");
    box(0, 0, width, 87, "#14342e");
    box(0, 87, width, 3, "#54aa94");
    font(10, 700);
    text("RAMESH SWEETS", margin, 30, "#a8e6d4", 350);
    font(25, 700);
    text("Stock Checking Report", margin, 62, "#ffffff", 430);
    font(12, 700);
    text(report.outlet, width - margin, 37, "#ffffff", 315, "right");
    font(10);
    text(`Generated: ${report.generatedAt}`, width - margin, 59, "#d0e8e2", 315, "right");

    if (pageIndex === 0) {
      const tileWidth = (tableWidth - 3 * 8) / 4;
      for (const [i, [label, value]] of report.stats.entries()) {
        const x = margin + (i % 4) * (tileWidth + 8);
        const top = 102 + Math.floor(i / 4) * 45;
        box(x, top, tileWidth, 39, "#edf5f2");
        font(9, 700);
        text(label, x + 9, top + 13, "#415b54", tileWidth - 18);
        font(14, 700);
        text(value, x + 9, top + 31, "#153d33", tileWidth - 18);
      }
    }

    const tableY = tableStart(pageIndex);
    box(margin, tableY - 23, tableWidth, 23, "#daeae4");
    let x = margin;
    font(9, 700);
    for (const [index, [label, colWidth]] of columns.entries()) {
      const right = index >= 2;
      text(label, x + (right ? colWidth - 7 : 7), tableY - 8, "#193f35", colWidth - 14, right ? "right" : "left");
      x += colWidth;
    }

    for (const { row, index, y, rowHeight, lines } of rows) {
      box(margin, y, tableWidth, rowHeight, index % 2 ? "#f4f7f6" : "#ffffff");
      box(margin, y + rowHeight - 0.5, tableWidth, 0.5, "#dce6e2");
      let x = margin;
      for (const [column, cell] of lines.entries()) {
        const colWidth = columns[column][1];
        const right = column >= 2;
        const color = column === 3 && row.physical === null ? "#5a6865" :
          (column === 4 || column === 7) && row.quantity !== 0 ? row.quantity < 0 ? "#aa2621" : "#176342" : "#233933";
        font(9.5, column === 0 ? 700 : 400);
        cell.forEach((line, i) => text(line, x + (right ? colWidth - 7 : 7), y + 15 + i * lineHeight,
          color, colWidth - 14, right ? "right" : "left"));
        x += colWidth;
      }
    }
    font(10);
    if (!rows.length) text("No stock items available.", margin + 7, tableY + 20, "#49635b", tableWidth - 14);
    box(margin, 562, tableWidth, 0.5, "#cddcd7");
    text("Difference = physical stock minus software stock", margin, 578, "#49635b", 560);
    text(`Page ${pageIndex + 1} of ${pages.length}`, width - margin, 578, "#49635b", 180, "right");

    const image = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
    if (!image) throw new Error("Could not render the stock report page.");
    images.push(new Uint8Array(await image.arrayBuffer()));
  }

  return serializeStockPdf(images, width, height, canvas.width, canvas.height);
}

function wrapStockPdfText(ctx, value, width) {
  const lines = [];
  let line = "";
  function push() {
    if (line) lines.push(line);
    line = "";
  }
  for (const word of String(value ?? "").trim().split(/\s+/)) {
    if (ctx.measureText(line ? `${line} ${word}` : word).width <= width) {
      line = line ? `${line} ${word}` : word;
    } else {
      push();
      for (const character of word) {
        if (ctx.measureText(line + character).width > width) push();
        line += character;
      }
    }
  }
  push();
  return lines;
}

function serializeStockPdf(images, width, height, imageWidth, imageHeight) {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let bytes = 0;
  function write(value) {
    const data = typeof value === "string" ? encoder.encode(value) : value;
    chunks.push(data);
    bytes += data.length;
  }
  function object(id, ...parts) {
    offsets[id] = bytes;
    write(`${id} 0 obj\n`);
    parts.forEach(write);
    write("\nendobj\n");
  }

  // Each page embeds the browser-rendered text so the local fonts and currency glyphs are preserved.
  write("%PDF-1.4\n");
  write(new Uint8Array([37, 226, 227, 207, 211, 10]));
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${i * 3 + 3} 0 R`).join(" ")}] >>`);
  images.forEach((image, i) => {
    const id = i * 3 + 3;
    const paint = `q\n${width} 0 0 ${height} 0 0 cm\n/StockPage Do\nQ\n`;
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /StockPage ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    object(id + 1, `<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`, image, "\nendstream");
    object(id + 2, `<< /Length ${paint.length} >>\nstream\n${paint}endstream`);
  });
  const start = bytes;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  offsets.slice(1).forEach((offset) => write(`${String(offset).padStart(10, "0")} 00000 n \n`));
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(chunks, { type: "application/pdf" });
}
