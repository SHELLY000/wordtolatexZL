/* Retain Word placement dimensions that Mammoth does not carry into HTML. */
const GalleyTeXFloats = (() => {
  "use strict";
  const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const WP = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
  const imagePrefix = /^\uE000GTFIG(\d{1,6})\uE000/;
  const tablePrefix = /^\uE000GTTAB(\d{1,6})\uE000/;
  // acmart sigconf, 7 inches of text with a 2 pc column gap.
  const columnWidth = (7 - 24 / 72.27) / 2;
  const children = (node, ns, name) => [...node.children].filter(c => c.namespaceURI === ns && c.localName === name);

  function markDimensions(doc) {
    for (const element of doc.getElementsByTagNameNS(WP, "docPr")) {
      const extent = children(element.parentElement, WP, "extent")[0];
      const twips = Math.round(Number(extent?.getAttribute("cx")) / 635);
      if (!(twips > 0 && twips < 1000000)) continue;
      const alt = element.getAttribute("descr") || element.getAttribute("title") || "";
      element.setAttribute("descr", "\uE000GTFIG" + twips + "\uE000" + alt);
    }
    for (const table of doc.getElementsByTagNameNS(W, "tbl")) {
      const grid = children(table, W, "tblGrid")[0];
      const explicit = children(children(table, W, "tblPr")[0] || table, W, "tblW")[0];
      const width = explicit?.getAttributeNS(W, "type") === "dxa" ? Number(explicit.getAttributeNS(W, "w")) : 0;
      const gridWidth = grid ? children(grid, W, "gridCol").reduce((n, col) => n + Number(col.getAttributeNS(W, "w") || 0), 0) : 0;
      const twips = Math.round(width || gridWidth);
      const paragraph = [...table.getElementsByTagNameNS(W, "p")].find(p => {
        let parent = p.parentElement;
        while (parent && !(parent.namespaceURI === W && parent.localName === "tbl")) parent = parent.parentElement;
        return parent === table;
      });
      if (!(twips > 0 && twips < 1000000) || !paragraph) continue;
      const run = doc.createElementNS(W, "w:r");
      const text = doc.createElementNS(W, "w:t");
      text.textContent = "\uE000GTTAB" + twips + "\uE000";
      run.append(text);
      paragraph.insertBefore(run, [...paragraph.children].find(n => n.localName !== "pPr") || null);
    }
  }

  function readDimensions(root) {
    for (const img of root.querySelectorAll("img[alt]")) {
      const match = imagePrefix.exec(img.alt);
      if (!match) continue;
      img.dataset.placedWidth = match[1];
      img.alt = img.alt.slice(match[0].length);
    }
    const walker = root.ownerDocument.createTreeWalker(root, 4);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const match = tablePrefix.exec(node.data);
      if (!match) continue;
      const table = node.parentElement.closest("table");
      if (table) table.dataset.placedWidth = match[1];
      node.deleteData(0, match[0].length);
    }
  }

  function tableWidth(table) {
    let columns = 0, minimum = 0;
    // Examine direct rows only; nested tables remain inline in their cells.
    for (const row of table.rows) {
      let count = 0, width = 0;
      for (const cell of row.cells) {
        const span = Math.max(1, cell.colSpan);
        count += span;
        const words = cell.textContent.trim().split(/\s+/);
        const longest = words.reduce((n, token) => Math.max(n, Math.min(22, token.length)), 0);
        const length = Math.min(32, cell.textContent.trim().length);
        width += Math.max(0.45 * span, 0.15 * span + Math.max(longest * 0.061, length * 0.023));
      }
      columns = Math.max(columns, count);
      minimum = Math.max(minimum, width);
    }
    const placed = Number(table.dataset.placedWidth) / 1440;
    return columns >= 4 ? Math.max(minimum, placed || 0) : minimum;
  }

  function spanWidth(node, format, ignoreOverride = false) {
    if (format !== "sigconf") return false;
    if (!ignoreOverride && node.dataset.span === "wide") return true;
    if (!ignoreOverride && node.dataset.span === "column") return false;
    if (node.tagName === "TABLE") return isLongTable(node) || tableWidth(node) > columnWidth;
    const inches = Number(node.dataset.placedWidth) / 1440;
    const width = Number(node.dataset.w), height = Number(node.dataset.h);
    return inches > 0 ? inches > columnWidth + 0.06 : width >= 480 && height > 0 && width / height >= 2;
  }

  const isLongTable = node => node.tagName === "TABLE" && node.rows.length > 18;
  return { markDimensions, readDimensions, spanWidth, isLongTable };
})();
