import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { errorText } from "../../lib/api/errorText";
import { useOnlineStatus } from "../../lib/hooks/useOnlineStatus";
import { apiCacheEntries, clearAppCaches, listAppCaches } from "./cacheTools";
import { InstallCard } from "./InstallCard";
import {
  formatBytes,
  readStorage,
  requestPersist,
  type StorageInfo,
} from "./storage";
import { applyUpdate, useServiceWorkerState } from "./useServiceWorker";

interface Info {
  storage: StorageInfo;
  appCaches: number;
  apiEntries: number;
}

interface Props {
  /** replaced in tests (jsdom cannot reload) */
  reload?: () => void;
}

export function PwaSection({ reload = () => window.location.reload() }: Props) {
  const online = useOnlineStatus();
  const { needRefresh } = useServiceWorkerState();
  const [info, setInfo] = useState<Info | null>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const storage = await readStorage();
      const store = typeof caches === "undefined" ? null : caches;
      const appCaches = store ? (await listAppCaches(store)).length : 0;
      const apiEntries = store ? await apiCacheEntries(store) : 0;
      if (!cancelled) setInfo({ storage, appCaches, apiEntries });
    })().catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [tick]);

  async function persist() {
    setMessage(
      (await requestPersist())
        ? "เบราว์เซอร์จะเก็บข้อมูลของแอปไว้ถาวร"
        : "เบราว์เซอร์ไม่อนุญาต (บางเบราว์เซอร์อนุญาตเมื่อติดตั้งแอปแล้ว)",
    );
    setTick((n) => n + 1);
  }

  async function clearCaches() {
    if (
      !window.confirm(
        "ล้างแคชของแอปใช่หรือไม่? ข้อมูลการเงินและรายการที่ยังไม่ซิงค์ไม่ถูกลบ แอปจะรีโหลดและดาวน์โหลดไฟล์ของแอปใหม่",
      )
    )
      return;

    setBusy(true);
    setError(null);
    try {
      if (typeof caches !== "undefined") await clearAppCaches(caches);
      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          registrations.map((registration) => registration.unregister()),
        );
      }
      reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const storage = info?.storage;

  return (
    <Card title="แอปและการจัดเก็บในเครื่อง">
      <div className="space-y-5 text-sm">
        <div className="space-y-2">
          <h3 className="font-medium">การติดตั้ง</h3>
          <InstallCard variant="section" />
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <h3 className="font-medium">เวอร์ชันของแอป</h3>
          {needRefresh ? (
            <div className="flex flex-wrap items-center gap-3">
              <p>มีเวอร์ชันใหม่พร้อมอัปเดต</p>
              <Button variant="secondary" onClick={() => void applyUpdate()}>
                อัปเดตตอนนี้
              </Button>
            </div>
          ) : (
            <p>
              ใช้เวอร์ชันล่าสุดที่โหลดไว้
              ระบบตรวจหาเวอร์ชันใหม่ให้ทุกชั่วโมงขณะเปิดแอป
            </p>
          )}
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <h3 className="font-medium">พื้นที่จัดเก็บ</h3>
          {storage && storage.usage !== null && storage.quota !== null ? (
            <p>
              ใช้ไป {formatBytes(storage.usage)} จาก{" "}
              {formatBytes(storage.quota)}
              {storage.percent !== null ? ` (${storage.percent}%)` : ""}
            </p>
          ) : (
            <p className="text-slate-500 dark:text-slate-400">
              เบราว์เซอร์นี้ไม่แจ้งขนาดพื้นที่จัดเก็บ
            </p>
          )}
          {storage?.persisted === true ? (
            <p>
              เบราว์เซอร์เก็บข้อมูลของแอปไว้ถาวรแล้ว
              (ไม่ถูกลบอัตโนมัติเมื่อพื้นที่เต็ม)
            </p>
          ) : null}
          {storage?.persisted === false ? (
            <div className="space-y-2">
              <p>
                เบราว์เซอร์อาจลบข้อมูลในเครื่องเมื่อพื้นที่เต็ม
                ขอให้เก็บถาวรเพื่อป้องกันรายการที่ยังไม่ซิงค์หาย
              </p>
              <Button variant="secondary" onClick={() => void persist()}>
                ขอให้เบราว์เซอร์เก็บข้อมูลถาวร
              </Button>
            </div>
          ) : null}
          {message ? <p role="status">{message}</p> : null}
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <h3 className="font-medium">แคชของแอป</h3>
          <p>ไฟล์ของแอปที่แคชไว้เปิดออฟไลน์: {info?.appCaches ?? 0} ชุด</p>
          {info && info.apiEntries > 0 ? (
            <p role="alert" className="text-amber-700 dark:text-amber-400">
              พบข้อมูลจาก API ในแคชของเบราว์เซอร์ {info.apiEntries} รายการ
              ซึ่งไม่ควรมี แนะนำให้ล้างแคช
            </p>
          ) : (
            <p>
              ไม่พบข้อมูลจาก API ในแคชของเบราว์เซอร์ (ข้อมูลการเงินเก็บใน
              IndexedDB เท่านั้น)
            </p>
          )}
          <Button
            variant="secondary"
            onClick={() => void clearCaches()}
            loading={busy}
            disabled={!online}
          >
            ล้างแคชของแอป
          </Button>
          {!online ? (
            <p className="text-amber-700 dark:text-amber-400">
              ออฟไลน์อยู่ ห้ามล้างแคชตอนนี้ เพราะแอปจะเปิดไม่ได้จนกว่าจะออนไลน์
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-red-600 dark:text-red-400">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
