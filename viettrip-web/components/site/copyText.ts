/** Sao chép chữ; trình duyệt chặn clipboard (trang http không phải localhost) → cách cũ */
export default async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = document.createElement('textarea');
    t.value = text;
    document.body.appendChild(t);
    t.select();
    document.execCommand('copy');
    t.remove();
  }
}
