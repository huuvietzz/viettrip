'use client';
/**
 * Trợ lý AI VietTrip — nút tròn góc dưới bên phải (thay assets/js/chatbot.js)
 *
 *   POST /api/public/chatbot  body { message, history: [{ role, content }] }
 *   → data { reply, tours?: [{ tourId, tourName, basePrice, thumbnailUrl }], suggestions?: string[] }
 *
 * Lưu cuộc trò chuyện THEO TÀI KHOẢN trong localStorage ("viettrip.chat.user:<id>" / "viettrip.chat.guest"),
 * im lặng quá 1 ngày thì tự xoá; đổi tài khoản thì xoá chat của tài khoản khác.
 */

import Link from 'next/link';
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useCurrentUser, type SiteUser } from '@/lib/userAuth';
import { fmtMoney } from '@/lib/format';

interface Msg {
  role: 'user' | 'assistant';
  content: string;
  tours?: { tourId: number; tourName: string; basePrice: number; thumbnailUrl?: string }[];
  suggestions?: string[];
}

const API_URL = '/api/public/chatbot';
const STORE_PREFIX = 'viettrip.chat.';
const USER_PREFIX = STORE_PREFIX + 'user:';
const STORE_TTL = 24 * 60 * 60 * 1000;
const MAX_LEN = 500;
const HISTORY_SENT = 4;
const GREETING = 'Xin chào! Mình là **trợ lý VietTrip** 👋\nMình có thể giúp bạn tìm tour, xem lịch khởi hành, mã khuyến mãi hoặc hướng dẫn đặt tour.';
const START_CHIPS = ['Tour đang khuyến mãi', 'Tour Đà Nẵng', 'Cách đặt tour', 'Chính sách huỷ tour'];

function storeKey(u: SiteUser | null) {
  const id = u && (u.userId ?? u.email);
  return id != null && id !== '' ? USER_PREFIX + String(id).toLowerCase() : STORE_PREFIX + 'guest';
}

function load(key: string): Msg[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null');
    if (data && Array.isArray(data.messages) && Date.now() - data.savedAt < STORE_TTL) return data.messages;
    localStorage.removeItem(key);
  } catch { /* bị chặn: bắt đầu mới */ }
  return [];
}

function save(key: string, messages: Msg[]) {
  try {
    if (messages.length) localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), messages: messages.slice(-40) }));
    else localStorage.removeItem(key);
  } catch { /* hết dung lượng / bị chặn */ }
}

function cleanupOtherAccounts(keep: string) {
  try {
    Object.keys(localStorage)
      .filter(k => (k.startsWith(USER_PREFIX) && k !== keep) || k === 'viettrip.chat')
      .forEach(k => localStorage.removeItem(k));
  } catch { /* bỏ qua */ }
}

/** Link cũ "tours.html", "profile.html#promo" trong câu trả lời → route Next */
function mapLink(raw: string): string {
  const m = /^(?:\/?user\/)?([\w-]+)\.html(.*)$/.exec(raw);
  if (!m) return raw;
  const page = m[1] === 'index' ? '' : m[1] === 'pages-login' ? 'login' : m[1] === 'pages-register' ? 'register' : m[1];
  return '/' + page + m[2];
}

/**
 * Câu trả lời của AI là CHỮ TỰ DO → không bao giờ dangerouslySetInnerHTML.
 * Chỉ dựng 2 thứ an toàn: **đậm** và [chữ](link) với link nội bộ / http(s).
 */
function renderText(text: string): ReactNode {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  const pushText = (s: string) => s.split('\n').forEach((line, idx) => {
    if (idx) out.push(<br key={'br' + i++} />);
    if (line) out.push(<Fragment key={'t' + i++}>{line}</Fragment>);
  });
  while ((m = re.exec(text))) {
    pushText(text.slice(last, m.index));
    if (m[1] != null) out.push(<b key={'b' + i++}>{m[1]}</b>);
    else {
      const raw = m[3];
      const ok = /^https?:\/\//i.test(raw) || /^[\w\-./#?=&%]+$/.test(raw);
      if (!ok) out.push(<Fragment key={'l' + i++}>{m[2]}</Fragment>);
      else {
        let ext = false;
        try { ext = new URL(raw, location.href).origin !== location.origin; } catch { /* giữ false */ }
        out.push(ext
          ? <a key={'a' + i++} href={raw} target="_blank" rel="noopener">{m[2]}</a>
          : <a key={'a' + i++} href={mapLink(raw)}>{m[2]}</a>);
      }
    }
    last = re.lastIndex;
  }
  pushText(text.slice(last));
  return out;
}

