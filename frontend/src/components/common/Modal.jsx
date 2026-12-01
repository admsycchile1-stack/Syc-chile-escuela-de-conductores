import React, { useId } from 'react';
import { HiOutlineX } from 'react-icons/hi';

const Modal = ({ isOpen, onClose, title, children, size = 'md' }) => {
  const titleId = useId();
  if (!isOpen) return null;

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={`relative w-full ${sizeClasses[size]} bg-dark-800 border border-dark-700/50 rounded-2xl shadow-2xl max-h-[90vh] flex flex-col`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dark-700/50">
          <h2 id={titleId} className="text-lg font-semibold text-dark-50">{title}</h2>
          <button
            type="button" aria-label="Cerrar"
            onClick={onClose}
            className="p-2 rounded-lg text-dark-400 hover:text-dark-50 hover:bg-dark-700 transition-colors"
          >
            <HiOutlineX className="text-xl" />
          </button>
        </div>
        {/* Body */}
        <div className="px-6 py-4 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

export default Modal;
