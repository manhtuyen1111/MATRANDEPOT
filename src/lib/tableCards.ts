// ============================================================================
// GẮN NHÃN CỘT CHO BẢNG → THẺ TRÊN ĐIỆN THOẠI (DEC-212): mỗi <td> của bảng .data-table nhận data-label = chữ tiêu đề
// cột tương ứng (hàng tiêu đề cuối của <thead>, tính cả colSpan). CSS ở src/index.css dùng nhãn này khi màn < 1024px.
// Theo dõi DOM (MutationObserver) nên bảng mới / trang mới tự có nhãn — không phải sửa từng màn.
// ============================================================================
export function labelTable(table: HTMLTableElement) {
  const head = table.tHead?.rows[table.tHead.rows.length - 1];
  if (!head) return;
  const labels: string[] = [];
  for (const th of Array.from(head.cells)) {
    const text = (th.textContent || '').replace(/\s+/g, ' ').trim();
    for (let i = 0; i < (th.colSpan || 1); i++) labels.push(text);
  }
  for (const body of Array.from(table.tBodies)) {
    for (const row of Array.from(body.rows)) {
      let col = 0;
      for (const td of Array.from(row.cells)) {
        const label = labels[col] ?? '';
        if (td.colSpan <= 1 && td.getAttribute('data-label') !== label) td.setAttribute('data-label', label);
        col += td.colSpan || 1;
      }
    }
  }
}

export function startTableCards(root: HTMLElement = document.body): () => void {
  let queued = false;
  const run = () => {
    queued = false;
    root.querySelectorAll<HTMLTableElement>('table.data-table').forEach(labelTable);
  };
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(run);
  };
  const obs = new MutationObserver(schedule);
  obs.observe(root, { childList: true, subtree: true });
  run();
  return () => obs.disconnect();
}