async function callApi(message: string, history: { role: string; content: string }[]) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = localStorage.getItem('token');
  if (token) headers.Authorization = 'Bearer ' + token;
  let res: Response;
  try {
    res = await fetch(API_URL, { method: 'POST', headers, body: JSON.stringify({ message, history }) });
  } catch {
    throw new Error('Không kết nối được tới máy chủ.');
  }
  const json = await res.json().catch(() => null);
  if (res.status === 429) throw new Error('Bạn gửi hơi nhanh, đợi vài giây rồi thử lại nhé.');
  if (!res.ok || !json || !json.success) throw new Error((json && json.message) || 'Trợ lý đang bận, bạn thử lại sau nhé.');
  return json.data as { reply?: string; tours?: Msg['tours']; suggestions?: string[] };
}

export default function Chatbot() {
  const user = useCurrentUser();
  const key = storeKey(user);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState<{ text: string; question: string } | null>(null);
  const [hello, setHello] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const helloTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Đổi tài khoản (cả ở tab khác) → nạp đúng cuộc trò chuyện
  useEffect(() => {
    cleanupOtherAccounts(key);
    setMessages(load(key));
    setError(null);
    const onStorage = (e: StorageEvent) => { if (e.key === key) setMessages(load(key)); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);

  useEffect(() => {
    document.body.classList.toggle('cb-open', open);
    if (open) setTimeout(() => inputRef.current?.focus(), 230);
  }, [open]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) { setOpen(false); launcherRef.current?.focus(); } };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open]);

  useEffect(() => {
    const b = bodyRef.current;
    if (b) b.scrollTop = b.scrollHeight;
  }, [messages, busy, error, open]);

  const autoGrow = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 110) + 'px';
    const cs = getComputedStyle(el);
    const contentH = el.scrollHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    el.style.overflowY = contentH > parseFloat(cs.lineHeight) * 1.5 ? 'auto' : 'hidden';
  }, []);
  useEffect(autoGrow, [input, autoGrow]);

  async function send(raw: string) {
    const text = String(raw || '').trim().slice(0, MAX_LEN);
    if (!text || busy) return;
    setBusy(true);
    setInput('');
    setError(null);
    const history = messages.slice(-HISTORY_SENT).map(m => ({ role: m.role, content: m.content }));
    const withQ: Msg[] = [...messages, { role: 'user', content: text }];
    setMessages(withQ);
    save(key, withQ);
    try {
      const data = await callApi(text, history);
      const next: Msg[] = [...withQ, { role: 'assistant', content: data.reply || '', tours: data.tours || [], suggestions: data.suggestions || [] }];
      setMessages(next);
      save(key, next);
    } catch (err) {
      // Câu hỏi gửi không thành công → bỏ khỏi lịch sử, cho bấm thử lại
      setMessages(messages);
      save(key, messages);
      setError({ text: err instanceof Error ? err.message : 'Có lỗi xảy ra, bạn thử lại nhé.', question: text });
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    if (busy) return;
    setMessages([]);
    save(key, []);
    setError(null);
    inputRef.current?.focus();
  }

  const showHello = () => { if (open) return; clearTimeout(helloTimer.current); setHello(true); };
  const hideHelloSoon = () => { clearTimeout(helloTimer.current); helloTimer.current = setTimeout(() => setHello(false), 200); };
  const hover = typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;

  const lastBot = [...messages].reverse().find(m => m.role === 'assistant');
  const chips = busy || error ? [] : (lastBot ? lastBot.suggestions || [] : START_CHIPS);

  const bubble = (role: string, content: ReactNode, key: string, extra = '') => (
    <div key={key} className={`cb-msg ${role === 'user' ? 'user' : 'bot'} ${extra}`}>
      {role !== 'user' && <div className="cb-msg-avatar"><i className="bi bi-robot" /></div>}
      <div className="cb-bubble">{content}</div>
    </div>
  );

  return (
    <div className="cb-root">
      <button ref={launcherRef} type="button" className="cb-launcher" aria-label="Mở trợ lý VietTrip" aria-expanded={open} aria-controls="cbPanel"
        onClick={() => { setHello(false); setOpen(true); }}
        onMouseEnter={hover ? showHello : undefined} onMouseLeave={hover ? hideHelloSoon : undefined}
        onFocus={showHello} onBlur={hideHelloSoon}>
        <i className="bi bi-robot" />
      </button>

      <div className="cb-panel" id="cbPanel" role="dialog" aria-label="Trợ lý VietTrip" aria-hidden={!open}>
        <div className="cb-head">
          <div className="cb-head-avatar"><i className="bi bi-robot" /></div>
          <div className="flex-grow-1">
            <div className="cb-head-title">Trợ lý VietTrip</div>
            <div className="cb-head-status">Trực tuyến</div>
          </div>
          <button type="button" className="cb-head-btn" title="Cuộc trò chuyện mới" aria-label="Bắt đầu cuộc trò chuyện mới" onClick={reset}>
            <i className="bi bi-arrow-counterclockwise" /></button>
          <button type="button" className="cb-head-btn" title="Thu nhỏ" aria-label="Đóng trợ lý" onClick={() => { setOpen(false); launcherRef.current?.focus(); }}>
            <i className="bi bi-chevron-down" /></button>
        </div>

        <div className="cb-body" aria-live="polite" ref={bodyRef}>
          {bubble('assistant', renderText(GREETING), 'greet')}
          {messages.map((m, i) => (
            <Fragment key={i}>
              {bubble(m.role, renderText(m.content), 'm' + i)}
              {m.role === 'assistant' && !!m.tours?.length && (
                <div className="cb-tours">
                  {m.tours.slice(0, 3).map(t => (
                    <Link key={t.tourId} className="cb-tour" href={`/tour-details?id=${encodeURIComponent(t.tourId)}`} onClick={() => setOpen(false)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {t.thumbnailUrl ? <img className="cb-tour-img" src={t.thumbnailUrl} alt="" loading="lazy" /> : <span className="cb-tour-img" />}
                      <span>
                        <span className="cb-tour-name">{t.tourName}</span>
                        <span className="cb-tour-price">Từ {fmtMoney(Number(t.basePrice) || 0)}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </Fragment>
          ))}
          {busy && bubble('assistant', <><span /><span /><span /></>, 'typing', 'cb-typing')}
          {error && (
            <>
              {bubble('user', renderText(error.question), 'eq')}
              {bubble('assistant', <>{error.text}<br /><button type="button" className="cb-retry" onClick={() => send(error.question)}>Gửi lại</button></>, 'err', 'error')}
            </>
          )}
          {chips.length > 0 && (
            <div className="cb-chips">
              {chips.slice(0, 4).map(c => <button key={c} type="button" className="cb-chip" onClick={() => send(c)}>{c}</button>)}
            </div>
          )}
        </div>

        <div className="cb-foot">
          <form className="cb-form" onSubmit={e => { e.preventDefault(); send(input); }}>
            <textarea ref={inputRef} className="cb-input" rows={1} maxLength={MAX_LEN} placeholder="Nhập câu hỏi của bạn..." aria-label="Nhập câu hỏi"
              value={input} onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                // Enter gửi, Shift+Enter xuống dòng; đang gõ bộ gõ tiếng Việt thì Enter là chốt chữ
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input); }
              }} />
            <button type="submit" className="cb-send" aria-label="Gửi" disabled={busy || !input.trim()}><i className="bi bi-send-fill" /></button>
          </form>
        </div>
      </div>

      <div className={`cb-hello ${hello ? 'show' : ''}`} role="tooltip"
        onMouseEnter={hover ? showHello : undefined} onMouseLeave={hover ? hideHelloSoon : undefined}
        onClick={e => {
          if ((e.target as HTMLElement).closest('.cb-hello-close')) setHello(false);
          else { setHello(false); setOpen(true); }
        }}>
        <button type="button" className="cb-hello-close" aria-label="Ẩn lời chào"><i className="bi bi-x-lg" /></button>
        <div className="cb-hello-title">Chào bạn!</div>
        <div className="cb-hello-text">Bạn muốn đi đâu? Mình giúp bạn nhé.</div>
      </div>
    </div>
  );
}
