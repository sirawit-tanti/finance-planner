import { Download, Info, X } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { detectPlatform, isIosSafari, isStandalone } from "./platform";
import { promptInstall, useInstallState } from "./useInstallPrompt";

const DISMISS_KEY = "finance.installDismissed";

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

interface Props {
  /** banner: only when there is something to do, can be closed. section: always says where things stand (Settings). */
  variant: "banner" | "section";
}

export function InstallCard({ variant }: Props) {
  const { deferred, installed } = useInstallState();
  const [dismissed, setDismissed] = useState(readDismissed);
  const [message, setMessage] = useState<string | null>(null);
  const banner = variant === "banner";

  const ua = navigator.userAgent;
  const touch = navigator.maxTouchPoints;
  const safari = isIosSafari(ua, touch);
  const ios = detectPlatform(ua, touch) === "ios";
  const done = isStandalone() || installed;
  const canPrompt = deferred !== null;

  if (banner && (done || dismissed || (!canPrompt && !safari))) return null;

  async function install() {
    const result = await promptInstall();
    if (result === "dismissed")
      setMessage("ยกเลิกการติดตั้ง ลองใหม่ได้ภายหลัง");
  }

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // it will simply show again next time
    }
  }

  return (
    <section
      aria-label="ติดตั้งแอป"
      className={
        banner
          ? "flex items-start gap-3 bg-teal-50 px-4 py-3 text-sm text-teal-900 dark:bg-teal-950 dark:text-teal-100"
          : "space-y-2 text-sm"
      }
    >
      <div className="min-w-0 flex-1 space-y-2">
        {done ? (
          <p>ติดตั้งแอปบนอุปกรณ์นี้แล้ว</p>
        ) : canPrompt ? (
          <>
            <p>ติดตั้งแอปไว้บนอุปกรณ์เพื่อเปิดได้เร็วและใช้งานแบบเต็มหน้าจอ</p>
            <Button className="gap-2" onClick={() => void install()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              ติดตั้งแอป
            </Button>
          </>
        ) : safari ? (
          <>
            <p className="flex items-center gap-2 font-medium">
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              ติดตั้งบน iPhone / iPad
            </p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                แตะปุ่มแชร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น) ที่แถบเครื่องมือของ
                Safari
              </li>
              <li>เลือก "เพิ่มไปยังหน้าจอโฮม" แล้วแตะ "เพิ่ม"</li>
            </ol>
          </>
        ) : ios ? (
          <p>
            บน iPhone / iPad ต้องเปิดหน้านี้ใน Safari แล้วเลือก
            "เพิ่มไปยังหน้าจอโฮม"
          </p>
        ) : (
          <p>
            เบราว์เซอร์นี้ยังไม่เสนอการติดตั้ง ลองเมนูของเบราว์เซอร์แล้วเลือก
            "ติดตั้งแอป" หรือ "เพิ่มลงหน้าจอหลัก"
          </p>
        )}
        {message ? <p role="status">{message}</p> : null}
      </div>
      {banner ? (
        <button
          type="button"
          aria-label="ปิดคำแนะนำการติดตั้ง"
          onClick={dismiss}
          className="rounded p-1 hover:bg-black/10 dark:hover:bg-white/10"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </section>
  );
}
