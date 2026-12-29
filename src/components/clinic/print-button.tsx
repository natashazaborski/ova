"use client";

import { Icon } from "../icons";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-quiet">
      <Icon name="print" /> Print or save as PDF
    </button>
  );
}
