'use client';
// SweetAlert2 dùng chung cho trang admin (bản cũ nạp từ CDN)

import Swal from 'sweetalert2';
import 'sweetalert2/dist/sweetalert2.min.css';

export default Swal;

export const toast = Swal.mixin({
  toast: true, position: 'top-end', showConfirmButton: false, timer: 2500, timerProgressBar: true,
});

export function toastOk(title: string) { return toast.fire({ icon: 'success', title }); }
export function toastErr(title: string) { return toast.fire({ icon: 'error', title }); }

export function alertErr(text: string, title = 'Lỗi') {
  return Swal.fire({ icon: 'error', title, text, confirmButtonColor: '#4154f1' });
}

export async function confirmBox(opts: { title: string; text?: string; html?: string; confirmText?: string; danger?: boolean; icon?: 'warning' | 'question' | 'info' }) {
  const r = await Swal.fire({
    icon: opts.icon || 'warning',
    title: opts.title,
    text: opts.text,
    html: opts.html,
    showCancelButton: true,
    confirmButtonText: opts.confirmText || 'Đồng ý',
    cancelButtonText: 'Huỷ',
    confirmButtonColor: opts.danger ? '#dc3545' : '#4154f1',
    cancelButtonColor: '#6c757d',
    reverseButtons: true,
    focusCancel: !!opts.danger,
  });
  return r.isConfirmed;
}
