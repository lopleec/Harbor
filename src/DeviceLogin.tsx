import { useEffect, useState, useRef } from "react";
import { Check, Copy, ArrowUpRight } from "lucide-react";
import { store as s } from "./store";
import { tr, t } from "./locale";

export function DeviceLogin({
  done,
  cancel,
  remember,
}: {
  done: () => void;
  cancel: () => void;
  remember: boolean;
}) {
  const [code, setCode] = useState(""),
    [copied, copy] = useState(false),
    [issue, error] = useState(""),
    [ended, stop] = useState(false);
  const attempt = useRef("");
  const complete = useRef(done);
  complete.current = done;
  async function open() {
    try {
      await s.api("device_open", { attempt: attempt.current });
      error("");
    } catch {
      error(
        tr(
          "请在浏览器打开 https://github.com/login/device",
          "Open https://github.com/login/device in your browser.",
        ),
      );
    }
  }
  useEffect(() => {
    const id = crypto.randomUUID?.() ?? String(Date.now());
    attempt.current = id;
    let live = true,
      timer = 0,
      finished = false;
    const request = (op: string) => s.api(op, { attempt: id, remember });
    const reset = () => {
      void request("device_cancel").catch(() => {});
    };
    function fail(e: unknown) {
      if (!live) return;
      error(t(String(e).replace(/^Error: /, "")));
      stop(true);
      reset();
    }
    async function poll() {
      if (!live) return;
      try {
        const result = await request("device_poll");
        if (!live) return;
        if (result.login) {
          finished = true;
          s.signedIn(result, remember);
          complete.current();
        } else timer = window.setTimeout(poll, result.interval * 1000);
      } catch (e) {
        fail(e);
      }
    }
    request("device_start")
      .then(({ code, interval }) => {
        if (!live) {
          reset();
          return;
        }
        setCode(code);
        timer = window.setTimeout(poll, interval * 1000);
      })
      .catch(fail);
    return () => {
      live = false;
      clearTimeout(timer);
      if (!finished) reset();
    };
  }, [remember]);
  return (
    <form
      className="credentials deviceLogin"
      onSubmit={(e) => e.preventDefault()}
    >
      <h2>{tr("使用 GitHub 登录", "Sign in with GitHub")}</h2>
      {!ended &&
        (code ? (
          <>
            <p>
              {tr(
                "在 GitHub 的设备授权页输入此代码，确认授权 Harbor Desktop。完成后会自动登录。",
                "Enter this code on GitHub and authorize Harbor Desktop. Sign-in will finish automatically.",
              )}
            </p>
            <button
              className="deviceCode"
              type="button"
              onClick={async () => {
                try {
                  try {
                    await navigator.clipboard.writeText(code);
                  } catch {
                    const field = document.createElement("textarea");
                    field.value = code;
                    field.readOnly = true;
                    field.style.position = "fixed";
                    field.style.opacity = "0";
                    document.body.append(field);
                    try {
                      field.select();
                      field.setSelectionRange(0, code.length);
                      if (!document.execCommand("copy")) throw Error();
                    } finally {
                      field.remove();
                    }
                  }
                  copy(true);
                  await open();
                } catch {
                  error(tr("请手动复制设备码", "Copy the code manually."));
                }
              }}
            >
              <strong>{code}</strong>
              {copied ? <Check /> : <Copy />}
              <span>
                {copied
                  ? tr("已复制", "Copied")
                  : tr("复制并打开 GitHub", "Copy and open GitHub")}
              </span>
            </button>
            <p role="status">
              {tr("等待 GitHub 授权…", "Waiting for GitHub…")}
            </p>
          </>
        ) : (
          <p role="status">
            {tr("正在获取设备码…", "Requesting device code…")}
          </p>
        ))}
      {issue && (
        <p className="warning" role="alert">
          {issue}
        </p>
      )}
      <div className="buttons">
        <button type="button" onClick={cancel}>
          {ended ? t("返回") : tr("取消登录", "Cancel sign-in")}
        </button>
        <i />
        {!!code && !ended && (
          <button type="button" onClick={open}>
            {tr("手动打开浏览器", "Open browser manually")}
            <ArrowUpRight />
          </button>
        )}
      </div>
    </form>
  );
}
