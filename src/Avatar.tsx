import { useState } from "react";
import { store as s } from "./store";

export function Avatar({ login }: { login: string }) {
  const [failed, setFailed] = useState("");
  // Saved accounts from earlier versions only have a login until they reconnect.
  const url = new URL(
    s.avatars.get(login) ||
      "https://github.com/" + encodeURIComponent(login) + ".png",
  );
  url.searchParams.set("size", "64");
  const src = url.href;
  return (
    <span className="accountAvatar" title={"@" + login} aria-hidden="true">
      {login.charAt(0).toUpperCase()}
      {failed !== src && (
        <img
          key={src}
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(src)}
        />
      )}
    </span>
  );
}
