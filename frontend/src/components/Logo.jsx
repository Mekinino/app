import React from "react";

export const Logo = ({ className = "h-11", showText = false }) => (
  <div className="flex items-center gap-2" data-testid="brand-logo">
    <img src="/logo.png" alt="Parque Aquático Ribeiro dos Oliveiras" className={`${className} w-auto object-contain`} />
  </div>
);
