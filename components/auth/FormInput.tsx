'use client';

import React from 'react';

interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  id: string;
}

export default function FormInput({
  label,
  id,
  type = 'text',
  placeholder,
  required = true,
  autoComplete,
  value,
  onChange,
}: FormInputProps) {
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>
        {label}
      </label>
      <input
        type={type}
        id={id}
        className="form-input"
        placeholder={placeholder}
        required={required}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}

