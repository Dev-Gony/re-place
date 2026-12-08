"use client";

import { useState } from "react";

/** RPL-072: the landing receipt's private note, blurred until viewed "as the owner". */
export function SealedNote({ text }: { text: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div id="rc-sealed-note" className={"rc-sealed" + (open ? " is-open" : "")}>
        <p aria-hidden={!open}>{text}</p>
      </div>
      <button
        type="button"
        className="rc-btn"
        aria-controls="rc-sealed-note"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "블로거 화면으로 돌아가기" : "사장님 화면으로 보기"}
      </button>
      <p className="rc-note" aria-live="polite">
        {open
          ? "지금은 사장님 화면이에요. 다른 사람에게는 보이지 않아요."
          : "블로거 본인과 이 가게 사장님만 읽을 수 있어요."}
      </p>
    </>
  );
}
