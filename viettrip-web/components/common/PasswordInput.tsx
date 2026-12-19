'use client';
// Ô mật khẩu có nút con mắt (thay data-toggle-password)

import { useState, type InputHTMLAttributes, type ReactNode } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  wrapClassName?: string;
  btnClassName?: string;
  feedback?: ReactNode;
}

export default function PasswordInput({ wrapClassName = 'password-wrap', btnClassName = 'toggle-eye', feedback, ...rest }: Props) {
  const [show, setShow] = useState(false);
  return (
    <div className={wrapClassName}>
      <input {...rest} type={show ? 'text' : 'password'} />
      <button className={btnClassName} type="button" tabIndex={-1} onClick={() => setShow(s => !s)} aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
        <i className={show ? 'bi bi-eye-slash' : 'bi bi-eye'} />
      </button>
      {feedback}
    </div>
  );
}
