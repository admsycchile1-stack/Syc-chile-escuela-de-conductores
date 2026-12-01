import React from 'react';

const colors = {
  primary: 'bg-primary-50 text-primary-600',
  emerald: 'bg-emerald-100 text-emerald-800',
  amber: 'bg-amber-100 text-amber-900',
  red: 'bg-red-100 text-red-800',
  blue: 'bg-blue-100 text-blue-800',
  violet: 'bg-violet-100 text-violet-800',
};

const StatCard = ({ title, value, subtitle, icon: Icon, color = 'primary', trend }) => (
  <div className="stat-card flex items-start gap-3">
    <div className="min-w-0 flex-1">
      <p className="text-dark-400 text-sm font-semibold">{title}</p>
      <p className="font-display text-4xl leading-none font-semibold text-dark-50 mt-2 break-words">{value}</p>
      {subtitle && <p className="text-dark-500 text-xs mt-2">{subtitle}</p>}
      {typeof trend === 'number' && (
        <p className={`text-xs mt-2 font-medium ${trend >= 0 ? 'text-emerald-800' : 'text-red-800'}`}>
          {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}% vs. mes anterior
        </p>
      )}
    </div>
    {Icon && (
      <span className={`grid place-items-center w-9 h-9 rounded-md shrink-0 ${colors[color] || colors.primary}`}>
        <Icon className="text-lg" aria-hidden="true" />
      </span>
    )}
  </div>
);

export default StatCard;
