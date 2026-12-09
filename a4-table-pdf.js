(function () {
  const pageWidth = 794;
  const pageHeight = 1123;
  const scale = 2.5;
  const margin = 48;
  const tableWidth = pageWidth - margin * 2;
  const tableBottom = 1049;
  const lineHeight = 14;
  const ink = "#171717";
  const muted = "#3b3b3b";
  const border = "#a9a9a9";
  const gray = "#f0f0f0";

  function paginate(ctx, sections) {
    const pages = [[]];
    let y = 221;
    const minRowHeight = 25;
    const headerHeight = 57;
    const nextPageTop = 149;
    const freshRoom = tableBottom - nextPageTop - headerHeight;
    const rowHeight = (lines) => Math.max(minRowHeight, lines * lineHeight + 10);
    const countLines = (lines) => Math.max(1, ...lines.map((cell) => cell.length));
    const advance = () => { pages.push([]); y = nextPageTop; };
    const add = (command) => pages.at(-1).push({ y, ...command });
    for (const [index, section] of sections.entries()) {
      const totalWidth = section.columns.reduce((sum, col) => sum + col[1], 0);
      const columns = section.columns.map(([label, width, numeric]) => ({ label, width: width * tableWidth / totalWidth, numeric }));
      const header = (continued) => {
        add({ type: "section", index, title: section.title, note: continued ? "Continued" : section.note, columns });
        y += headerHeight;
      };
      const rows = section.rows.length ? section.rows : [[section.empty || "No entries in this period."]];
      const measured = [...rows, ...(section.total ? [section.total] : [])].map((row, rowIndex) => {
        const total = Boolean(section.total && rowIndex === rows.length);
        const empty = !section.rows.length && !total;
        const rowColumns = empty ? [{ width: tableWidth }] : columns;
        setFont(ctx, 12, total ? 700 : 400);
        const lines = rowColumns.map(({ width }, i) => wrapStockPdfText(ctx, row[i], width - 14));
        return { total, rowColumns, lines };
      });
      if (tableBottom - y < headerHeight + Math.min(freshRoom, rowHeight(countLines(measured[0].lines)))) advance();
      header(false);
      for (const { total, rowColumns, lines: measuredLines } of measured) {
        let lines = measuredLines;
        let count = countLines(lines);
        while (count > 0) {
          const room = tableBottom - y;
          const capacity = Math.floor((room - 10) / lineHeight);
          if (room < minRowHeight || (count > capacity && rowHeight(count) <= freshRoom)) {
            advance();
            header(true);
            continue;
          }
          const take = Math.min(count, capacity);
          const height = rowHeight(take);
          add({ type: "row", height, columns: rowColumns, total, lines: lines.map((cell) => cell.slice(0, take)) });
          lines = lines.map((cell) => cell.slice(take));
          count -= take;
          y += height;
        }
      }
      y += 16;
    }
    return pages;
  }

  function setFont(ctx, size, weight = 400) {
    ctx.font = `${weight} ${size}px Arial, "Nirmala UI", Mangal, sans-serif`;
  }

  async function buildA4TableReport({ title, subtitle, date, dateCaption, stats, sections, footer = "" }) {
    const canvas = document.createElement("canvas");
    canvas.width = pageWidth * scale;
    canvas.height = Math.floor(pageHeight * scale);
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.scale(canvas.width / pageWidth, canvas.height / pageHeight);
    const pages = paginate(ctx, sections);
    const images = [];
    const box = (x, y, width, height, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, width, height);
    };
    const draw = (value, x, y, { size = 12, weight = 400, color = ink, right = false, width } = {}) => {
      setFont(ctx, size, weight);
      ctx.fillStyle = color;
      ctx.textAlign = right ? "right" : "left";
      if (width === undefined) ctx.fillText(String(value ?? ""), x, y);
      else ctx.fillText(String(value ?? ""), x, y, width);
    };
    const rule = (y, color = border, weight = 0.8) => box(margin, y, tableWidth, weight, color);
    const frame = (x, y, width, height) => {
      ctx.strokeStyle = border;
      ctx.lineWidth = 0.8;
      ctx.strokeRect(x, y, width, height);
    };

    for (const [index, commands] of pages.entries()) {
      box(0, 0, pageWidth, pageHeight, "#ffffff");
      rule(43, ink, 2);
      draw("RAMESH SWEETS", margin, 65, { size: 12, weight: 700 });
      draw(title, margin, 100, { size: 32, weight: 700, width: 458 });
      draw(subtitle, margin, 120, { color: muted, width: 458 });
      draw(date, pageWidth - margin, 99, { weight: 700, size: 14, right: true, width: 230 });
      draw(dateCaption, pageWidth - margin, 119, { right: true, color: muted });
      rule(132, ink, 2);

      if (!index && stats.length) {
        const width = tableWidth / stats.length;
        for (const [i, [label, value]] of stats.entries()) {
          const x = margin + i * width;
          frame(x, 149, width, 55);
          draw(label, x + 12, 167, { size: 10, weight: 700, color: muted, width: width - 24 });
          draw(value, x + 12, 192, { size: 21, weight: 700, width: width - 24 });
        }
      }

      for (const command of commands) {
        const { y, columns } = command;
        if (command.type === "section") {
          frame(margin, y + 1, 25, 19);
          draw(String(command.index + 1).padStart(2, "0"), margin + 6, y + 15, { size: 10, weight: 700 });
          draw(command.title.toUpperCase(), margin + 35, y + 15, { size: 14, weight: 700 });
          draw(command.note, pageWidth - margin, y + 15, { size: 10.5, color: muted, right: true, width: 310 });
          box(margin, y + 34, tableWidth, 23, gray);
          let x = margin;
          for (const col of columns) {
            frame(x, y + 34, col.width, 23);
            draw(col.label, x + (col.numeric ? col.width - 7 : 7), y + 49,
              { size: 10.5, weight: 700, right: col.numeric, width: col.width - 14 });
            x += col.width;
          }
        } else {
          if (command.total) box(margin, y, tableWidth, command.height, gray);
          let x = margin;
          for (const [i, col] of columns.entries()) {
            frame(x, y, col.width, command.height);
            command.lines[i].forEach((line, j) => draw(line, x + (col.numeric ? col.width - 7 : 7), y + 16 + j * lineHeight,
              { weight: command.total ? 700 : 400, right: col.numeric }));
            x += col.width;
          }
        }
      }
      rule(1070, ink);
      draw(footer, margin, 1087, { size: 10, color: muted, width: 540 });
      draw(`A4 Portrait | Page ${index + 1} of ${pages.length}`, pageWidth - margin, 1087, { size: 10, right: true });
      const image = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.94));
      if (!image) throw new Error("Could not render the PDF page.");
      images.push(new Uint8Array(await image.arrayBuffer()));
    }
    return { images, pdf: serializeStockPdf(images, 210 * 72 / 25.4, 297 * 72 / 25.4, canvas.width, canvas.height) };
  }

  window.buildA4TableReport = buildA4TableReport;
})();
