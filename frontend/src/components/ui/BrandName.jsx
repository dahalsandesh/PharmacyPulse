import React from 'react';

// Devanagari part in the current color, the rest in an accent
export const BrandName = ({ name, accent = 'text-teal-300' }) => {
  const nepali = name.match(/^[\u0900-\u097F\s]*/)[0];
  if (!nepali) return name;
  return <>{nepali}<span className={accent}>{name.slice(nepali.length)}</span></>;
};
