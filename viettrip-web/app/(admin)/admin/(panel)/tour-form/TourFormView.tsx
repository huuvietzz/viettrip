'use client';
/**
 * Thêm / sửa / xem tour — /admin/tour-form[?id=5[&view=true]]
 *   GET /api/admin/tours/{id} · POST /api/admin/tours · PUT /api/admin/tours/{id}
 *   multipart: data (JSON) + thumbnail + galleryImages[] [+ removeThumbnail]; sửa: data.keepImageIds
 */

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import '@/styles/pages/admin-tour-form.css';
import BodyClass from '@/components/common/BodyClass';
import Swal from '@/components/common/swal';
import QuillEditor, { type QuillHandle } from '@/components/admin/QuillEditor';
import { IMAGE_TYPES, MoneyInput, apiErrorText } from '@/components/admin/ui';
import { adminGet, adminRequest } from '@/lib/adminAuth';
import { cx } from '@/lib/format';

const API = '/api/admin/tours';
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;    // khớp FileStorageService.MAX_IMAGE_SIZE
const MAX_GALLERY = 20;                     // khớp TourServiceImpl.MAX_GALLERY_SIZE
const MAX_REQUEST_BYTES = 60 * 1024 * 1024; // khớp spring.servlet.multipart.max-request-size

const DESCRIPTION_TOOLBAR = [[{ header: [2, 3, false] }], ['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }], [{ align: [] }], ['link', 'blockquote'], ['clean']];
const ITINERARY_TOOLBAR = [['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }], ['clean']];

interface Opt { id: string; name: string; active: boolean }
interface Tour {
  tourCode?: string; tourName?: string; tourClass?: string; departureLocation?: string; basePrice?: number; description?: string;
  isActive?: boolean; isFeatured?: boolean; categoryId?: number; categoryName?: string; locationId?: number; locationName?: string;
  duration?: string; itineraries?: { title: string; description?: string }[]; thumbnailUrl?: string; images?: { imageId: number; imageUrl: string }[];
  viewCount?: number; averageRating?: number; totalReviews?: number;
}
interface Iti { uid: number; title: string; description?: string | null; invalid?: boolean }
type GalleryItem = { type: 'old'; imageId: number; url: string } | { type: 'new'; file: File; url: string };
type Tab = 'general' | 'itinerary' | 'images';

/** "3N2Đ" → { days: 3, nights: 2 } */
function parseDuration(text?: string) {
  const m = /^(\d+)\s*N\s*(\d+)\s*Đ$/i.exec((text || '').trim());
  return m ? { days: +m[1], nights: +m[2] } : null;
}
function validateImage(file: File) {
  if (!IMAGE_TYPES.includes(file.type)) return 'Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.';
  if (file.size > IMAGE_MAX_BYTES) return `Ảnh "${file.name}" vượt quá 5MB.`;
  return null;
}

let uidSeq = 1;

export default function TourFormView() {
  const router = useRouter();
  const sp = useSearchParams();
  const tourId = sp.get('id');
  const isView = !!tourId && sp.get('view') === 'true';
  const isEdit = !!tourId && !isView;

  const [loaded, setLoaded] = useState(!tourId);
  const [tab, setTab] = useState<Tab>('general');
  const [cats, setCats] = useState<Opt[]>([]);
  const [locs, setLocs] = useState<Opt[]>([]);
  const [tour, setTour] = useState<Tour | null>(null);
  const [form, setForm] = useState({
    tourName: '', categoryId: '', locationId: '', tourClass: 'STANDARD', departureLocation: '',
    days: '1', nights: '0', basePrice: '', isActive: true, isFeatured: false,
  });
  const [fe, setFe] = useState<Record<string, string>>({});
  const [itis, setItis] = useState<Iti[]>([]);
  const itiRefs = useRef(new Map<number, QuillHandle | null>());
  const descRef = useRef<QuillHandle>(null);

  const [thumb, setThumb] = useState<{ original: string | null; file: File | null; removed: boolean }>({ original: null, file: null, removed: false });
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [thumbErr, setThumbErr] = useState<string | null>(null);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [galleryErr, setGalleryErr] = useState<string[]>([]);
  const thumbInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);

  // Xem trước ảnh đại diện mới chọn
  useEffect(() => {
    if (!thumb.file) { setThumbUrl(null); return; }
    const u = URL.createObjectURL(thumb.file);
    setThumbUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [thumb.file]);

  // Rời trang → thu hồi URL ảnh tạm của thư viện
  const galleryRef = useRef(gallery);
  galleryRef.current = gallery;
  useEffect(() => () => galleryRef.current.forEach(g => { if (g.type === 'new') URL.revokeObjectURL(g.url); }), []);

  useEffect(() => {
    (async () => {
      try {
        const [cat, loc] = await Promise.all([
          adminGet<{ content: { categoryId: number; categoryName: string; isActive: boolean }[] }>('/api/admin/categories?page=0&size=100&sortBy=displayOrder&sortDir=asc'),
          adminGet<{ content: { locationId: number; locationName: string; isActive: boolean }[] }>('/api/admin/locations?page=0&size=100&sortBy=locationName&sortDir=asc'),
        ]);
        const c = cat.content.map(x => ({ id: String(x.categoryId), name: x.categoryName, active: !!x.isActive }));
        const l = loc.content.map(x => ({ id: String(x.locationId), name: x.locationName, active: !!x.isActive }));
        if (!tourId) {
          setCats(c); setLocs(l);
          setItis([{ uid: uidSeq++, title: '' }]);   // thêm mới: sẵn 1 ngày
          return;
        }
        const t = await adminGet<Tour>(`${API}/${tourId}`);
        // Danh mục / điểm đến của tour không còn trong danh sách → vẫn hiện
        if (t.categoryId != null && !c.some(x => x.id === String(t.categoryId))) c.push({ id: String(t.categoryId), name: t.categoryName || '#' + t.categoryId, active: true });
        if (t.locationId != null && !l.some(x => x.id === String(t.locationId))) l.push({ id: String(t.locationId), name: t.locationName || '#' + t.locationId, active: true });
        setCats(c); setLocs(l);
        const d = parseDuration(t.duration);
        setTour(t);
        setForm({
          tourName: t.tourName || '', categoryId: t.categoryId != null ? String(t.categoryId) : '', locationId: t.locationId != null ? String(t.locationId) : '',
          tourClass: t.tourClass || 'STANDARD', departureLocation: t.departureLocation || '',
          days: d ? String(d.days) : '1', nights: d ? String(d.nights) : '0',
          basePrice: t.basePrice != null ? String(Math.round(Number(t.basePrice))) : '', isActive: !!t.isActive, isFeatured: !!t.isFeatured,
        });
        setItis((t.itineraries || []).map(i => ({ uid: uidSeq++, title: i.title || '', description: i.description })));
        setThumb({ original: t.thumbnailUrl || null, file: null, removed: false });
        setGallery((t.images || []).map(i => ({ type: 'old', imageId: i.imageId, url: i.imageUrl })));
        setLoaded(true);
      } catch (e) {
        await Swal.fire({ icon: 'error', title: 'Không tải được dữ liệu', text: apiErrorText(e, '') });
        router.push('/admin/tours');
      }
    })();
  }, [tourId, router]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const v = e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value;
    setForm(f => ({ ...f, [k]: v }));
    setFe(x => ({ ...x, [k]: '' }));
  };

  /* ----- Lịch trình ----- */
  function fillByDuration() {
    const days = parseInt(form.days, 10) || 0;
    if (days <= itis.length) { Swal.fire({ icon: 'info', title: 'Đã đủ số ngày', text: `Lịch trình đang có ${itis.length} ngày.` }); return; }
    setItis(list => [...list, ...Array.from({ length: days - list.length }, () => ({ uid: uidSeq++, title: '' }))]);
  }
  function moveIti(i: number, dir: number) {
    setItis(list => {
      const j = i + dir;
      if (j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  /* ----- Thư viện ảnh ----- */
  function addGallery(files: File[]) {
    setGalleryErr([]);
    const errors: string[] = [];
    const added: GalleryItem[] = [];
    let count = gallery.length;
    for (const file of files) {
      if (count >= MAX_GALLERY) { errors.push(`Thư viện tối đa ${MAX_GALLERY} ảnh, các ảnh còn lại bị bỏ qua.`); break; }
      const err = validateImage(file);
      if (err) { errors.push(err); continue; }
      added.push({ type: 'new', file, url: URL.createObjectURL(file) });
      count++;
    }
    setGalleryErr(errors);
    setGallery(g => [...g, ...added]);
  }
  function moveGallery(i: number, dir: number) {
    setGallery(g => {
      const j = i + dir;
      if (j < 0 || j >= g.length || g[i].type !== g[j].type) return g;   // ảnh cũ / mới đổi chỗ trong nhóm của mình
      const next = [...g];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }
  function removeGallery(i: number) {
    setGallery(g => {
      const r = g[i];
      if (r.type === 'new') URL.revokeObjectURL(r.url);
      return g.filter((_, k) => k !== i);
    });
  }

  /* ----- Lưu ----- */
  async function save() {
    const errs: Record<string, string> = {};
    let firstTab: Tab | null = null;
    const fail = (t: Tab) => { if (!firstTab) firstTab = t; };
    if (!form.tourName.trim()) { errs.tourName = 'Vui lòng nhập tên tour'; fail('general'); }
    if (!form.categoryId) { errs.categoryId = 'Vui lòng chọn danh mục'; fail('general'); }
    if (!form.locationId) { errs.locationId = 'Vui lòng chọn điểm đến'; fail('general'); }
    if (!form.departureLocation.trim()) { errs.departureLocation = 'Vui lòng nhập điểm khởi hành'; fail('general'); }
    const days = Number(form.days), nights = Number(form.nights);
    if (!Number.isInteger(days) || days < 1 || !Number.isInteger(nights) || nights < 0) { errs.duration = 'Số ngày từ 1 trở lên, số đêm từ 0 trở lên'; fail('general'); }
    if (form.basePrice === '') { errs.basePrice = 'Vui lòng nhập giá cơ bản'; fail('general'); }
    const checked = itis.map(i => ({ ...i, invalid: !i.title.trim() }));
    if (checked.some(i => i.invalid)) fail('itinerary');
    setItis(checked);
    const totalBytes = (thumb.file?.size || 0) + gallery.reduce((s, g) => s + (g.type === 'new' ? g.file.size : 0), 0);
    if (totalBytes > MAX_REQUEST_BYTES) { setGalleryErr(['Tổng dung lượng ảnh mới vượt quá 60MB, hãy bớt ảnh hoặc giảm kích thước ảnh.']); fail('images'); }
    setFe(errs);
    if (firstTab) { setTab(firstTab); return; }

    const payload: Record<string, unknown> = {
      categoryId: Number(form.categoryId), locationId: Number(form.locationId),
      tourName: form.tourName.trim(), tourClass: form.tourClass, departureLocation: form.departureLocation.trim(),
      duration: `${form.days}N${form.nights}Đ`, basePrice: Number(form.basePrice),
      description: descRef.current?.getHtml() ?? null, isFeatured: form.isFeatured, isActive: form.isActive,
      // luôn gửi ĐỦ danh sách: BE thay toàn bộ lịch trình theo danh sách này
      itineraries: itis.map(i => ({ title: i.title.trim(), description: itiRefs.current.get(i.uid)?.getHtml() ?? null })),
    };
    if (isEdit) payload.keepImageIds = gallery.filter(g => g.type === 'old').map(g => (g as { imageId: number }).imageId);

    const fd = new FormData();
    fd.append('data', new Blob([JSON.stringify(payload)], { type: 'application/json' }));
    if (thumb.file) fd.append('thumbnail', thumb.file);
    if (isEdit && thumb.removed && !thumb.file) fd.append('removeThumbnail', 'true');
    gallery.forEach(g => { if (g.type === 'new') fd.append('galleryImages', g.file); });

    setSaving(true);
    try {
      const r = await adminRequest<{ tourCode?: string }>(isEdit ? `${API}/${tourId}` : API, { method: isEdit ? 'PUT' : 'POST', body: fd });
      sessionStorage.setItem('tour_flash', isEdit ? 'Đã lưu thay đổi tour' : `Đã thêm tour ${r.data?.tourCode || ''}`.trim());
      router.push('/admin/tours');
    } catch (e) {
      const st = (e as { status?: number }).status;
      const body = (e as { body?: { errors?: string[] } }).body;
      const html = st === 413 ? 'Tổng dung lượng ảnh vượt quá giới hạn cho phép.'
        : body?.errors?.length ? body.errors.map(x => escapeHtml(x)).join('<br>') : escapeHtml(apiErrorText(e, 'Lưu tour thất bại.'));
      Swal.fire({ icon: 'error', title: 'Không lưu được tour', html });
    } finally {
      setSaving(false);
    }
  }

  const cat = cats.find(c => c.id === form.categoryId);
  const loc = locs.find(l => l.id === form.locationId);
  const thumbShown = thumbUrl || (thumb.removed ? null : thumb.original);
  const oldCount = gallery.filter(g => g.type === 'old').length;
  const title = isEdit ? 'Sửa tour' : isView ? 'Chi tiết tour' : 'Thêm tour mới';

  return (
    <main id="main" className="main">
      <BodyClass name="pg-admin-tour-form" />
      <div className="pagetitle">
        <h1>{title}</h1>
        <nav><ol className="breadcrumb">
          <li className="breadcrumb-item"><Link href="/admin">Trang chủ</Link></li>
          <li className="breadcrumb-item"><Link href="/admin/tours">Tour</Link></li>
          <li className="breadcrumb-item active">{isEdit ? 'Sửa' : isView ? 'Chi tiết' : 'Thêm mới'}</li>
        </ol></nav>
      </div>

      <section className={cx('section', isView && 'view-mode')}>
        {!loaded ? <div className="text-center py-5"><div className="spinner-border text-primary" /></div> : (
          <div>
            {isView && tour && (
              <div className="row g-3 mb-3">
                <div className="col-md-4"><div className="stat-card"><div className="stat-label"><i className="bi bi-eye me-1" />Lượt xem</div><div className="stat-value">{tour.viewCount ?? 0}</div></div></div>
                <div className="col-md-4"><div className="stat-card"><div className="stat-label"><i className="bi bi-star-fill me-1 text-warning" />Đánh giá trung bình</div><div className="stat-value">{Number(tour.averageRating || 0).toFixed(1)} / 5</div></div></div>
                <div className="col-md-4"><div className="stat-card"><div className="stat-label"><i className="bi bi-chat-dots me-1" />Số lượt đánh giá</div><div className="stat-value">{tour.totalReviews ?? 0}</div></div></div>
              </div>
            )}
            <div className="card">
              <div className="card-body pt-3">
                <ul className="nav nav-tabs nav-tabs-bordered" role="tablist">
                  <li className="nav-item"><button className={cx('nav-link', tab === 'general' && 'active')} type="button" onClick={() => setTab('general')}>Thông tin chung</button></li>
                  <li className="nav-item"><button className={cx('nav-link', tab === 'itinerary' && 'active')} type="button" onClick={() => setTab('itinerary')}>
                    Lịch trình <span className="badge bg-light text-primary ms-1">{itis.length}</span></button></li>
                  <li className="nav-item"><button className={cx('nav-link', tab === 'images' && 'active')} type="button" onClick={() => setTab('images')}>
                    Hình ảnh <span className="badge bg-light text-primary ms-1">{gallery.length}</span></button></li>
                </ul>

                <form className={cx('mt-3', isView && 'view-mode')} noValidate onSubmit={e => e.preventDefault()}>
                  <fieldset disabled={isView} style={{ display: 'contents' }}>
                    <div className="tab-content">
                      {/* Các tab luôn có trong DOM (ẩn bằng class) để trình soạn thảo không bị tạo lại */}
                      <div className={cx('tab-pane fade', tab === 'general' && 'show active')}>
                        <div className="row g-3">
                          {tourId && (
                            <div className="col-md-3">
                              <label className="form-label" htmlFor="tourCode">Mã tour</label>
                              <input type="text" className="form-control" id="tourCode" disabled value={tour?.tourCode || ''} readOnly />
                            </div>
                          )}
                          <div className={tourId ? 'col-md-9' : 'col-12'}>
                            <label className="form-label" htmlFor="tourName">Tên tour <span className="text-danger">*</span></label>
                            <input type="text" className={cx('form-control', fe.tourName && 'is-invalid')} id="tourName" maxLength={255} placeholder="VD: Hà Nội - Hạ Long - Ninh Bình" value={form.tourName} onChange={set('tourName')} />
                            <div className="invalid-feedback">{fe.tourName}</div>
                          </div>
                          <div className="col-md-4">
                            <label className="form-label" htmlFor="categoryId">Danh mục <span className="text-danger">*</span></label>
                            <select className={cx('form-select', fe.categoryId && 'is-invalid')} id="categoryId" value={form.categoryId} onChange={set('categoryId')}>
                              <option value="">-- Chọn danh mục --</option>
                              {cats.map(c => <option key={c.id} value={c.id}>{c.name}{c.active ? '' : ' (đang ẩn)'}</option>)}
                            </select>
                            <div className="invalid-feedback">{fe.categoryId}</div>
                            {cat && !cat.active && <div className="inactive-hint mt-1"><i className="bi bi-exclamation-triangle me-1" />Danh mục đang ẩn: khách sẽ không thấy tour này</div>}
                          </div>
                          <div className="col-md-4">
                            <label className="form-label" htmlFor="locationId">Điểm đến <span className="text-danger">*</span></label>
                            <select className={cx('form-select', fe.locationId && 'is-invalid')} id="locationId" value={form.locationId} onChange={set('locationId')}>
                              <option value="">-- Chọn điểm đến --</option>
                              {locs.map(l => <option key={l.id} value={l.id}>{l.name}{l.active ? '' : ' (đang ẩn)'}</option>)}
                            </select>
                            <div className="invalid-feedback">{fe.locationId}</div>
                            {loc && !loc.active && <div className="inactive-hint mt-1"><i className="bi bi-exclamation-triangle me-1" />Điểm đến đang ẩn: khách sẽ không thấy tour này</div>}
                          </div>
                          <div className="col-md-4">
                            <label className="form-label" htmlFor="tourClass">Dòng tour <span className="text-danger">*</span></label>
                            <select className="form-select" id="tourClass" value={form.tourClass} onChange={set('tourClass')}>
                              <option value="STANDARD">Tiêu chuẩn</option><option value="BUDGET">Tiết kiệm</option><option value="PREMIUM">Cao cấp</option><option value="GOOD_PRICE">Giá tốt</option>
                            </select>
                          </div>
                          <div className="col-md-4">
                            <label className="form-label" htmlFor="departureLocation">Điểm khởi hành <span className="text-danger">*</span></label>
                            <input type="text" className={cx('form-control', fe.departureLocation && 'is-invalid')} id="departureLocation" maxLength={100} placeholder="VD: Hà Nội" value={form.departureLocation} onChange={set('departureLocation')} />
                            <div className="invalid-feedback">{fe.departureLocation}</div>
                          </div>
                          <div className="col-md-4">
                            <label className="form-label">Thời gian <span className="text-danger">*</span></label>
                            <div className="input-group">
                              <input type="number" className={cx('form-control', fe.duration && 'is-invalid')} min="1" max="60" aria-label="Số ngày" value={form.days}
                                onChange={e => {
                                  const v = e.target.value, d = parseInt(v, 10);
                                  setForm(f => ({ ...f, days: v, nights: d > 0 ? String(d - 1) : f.nights }));   // tự điền số đêm = ngày - 1
                                  setFe(x => ({ ...x, duration: '' }));
                                }} />
                              <span className="input-group-text">ngày</span>
                              <input type="number" className={cx('form-control', fe.duration && 'is-invalid')} min="0" max="60" aria-label="Số đêm" value={form.nights}
                                onChange={e => { const v = e.target.value; setForm(f => ({ ...f, nights: v })); setFe(x => ({ ...x, duration: '' })); }} />
                              <span className="input-group-text">đêm</span>
                            </div>
                            <div className="invalid-feedback d-block">{fe.duration}</div>
                          </div>
                          <div className="col-md-4">
                            <label className="form-label" htmlFor="basePrice">Giá cơ bản (VNĐ) <span className="text-danger">*</span></label>
                            <MoneyInput className={cx('form-control', fe.basePrice && 'is-invalid')} id="basePrice" maxLength={19} placeholder="VD: 4.990.000"
                              value={form.basePrice} onChange={v => { setForm(f => ({ ...f, basePrice: v })); setFe(x => ({ ...x, basePrice: '' })); }} />
                            <div className="invalid-feedback">{fe.basePrice}</div>
                          </div>
                          <div className="col-12">
                            <label className="form-label">Mô tả tour</label>
                            <div className="editor-wrap">
                              <QuillEditor ref={descRef} toolbar={DESCRIPTION_TOOLBAR} placeholder="Giới thiệu tổng quan, điểm nổi bật, dịch vụ bao gồm..."
                                initialHtml={tour?.description} readOnly={isView} />
                            </div>
                          </div>
                          <div className="col-12 d-flex flex-wrap gap-4">
                            <div className="form-check form-switch">
                              <input className="form-check-input" type="checkbox" id="isActive" checked={form.isActive} onChange={set('isActive')} />
                              <label className="form-check-label ms-2" htmlFor="isActive">Kích hoạt</label>
                            </div>
                            <div className="form-check form-switch">
                              <input className="form-check-input" type="checkbox" id="isFeatured" checked={form.isFeatured} onChange={set('isFeatured')} />
                              <label className="form-check-label ms-2" htmlFor="isFeatured">Tour nổi bật</label>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className={cx('tab-pane fade', tab === 'itinerary' && 'show active')}>
                        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                          <div className="text-muted small">Số ngày được đánh tự động theo thứ tự. Dùng mũi tên để đổi thứ tự các ngày.</div>
                          {!isView && (
                            <div className="d-flex gap-2 edit-only">
                              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={fillByDuration}><i className="bi bi-magic me-1" />Tạo theo số ngày</button>
                              <button type="button" className="btn btn-sm btn-primary" onClick={() => setItis(l => [...l, { uid: uidSeq++, title: '' }])}><i className="bi bi-plus-lg me-1" />Thêm ngày</button>
                            </div>
                          )}
                        </div>
                        <div>
                          {itis.map((it, i) => (
                            <div key={it.uid} className="itinerary-row">
                              <div className="d-flex justify-content-between align-items-center mb-2">
                                <span className="day-badge">Ngày <span className="day-no">{i + 1}</span></span>
                                {!isView && (
                                  <div className="row-tools edit-only">
                                    <button type="button" className="btn btn-sm btn-light" title="Lên" disabled={i === 0} onClick={() => moveIti(i, -1)}><i className="bi bi-arrow-up" /></button>
                                    <button type="button" className="btn btn-sm btn-light" title="Xuống" disabled={i === itis.length - 1} onClick={() => moveIti(i, 1)}><i className="bi bi-arrow-down" /></button>
                                    <button type="button" className="btn btn-sm btn-outline-danger" title="Xoá ngày" onClick={() => setItis(l => l.filter(x => x.uid !== it.uid))}><i className="bi bi-trash" /></button>
                                  </div>
                                )}
                              </div>
                              <div className="mb-2">
                                <label className="form-label small mb-1">Tiêu đề <span className="text-danger">*</span></label>
                                <input type="text" className={cx('form-control iti-title', it.invalid && 'is-invalid')} maxLength={255} placeholder="VD: Hà Nội - Hạ Long - Lên du thuyền"
                                  value={it.title} onChange={e => { const v = e.target.value; setItis(l => l.map(x => (x.uid === it.uid ? { ...x, title: v, invalid: false } : x))); }} />
                                <div className="invalid-feedback">Vui lòng nhập tiêu đề</div>
                              </div>
                              <div>
                                <label className="form-label small mb-1">Mô tả hoạt động</label>
                                <div className="editor-wrap editor-sm">
                                  <QuillEditor ref={h => { itiRefs.current.set(it.uid, h); }} toolbar={ITINERARY_TOOLBAR} placeholder="Hoạt động trong ngày..."
                                    initialHtml={it.description} readOnly={isView} />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                        {!itis.length && <div className="text-center text-muted py-4"><i className="bi bi-calendar-x fs-3 d-block mb-2 opacity-50" />Chưa có lịch trình.</div>}
                      </div>

                      <div className={cx('tab-pane fade', tab === 'images' && 'show active')}>
                        <h6 className="fw-semibold mb-2">Ảnh đại diện</h6>
                        <div className="image-picker" id="thumbPicker" role="button" tabIndex={0} title="Chọn ảnh đại diện"
                          onClick={() => { if (!isView) thumbInput.current?.click(); }}
                          onKeyDown={e => { if (!isView && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); thumbInput.current?.click(); } }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {thumbShown ? <img id="thumbPreview" src={thumbShown} alt="Ảnh đại diện" /> : (
                            <div className="placeholder-text" id="thumbPlaceholder">
                              {isView ? <><i className="bi bi-image" />Chưa có ảnh đại diện</> : <><i className="bi bi-image" />Bấm để chọn ảnh đại diện<br /><small>JPG, PNG, WEBP · tối đa 5MB</small></>}
                            </div>
                          )}
                        </div>
                        <input ref={thumbInput} type="file" accept="image/jpeg,image/png,image/webp" hidden
                          onChange={e => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            setThumbErr(null);
                            if (!file) return;
                            const err = validateImage(file);
                            if (err) { setThumbErr(err); return; }
                            setThumb(t => ({ ...t, file, removed: false }));
                          }} />
                        {!isView && (
                          <div className="d-flex gap-2 mt-2 edit-only">
                            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => thumbInput.current?.click()}><i className="bi bi-upload me-1" />Chọn ảnh</button>
                            {thumbShown && <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setThumb(t => ({ ...t, file: null, removed: !!t.original }))}><i className="bi bi-trash me-1" />Bỏ ảnh</button>}
                          </div>
                        )}
                        {thumbErr && <div className="small text-danger mt-1">{thumbErr}</div>}
                        <hr className="my-4" />
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <h6 className="fw-semibold m-0">Thư viện ảnh <small className="text-muted fw-normal">(tối đa 20 ảnh, ảnh đứng trước hiển thị trước)</small></h6>
                        </div>
                        <div className="gallery-grid">
                          {isView && !gallery.length ? <div className="text-muted small">Chưa có ảnh trong thư viện.</div> : gallery.map((g, i) => {
                            const start = g.type === 'old' ? 0 : oldCount, end = g.type === 'old' ? oldCount - 1 : gallery.length - 1;
                            return (
                              <div key={g.type === 'old' ? 'o' + g.imageId : g.url} className="gallery-item">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={g.url} alt="" />
                                {g.type === 'new' && <span className="badge bg-primary badge-new">Mới</span>}
                                <span className="order-no">{i + 1}</span>
                                {!isView && (
                                  <div className="gallery-tools edit-only">
                                    <span>
                                      <button type="button" title="Sang trái" disabled={i <= start} onClick={() => moveGallery(i, -1)}><i className="bi bi-chevron-left" /></button>
                                      <button type="button" title="Sang phải" disabled={i >= end} onClick={() => moveGallery(i, 1)}><i className="bi bi-chevron-right" /></button>
                                    </span>
                                    <button type="button" className="btn-del" title="Xoá ảnh" onClick={() => removeGallery(i)}><i className="bi bi-x-lg" /></button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                          {!isView && gallery.length < MAX_GALLERY && (
                            <div className="gallery-add" role="button" tabIndex={0} onClick={() => galleryInput.current?.click()}
                              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); galleryInput.current?.click(); } }}>
                              <i className="bi bi-plus-lg" />Thêm ảnh<small>{gallery.length}/{MAX_GALLERY}</small>
                            </div>
                          )}
                        </div>
                        <input ref={galleryInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
                          onChange={e => { const files = [...(e.target.files || [])]; e.target.value = ''; addGallery(files); }} />
                        {galleryErr.length > 0 && <div className="small text-danger mt-2">{galleryErr.map((x, i) => <div key={i}>{x}</div>)}</div>}
                      </div>
                    </div>
                  </fieldset>

                  <hr />
                  <div className="d-flex justify-content-end gap-2">
                    <Link href="/admin/tours" className="btn btn-secondary">Quay lại</Link>{' '}
                    {isView && <Link href={`/admin/tour-form?id=${tourId}`} className="btn btn-warning"><i className="bi bi-pencil-square me-1" />Chỉnh sửa</Link>}
                    {!isView && (
                      <button type="button" className="btn btn-primary edit-only" disabled={saving} onClick={save}>
                        {saving && <span className="spinner-border spinner-border-sm" />} <span>{isEdit ? 'Lưu thay đổi' : 'Thêm tour'}</span>
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

function escapeHtml(s: string) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
